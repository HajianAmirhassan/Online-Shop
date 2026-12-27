import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/server', () => ({ connection: vi.fn(async () => undefined) }));
const apiGet = vi.fn();
vi.mock('../src/lib/api', async (importOriginal) => ({ ...await importOriginal<typeof import('../src/lib/api')>(), apiGet }));

const { SITEMAP_NAMES, entriesFor, escapeXml, indexXml, sitemapResponse, urlsetXml } = await import('../src/lib/sitemaps');

function api(overrides: Record<string, unknown> = {}) {
  apiGet.mockImplementation(async (path: string) => {
    if (path in overrides) return overrides[path];
    if (path === '/catalog/sitemap') {
      return {
        categories: [{ slug: 'lamps', path: '/category/lamps', updatedAtUtc: '2026-10-20T08:00:00' }, { slug: 'old', path: '/category/old', updatedAtUtc: null }],
        products: [
          { slug: 'led', path: '/product/led', updatedAtUtc: '2026-10-22T09:30:00', images: [{ url: '/media/products/1/led.webp', title: 'لامپ LED' }] },
          { slug: 'hidden', path: '/product/hidden', updatedAtUtc: '2026-10-23T09:30:00', images: [] },
        ],
      };
    }
    if (path === '/catalog/pages') return [{ slug: 'about', path: '/about', title: 'x', updatedAtUtc: '2026-10-26T10:30:00' }, { slug: 'privacy', path: '/privacy', title: 'x', updatedAtUtc: '2026-10-25T10:30:00' }];
    if (path === '/catalog/blog/sitemap') return [{ slug: 'guide', path: '/blog/guide', updatedAtUtc: '2026-10-27T11:00:00' }];
    if (path === '/catalog/blog?page=1') return { items: [{ slug: 'guide' }], total: 1 };
    if (path === '/catalog/seo/sitemap-pages') return { homeUpdatedAtUtc: '2026-10-24T11:00:00', blogUpdatedAtUtc: '2026-10-29T11:00:00' };
    if (path === '/catalog/seo/noindex') return { product: [], category: [], contentPage: [], blogPost: [] };
    return null;
  });
}

