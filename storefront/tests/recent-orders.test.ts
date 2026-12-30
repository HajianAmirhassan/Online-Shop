import { describe, expect, it } from 'vitest';
import { RECENT_ORDERS_MAX, parseRecentOrders, withRecentOrder } from '../src/lib/recent-orders';

const token = (c: string) => c.repeat(43);

describe('orders placed from this browser', () => {
  it('ignores anything that is not an order token', () => {
    expect(parseRecentOrders(`${token('a')},../admin,short,${token('a')}`)).toEqual([token('a')]);
    expect(parseRecentOrders(undefined)).toEqual([]);
  });

  it('keeps the newest first, once each, bounded', () => {
    expect(withRecentOrder(`${token('a')},${token('b')}`, token('b'))).toBe(`${token('b')},${token('a')}`);
    const full = ['a', 'b', 'c', 'd', 'e'].map(token).join(',');
    expect(parseRecentOrders(withRecentOrder(full, token('x')))).toHaveLength(RECENT_ORDERS_MAX);
    expect(withRecentOrder(full, token('x')).startsWith(token('x'))).toBe(true);
  });
});
