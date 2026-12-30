import Link from 'next/link';
import { Form, SubmitButton } from '@/components/form';
import { Icon } from '@/components/Icon';
import { JalaliDateInput } from '@/components/JalaliDateInput';
import { BarList, SplitBar } from '@/app/admin/_components/Bars';
import { adminGet } from '@/lib/admin/api';
import { adminMessages } from '@/lib/admin/messages';
import { change, PRESETS, profitComparable, reportBuckets, reportRange } from '@/lib/admin/report';
import { tehranIsoDate } from '@/lib/admin/tehran';
import type { Reports, ReportsBreakdown, ReportsGroup } from '@/lib/admin/types';
import { formatDigits, formatJalaliDate, formatNumber, formatPercent, formatToman } from '@/lib/format';
import { messages } from '@/lib/messages';
import type { SearchParams } from '@/lib/paging';
import { ChartCard, HourChart, OrderCountChart, SalesChart, WeekdayChart } from './ReportsCharts';
import adminStyles from '../../admin.module.css';
import styles from './reports.module.css';
import { t as translate } from '@/lib/i18n/texts';

interface ShopActivity {
  productViews: number;
  addToCart: number;
  checkoutStarts: number;
  ordersPlaced: number;
  emptySearches: { term: string; count: number }[];
}

const t = adminMessages.reports;
const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) ?? '';
const NoData = ({ text = t.noOrders }: { text?: string }) => <p className={styles.muted}>{text}</p>;