describe('split sitemaps', () => {
  beforeEach(() => apiGet.mockReset());

  it('are four, one per kind of page', () => {
    expect([...SITEMAP_NAMES]).toEqual(['products', 'categories', 'pages', 'blog']);
  });

  it('carry absolute URLs and an ISO lastmod from the last change (the API sends UTC without a zone)', async () => {
    api();
    const products = await entriesFor('products');
    expect(products).toEqual([
      { loc: 'http://localhost:3000/product/led', lastmod: '2026-10-22T09:30:00.000Z', images: [{ url: 'http://localhost:3000/media/products/1/led.webp' }] },
      { loc: 'http://localhost:3000/product/hidden', lastmod: '2026-10-23T09:30:00.000Z', images: [] },
    ]);
    expect((await entriesFor('categories')).find((e) => e.loc.endsWith('/old'))?.lastmod).toBeNull(); // no date is better than a made-up one
    expect(await entriesFor('pages')).toEqual([
      { loc: 'http://localhost:3000/', lastmod: '2026-10-24T11:00:00.000Z' },
      { loc: 'http://localhost:3000/blog', lastmod: '2026-10-29T11:00:00.000Z' },
      { loc: 'http://localhost:3000/about', lastmod: '2026-10-26T10:30:00.000Z' },
      { loc: 'http://localhost:3000/privacy', lastmod: '2026-10-25T10:30:00.000Z' },
    ]);
    expect((await entriesFor('blog'))[0].lastmod).toBe('2026-10-27T11:00:00.000Z');
  });

  it('leave out what asked for noindex, of every kind', async () => {
    api({ '/catalog/seo/noindex': { product: ['hidden'], category: ['old'], contentPage: ['privacy'], blogPost: ['guide'] } });
    expect((await entriesFor('products')).map((e) => e.loc)).toEqual(['http://localhost:3000/product/led']);
    expect((await entriesFor('categories')).map((e) => e.loc)).toEqual(['http://localhost:3000/category/lamps']);
    expect((await entriesFor('pages')).some((e) => e.loc.endsWith('/privacy'))).toBe(false);
    expect(await entriesFor('blog')).toEqual([]);
  });

  it('returns a retryable status when search exclusions cannot be read', async () => {
    api({ '/catalog/seo/noindex': null });
    for (const name of [undefined, 'products'] as const) {
      const response = await sitemapResponse(name);
      expect(response.status).toBe(503);
      expect(response.headers.get('cache-control')).toBe('no-store');
      expect(await response.text()).not.toContain('/product/hidden');
    }
  });

  it('omits the blog landing page when it has no published posts', async () => {
    api({ '/catalog/blog?page=1': { items: [], total: 0 } });
    expect((await entriesFor('pages')).map((entry) => entry.loc)).not.toContain('http://localhost:3000/blog');
  });

  it('shares the catalog and exclusions fetches when building the index', async () => {
    api();
    expect((await sitemapResponse()).status).toBe(200);
    expect(apiGet.mock.calls.filter(([path]) => path === '/catalog/sitemap')).toHaveLength(1);
    expect(apiGet.mock.calls.filter(([path]) => path === '/catalog/seo/noindex')).toHaveLength(1);
  });

  it('write valid, escaped XML', async () => {
    const xml = urlsetXml([{ loc: 'http://x/a?b=1&c="2"<3>', lastmod: '2026-10-22T09:30:00.000Z' }, { loc: 'http://x/b', lastmod: null }]);
    expect(xml).toContain('<loc>http://x/a?b=1&amp;c=&quot;2&quot;&lt;3&gt;</loc><lastmod>2026-10-22T09:30:00.000Z</lastmod>');
    expect(xml).toContain('<url><loc>http://x/b</loc></url>');
    expect(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">')).toBe(true);
    expect(escapeXml(`<a href="x">&'</a>`)).toBe('&lt;a href=&quot;x&quot;&gt;&amp;&apos;&lt;/a&gt;');
  });

  it('a product URL carries its images with supported image sitemap tags', async () => {
    api();
    const products = await entriesFor('products');
    const withImage = urlsetXml(products);
    expect(withImage).toContain('<image:image><image:loc>http://localhost:3000/media/products/1/led.webp</image:loc></image:image>');
    expect(withImage).not.toContain('<image:title>');
    const hiddenUrlBlock = withImage.slice(withImage.indexOf('/product/hidden'));
    expect(hiddenUrlBlock).not.toContain('<image:image>');
  });

  it('includes a published article cover in the image sitemap', async () => {
    api({ '/catalog/blog/sitemap': [{ slug: 'guide', path: '/blog/guide', updatedAtUtc: '2026-10-27T11:00:00', coverUrl: '/media/site/guide.webp' }] });
    expect(urlsetXml(await entriesFor('blog'))).toContain('<image:loc>http://localhost:3000/media/site/guide.webp</image:loc>');
  });

  it('the index lists only non-empty sitemaps and does not treat page dates as file dates', async () => {
    api();
    const parts = await Promise.all(SITEMAP_NAMES.map(async (name) => ({ name, entries: await entriesFor(name) })));
    parts[3] = { name: 'blog', entries: [] };
    const xml = indexXml(parts);
    expect(xml).toContain('<sitemap><loc>http://localhost:3000/sitemap-products.xml</loc></sitemap>');
    expect(xml).not.toContain('<lastmod>');
    expect(xml).toContain('/sitemap-categories.xml');
    expect(xml).toContain('/sitemap-pages.xml');
    expect(xml).not.toContain('/sitemap-blog.xml');
    expect(xml).toContain('<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">');
  });
});
