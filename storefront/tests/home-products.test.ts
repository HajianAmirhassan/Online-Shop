import { describe, expect, it } from 'vitest';
import type { ProductDetailDto } from '../src/lib/catalog';
import { productListPath } from '../src/lib/catalog';
import { countdownParts } from '../src/lib/countdown';
import { cardFromDetail, isCampaignRow, isSliderRow, rowQuery, rowTitle } from '../src/lib/home-products';

const row = (source: 'newest' | 'bestSelling' | 'discounted' | 'category' | 'handpicked', extra = {}) => ({ title: '', source, limit: 8, categorySlug: null, productSlugs: [], viewAllHref: null, ...extra });

describe('rowQuery', () => {
  it('maps every source to a catalog query', () => {
    expect(rowQuery(row('newest'))).toEqual({ inStock: true, pageSize: 8 });
    expect(rowQuery(row('discounted'))).toEqual({ inStock: true, discounted: true, sort: 'discount', pageSize: 8 });
    expect(rowQuery(row('bestSelling'))).toEqual({ inStock: true, sort: 'best-selling', pageSize: 8 });
    expect(rowQuery(row('category', { categorySlug: 'lamps', limit: 4 }))).toEqual({ category: 'lamps', pageSize: 4 });
    expect(rowQuery(row('category'))).toBeNull();
    expect(rowQuery(row('handpicked', { productSlugs: ['a'] }))).toBeNull();
  });

  it('sends the discounted filter to the API', () => {
    expect(productListPath(rowQuery(row('discounted'))!)).toContain('discounted=true&sort=discount');
    expect(productListPath(rowQuery(row('bestSelling'))!)).toContain('sort=best-selling');
    expect(productListPath({ pageSize: 8 })).not.toContain('discounted');
  });

  it('slides best sellers, discounts and campaigns; other rows stay a grid', () => {
    expect([row('bestSelling'), row('discounted'), row('newest'), row('category')].map(isSliderRow)).toEqual([true, true, false, false]);
    expect([row('bestSelling', { layout: 'grid' }), row('newest', { layout: 'slider' })].map(isSliderRow)).toEqual([false, true]);
    const campaign = row('handpicked', { productSlugs: ['a'], endsAt: '2027-01-05T11:00:00+03:30' });
    expect([isCampaignRow(campaign), isSliderRow(campaign), isCampaignRow(row('discounted'))]).toEqual([true, true, false]);
  });

  it('splits the time left and stops at zero', () => {
    expect(countdownParts(((2 * 24 + 3) * 3600 + 4 * 60 + 5) * 1000 + 999)).toEqual([2, 3, 4, 5]);
    expect(countdownParts(-1)).toEqual([0, 0, 0, 0]);
  });

  it('never leaves a row without a heading', () => {
    expect(rowTitle(row('newest'))).toBe('جدیدترین محصولات');
    expect(rowTitle(row('discounted'))).toBe('محصولات تخفیف‌دار');
    expect(rowTitle(row('newest', { title: 'ویژه' }))).toBe('ویژه');
  });
});

const detail = (over: Partial<ProductDetailDto> = {}): ProductDetailDto => ({
  slug: 'p', name: 'محصول', path: '/product/p', description: null, status: 'published', brand: { slug: 'b', name: 'برند' }, breadcrumb: [], images: [{ url: '/media/x.jpg', alt: 'x' }],
  axes: [], variants: [
    { id: 1, sku: 'a', price: 200, compareAtPrice: 250, inStock: true, attributes: {} },
    { id: 2, sku: 'b', price: 100, compareAtPrice: null, inStock: false, attributes: {} },
    { id: 3, sku: 'c', price: 150, compareAtPrice: null, inStock: true, attributes: {} },
  ], specs: [], updatedAtUtc: '', viewCount: 0, ...over,
});

describe('cardFromDetail', () => {
  it('uses the lowest price among available variants', () => {
    expect(cardFromDetail(detail())).toMatchObject({ slug: 'p', price: 150, compareAtPrice: null, inStock: true, imageUrl: '/media/x.jpg', brand: 'برند' });
  });
  it('falls back to all variants when nothing is in stock', () => {
    const card = cardFromDetail(detail({ variants: [{ id: 2, sku: 'b', price: 100, compareAtPrice: null, inStock: false, attributes: {} }] }));
    expect(card).toMatchObject({ price: 100, inStock: false });
  });
  it('skips archived and variant-less products', () => {
    expect(cardFromDetail(detail({ status: 'archived' }))).toBeNull();
    expect(cardFromDetail(detail({ variants: [] }))).toBeNull();
  });
  it('sets singleVariantId only when the product has exactly one variant', () => {
    expect(cardFromDetail(detail())?.singleVariantId).toBeNull();
    const one = detail({ variants: [{ id: 7, sku: 'a', price: 100, compareAtPrice: null, inStock: true, attributes: {} }] });
    expect(cardFromDetail(one)?.singleVariantId).toBe(7);
  });
  it('carries the second photo through for the hover swap, null when there is only one', () => {
    expect(cardFromDetail(detail())?.secondImageUrl).toBeNull();
    const two = detail({ images: [{ url: '/a.jpg', alt: 'a' }, { url: '/b.jpg', alt: 'b' }] });
    expect(cardFromDetail(two)?.secondImageUrl).toBe('/b.jpg');
  });
});
