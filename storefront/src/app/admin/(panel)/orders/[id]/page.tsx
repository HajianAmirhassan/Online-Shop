import { notFound } from 'next/navigation';
import { ButtonLink } from '@/components/Button';
import { Icon } from '@/components/Icon';
import { adminGet, requireAdmin } from '@/lib/admin/api';
import { adminMessages } from '@/lib/admin/messages';
import { printMessages } from '@/lib/admin/print-messages';
import type { AdminOrder } from '@/lib/admin/types';
import { formatJalaliDate, formatNumber } from '@/lib/format';
import { messages } from '@/lib/messages';
import { OrderActions } from './OrderActions';
import styles from '../../../admin.module.css';

export default async function AdminOrderPage({ params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  if (!Number.isSafeInteger(id) || id <= 0) notFound();
  const data = await adminGet<AdminOrder>(`/admin/orders/${id}`);
  if (!data) notFound();
  const { order } = data;
  const session = await requireAdmin();
  const toman = (value: number) => `${formatNumber(value)} ${messages.currencyUnit}`;
  const card = order.paymentInstructions;

  return (
    <>
      <h1 className="ui-heading-2">
        {adminMessages.orders.detail} {formatNumber(order.number)}
      </h1>

      {session.perms?.includes('Orders.Print') && (
        <div className="ui-cluster">
          {/* The printable pages open in a new tab, so the order screen stays where it is. */}
          <ButtonLink href={`/admin/print/${id}/invoice`} target="_blank" rel="noopener">
            <Icon name="printer" />
            {printMessages.openInvoice}
          </ButtonLink>
          <ButtonLink href={`/admin/print/${id}/packing-slip`} variant="secondary" target="_blank" rel="noopener">
            <Icon name="package" />
            {printMessages.openSlip}
          </ButtonLink>
        </div>
      )}

      <div className={styles.grid2}>
        <section className={styles.panel} aria-labelledby="status">
          <h2 id="status" className="ui-heading-4">
            {adminMessages.orders.status}
          </h2>
          <p>
            {messages.statuses[order.status]} — {messages.methods[order.paymentMethod]} — {messages.paymentStatuses[order.paymentStatus]}
          </p>
          <p>
            {adminMessages.orders.fulfillment}: {messages.fulfillments[order.fulfillmentMethod]}
          </p>
          <p className={styles.muted}>
            {adminMessages.orders.date}: {formatJalaliDate(order.createdAtUtc)}
          </p>
          <p className={`${styles.muted} ${styles.ltr}`}>{data.clientIp}</p>
          {data.source === 'admin' && <p className={`${styles.badge} ${styles.flag}`}>{adminMessages.orders.phoneOrder}</p>}
        </section>

        <section className={styles.panel} aria-labelledby="customer">
          <h2 id="customer" className="ui-heading-4">
            {adminMessages.orders.address}
          </h2>
          <p>
            {order.fullName} — <span className={styles.ltr}>{order.mobile}</span>
          </p>
          {/* Empty address columns for a pickup order: say so rather than render three blanks. */}
          {order.fulfillmentMethod === 'pickup' ? (
            <p className={styles.muted}>{adminMessages.orders.pickupNoAddress}</p>
          ) : (
            <>
              <p>
                {[order.province, order.city, order.address].join(adminMessages.listSeparator)}
              </p>
              <p>
                {messages.postalCode}: <span className={styles.ltr}>{order.postalCode}</span>
              </p>
            </>
          )}
          {order.note && <p className={styles.muted}>{order.note}</p>}
        </section>
      </div>

      {order.paymentMethod === 'cardToCard' && (
        <section className={styles.panel} aria-labelledby="transfer">
          <h2 id="transfer" className="ui-heading-4">
            {adminMessages.orders.transfer}
          </h2>
          {order.transferReference ? (
            <ul className="ui-list ui-list-rows">
              <li>
                <span className={styles.muted}>{messages.transferTracking}</span>
                <bdi dir="ltr">{order.transferReference.tracking}</bdi>
              </li>
              <li>
                <span className={styles.muted}>{messages.transferTime}</span>
                <span>{order.transferReference.time}</span>
              </li>
              <li>
                <span className={styles.muted}>{messages.transferLast4}</span>
                <bdi dir="ltr">{order.transferReference.cardLast4}</bdi>
              </li>
              <li>
                <span className={styles.muted}>{messages.exactAmount}</span>
                <strong>{toman(order.total)}</strong>
              </li>
            </ul>
          ) : (
            <p className={styles.muted}>{adminMessages.orders.noTransfer}</p>
          )}
          {card && (
            <p className={styles.muted}>
              {adminMessages.orders.cardSnapshot}: <bdi dir="ltr">{card.cardNumber}</bdi> — {card.holderName} {card.bankName && `— ${card.bankName}`}
            </p>
          )}
        </section>
      )}

      <section className={styles.panel} aria-labelledby="lines">
        <h2 id="lines" className="ui-heading-4">
          {adminMessages.orders.lines}
        </h2>
        <div className={styles.tableWrap} tabIndex={0} role="region" aria-label={adminMessages.scrollableTable}>
          <table className={styles.table}>
            <tbody>
              {order.lines.map((l) => (
                <tr key={l.sku}>
                  <td>
                    {l.productName}
                    {l.variantLabel ? ` (${l.variantLabel})` : ''} <span className={`${styles.muted} ${styles.ltr}`}>{l.sku}</span>
                  </td>
                  <td className={styles.num}>
                    {formatNumber(l.unitPrice)} × {formatNumber(l.quantity)}
                  </td>
                  <td className={styles.num}>{formatNumber(l.lineTotal)}</td>
                </tr>
              ))}
              <tr>
                <td colSpan={2}>{messages.shipping}</td>
                <td className={styles.num}>{formatNumber(order.shippingFee)}</td>
              </tr>
              {order.discountCode && (
                <tr>
                  <td colSpan={2}>
                    {messages.discountLabel} ({order.discountCode})
                  </td>
                  <td className={styles.num}>− {formatNumber(order.discountAmount)}</td>
                </tr>
              )}
              <tr>
                <td colSpan={2}>
                  <strong>{messages.total}</strong>
                </td>
                <td className={styles.num}>
                  <strong>{formatNumber(order.total)}</strong>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <OrderActions id={data.id} status={order.status} paymentStatus={order.paymentStatus} paymentMethod={order.paymentMethod} fulfillmentMethod={order.fulfillmentMethod} shipment={order.shipment} />

      <section className={styles.panel} aria-labelledby="log">
        <h2 id="log" className="ui-heading-4">
          {adminMessages.orders.log}
        </h2>
        <ul className="ui-list ui-list-rows">
          {data.statusLog.map((entry, i) => (
            <li key={i}>
              <span>
                {entry.from ? `${messages.statuses[entry.from]} ← ` : ''}
                {messages.statuses[entry.to]}
                {entry.adminUserId ? '' : ` (${adminMessages.orders.byCustomer})`}
              </span>
              <span className={styles.muted}>{formatJalaliDate(entry.atUtc)}</span>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
