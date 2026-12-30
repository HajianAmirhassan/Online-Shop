import type { ReactNode } from 'react';
import { TimeChart, type ChartPoint } from '@/app/admin/_components/TimeChart';
import { adminMessages } from '@/lib/admin/messages';
import { axisTicks, type ReportBucket } from '@/lib/admin/report';
import type { ReportsDailyPoint } from '@/lib/admin/types';
import { formatCompact, formatDigits, formatJalaliDate, formatNumber, formatToman } from '@/lib/format';
import adminStyles from '../../admin.module.css';
import styles from './reports.module.css';

const t = adminMessages.reports;
/** yyyy-mm-dd to a Jalali date; noon keeps the day the same in every time zone. */
const jalali = (date: string) => formatJalaliDate(`${date.slice(0, 10)}T12:00:00Z`);
const ticksOf = (values: number[]) => axisTicks(values).map((value) => ({ value, text: formatCompact(value) }));

export function ChartCard({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <section className={adminStyles.panel}>
      <div>
        <h3 className="ui-heading-5">{title}</h3>
        {hint && <p className={adminStyles.hint}>{hint}</p>}
      </div>
      {children}
    </section>
  );
}

/** The numbers behind a chart. */
function NumbersTable({ head, rows }: { head: string[]; rows: string[][] }) {
  return (
    <details>
      <summary>{t.chartTable}</summary>
      <div className={styles.tableWrap} tabIndex={0} role="region" aria-label={adminMessages.scrollableTable}>
        <table className={adminStyles.table}>
          <thead><tr>{head.map((name) => <th key={name}>{name}</th>)}</tr></thead>
          <tbody>{rows.map((row) => <tr key={row[0]}>{row.map((cell, i) => <td key={head[i]} className={adminStyles.num}>{cell}</td>)}</tr>)}</tbody>
        </table>
      </div>
    </details>
  );
}

/** Label and tooltip title of a bucket: one day, or the week it covers. The axis leaves the year out. */
function named(bucket: ReportBucket) {
  const from = jalali(bucket.from);
  return { label: from.slice(from.indexOf('/') + 1), title: bucket.from === bucket.to ? from : t.span(from, jalali(bucket.to)) };
}

const weekly = (buckets: ReportBucket[]) => (buckets.some((b) => b.from !== b.to) ? t.weeklyHint : undefined);

export function SalesChart({ buckets, daily }: { buckets: ReportBucket[]; daily: ReportsDailyPoint[] }) {
  const points = buckets.map((b) => ({ ...named(b), values: [b.revenue, b.profit], texts: [formatToman(b.revenue), formatToman(b.profit)] }));
  return (
    <ChartCard title={t.dailyChartTitle} hint={weekly(buckets)}>
      <TimeChart kind="line" title={t.dailyChartTitle} keysLabel={t.chartKeys(t.dailyChartTitle)} series={[t.revenue, t.profit]} points={points} ticks={ticksOf(points.flatMap((p) => p.values))} />
      <NumbersTable
        head={[t.day, t.revenue, t.profit, t.orderCount]}
        rows={daily.map((d) => [jalali(d.date), formatToman(d.revenue), formatToman(d.profit), formatDigits(d.orderCount)])}
      />
    </ChartCard>
  );
}

function CountChart({ title, hint, points }: { title: string; hint?: string; points: Omit<ChartPoint, 'texts'>[] }) {
  return (
    <ChartCard title={title} hint={hint}>
      <TimeChart
        kind="column"
        title={title}
        keysLabel={t.chartKeys(title)}
        series={[t.orderCount]}
        points={points.map((p) => ({ ...p, texts: [formatNumber(p.values[0])] }))}
        ticks={ticksOf(points.map((p) => p.values[0]))}
      />
      <NumbersTable head={[title, t.orderCount]} rows={points.map((p) => [p.title, formatNumber(p.values[0])])} />
    </ChartCard>
  );
}

export function OrderCountChart({ buckets }: { buckets: ReportBucket[] }) {
  return <CountChart title={t.orderCountChartTitle} hint={weekly(buckets)} points={buckets.map((b) => ({ ...named(b), values: [b.orderCount] }))} />;
}

export function WeekdayChart({ counts }: { counts: number[] }) {
  // 2026-01-03 is a Saturday, the first day of the week.
  const name = (day: number, weekday: 'long' | 'narrow') => new Intl.DateTimeFormat('fa-IR', { weekday, timeZone: 'UTC' }).format(Date.UTC(2026, 0, 3 + day));
  return <CountChart title={t.byWeekday} points={counts.map((count, day) => ({ label: name(day, 'narrow'), title: name(day, 'long'), values: [count] }))} />;
}

export function HourChart({ counts }: { counts: number[] }) {
  return <CountChart title={t.byHour} points={counts.map((count, hour) => ({ label: formatDigits(hour), title: t.hour(formatDigits(hour), formatDigits(hour + 1)), values: [count] }))} />;
}
