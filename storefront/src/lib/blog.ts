import { cache } from 'react';
import { apiGet } from './api';

/** Mirrors the API's blog slug rule (lower-case English letters and digits, hyphen-separated); anything else is a 404. */
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function isBlogSlug(value: string): boolean {
  return value.length <= 100 && SLUG.test(value);
}

export interface BlogPostSummary {
  slug: string;
  path: string;
  title: string;
  excerpt: string;
  publishedAtUtc: string;
  coverUrl?: string | null;
  isCollection?: boolean;
}

export interface BlogList {
  items: BlogPostSummary[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface BlogPost {
  slug: string;
  path: string;
  title: string;
  excerpt: string;
  body: string;
  publishedAtUtc: string;
  updatedAtUtc: string;
  coverUrl?: string | null;
  isCollection?: boolean;
  productSlugs?: string[];
  categories?: { slug: string; name: string; path: string }[];
}

export interface BlogSitemapEntry {
  slug: string;
  path: string;
  updatedAtUtc: string;
  coverUrl?: string | null;
}

/** Seconds a post or list stays in Next's data cache; an admin edit shows up within this time. */
const REVALIDATE_SECONDS = 60;

/** One page of the list (newest first). API failures propagate (error page). */
export const getBlogList = cache(async (page: number, collectionsOnly = false): Promise<BlogList> =>
  (await apiGet<BlogList>(`/catalog/blog?page=${page}${collectionsOnly ? '&collectionsOnly=true' : ''}`, REVALIDATE_SECONDS)) ?? { items: [], page, pageSize: 12, total: 0, totalPages: 0 },
);

/** A published post; null for an unknown or unpublished slug. */
export const getBlogPost = cache(async (slug: string): Promise<BlogPost | null> =>
  apiGet<BlogPost>(`/catalog/blog/${encodeURIComponent(slug)}`, REVALIDATE_SECONDS),
);

/** Slug and last change of every published post, for the sitemap. */
export async function getBlogSitemap(): Promise<BlogSitemapEntry[]> {
  return (await apiGet<BlogSitemapEntry[]>('/catalog/blog/sitemap', REVALIDATE_SECONDS)) ?? [];
}
