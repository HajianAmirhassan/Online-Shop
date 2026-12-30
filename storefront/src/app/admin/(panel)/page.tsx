import Link from 'next/link';
import { adminGet, requireAdmin } from '@/lib/admin/api';
import { adminMessages } from '@/lib/admin/messages';
import { tehranIsoDate } from '@/lib/admin/tehran';
import { axisTicks } from '@/lib/admin/report';
import type { AdminOrderListItem, Dashboard, PagedList } from '@/lib/admin/types';
import { formatCompact, formatDigits, formatJalaliDate, formatNumber, formatToman } from '@/lib/format';
import { messages } from '@/lib/messages';
import styles from '../admin.module.css';
import { Icon } from '@/components/Icon';
import { OrderStatusBadge } from '../_components/OrderStatusBadge';
import { TimeChart } from '../_components/TimeChart';
import type { IconName } from '@/lib/icons';

const t = adminMessages.dashboard;

interface DashboardCard {
  label: string;
  value: number;
  href: string;
  icon: IconName;
  currency?: boolean;
}

/** `highlight`: a card with something waiting in it stands out from the ones that are at zero. */
function CardSection({ title, cards, highlight = false, note }: { title: string; cards: DashboardCard[]; highlight?: boolean; note?: string }) {
  if (cards.length === 0) return null;
  return (
    <section className={styles.section}>
      <h2 className="ui-heading-4">{title}</h2>
      <div className={styles.cards}>
        {cards.map((card) => (
          <Link key={card.label} href={card.href} className={`${styles.card} ${highlight && card.value > 0 ? styles.waiting : ''}`}>
            <span className={styles.cardIcon}><Icon name={card.icon} /></span>
            <span className={styles.cardLabel}>{card.label}</span>
            <span className={styles.cardNumber}>
              <bdi>{formatNumber(card.value)}</bdi>
              {card.currency && <span className={styles.currencyUnit}> {messages.currencyUnit}</span>}
            </span>
          </Link>
        ))}
      </div>
      {note && <p className={styles.warningNote}>{note}</p>}
    </section>
  );
}

/** Weekday, day, month and year in the order they are read; the built-in full format puts the year first. */
function todayInWords() {
  const now = new Date();
  const part = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('fa-IR-u-ca-persian', { timeZone: 'Asia/Tehran', ...options }).format(now);
  return [part({ weekday: 'long' }), part({ day: 'numeric' }), part({ month: 'long' }), part({ year: 'numeric' })].join(' ');
}

/** Revenue of the last 30 days, today last. */
function TrendChart({ values }: { values: number[] }) {
  const day = (i: number) => formatJalaliDate(`${tehranIsoDate(new Date(Date.now() - (values.length - 1 - i) * 24 * 3600_000))}T12:00:00Z`);
  return (
    <TimeChart
      kind="line"
      title={t.sparklineLabel}
      keysLabel={adminMessages.reports.chartKeys(t.sparklineLabel)}
      series={[adminMessages.reports.revenue]}
      points={values.map((value, i) => ({ label: day(i).slice(day(i).indexOf('/') + 1), title: day(i), values: [value], texts: [formatToman(value)] }))}
      ticks={axisTicks(values).map((value) => ({ value, text: formatCompact(value) }))}
    />
  );
}

