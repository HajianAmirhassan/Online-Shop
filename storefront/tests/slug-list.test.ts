import { describe, expect, it } from 'vitest';
import { RECENT_MAX, withRecent } from '../src/lib/recently-viewed';
import { safeReturn, toggleSlug } from '../src/lib/slug-list';
import { WISHLIST_MAX, parseWishlist } from '../src/lib/wishlist';

describe('slug lists in cookies', () => {
  it('the wishlist ignores forged entries and stops at its limit', () => {
    expect(parseWishlist('a,<script>,../b,a,c-1')).toEqual(['a', 'c-1']);
    const full = Array.from({ length: WISHLIST_MAX }, (_, i) => `p${i}`);
    expect(parseWishlist([...full, 'extra'].join(','))).toEqual(full);
    expect(toggleSlug(full, 'extra', WISHLIST_MAX).changed).toBe('full');
    expect(toggleSlug(full, 'p0', WISHLIST_MAX).changed).toBe('removed');
  });

  it('recently viewed: newest first, once each, bounded', () => {
    expect(withRecent(['a', 'b'], 'b')).toEqual(['b', 'a']);
    expect(withRecent(Array.from({ length: RECENT_MAX }, (_, i) => `p${i}`), 'x')).toHaveLength(RECENT_MAX);
  });

  it('only returns to a path on this site', () => {
    expect(safeReturn('/product/a?w=1', '/x')).toBe('/product/a?w=1');
    for (const bad of ['//evil.test', 'https://evil.test', '/\\evil.test', null]) expect(safeReturn(bad, '/x')).toBe('/x');
  });
});
