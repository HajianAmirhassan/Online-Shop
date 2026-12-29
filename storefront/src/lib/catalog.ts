import { cache } from 'react';
import type { ProductCardModel } from '@/components/ProductCard';
import { apiGet, revalidate } from './api';
import { optionKeys, type ListingState } from './listing';

/**
 * Catalog reads for the pages: API DTOs (`/api/v1/catalog/*`, see docs/06-catalog-design.md) mapped to the shapes
 * the components use. Every function is request-time and cached per `revalidate` in ./api.
 */

// ---- API DTOs ----

/** Every DTO carries `path`, the entity's CURRENT public URL path: links are never built from slugs. */
export interface CategoryLinkDto {
  slug: string;
  name: string;
  path: string;
}

export interface CategoryTreeDto extends CategoryLinkDto {
  children: CategoryLinkDto[];
}

interface CategoryDetailDto extends CategoryLinkDto {
  description: string | null;
  parent: CategoryLinkDto | null;
  children: CategoryLinkDto[];
  cover?: ImageDto | null;
}

interface ImageDto {
  url: string;
  alt: string;
}

export interface ProductCardDto {
  slug: string;
  name: string;
  path: string;
  brand: string | null;
  price: number;
  compareAtPrice: number | null;
  inStock: boolean;
  image: ImageDto | null;
  singleVariantId?: number | null;
  secondImage?: ImageDto | null;
}

export interface FacetOptionDto {
  slug: string;
  value: string;
  count: number;
}

export interface FacetsDto {
  brands: FacetOptionDto[];
  attributes: { code: string; name: string; unit: string | null; options: FacetOptionDto[] }[];
  price: { min: number; max: number } | null;
}

interface ProductListDto {
  items: ProductCardDto[];
  page: number;
  pageSize: number;
  total: number;
  facets?: FacetsDto;
  /** Nothing contained the typed words: these are the nearest spellings (typo tolerance). */
  fuzzyMatched?: boolean;
}

export interface VariantDto {
  id: number;
  sku: string;
  price: number;
  compareAtPrice: number | null;
  inStock: boolean;
  /** attribute code → option slug (axes) or text. */
  attributes: Record<string, string>;
}

export interface VariantAxisDto {
  code: string;
  name: string;
  unit: string | null;
  options: { slug: string; value: string }[];
}

export interface ProductDetailDto {
  slug: string;
  name: string;
  path: string;
  description: string | null;
  status: 'published' | 'archived';
  brand: { slug: string; name: string } | null;
  breadcrumb: CategoryLinkDto[];
  images: ImageDto[];
  axes: VariantAxisDto[];
  variants: VariantDto[];
  specs: { code: string; name: string; value: string; unit: string | null }[];
  updatedAtUtc: string;
  viewCount: number;
}

interface SitemapDto {
  categories: { slug: string; path: string; updatedAtUtc: string | null }[];
  products: { slug: string; path: string; updatedAtUtc: string | null; images: { url: string; title: string }[] }[];
}

// ---- page models ----

export interface Category {
  slug: string;
  name: string;
  path: string;
  description: string;
  parent: CategoryLinkDto | null;
  children: CategoryLinkDto[];
  cover?: ImageDto | null;
}

export interface ProductPage {
  items: ProductCardModel[];
  total: number;
  page: number;
  pageCount: number;
  /** Counts per option; a facet ignores its own selection (OR within, AND across). */
  facets: FacetsDto;
  /** The typo-tolerant fallback produced this list (the search page says so). */
  fuzzyMatched: boolean;
}

export const PAGE_SIZE = 24;

export function toProductCard(dto: ProductCardDto): ProductCardModel {
  return {
    slug: dto.slug,
    name: dto.name,
    path: dto.path,
    brand: dto.brand,
    price: dto.price,
    compareAtPrice: dto.compareAtPrice,
    inStock: dto.inStock,
    imageUrl: dto.image?.url ?? null,
    imageAlt: dto.image?.alt.trim() || dto.name,
    singleVariantId: dto.singleVariantId ?? null,
    secondImageUrl: dto.secondImage?.url ?? null,
  };
}

export function toProductPage(dto: ProductListDto): ProductPage {
  return {
    items: dto.items.map(toProductCard),
    total: dto.total,
    page: dto.page,
    pageCount: Math.max(1, Math.ceil(dto.total / dto.pageSize)),
    facets: dto.facets ?? { brands: [], attributes: [], price: null },
    fuzzyMatched: dto.fuzzyMatched === true,
  };
}

