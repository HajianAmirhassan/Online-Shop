import type { ProductCardModel } from '@/components/ProductCard';
import type { ProductDetailDto, ProductQuery } from './catalog';
import { messages } from './messages';
import type { HomeBlock } from './site-config';

type ProductRowData = Extract<HomeBlock, { type: 'productRow' }>['data'];

/** The catalog query behind a product row, or null for `handpicked` (those are read one by one). */
export function rowQuery(data: ProductRowData): ProductQuery | null {
  const pageSize = data.requireImage ? 60 : data.limit;
  switch (data.source) {
    case 'newest':
      return { inStock: true, pageSize };
    case 'bestSelling':
      return { inStock: true, sort: 'best-selling', pageSize };
    case 'discounted':
      return { inStock: true, discounted: true, sort: 'discount', pageSize };
    case 'category':
      return data.categorySlug ? { category: data.categorySlug, pageSize } : null;
    case 'handpicked':
      return null;
  }
}

/** The admin's choice; otherwise best sellers, discounts and dated campaigns slide sideways and every other row stays a grid. */
export const isSliderRow = (data: ProductRowData) => data.layout ? data.layout === 'slider' : data.source === 'bestSelling' || data.source === 'discounted' || isCampaignRow(data);

/** A row with an end date is a campaign: it gets its own panel and a countdown. */
export const isCampaignRow = (data: ProductRowData) => Boolean(data.endsAt);

/** A row without a title still gets a heading (headings are never empty). */
export function rowTitle(data: ProductRowData): string {
  if (data.title) return data.title;
  switch (data.source) {
    case 'newest':
      return messages.newestProducts;
    case 'bestSelling':
      return messages.bestSellingProducts;
    case 'discounted':
      return messages.discountedProducts;
    case 'handpicked':
      return messages.featuredProducts;
    default:
      return messages.productsHeading;
  }
}

/** A product card from a full product record (hand-picked rows): the lowest sell price among the available variants. */
export function cardFromDetail(product: ProductDetailDto): ProductCardModel | null {
  if (product.status !== 'published' || product.variants.length === 0) return null;
  const available = product.variants.filter((v) => v.inStock);
  const pool = available.length > 0 ? available : product.variants;
  const best = pool.reduce((a, b) => (b.price < a.price ? b : a));
  const image = product.images[0];
  return {
    slug: product.slug,
    name: product.name,
    path: product.path,
    brand: product.brand?.name ?? null,
    price: best.price,
    compareAtPrice: best.compareAtPrice,
    inStock: available.length > 0,
    imageUrl: image?.url ?? null,
    imageAlt: image?.alt.trim() || product.name,
    singleVariantId: product.variants.length === 1 ? product.variants[0].id : null,
    secondImageUrl: product.images[1]?.url ?? null,
  };
}