export default async function DashboardPage() {
  const session = await requireAdmin();
  const [data, recent] = await Promise.all([
    adminGet<Dashboard>('/admin/dashboard'),
    session.perms?.includes('Orders.View') ? adminGet<PagedList<AdminOrderListItem>>('/admin/orders') : null,
  ]);
  if (!data) throw new Error('The dashboard is unavailable.');
  const canCreateProduct = session.perms?.includes('Catalog.Create');
  const canTransferProducts = session.perms?.some((permission) => permission === 'Catalog.Import' || permission === 'Catalog.Export');
  const canCreateOrder = session.perms?.includes('Orders.Create');

  const toDo: DashboardCard[] = [];
  const sales: DashboardCard[] = [];
  const catalog: DashboardCard[] = [];
  if (data.orders) {
    toDo.push(
      { label: t.newOrders, value: data.orders.newOrders, href: '/admin/orders?status=new', icon: 'cart' },
      { label: t.transferWaiting, value: data.orders.transferReferenceWaiting, href: '/admin/orders?status=awaitingPayment&ref=1', icon: 'check' },
      { label: t.toShip, value: data.orders.confirmedToShip, href: '/admin/orders?status=confirmed&fulfillment=shipping', icon: 'truck' },
    );
    if (data.orders.confirmedForPickup !== undefined) {
      toDo.push({ label: t.pickup, value: data.orders.confirmedForPickup, href: '/admin/orders?status=confirmed&fulfillment=pickup', icon: 'map-pin' });
    }
    sales.push({ label: t.today, value: data.orders.ordersToday, href: '/admin/orders?period=today', icon: 'cart' });
  }

  if (data.reports) {
    const today = data.reports.todayStartUtc && tehranIsoDate(new Date(data.reports.todayStartUtc));
    const monthStart = data.reports.monthStartUtc && tehranIsoDate(new Date(data.reports.monthStartUtc));
    const todayReport = today ? `/admin/reports?from=${today}&to=${today}` : '/admin/reports?preset=7';
    const monthReport = today && monthStart ? `/admin/reports?from=${monthStart}&to=${today}` : '/admin/reports?preset=30';
    sales.push(
      { label: t.todayRevenue, value: data.reports.todayRevenue, href: todayReport, icon: 'chart', currency: true },
      { label: t.todayProfit, value: data.reports.todayProfit, href: todayReport, icon: 'percent', currency: true },
      { label: t.monthRevenue, value: data.reports.monthRevenue, href: monthReport, icon: 'chart', currency: true },
      { label: t.monthProfit, value: data.reports.monthProfit, href: monthReport, icon: 'percent', currency: true },
    );
  }

  if (data.pendingReviews !== null) {
    toDo.push({ label: t.pendingReviews, value: data.pendingReviews, href: '/admin/reviews?status=pending', icon: 'star' });
  }
  if (data.newConsultations != null) {
    toDo.push({ label: t.newConsultations, value: data.newConsultations, href: '/admin/consultations?status=new', icon: 'chat' });
  }

  if (data.lowStock) {
    catalog.push({ label: t.lowStock(formatNumber(data.lowStock.threshold)), value: data.lowStock.count, href: '/admin/products/low-stock', icon: 'alert' });
  }

  if (data.draftProducts !== null) {
    catalog.push({ label: t.draftProducts, value: data.draftProducts, href: '/admin/products?status=draft', icon: 'edit' });
  }

  // Today is part of the month, so one note covers both profit cards.
  const withoutCost = data.reports?.monthOrdersWithoutCost
    ? t.withoutCost(formatNumber(data.reports.monthOrdersWithoutCost), formatNumber(data.reports.monthItemsWithoutCost))
    : undefined;

  return (
    <>
      <header className={styles.dashboardHeading}>
        <h1 className="ui-heading-2">{adminMessages.nav.dashboard}</h1>
        <p className={styles.hint}>{todayInWords()}</p>
      </header>
      <CardSection title={t.toDo} cards={toDo} highlight />
      <CardSection title={t.sales} cards={sales} note={withoutCost} />

      {data.reports && data.reports.sparkline30d.some((v) => v > 0) && (
        <section className={styles.panel}>
          <div className={styles.panelHeading}>
            <h2 className="ui-heading-4">{t.sparklineLabel}</h2>
            <Link href="/admin/reports?preset=30">{t.fullReport}</Link>
          </div>
          <TrendChart values={data.reports.sparkline30d} />
        </section>
      )}

      {recent && recent.items.length > 0 && (
        <section className={styles.panel}>
          <div className={styles.panelHeading}>
            <h2 className="ui-heading-4">{t.recentOrders}</h2>
            <Link href="/admin/orders">{t.viewOrders}</Link>
          </div>
          <ul className={styles.recentOrders}>
            {recent.items.slice(0, 5).map((o) => (
              <li key={o.id}>
                <Link href={`/admin/orders/${o.id}`} className={styles.num}>{formatDigits(o.number)}</Link>
                <span className={styles.recentName}>{o.fullName}</span>
                <OrderStatusBadge status={o.status} />
                <span className={styles.num}>{formatToman(o.total)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <CardSection title={t.catalog} cards={catalog} />

      {(data.orders || canCreateOrder || canCreateProduct || canTransferProducts) && (
        <nav className={styles.panel} aria-labelledby="quick-actions">
          <h2 id="quick-actions" className="ui-heading-4">{t.quickActions}</h2>
          <div className={styles.quickActions}>
            {canCreateProduct && <Link href="/admin/products/new"><Icon name="plus" />{t.newProduct}</Link>}
            {canCreateOrder && <Link href="/admin/orders/new"><Icon name="cart" />{adminMessages.orders.newOrder.title}</Link>}
            {data.orders && <Link href="/admin/orders"><Icon name="package" />{t.viewOrders}</Link>}
            {canTransferProducts && <Link href="/admin/products/transfer"><Icon name="refresh" />{t.transferProducts}</Link>}
          </div>
        </nav>
      )}
    </>
  );
}