export default async function ReportsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const sp = await searchParams;
  const { fromUtc, toUtc, preset, invalid } = reportRange(first(sp.from), first(sp.to), first(sp.preset));
  const previousFromUtc = new Date(2 * fromUtc.getTime() - toUtc.getTime());

  const range = (from: Date, to: Date) => new URLSearchParams({ from: from.toISOString(), to: to.toISOString() });
  const query = range(fromUtc, toUtc);
  const [report, before, breakdown, activity] = await Promise.all([
    adminGet<Reports>(`/admin/reports?${query}`),
    adminGet<Reports>(`/admin/reports?${range(previousFromUtc, fromUtc)}`),
    adminGet<ReportsBreakdown>(`/admin/reports/breakdown?${query}`),
    adminGet<ShopActivity>(`/admin/reports/activity?${query}`),
  ]);
  if (!report || !before || !breakdown || !activity) throw new Error('Reports are unavailable.');
  const { summary } = report;
  const previous = before.summary;
  const buckets = reportBuckets(report.daily, fromUtc, toUtc);
  const hasOrders = summary.orderCount > 0;
  const compareProfit = profitComparable(summary, previous);
  const { customers } = breakdown;
  const lastDay = (exclusiveEnd: Date) => new Date(exclusiveEnd.getTime() - 1);
  const jalali = (utc: Date) => formatJalaliDate(`${tehranIsoDate(utc)}T12:00:00Z`);

  return (
    <>
      <h1 className="ui-heading-2">{t.title}</h1>

      <nav className={styles.filters} aria-label={t.title}>
        {PRESETS.map((days) => (
          <Link key={days} href={`/admin/reports?preset=${days}`} className={styles.presetLink} aria-current={preset === days ? 'true' : undefined}>
            {days === 7 ? t.last7 : days === 30 ? t.last30 : t.last90}
          </Link>
        ))}
        <Form method="get" className={styles.customForm} inline>
          <label>
            {t.from}
            <JalaliDateInput name="from" className="ui-control" defaultValue={tehranIsoDate(fromUtc)} required />
          </label>
          <label>
            {t.to}
            <JalaliDateInput name="to" className="ui-control" defaultValue={tehranIsoDate(lastDay(toUtc))} required />
          </label>
          <SubmitButton variant="secondary">{t.apply}</SubmitButton>
        </Form>
      </nav>

      {invalid && <p className={styles.warning} role="alert">{t.invalidRange}</p>}
      {summary.ordersWithoutCost > 0 && (
        <p className={styles.warning}>{t.withoutCostWarning(formatDigits(summary.ordersWithoutCost), formatDigits(summary.itemsWithoutCost))}</p>
      )}

      <section className={adminStyles.section}>
        <div className={adminStyles.cards}>
          <Kpi label={t.revenue} value={formatToman(summary.revenue)} delta={change(summary.revenue, previous.revenue)} />
          <Kpi label={t.grossProfit} value={formatToman(summary.grossProfit)} delta={compareProfit ? change(summary.grossProfit, previous.grossProfit) : null} />
          <Kpi label={t.orderCount} value={formatNumber(summary.orderCount)} delta={change(summary.orderCount, previous.orderCount)} />
          <Kpi label={t.averageOrderValue} value={formatToman(summary.averageOrderValue)} delta={change(summary.averageOrderValue, previous.averageOrderValue)} />
          <Kpi
            label={t.margin}
            value={formatPercent(summary.marginPercent / 100)}
            delta={compareProfit ? summary.marginPercent - previous.marginPercent : null}
            deltaText={(points) => t.points(formatNumber(points))}
          />
          <Kpi label={t.customers} value={formatNumber(customers.total)} />
          <Kpi label={t.costOfGoods} value={formatToman(summary.costOfGoods)} />
          <Kpi label={t.shippingCollected} value={formatToman(summary.shippingCollected)} />
        </div>
        <p className={adminStyles.hint}>{t.comparedTo(jalali(previousFromUtc), jalali(lastDay(fromUtc)))}</p>
      </section>

      <section className={adminStyles.section}>
        <h2 className="ui-heading-4">{t.sectionSales}</h2>
        {hasOrders ? <SalesChart buckets={buckets} daily={report.daily} /> : <ChartCard title={t.dailyChartTitle}><NoData /></ChartCard>}
        <div className={styles.pair}>
          {hasOrders ? <OrderCountChart buckets={buckets} /> : <ChartCard title={t.orderCountChartTitle}><NoData /></ChartCard>}
          <ChartCard title={t.ordersByStatus}>
            {breakdown.statuses.length > 0
              ? <BarList items={breakdown.statuses.map((s) => ({ name: messages.statuses[s.name] ?? s.name, value: s.count, text: formatNumber(s.count) }))} />
              : <NoData text={t.noData} />}
          </ChartCard>
        </div>
      </section>

      <section className={adminStyles.section}>
        <h2 className="ui-heading-4">{t.sectionWhere}</h2>
        <div className={styles.pair}>
          <ChartCard title={t.topByRevenue}><ProductBars products={report.topByRevenue} metric="revenue" /></ChartCard>
          <ChartCard title={t.topByProfit}><ProductBars products={report.topByProfit} metric="profit" /></ChartCard>
          <ChartCard title={t.byCategory}><GroupBars groups={breakdown.categories} note={t.units} /></ChartCard>
          <ChartCard title={t.byProvince}><GroupBars groups={breakdown.provinces} note={t.orders} /></ChartCard>
        </div>
      </section>

      {hasOrders && (
        <section className={adminStyles.section}>
          <h2 className="ui-heading-4">{t.sectionWhen}</h2>
          <div className={styles.pair}>
            <WeekdayChart counts={breakdown.weekdays} />
            <HourChart counts={breakdown.hours} />
          </div>
        </section>
      )}

      <section className={adminStyles.section}>
        <h2 className="ui-heading-4">{t.sectionHow}</h2>
        <div className={styles.pair}>
          <ChartCard title={translate('admin.reports.shop-activity')}><Funnel activity={activity} /></ChartCard>
          <ChartCard title={t.orderMix}>
            {hasOrders ? (
              <>
                <SplitBar title={t.mixPayment} parts={parts(breakdown.paymentMethods, { cardToCard: messages.methods.cardToCard, cashOnDelivery: messages.methods.cashOnDelivery })} />
                <SplitBar title={t.mixFulfillment} parts={parts(breakdown.fulfillments, { shipping: messages.fulfillments.shipping, pickup: messages.fulfillments.pickup })} />
                <SplitBar title={t.mixSource} parts={parts(breakdown.sources, { shop: adminMessages.orders.sources.shop, admin: adminMessages.orders.sources.admin })} />
                <SplitBar
                  title={t.mixCustomers}
                  parts={parts(
                    [{ name: 'new', count: customers.total - customers.returning }, { name: 'returning', count: customers.returning }],
                    { new: t.newCustomers, returning: t.returningCustomers },
                  )}
                />
              </>
            ) : <NoData />}
          </ChartCard>
          <ChartCard title={t.discountCodes}>
            {breakdown.discountCodes.length > 0 ? (
              <DataTable
                head={[t.code, t.orderCount, t.discountGiven, t.revenue]}
                rows={breakdown.discountCodes.map((d) => ({ key: d.code, cells: [<bdi key="code">{d.code}</bdi>, formatNumber(d.orderCount), formatToman(d.discount), formatToman(d.revenue)] }))}
              />
            ) : <NoData text={t.noDiscountCodes} />}
          </ChartCard>
          <ChartCard title={translate('admin.reports.empty-searches')}>
            {activity.emptySearches.length > 0
              ? <BarList items={activity.emptySearches.slice(0, 10).map((s) => ({ name: s.term, value: s.count, text: formatNumber(s.count) }))} />
              : <NoData text={translate('admin.reports.no-empty-searches')} />}
          </ChartCard>
        </div>
      </section>

      <section className={adminStyles.section}>
        <h2 className="ui-heading-4">{t.sectionStock}</h2>
        <ChartCard title={t.unsold} hint={t.unsoldHint}>
          {breakdown.unsoldProducts.length > 0 ? (
            <DataTable
              head={[t.product, t.stock, t.stockValue]}
              rows={breakdown.unsoldProducts.map((p) => ({
                key: p.productId,
                cells: [<Link key="name" href={`/admin/products/${p.productId}`}>{p.productName}</Link>, formatNumber(p.stock), formatToman(p.value)],
              }))}
            />
          ) : <NoData text={t.noUnsold} />}
        </ChartCard>
      </section>
    </>
  );
}

