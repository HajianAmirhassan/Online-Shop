import type { ReportsDailyPoint } from './types';
import { lastNDaysRangeUtc, tehranDayRangeUtc, tehranIsoDate } from './tehran';

const DAY_MS = 24 * 3600_000;
export const PRESETS = [7, 30, 90] as const;

export interface ReportRange {
  fromUtc: Date;
  toUtc: Date;
  /** The chosen preset, or 0 for a custom range. */
  preset: number;
  /** The address asked for a range that cannot be shown; the last 7 days are used instead. */
  invalid: boolean;
}

/** The period in the address (from/to, or a preset). The API takes at most 366 days. */
export function reportRange(from: string, to: string, preset: string, now = new Date()): ReportRange {
  let invalid = false;
  if (from && to) {
    const fromUtc = tehranDayRangeUtc(from).fromUtc;
    const { toUtc } = tehranDayRangeUtc(to);
    const days = (toUtc.getTime() - fromUtc.getTime()) / DAY_MS;
    if (days > 0 && days <= 366) return { fromUtc, toUtc, preset: 0, invalid };
    invalid = true;
  }
  const days = PRESETS.find((p) => p === Number(preset)) ?? PRESETS[0];
  return { ...lastNDaysRangeUtc(invalid ? PRESETS[0] : days, now), preset: invalid ? PRESETS[0] : days, invalid };
}

export interface ReportBucket {
  /** First and last Tehran day of the bucket, yyyy-mm-dd. */
  from: string;
  to: string;
  revenue: number;
  profit: number;
  orderCount: number;
}

/**
 * The whole period with nothing left out: the API only sends days that have orders, and a line drawn over the missing days would
 * claim sales that never happened. Past 45 days each bucket is a week, counted back from the last day.
 */
export function reportBuckets(daily: ReportsDailyPoint[], fromUtc: Date, toUtc: Date): ReportBucket[] {
  const byDate = new Map(daily.map((d) => [d.date.slice(0, 10), d]));
  const days = Math.round((toUtc.getTime() - fromUtc.getTime()) / DAY_MS);
  const size = days > 45 ? 7 : 1;
  const buckets: ReportBucket[] = [];
  for (let end = days; end > 0; end -= size) {
    const bucket: ReportBucket = { from: '', to: '', revenue: 0, profit: 0, orderCount: 0 };
    for (let i = Math.max(end - size, 0); i < end; i++) {
      const date = tehranIsoDate(new Date(fromUtc.getTime() + i * DAY_MS));
      const day = byDate.get(date);
      bucket.from ||= date;
      bucket.to = date;
      bucket.revenue += day?.revenue ?? 0;
      bucket.profit += day?.profit ?? 0;
      bucket.orderCount += day?.orderCount ?? 0;
    }
    buckets.unshift(bucket);
  }
  return buckets;
}

/** Round axis values that cover every value and zero, e.g. 0, 200, 400, 600. */
export function axisTicks(values: number[]): number[] {
  const low = Math.min(0, ...values);
  const high = Math.max(0, ...values, low === 0 ? 1 : 0);
  const rough = (high - low) / 4;
  const power = 10 ** Math.floor(Math.log10(rough));
  // Counts and Toman are whole numbers, so a step below 1 makes no sense.
  const step = Math.max(1, [1, 2, 5, 10].map((m) => m * power).find((s) => s >= rough) ?? rough);
  const ticks: number[] = [];
  for (let i = Math.floor(low / step); i <= Math.ceil(high / step); i++) ticks.push(i * step);
  return ticks;
}

/** Profit and margin only cover items with a cost price: a period that has none says 0, which is not a drop or a rise. */
export function profitComparable(current: { costOfGoods: number }, previous: { costOfGoods: number }): boolean {
  return current.costOfGoods > 0 && previous.costOfGoods > 0;
}

/** Relative change, or null when there is nothing meaningful to compare with. */
export function change(current: number, previous: number): number | null {
  return previous > 0 ? (current - previous) / previous : null;
}
