import Link from 'next/link';
import { OrderStatusBadge } from '@/app/admin/_components/OrderStatusBadge';
import { ButtonLink } from '@/components/Button';
import { Icon } from '@/components/Icon';
import { Form, SelectField, SubmitButton, TextField } from '@/components/form';
import { adminGet, requireAdmin } from '@/lib/admin/api';
import { adminMessages } from '@/lib/admin/messages';
import { printMessages } from '@/lib/admin/print-messages';
import type { AdminOrderListItem, PagedList } from '@/lib/admin/types';
import { formatJalaliDate, formatNumber } from '@/lib/format';
import { messages } from '@/lib/messages';
import type { SearchParams } from '@/lib/paging';
import styles from '../../admin.module.css';
import { t as translate } from '@/lib/i18n/texts';

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) ?? '';
const STATUSES = ['awaitingPayment', 'pending', 'confirmed', 'shipped', 'delivered', 'cancelled'];

export default async function OrdersPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const session = await requireAdmin();
  const canCreate = session.perms?.includes('Orders.Create') ?? false;
  const canPrint = session.perms?.includes('Orders.Print') ?? false;
  const sp = await searchParams;
  const rawStatus = first(sp.status);
  const status = rawStatus === 'new' || STATUSES.includes(rawStatus) ? rawStatus : '';
  const rawPayment = first(sp.paymentStatus);
  const paymentStatus = rawPayment === 'paid' || rawPayment === 'unpaid' ? rawPayment : '';
  const rawFulfillment = first(sp.fulfillment);
  const fulfillment = rawFulfillment === 'shipping' || rawFulfillment === 'pickup' ? rawFulfillment : '';
  const q = first(sp.q).trim();
  const page = Math.max(Number.parseInt(first(sp.page), 10) || 1, 1);
  const reference = ['0', '1'].includes(first(sp.ref)) ? first(sp.ref) : '';
  const oldest = first(sp.order) === 'oldest';
  const todayOnly = first(sp.period) === 'today';
  const t = adminMessages.orders;

  const link = (target: number) => {
    const query = new URLSearchParams();
    if (status) query.set('status', status);
    if (paymentStatus) query.set('paymentStatus', paymentStatus);
    if (fulfillment) query.set('fulfillment', fulfillment);
    if (reference) query.set('ref', reference);
    if (oldest) query.set('order', 'oldest');
    if (todayOnly) query.set('period', 'today');
    if (q) query.set('q', q);
    if (target > 1) query.set('page', String(target));
    return query.size ? `/admin/orders?${query}` : '/admin/orders';
  };
  const result = await adminGet<PagedList<AdminOrderListItem>>(link(page));
  if (!result) throw new Error('Orders are unavailable.');
  const { items, total, pageSize } = result;
  const lastPage = Math.max(Math.ceil(total / pageSize), 1);

  return (
    <>
      <div className={styles.row}>
        <h1 className="ui-heading-2">{adminMessages.orders.title}</h1>
        {canCreate && <ButtonLink href="/admin/orders/new">{adminMessages.orders.newOrder.title}</ButtonLink>}
      </div>
      <div className={styles.quickActions}>
        <Link href="/admin/orders?status=awaitingPayment&paymentStatus=unpaid&ref=0&order=oldest">{translate('admin.orders.waiting-no-reference')}</Link>
        <Link href="/admin/orders?status=awaitingPayment&paymentStatus=unpaid&ref=1&order=oldest">{translate('admin.orders.waiting-reference')}</Link>
      </div>

      <Form method="get" inline className={styles.orderFilters}>
        <SelectField name="status" label={adminMessages.orders.status} defaultValue={status}>
          <option value="">{adminMessages.orders.allStatuses}</option>
          <option value="new">{adminMessages.orders.newGroup}</option>
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {messages.statuses[s]}
            </option>
          ))}
        </SelectField>
        <SelectField name="paymentStatus" label={adminMessages.orders.payment} defaultValue={paymentStatus}>
          <option value="">{adminMessages.orders.allPayments}</option>
          <option value="unpaid">{messages.paymentStatuses.unpaid}</option>
          <option value="paid">{messages.paymentStatuses.paid}</option>
        </SelectField>
        <SelectField name="period" label={t.period} defaultValue={todayOnly ? 'today' : ''}>
          <option value="">{t.allDates}</option>
          <option value="today">{adminMessages.dashboard.today}</option>
        </SelectField>
        <SelectField name="fulfillment" label={messages.fulfillmentMethod} defaultValue={fulfillment}>
          <option value="">{t.allFulfillments}</option>
          <option value="shipping">{messages.fulfillmentShipping}</option>
          <option value="pickup">{messages.fulfillmentPickup}</option>
        </SelectField>
        <SelectField name="ref" label={t.transferReferenceFilter} defaultValue={reference}>
          <option value="">{t.allOrders}</option>
          <option value="1">{t.hasReference}</option>
          <option value="0">{translate('admin.orders.no-reference')}</option>
        </SelectField>
        <SelectField name="order" label={messages.sort} defaultValue={oldest ? 'oldest' : ''}>
          <option value="">{messages.sortNewest}</option>
          <option value="oldest">{translate('admin.orders.oldest')}</option>
        </SelectField>
        <TextField name="q" label={adminMessages.orders.search} type="search" defaultValue={q} autoComplete="off" />
        <SubmitButton variant="secondary">{adminMessages.orders.filter}</SubmitButton>
      </Form>
      <p className={styles.hint}>{t.resultCount(formatNumber(total))}</p>

      {items.length === 0 ? (
        <p>{adminMessages.orders.empty}</p>
      ) : (
        <div className={styles.tableWrap} tabIndex={0} role="region" aria-label={adminMessages.scrollableTable}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>{adminMessages.orders.number}</th>
                <th>{adminMessages.orders.customer}</th>
                <th>{adminMessages.orders.status}</th>
                <th>{adminMessages.orders.payment}</th>
                <th>{adminMessages.orders.total}</th>
                <th>{adminMessages.orders.date}</th>
                <th>{adminMessages.orders.mobile}</th>
                <th>{adminMessages.orders.source}</th>
                <th>{adminMessages.orders.method}</th>
                {canPrint && <th>{printMessages.print}</th>}
              </tr>
            </thead>
            <tbody>
              {items.map((o) => (
                <tr key={o.id}>
                  <td className={styles.num}>
                    <Link href={`/admin/orders/${o.id}`}>{formatNumber(o.number)}</Link>
                  </td>
                  <td className={styles.customerName}>{o.fullName}</td>
                  <td>
                    <OrderStatusBadge status={o.status} />
                    {o.hasTransferReference && o.status === 'awaitingPayment' && <span className={`${styles.badge} ${styles.ok}`}> {adminMessages.orders.hasReference}</span>}
                  </td>
                  <td>
                    <span className={`${styles.badge} ${o.paymentStatus === 'paid' ? styles.ok : ''}`}>{messages.paymentStatuses[o.paymentStatus]}</span>
                  </td>
                  <td className={styles.num}>{formatNumber(o.total)}</td>
                  <td className={styles.num}>{formatJalaliDate(o.createdAtUtc)}</td>
                  <td className={`${styles.num} ${styles.ltr}`}>{o.mobile}</td>
                  {/* Orders placed on the site and by phone share this list; the cell says which, and how it is delivered. */}
                  <td>
                    {adminMessages.orders.sources[o.source]}
                    <br />
                    <span className={styles.muted}>{messages.fulfillments[o.fulfillmentMethod]}</span>
                  </td>
                  <td>{messages.methods[o.paymentMethod]}</td>
                  {canPrint && (
                    <td>
                      <ButtonLink
                        href={`/admin/print/${o.id}/invoice`}
                        variant="ghost"
                        iconOnly
                        prefetch={false}
                        target="_blank"
                        rel="noopener"
                        title={printMessages.openInvoice}
                        aria-label={`${printMessages.openInvoice} ${formatNumber(o.number)}`}
                      >
                        <Icon name="printer" />
                      </ButtonLink>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {lastPage > 1 && (
        <nav className={styles.pager} aria-label={messages.pagination}>
          {page > 1 && <Link href={link(page - 1)}>{messages.previousPage}</Link>}
          <span>
            {formatNumber(page)} / {formatNumber(lastPage)}
          </span>
          {page < lastPage && <Link href={link(page + 1)}>{messages.nextPage}</Link>}
        </nav>
      )}
    </>
  );
}
