import { apiGet, ApiUnavailableError, revalidate } from './api';
import { getBlogList, getBlogSitemap } from './blog';
import { getSitemap, parseUtc } from './catalog';
import { getContentPages, isInfoSlug } from './content';
import { getNoIndex } from './entity-seo';
import { absoluteUrl } from './seo';

/**
 * The sitemap index (`/sitemap.xml`) and the four root-level sitemaps behind it, each with `<lastmod>` from the entity's
 * last change. Only public, indexable URLs: published products, populated active
 * categories, info pages and published posts that did not ask for noindex (docs/17).
 */
export const SITEMAP_NAMES = ['products', 'categories', 'pages', 'blog'] as const;
export type SitemapName = (typeof SITEMAP_NAMES)[number];

export interface SitemapEntry {
  loc: string;
  lastmod: string | null;
  images?: readonly { url: string }[];
}

export const escapeXml = (value: string) =>
  value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');

const lastmodOf = (utc: string | null | undefined): string | null => {
  const date = parseUtc(utc ?? null);
  return date ? date.toISOString() : null;
};

function sitemapSources() {
  const exclusions = getNoIndex();
  let catalog: ReturnType<typeof getSitemap> | undefined;
  return { exclusions, catalog: () => (catalog ??= getSitemap()) };
}

export async function entriesFor(name: SitemapName, sources = sitemapSources()): Promise<SitemapEntry[]> {
  const noindex = await sources.exclusions;
  const entry = (path: string, updatedAtUtc: string | null): SitemapEntry => ({ loc: absoluteUrl(path), lastmod: lastmodOf(updatedAtUtc) });
  switch (name) {
    case 'products': {
      const { products } = await sources.catalog();
      return products
        .filter((p) => !noindex.product.has(p.slug))
        .map((p) => ({ ...entry(p.path, p.updatedAtUtc), images: p.images.map((i) => ({ url: absoluteUrl(i.url) })) }));
    }
    case 'categories': {
      const { categories } = await sources.catalog();
      return categories.filter((c) => !noindex.category.has(c.slug)).map((c) => entry(c.path, c.updatedAtUtc));
    }
    case 'pages': {
      const [pages, dates, blog] = await Promise.all([
        getContentPages(),
        apiGet<{ homeUpdatedAtUtc: string | null; blogUpdatedAtUtc: string | null }>('/catalog/seo/sitemap-pages', revalidate.sitemap),
        getBlogList(1),
      ]);
      return [
        entry('/', dates?.homeUpdatedAtUtc ?? null),
        ...(blog.total > 0 ? [entry('/blog', dates?.blogUpdatedAtUtc ?? null)] : []),
        ...pages.filter((p) => isInfoSlug(p.slug) && !p.isDraft && !noindex.contentPage.has(p.slug)).map((p) => entry(p.path, p.updatedAtUtc)),
      ];
    }
    case 'blog': {
      const posts = await getBlogSitemap();
      return posts.filter((p) => !noindex.blogPost.has(p.slug)).map((p) => ({
        ...entry(p.path, p.updatedAtUtc),
        ...(p.coverUrl ? { images: [{ url: absoluteUrl(p.coverUrl) }] } : {}),
      }));
    }
  }
}

export function urlsetXml(entries: readonly SitemapEntry[]): string {
  const urls = entries
    .map((e) => {
      const images = (e.images ?? []).map((i) => `<image:image><image:loc>${escapeXml(i.url)}</image:loc></image:image>`).join('');
      return `<url><loc>${escapeXml(e.loc)}</loc>${e.lastmod ? `<lastmod>${e.lastmod}</lastmod>` : ''}${images}</url>`;
    })
    .join('');
  return `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">${urls}</urlset>`;
}

export function indexXml(parts: readonly { name: SitemapName; entries: readonly SitemapEntry[] }[]): string {
  const items = parts
    .filter((part) => part.entries.length > 0)
    .map((part) => `<sitemap><loc>${escapeXml(absoluteUrl(`/sitemap-${part.name}.xml`))}</loc></sitemap>`)
    .join('');
  return `<?xml version="1.0" encoding="UTF-8"?><sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${items}</sitemapindex>`;
}

const XML_HEADERS = {
  'content-type': 'application/xml; charset=utf-8',
  'cache-control': `public, max-age=${revalidate.sitemap}, s-maxage=${revalidate.sitemap}`,
};

export async function sitemapResponse(name?: SitemapName): Promise<Response> {
  try {
    const sources = sitemapSources();
    const xml = name
      ? urlsetXml(await entriesFor(name, sources))
      : indexXml(await Promise.all(SITEMAP_NAMES.map(async (part) => ({ name: part, entries: await entriesFor(part, sources) }))));
    return new Response(xml, { headers: XML_HEADERS });
  } catch (error) {
    if (!(error instanceof ApiUnavailableError)) throw error;
    return new Response('Sitemap temporarily unavailable', {
      status: 503,
      headers: { 'cache-control': 'no-store', 'retry-after': String(revalidate.sitemap) },
    });
  }
}