/** Same-category cross-links for a product page; never link the current product back to itself. */
export function relatedProducts(items: readonly ProductCardModel[], currentSlug: string, limit = 4): ProductCardModel[] {
  return items.filter((product) => product.slug !== currentSlug).slice(0, limit);
}

// ---- reads (React cache() dedupes repeated calls within one render, e.g. layout + page) ----

/** slug → current path for every category in the tree (roots and children); links from a stored slug use this. */
export function categoryPaths(tree: readonly CategoryTreeDto[]): Map<string, string> {
  const paths = new Map<string, string>();
  for (const root of tree) {
    paths.set(root.slug, root.path);
    for (const child of root.children) paths.set(child.slug, child.path);
  }
  return paths;
}

export const getCategoryTree = cache(async (): Promise<CategoryTreeDto[]> =>
  (await apiGet<CategoryTreeDto[]>('/catalog/categories', revalidate.categories)) ?? []);

export const getCategory = cache(async (slug: string): Promise<Category | null> => {
  const dto = await apiGet<CategoryDetailDto>(`/catalog/categories/${encodeURIComponent(slug)}`, revalidate.categories);
  return dto && { slug: dto.slug, name: dto.name, path: dto.path, description: dto.description ?? '', parent: dto.parent, children: dto.children, cover: dto.cover };
});

export interface ProductQuery {
  category?: string;
  q?: string;
  page?: number;
  pageSize?: number;
  inStock?: boolean;
  /** Only products with a discounted variant (API `discounted=true`). */
  discounted?: boolean;
  /** Order of a home-page row; a listing page uses `listing.sort`. */
  sort?: 'best-selling' | 'discount';
  /** Category-page filters and sort (see ./listing). */
  listing?: ListingState;
}

/** The API's q limit; longer input is cut rather than turned into an error page. */
export const Q_MAX_LENGTH = 100;

export function productListPath({ category, q, page = 1, pageSize = PAGE_SIZE, inStock, discounted, sort, listing }: ProductQuery): string {
  const params = new URLSearchParams();
  if (category) params.set('category', category);
  const query = q?.trim().slice(0, Q_MAX_LENGTH);
  if (query) params.set('q', query);
  for (const key of optionKeys(listing?.options ?? {})) {
    const values = listing?.options[key] ?? [];
    if (values.length > 0) params.set(key, values.join(','));
  }
  if (listing?.minPrice != null) params.set('minPrice', String(listing.minPrice));
  if (listing?.maxPrice != null) params.set('maxPrice', String(listing.maxPrice));
  if (inStock || listing?.inStock) params.set('inStock', 'true');
  if (discounted) params.set('discounted', 'true');
  const order = listing?.sort ?? sort;
  if (order) params.set('sort', order);
  const pageNumber = listing?.page ?? page;
  if (pageNumber > 1) params.set('page', String(pageNumber));
  params.set('pageSize', String(pageSize));
  return `/catalog/products?${params}`;
}

const getProductPage = cache(async (path: string): Promise<ProductPage | null> => {
  const dto = await apiGet<ProductListDto>(path, revalidate.products);
  return dto && toProductPage(dto);
});

/** Null when the API says the category doesn't exist. Same query = one API call per render (metadata + page). */
export function getProducts(query: ProductQuery): Promise<ProductPage | null> {
  return getProductPage(productListPath(query));
}

export const getProduct = cache(async (slug: string): Promise<ProductDetailDto | null> =>
  apiGet<ProductDetailDto>(`/catalog/products/${encodeURIComponent(slug)}`, revalidate.products));

/**
 * The API's timestamps are UTC but may come without a zone designator (SQL Server datetime2); `new Date()` would
 * read those as local time, so treat a missing designator as UTC.
 */
export function parseUtc(value: string | null): Date | null {
  if (!value) return null;
  const date = new Date(/(Z|[+-]\d{2}:?\d{2})$/i.test(value) ? value : `${value}Z`);
  return Number.isNaN(date.getTime()) ? null : date;
}

export async function getSitemap(): Promise<SitemapDto> {
  return (await apiGet<SitemapDto>('/catalog/sitemap', revalidate.sitemap)) ?? { categories: [], products: [] };
}