/** A headline number with its change against the previous period, told by an icon and words as well as by color. */
function Kpi({ label, value, delta, deltaText = formatPercent }: { label: string; value: string; delta?: number | null; deltaText?: (size: number) => string }) {
  // What rounds to zero is no change: "0% more" would be nonsense.
  const text = delta == null ? '' : deltaText(Math.abs(delta));
  const same = text === deltaText(0);
  return (
    <div className={adminStyles.card}>
      <span className={adminStyles.cardLabel}>{label}</span>
      <strong className={adminStyles.cardNumber}>{value}</strong>
      {delta != null && (same ? <span className={styles.delta}>{t.deltaSame}</span> : (
        <span className={styles.delta} data-trend={delta > 0 ? 'up' : 'down'}>
          <Icon name={delta > 0 ? 'chevron-up' : 'chevron-down'} />
          {delta > 0 ? t.deltaUp(text) : t.deltaDown(text)}
        </span>
      ))}
    </div>
  );
}

function ProductBars({ products, metric }: { products: Reports['topByRevenue']; metric: 'revenue' | 'profit' }) {
  if (products.length === 0) return <NoData />;
  return <BarList items={products.map((p) => ({ key: p.productId, name: p.productName, href: `/admin/products/${p.productId}`, value: p[metric], text: formatToman(p[metric]) }))} />;
}

/** The eight largest groups; the rest are added up in one row, so the list still covers everything. */
function GroupBars({ groups, note }: { groups: ReportsGroup[]; note: (count: string) => string }) {
  if (groups.length === 0) return <NoData />;
  const rest = groups.slice(8);
  const shown = rest.length < 2 ? groups : [
    ...groups.slice(0, 8),
    { name: t.others, count: rest.reduce((sum, g) => sum + g.count, 0), revenue: rest.reduce((sum, g) => sum + g.revenue, 0) },
  ];
  return <BarList items={shown.map((g, i) => ({ key: i, name: g.name, value: g.revenue, text: formatToman(g.revenue), note: note(formatNumber(g.count)) }))} />;
}

/** Each step of a purchase, with the share of the step before it (left out when a step was counted for longer than the one before). */
function Funnel({ activity }: { activity: ShopActivity }) {
  const steps = [
    ['admin.reports.product-views', activity.productViews],
    ['admin.reports.cart-adds', activity.addToCart],
    ['admin.reports.checkout-starts', activity.checkoutStarts],
    ['admin.reports.orders-placed', activity.ordersPlaced],
  ] as const;
  return (
    <BarList
      items={steps.map(([label, count], i) => {
        const before = i > 0 ? steps[i - 1][1] : 0;
        return { name: translate(label), value: count, text: formatNumber(count), note: before >= count && before > 0 ? t.share(formatPercent(count / before)) : undefined };
      })}
    />
  );
}

/** The two parts of a split, in a fixed order so each keeps its color. */
function parts(groups: { name: string; count: number }[], names: Record<string, string>) {
  const total = groups.reduce((sum, g) => sum + g.count, 0);
  return Object.entries(names).map(([key, name]) => {
    const value = groups.find((g) => g.name === key)?.count ?? 0;
    return { name, value, text: `${formatNumber(value)} (${formatPercent(value / total)})` };
  });
}

function DataTable({ head, rows }: { head: string[]; rows: { key: string | number; cells: React.ReactNode[] }[] }) {
  return (
    <div className={styles.tableWrap} tabIndex={0} role="region" aria-label={adminMessages.scrollableTable}>
      <table className={adminStyles.table}>
        <thead><tr>{head.map((name) => <th key={name}>{name}</th>)}</tr></thead>
        <tbody>
          {rows.map((row) => <tr key={row.key}>{row.cells.map((cell, i) => <td key={head[i]} className={i === 0 ? undefined : adminStyles.num}>{cell}</td>)}</tr>)}
        </tbody>
      </table>
    </div>
  );
}
