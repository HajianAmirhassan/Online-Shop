import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/server', () => ({ connection: vi.fn(async () => undefined) }));

const apiGet = vi.fn();
vi.mock('../src/lib/api', async (importOriginal) => ({
  ...await importOriginal<typeof import('../src/lib/api')>(),
  apiGet: (path: string, ...args: unknown[]) => path === '/catalog/seo/noindex'
    ? Promise.resolve({ product: [], category: [], contentPage: [], blogPost: [] })
    : apiGet(path, ...args),
}));

const { DEFAULT_TITLES, INFO_SLUGS, getInfoLinks, isInfoSlug } = await import('../src/lib/content');
const { contactJsonLd, pageMetadata } = await import('../src/lib/seo');
const { entriesFor, SITEMAP_NAMES } = await import('../src/lib/sitemaps');

/** Every URL of the four split sitemaps, in the shape these tests were written for. */
async function sitemap() {
  const all = await Promise.all(SITEMAP_NAMES.map((name) => entriesFor(name)));
  return all.flat().map((e) => ({ url: e.loc, lastModified: e.lastmod ? new Date(e.lastmod) : undefined }));
}

describe('info page slugs', () => {
  it('are exactly the five fixed pages', () => {
    expect([...INFO_SLUGS]).toEqual(['about', 'contact', 'terms', 'returns', 'privacy']);
    expect(isInfoSlug('about')).toBe(true);
    expect(isInfoSlug('cart')).toBe(false);
    expect(isInfoSlug('../about')).toBe(false);
    expect(isInfoSlug('')).toBe(false);
  });
});

describe('footer links', () => {
  beforeEach(() => {
    apiGet.mockReset(); // no return value: vitest would run a returned function as the teardown hook
  });

  it('use the titles from the API and link to /slug', async () => {
    apiGet.mockResolvedValue(INFO_SLUGS.map((slug) => ({ slug, title: `عنوان ${slug}`, updatedAtUtc: '2026-10-26T10:00:00' })));

    const links = await getInfoLinks();

    expect(links.map((l) => l.href)).toEqual(['/about', '/contact', '/terms', '/returns', '/privacy']);
    expect(links[0].label).toBe('عنوان about');
  });

  it('fall back to default titles when the API is down: the footer never breaks a page', async () => {
    apiGet.mockImplementation(() => {
      throw new Error('API down');
    });

    const links = await getInfoLinks();

    expect(links).toHaveLength(5);
    expect(links[1]).toEqual({ label: DEFAULT_TITLES.contact, href: '/contact' });
  });
});

describe('sitemap', () => {
  beforeEach(() => {
    apiGet.mockReset(); // no return value: vitest would run a returned function as the teardown hook
  });

  it('omits draft information pages from the sitemap', async () => {
    apiGet.mockImplementation(async (path: string) => {
      if (path === '/catalog/pages') return [
        { slug: 'about', path: '/about', title: 'About', updatedAtUtc: '2026-10-26T10:30:00', isDraft: false },
        { slug: 'returns', path: '/returns', title: 'Returns', updatedAtUtc: '2026-10-26T10:30:00', isDraft: true },
      ];
      return null;
    });
    const entries = await entriesFor('pages');
    expect(entries.some((entry) => entry.loc.endsWith('/about'))).toBe(true);
    expect(entries.some((entry) => entry.loc.endsWith('/returns'))).toBe(false);
  });

  it('lists the info pages with their last modification', async () => {
    apiGet.mockImplementation(async (path: string) => {
      if (path === '/catalog/sitemap') return { categories: [{ slug: 'lamps', path: '/category/lamps', updatedAtUtc: '2026-10-20T08:00:00' }], products: [] };
      if (path === '/catalog/pages') return INFO_SLUGS.map((slug) => ({ slug, path: `/${slug}`, title: slug, updatedAtUtc: '2026-10-26T10:30:00' }));
      if (path === '/catalog/blog/sitemap') return [];
      return null;
    });

    const entries = await sitemap();

    const pages = entries.filter((e) => /\/(about|contact|terms|returns|privacy)$/.test(e.url));
    expect(pages).toHaveLength(5);
    for (const page of pages) {
      expect(page.lastModified).toBeInstanceOf(Date);
      expect((page.lastModified as Date).toISOString()).toBe('2026-10-26T10:30:00.000Z'); // the API sends UTC without a zone suffix
    }
    expect(entries.some((e) => e.url.endsWith('/category/lamps'))).toBe(true);
  });

  it('ignores a page slug the storefront has no route for', async () => {
    apiGet.mockImplementation(async (path: string) => {
      if (path === '/catalog/pages') return [{ slug: 'evil', path: '/evil', title: 'x', updatedAtUtc: '2026-10-26T10:30:00' }];
      if (path === '/catalog/blog/sitemap') return [];
      return { categories: [], products: [] };
    });

    expect((await sitemap()).some((e) => e.url.endsWith('/evil'))).toBe(false);
  });

  it('lists the blog index and every published post with its last change', async () => {
    apiGet.mockImplementation(async (path: string) => {
      if (path === '/catalog/blog/sitemap') return [{ slug: 'led-guide', path: '/blog/led-guide', updatedAtUtc: '2026-10-26T11:00:00' }];
      if (path === '/catalog/blog?page=1') return { items: [{ slug: 'led-guide' }], total: 1 };
      if (path === '/catalog/pages') return [];
      return { categories: [], products: [] };
    });

    const entries = await sitemap();

    expect(entries.some((e) => e.url.endsWith('/blog'))).toBe(true);
    const post = entries.find((e) => e.url.endsWith('/blog/led-guide'));
    expect((post?.lastModified as Date).toISOString()).toBe('2026-10-26T11:00:00.000Z');
  });
});

