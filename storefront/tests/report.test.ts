import { describe, expect, it } from 'vitest';
import { axisTicks, change, profitComparable, reportBuckets, reportRange } from '../src/lib/admin/report';

const now = new Date('2026-06-10T10:00:00Z');

describe('reportRange', () => {
  it('uses a preset, 7 days by default', () => {
    expect(reportRange('', '', '30', now)).toMatchObject({ preset: 30, invalid: false });
    expect(reportRange('', '', 'x', now).preset).toBe(7);
  });

  it('takes a custom range with both days included', () => {
    const range = reportRange('2026-06-01', '2026-06-01', '', now);
    expect(range).toMatchObject({ preset: 0, invalid: false });
    expect(range.toUtc.getTime() - range.fromUtc.getTime()).toBe(24 * 3600_000);
  });

  it.each([['2026-06-02', '2026-06-01'], ['2024-01-01', '2026-01-01'], ['abc', '2026-06-01']])('falls back to 7 days for %s to %s', (from, to) => {
    expect(reportRange(from, to, '', now)).toMatchObject({ preset: 7, invalid: true });
  });
});

describe('reportBuckets', () => {
  const day = (date: string, revenue: number) => ({ date: `${date}T00:00:00`, revenue, profit: 1, orderCount: 1 });

  it('fills days without orders with zero', () => {
    const { fromUtc, toUtc } = reportRange('2026-06-01', '2026-06-04', '', now);
    const buckets = reportBuckets([day('2026-06-01', 10), day('2026-06-04', 30)], fromUtc, toUtc);
    expect(buckets.map((b) => b.revenue)).toEqual([10, 0, 0, 30]);
    expect(buckets[1]).toMatchObject({ from: '2026-06-02', to: '2026-06-02' });
  });

  it('groups long periods by week and loses nothing', () => {
    const { fromUtc, toUtc } = reportRange('', '', '90', now);
    const buckets = reportBuckets([day('2026-06-10', 5), day('2026-06-04', 7), day('2026-06-03', 2), day('2026-03-13', 1)], fromUtc, toUtc);
    expect(buckets).toHaveLength(13);
    expect(buckets.at(-1)).toMatchObject({ from: '2026-06-04', to: '2026-06-10', revenue: 12 });
    expect(buckets.reduce((sum, b) => sum + b.revenue, 0)).toBe(15);
  });
});

describe('axisTicks', () => {
  it('covers the values with round steps', () => {
    expect(axisTicks([0, 730])).toEqual([0, 200, 400, 600, 800]);
    expect(axisTicks([3])).toEqual([0, 1, 2, 3]);
    expect(axisTicks([])).toEqual([0, 1]);
  });

  it('goes below zero for a loss', () => {
    const ticks = axisTicks([-30, 100]);
    expect(ticks).toContain(0);
    expect(ticks[0]).toBeLessThanOrEqual(-30);
    expect(ticks.at(-1)).toBeGreaterThanOrEqual(100);
  });
});

it('compares with the previous period only when it had something', () => {
  expect(change(150, 100)).toBe(0.5);
  expect(change(5, 0)).toBeNull();
});

it('compares profit only between periods that both know some costs', () => {
  expect(profitComparable({ costOfGoods: 5 }, { costOfGoods: 9 })).toBe(true);
  expect(profitComparable({ costOfGoods: 0 }, { costOfGoods: 9 })).toBe(false);
  expect(profitComparable({ costOfGoods: 5 }, { costOfGoods: 0 })).toBe(false);
});
