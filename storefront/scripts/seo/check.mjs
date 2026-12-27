// Read-only production SEO smoke check. Usage: node scripts/seo/check.mjs https://shop.example.ir
import assert from 'node:assert/strict';

const origin = new URL(process.argv[2] ?? process.env.NEXT_PUBLIC_SITE_URL ?? '');
assert(origin.protocol === 'https:' && origin.pathname === '/' && !origin.search && !origin.hash, 'Pass the public HTTPS origin.');
const base = origin.origin;
const headers = { 'user-agent': 'Googlebot' };
const failures = [];

async function check(url, validate) {
  try {
    const response = await fetch(url, { headers, redirect: 'manual', signal: AbortSignal.timeout(15000) });
    assert.equal(response.status, 200, 'Expected HTTP 200');
    assert(!/noindex/i.test(response.headers.get('x-robots-tag') ?? ''), 'X-Robots-Tag noindex');
    await validate(await response.text());
    console.log(`OK ${url}`);
  } catch (error) {
    failures.push(`${url}: ${error.message}`);
  }
}

const locations = (xml) => [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1].replace(/&amp;/g, '&'));
const attribute = (tag, name) => new RegExp(`\\b${name}=["']([^"']*)["']`, 'i').exec(tag)?.[1];
function checkPage(html, url) {
  const tags = html.match(/<(?:meta|link)\b[^>]*>/gi) ?? [];
  const canonicals = tags.filter((tag) => attribute(tag, 'rel') === 'canonical');
  assert.equal(canonicals.length, 1, 'Expected one canonical link');
  assert.equal(attribute(canonicals[0], 'href'), url, 'Canonical URL mismatch');
  const robots = tags.filter((tag) => ['robots', 'googlebot'].includes(attribute(tag, 'name')?.toLowerCase()));
  assert(!robots.some((tag) => /noindex/i.test(attribute(tag, 'content') ?? '')), 'Meta robots noindex');
}

await check(`${base}/robots.txt`, (body) => {
  assert(!/^\s*Disallow:\s*\/\s*$/im.test(body), 'Global crawl block');
  assert(body.includes(`Sitemap: ${base}/sitemap.xml`), 'Sitemap is not advertised');
});
await check(`${base}/`, (body) => checkPage(body, `${base}/`));
let sitemaps = [];
await check(`${base}/sitemap.xml`, (xml) => {
  assert(xml.includes('<sitemapindex'), 'Expected sitemap index');
  sitemaps = locations(xml);
  assert(sitemaps.length > 0 && sitemaps.every((url) => new URL(url).origin === base && new URL(url).pathname.startsWith('/sitemaps/')),
    'Unexpected child sitemap URLs');
});
for (const sitemap of sitemaps.filter((url) => new URL(url).origin === base && new URL(url).pathname.startsWith('/sitemaps/'))) {
  let samples = [];
  await check(sitemap, (xml) => {
    assert(xml.includes('<urlset'), 'Expected URL set');
    const urls = locations(xml);
    assert(urls.every((url) => new URL(url).origin === base), 'URL outside site origin');
    samples = urls.slice(0, 3);
  });
  for (const url of samples) await check(url, (html) => checkPage(html, url));
}
for (const error of failures) console.error(`FAIL ${error}`);
if (failures.length) process.exitCode = 1;