describe('info page metadata', () => {
  it('is indexable and self-canonical', () => {
    const meta = pageMetadata({ title: 'درباره', description: 'متن', path: '/about' });

    expect(meta.robots).toBeUndefined(); // no noindex
    expect(String(meta.alternates?.canonical)).toMatch(/\/about$/);
  });
});

describe('contact structured data', () => {
  it('is a Store (LocalBusiness subtype) only when an address is set, without unstructured opening hours', () => {
    const withAddress = contactJsonLd({ phone: '02112345678', address: 'تهران، خیابان آزادی', instagram: 'myshop' });
    expect(withAddress['@type']).toBe('Store');
    expect(withAddress).toMatchObject({
      telephone: '02112345678',
      address: { '@type': 'PostalAddress', streetAddress: 'تهران، خیابان آزادی', addressCountry: 'IR' },
      sameAs: ['https://www.instagram.com/myshop/'],
    });
    expect(withAddress).not.toHaveProperty('openingHours');
  });

  it('is a plain Organization (with a contact point) without an address', () => {
    const data = contactJsonLd({ phone: '02112345678', address: '  ', instagram: '' });
    expect(data['@type']).toBe('Organization');
    expect(data).toMatchObject({ contactPoint: { '@type': 'ContactPoint', telephone: '02112345678' } });
    expect(data).not.toHaveProperty('address');
    expect(data).not.toHaveProperty('sameAs');
    expect(data).not.toHaveProperty('telephone');
  });

  it('leaves out everything that is empty instead of inventing it', () => {
    const data = contactJsonLd({ phone: '', address: '', instagram: '' });
    expect(Object.keys(data).sort()).toEqual(['@context', '@id', '@type', 'name', 'url']);
  });

  it('always lists the CURRENT path of every entity, never one built from a slug, and no redirect', async () => {
    apiGet.mockImplementation(async (path: string) => {
      if (path === '/catalog/sitemap') {
        return {
          categories: [{ slug: 'lamps', path: '/shop/lamps', updatedAtUtc: null }],
          products: [{ slug: 'crystal-9', path: '/lustre/crystal-9', updatedAtUtc: '2026-10-20T08:00:00', images: [] }],
        };
      }
      if (path === '/catalog/pages') return INFO_SLUGS.map((slug) => ({ slug, path: slug === 'about' ? '/about-us' : `/${slug}`, title: slug, updatedAtUtc: '2026-10-26T10:30:00' }));
      if (path === '/catalog/blog/sitemap') return [{ slug: 'led-guide', path: '/guides/led-guide', updatedAtUtc: '2026-10-26T11:00:00' }];
      return null;
    });

    const urls = (await sitemap()).map((e) => new URL(e.url).pathname);

    expect(urls).toContain('/shop/lamps');
    expect(urls).toContain('/lustre/crystal-9');
    expect(urls).toContain('/about-us');
    expect(urls).toContain('/guides/led-guide');
    for (const stale of ['/category/lamps', '/product/crystal-9', '/about', '/blog/led-guide']) expect(urls).not.toContain(stale);
    expect(new Set(urls).size).toBe(urls.length);
  });
});
