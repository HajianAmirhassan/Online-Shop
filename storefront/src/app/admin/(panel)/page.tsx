import Link from 'next/link';
import { adminGet, requireAdmin } from '@/lib/admin/api';
import { adminMessages } from '@/lib/admin/messages';
import { tehranIsoDate } from '@/lib/admin/tehran';
import type { Dashboard } from '@/lib/admin/types';
import { formatNumber } from '@/lib/format';
import { messages } from '@/lib/messages';
import styles from '../admin.module.css';
import { Icon } from '@/components/Icon';

const t = adminMessages.dashboard;

/** A tiny inline sparkline (no chart library): one polyline, no axes, just the shape of the last 30 days. */
function Sparkline({ values }: { values: number[] }) {
  const width = 200;
  const height = 40;
  const max = Math.max(...values, 1);
  const step = values.length > 1 ? width / (values.length - 1) : 0;
  const points = values.map((v, i) => `${i * step},${height - (v / max) * (height - 4) - 2}`).join(' ');
  return (
    <svg viewBox={`0 0 ${width} ${height}`} className={styles.sparkline} role="img" aria-label={t.sparklineLabel} preserveAspectRatio="none">
      <polyline points={points} fill="none" />
    </svg>
  );
}

export default async function DashboardPage() {
  const [data, session] = await Promise.all([adminGet<Dashboard>('/admin/dashboard'), requireAdmin()]);
  if (!data) throw new Error('The dashboard is unavailable.');
  const canCreateProduct = session.perms?.includes('Catalog.Create');
  const canTransferProducts = session.perms?.some((permission) => permission === 'Catalog.Import' || permission === 'Catalog.Export');
  const canCreateOrder = session.perms?.includes('Orders.Create');

  const cards: { label: string; value: string; href: string; currency?: boolean }[] = [];
  if (data.orders) {
    cards.push(
      { label: t.newOrders, value: formatNumber(data.orders.newOrders), href: '/admin/orders?status=new' },
      { label: t.transferWaiting, value: formatNumber(data.orders.transferReferenceWaiting), href: '/admin/orders?status=awaitingPayment&ref=1' },
      { label: t.toShip, value: formatNumber(data.orders.confirmedToShip), href: '/admin/orders?status=confirmed&fulfillment=shipping' },
      { label: t.today, value: formatNumber(data.orders.ordersToday), href: '/admin/orders?period=today' },
    );
    if (data.orders.confirmedForPickup !== undefined) {
      cards.push({ label: t.pickup, value: formatNumber(data.orders.confirmedForPickup), href: '/admin/orders?status=confirmed&fulfillment=pickup' });
    }
  }

  if (data.reports) {
    const today = data.reports.todayStartUtc && tehranIsoDate(new Date(data.reports.todayStartUtc));
    const monthStart = data.reports.monthStartUtc && tehranIsoDate(new Date(data.reports.monthStartUtc));
    const todayReport = today ? `/admin/reports?from=${today}&to=${today}` : '/admin/reports?preset=7';
    const monthReport = today && monthStart ? `/admin/reports?from=${monthStart}&to=${today}` : '/admin/reports?preset=30';
    cards.push(
      { label: t.todayRevenue, value: formatNumber(data.reports.todayRevenue), href: todayReport, currency: true },
      { label: t.todayProfit, value: formatNumber(data.reports.todayProfit), href: todayReport, currency: true },
      { label: t.monthRevenue, value: formatNumber(data.reports.monthRevenue), href: monthReport, currency: true },
      { label: t.monthProfit, value: formatNumber(data.reports.monthProfit), href: monthReport, currency: true },
    );
  }

  if (data.pendingReviews !== null) {
    cards.push({ label: t.pendingReviews, value: formatNumber(data.pendingReviews), href: '/admin/reviews?status=pending' });
  }
  if (data.newConsultations != null) {
    cards.push({ label: t.newConsultations, value: formatNumber(data.newConsultations), href: '/admin/consultations?status=new' });
  }

  if (data.lowStock) {
    cards.push({ label: t.lowStock(formatNumber(data.lowStock.threshold)), value: formatNumber(data.lowStock.count), href: '/admin/products/low-stock' });
  }

  if (data.draftProducts !== null) {
    cards.push({ label: t.draftProducts, value: formatNumber(data.draftProducts), href: '/admin/products?status=draft' });
  }

  return (
    <>
      <header className={styles.dashboardHeading}>
        <span className={styles.headingIcon}><Icon name="home" /></span>
        <h1 className="ui-heading-2">{adminMessages.nav.dashboard}</h1>
      </header>
      {cards.length > 0 && (
        <div className={styles.cards}>
          {cards.map((card) => (
            <Link key={card.label} href={card.href} className={styles.card}>
              <span className={styles.cardLabel}>{card.label}<Icon name="chevron-end" /></span>
              <span className={styles.cardNumber}>
                <bdi>{card.value}</bdi>
                {card.currency && <span className={styles.currencyUnit}> {messages.currencyUnit}</span>}
              </span>
            </Link>
          ))}
        </div>
      )}

      {data.reports && data.reports.sparkline30d.some((v) => v > 0) && (
        <section className={styles.panel}>
          <h2 className="ui-heading-4">{t.sparklineLabel}</h2>
          <Sparkline values={data.reports.sparkline30d} />
        </section>
      )}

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
