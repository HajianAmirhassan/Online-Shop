import { cache } from 'react';
import { apiGet } from './api';
import { messages } from './messages';

/** The fixed info pages (see the API's ContentSlugs). */
export const INFO_SLUGS = ['about', 'contact', 'terms', 'returns', 'privacy'] as const;
export type InfoSlug = (typeof INFO_SLUGS)[number];

export function isInfoSlug(value: string): value is InfoSlug {
  return (INFO_SLUGS as readonly string[]).includes(value);
}

/** Link text used when the API can't be reached (the footer must never break a page). */
export const DEFAULT_TITLES = messages.infoTitles as Record<InfoSlug, string>;

export interface ContentPageDto {
  slug: string;
  path: string;
  title: string;
  body: string;
  updatedAtUtc: string;
  isDraft?: boolean;
}

export interface ContentPageSummary {
  slug: string;
  path: string;
  title: string;
  updatedAtUtc: string;
  isDraft?: boolean;
}

/** Seconds the pages stay in Next's data cache; an admin edit shows up within this time. */
const REVALIDATE_SECONDS = 60;

/** One page; null for a slug the API doesn't know. API failures propagate (error page). */
export const getContentPage = cache(async (slug: InfoSlug): Promise<ContentPageDto | null> =>
  apiGet<ContentPageDto>(`/catalog/pages/${slug}`, REVALIDATE_SECONDS),
);

/** Slug, title and last change of every page, for the sitemap. */
export const getContentPages = cache(async (): Promise<ContentPageSummary[]> =>
  (await apiGet<ContentPageSummary[]>('/catalog/pages', REVALIDATE_SECONDS)) ?? [],
);

/** Footer links: titles from the API, or the default titles when it is unavailable. */
export async function getInfoLinks(): Promise<{ label: string; href: string }[]> {
  let pages: Record<string, ContentPageSummary> = {};
  try {
    pages = Object.fromEntries((await getContentPages()).map((p) => [p.slug, p]));
  } catch {
    // keep the defaults
  }
  return INFO_SLUGS.map((slug) => ({ label: pages[slug]?.title ?? DEFAULT_TITLES[slug], href: pages[slug]?.path ?? `/${slug}` }));
}
