// Read-only production SEO check. Add --all to inspect every URL advertised by the site.
import assert from 'node:assert/strict';

const args = process.argv.slice(2);
const fullAudit = args.includes('--all');
const hosts = args.filter((arg) => arg !== '--all');
assert(hosts.length <= 1 && !hosts.some((arg) => arg.startsWith('--')), 'Usage: node scripts/seo/check.mjs https://shop.example.ir [--all]');
const origin = new URL(hosts[0] ?? process.env.NEXT_PUBLIC_SITE_URL ?? '');
assert(origin.protocol === 'https:' && origin.pathname === '/' && !origin.search && !origin.hash, 'Pass the public HTTPS origin.');
const base = origin.origin;
const headers = { 'user-agent': 'Googlebot' };
const failures = [];
let passed = 0;

async function check(url, validate, expectedStatus = 200) {
  try {
    const response = await fetch(url, { headers, redirect: 'manual', signal: AbortSignal.timeout(15000) });
    assert.equal(response.status, expectedStatus, `Expected HTTP ${expectedStatus}`);
    if (expectedStatus === 200) assert(!/noindex/i.test(response.headers.get('x-robots-tag') ?? ''), 'X-Robots-Tag noindex');
    await validate(await response.text());
    passed++;
    console.log(`OK ${url}`);
  } catch (error) {
    failures.push(`${url}: ${error.message}`);
  }
}

const locations = (xml) => [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1].replace(/&amp;/g, '&'));
const isChildSitemap = (value) => {
  const url = new URL(value);
  return url.origin === base && /^\/sitemap-(products|categories|pages|blog)\.xml$/.test(url.pathname);
};
const attribute = (tag, name) => new RegExp(`\\b${name}=["']([^"']*)["']`, 'i').exec(tag)?.[1];
function checkPage(html, url) {
  const tags = html.match(/<(?:meta|link)\b[^>]*>/gi) ?? [];
  const canonicals = tags.filter((tag) => attribute(tag, 'rel') === 'canonical');
  assert.equal(canonicals.length, 1, 'Expected one canonical link');
  assert.equal(attribute(canonicals[0], 'href'), url, 'Canonical URL mismatch');
  const robots = tags.filter((tag) => ['robots', 'googlebot'].includes(attribute(tag, 'name')?.toLowerCase()));
  assert(!robots.some((tag) => /noindex/i.test(attribute(tag, 'content') ?? '')), 'Meta robots noindex');
  assert(html.match(/<title[^>]*>([^<]+)<\/title>/i)?.[1]?.trim(), 'Missing page title');
  const descriptions = tags.filter((tag) => attribute(tag, 'name')?.toLowerCase() === 'description');
  assert.equal(descriptions.length, 1, 'Expected one meta description');
  assert(attribute(descriptions[0], 'content')?.trim(), 'Empty meta description');
}

await check(`${base}/robots.txt`, (body) => {
  assert(!/^\s*Disallow:\s*\/\s*$/im.test(body), 'Global crawl block');
  assert(body.includes(`Sitemap: ${base}/sitemap.xml`), 'Sitemap is not advertised');
});
await check(`${base}/`, (body) => checkPage(body, `${base}/`));
await check(`${base}/gone`, () => {}, 410);
await check(`${base}/.seo-check-missing`, () => {}, 404);
let sitemaps = [];
await check(`${base}/sitemap.xml`, (xml) => {
  assert(xml.includes('<sitemapindex'), 'Expected sitemap index');
  sitemaps = locations(xml);
  assert(sitemaps.length > 0 && sitemaps.every(isChildSitemap),
    'Unexpected child sitemap URLs');
  assert.equal(new Set(sitemaps).size, sitemaps.length, 'Duplicate child sitemaps');
});
const canonicalPages = new Set();
const pagesToCheck = new Set();
for (const sitemap of new Set(sitemaps.filter(isChildSitemap))) {
  await check(sitemap, (xml) => {
    assert(xml.includes('<urlset'), 'Expected URL set');
    const urls = locations(xml);
    assert(urls.length > 0 && urls.length <= 50_000, 'Sitemap must contain 1 to 50,000 page URLs');
    for (const url of urls) {
      const parsed = new URL(url);
      assert(parsed.origin === base && !parsed.hash, 'Sitemap URL outside site origin or with fragment');
      assert(!canonicalPages.has(parsed.href), `Duplicate page URL ${url}`);
      canonicalPages.add(parsed.href);
    }
    for (const [, lastmod] of xml.matchAll(/<lastmod>([^<]+)<\/lastmod>/g)) {
      assert(Number.isFinite(Date.parse(lastmod)) && Date.parse(lastmod) <= Date.now(), 'Invalid or future lastmod');
    }
    for (const url of fullAudit ? urls : urls.slice(0, 3)) {
      if (url !== `${base}/`) pagesToCheck.add(url);
    }
  });
}
const iterator = pagesToCheck.values();
await Promise.all(Array.from({ length: 4 }, async () => {
  for (const url of iterator) await check(url, (html) => checkPage(html, url));
}));
for (const error of failures) console.error(`FAIL ${error}`);
console.log(`${passed} checks passed, ${failures.length} failed, ${canonicalPages.size} sitemap URLs discovered.`);
if (failures.length) process.exitCode = 1;
