# 17 — SEO managed from the admin

Series E3. The SEO fields live next to the thing they describe: a panel at the bottom of the product, category, info-page and blog-post editors, plus two site-level fields in the site SEO editor.

## Per-entity SEO (products, categories, info pages, blog posts)

API: `GET|PUT /api/v1/admin/seo/{type}/{id}` with `type` = `product | category | contentPage | blogPost`. The entity's own permission decides (`Catalog.Manage` for products and categories, `Content.Manage`, `Blog.Manage`); CSRF like every admin write; a save carries the `rowVersion` it loaded (409 `concurrent_update` when stale; `null` until the first save). `SeoMetas` (one row per entity; unique on type + id) and `FaqItems` hold the data; `Categories.IntroMarkdown` holds the guide.

| Field | Meaning | Limits |
|---|---|---|
| Meta title | Replaces the generated title (`<title>` and Open Graph). Empty = the page's own name, then the site's title template. | 120 characters; the form shows a live hint against ~60 |
| Meta description | Replaces the generated description. Empty = the page's own description when present; products/categories without a description use their visible entity name rather than inheriting the generic site description. | 320; hint against ~155 |
| Share image | A site image (uploaded through the same uploader as the site's default share image). Empty = the product's first photo or the site default. | must exist |
| Noindex | `robots: noindex, follow`, and the page is left out of the sitemaps. The form shows a warning while it is on. | |
| FAQ (product, category) | Question/answer list under the page and `FAQPage` JSON-LD from the same items. Plain text. | 20 items, 200 / 2000 characters |
| Guide (category only) | Markdown, rendered safely (raw HTML never runs, links filtered) under the product grid **on the category's clean URL only** (no filter, sort or page), in the same place as the FAQ. | 20,000 |

The storefront reads one public document per page: `GET /api/v1/catalog/seo/{type}/{slug}` (empty overrides, not a 404, for an entity without a row; 404 for an unknown entity) and `GET /api/v1/catalog/seo/noindex` (slugs by type). Any API trouble means "no overrides": SEO extras never take a page down. Saving drops the shop's cached copies at once.

## Sitemaps

`/sitemap.xml` is a **sitemap index**. Its root-level files (`/sitemap-products.xml`, `/sitemap-categories.xml`, `/sitemap-pages.xml`, `/sitemap-blog.xml`) cover the whole site. Existing URLs under `/sitemaps/` still serve XML. The files list published products (including out-of-stock products), populated active categories, public pages and published posts, excluding explicit noindex URLs. Empty category and blog listings remain reachable with `noindex, follow`. While the API search exclusions are unavailable, the endpoint responds with a temporary HTTP 503 and a `Retry-After` header.

Each entry uses the latest tracked page change for `<lastmod>` from public content, current URLs, saved SEO changes and, for products, availability transitions and public review moderation. Category dates include changes to listed products and child listings. A move, archive or deactivation that removes a product from the listing records the change on its former category. The home date includes its published layout and SEO configuration. The blog index date uses visible listing changes and removals. Unknown dates and file-level dates are omitted. Empty files are excluded from the index. In a non-production environment `robots.txt` disallows crawling and omits the sitemap.

In production, `/search`, `/cart`, `/checkout` and `/account` remain crawlable so crawlers can read their page-level `noindex` directives. `/order`, `/admin` and `/api` stay disallowed separately because they contain private or non-public functionality; do not make those paths crawlable as part of this change.

## Structured data

Product (one Offer per variant, IRR), `BreadcrumbList` on **every** entity page (home › … › page; the visible trail and the JSON-LD come from the same items), `FAQPage`, `BlogPosting`, `Organization`, `WebSite`, `LocalBusiness`/`Organization` on the contact page. Store-defined variants with supported, distinct axes use `ProductGroup`; the product slug supplies its stable group identifier. The general Product/Offer representation covers other axes. GTIN and MPN require verified catalog identifiers. `storefront/tests/helpers/jsonld-shapes.ts` checks the structured data shapes and the e2e suite validates the real JSON-LD of each live page type.

## Internal discovery and related products

The header/footer and category pages expose crawlable links to categories, subcategories, products and information pages. Clean category pages link sequentially through `?page=N` and each paginated URL has its own canonical. When an offer is out of stock, the product stays indexable by default and its Offer uses `OutOfStock`. The detail page shows up to four in-stock alternatives from its category first and then its parent category where available. Related products and alternatives use current product paths and stream after the main product content.

Variant selector links and structured-data offers use the same preselection URLs. If the stored option values cannot uniquely identify a variant, the URL uses its ID within the current product. The clean product URL remains canonical for every variant. Article metadata includes publication and modification dates, and a failed related-product lookup leaves the article available.

## Search Console and GA4 (site SEO editor)

Two fields in `/admin/site/seo`, part of the draft → publish flow like the rest of the SEO settings:

- **Search Console token** (`^[A-Za-z0-9_-]{20,100}$`; the content of the verification `<meta>`): rendered as `<meta name="google-site-verification">` only when set.
- **GA4 measurement id** (`^G-[A-Z0-9]{6,12}$`, normalized to upper case): when empty, nothing about analytics is rendered, loaded or allowed.

Both are validated by the API (field errors in Persian) and again by the storefront before use. **Loading:** the GA4 tag starts after the visitor's first interaction (pointer, key, scroll, touch) or, for a visitor who only reads, 4 seconds after the page finished loading and the browser is idle, whichever comes first (a quiet page counts as idle the moment it is hydrated, which would be too early). It is never loaded in a draft preview or in the admin. **CSP:** the policy names `https://www.googletagmanager.com` (script, connect, img) and the Analytics hosts only while an id is configured; the proxy asks the API for the id and keeps the answer for 30 s (a change takes up to that long to reach the policy; an unreachable API means the strictest policy). With `'strict-dynamic'` the script added by our own nonce-trusted code is allowed; the host names serve browsers without strict-dynamic. Remember to mention analytics in the privacy page.

After production deployment, verify the Search Console property itself, submit `/sitemap.xml`, and review Page Indexing, Merchant listings, Product snippets and Core Web Vitals there. A verification meta tag alone does not confirm property ownership, sitemap acceptance or indexing. Use field data (Search Console/CrUX) for LCP, INP and CLS; Lighthouse TBT is a lab proxy, not field INP.

## Follow-up SEO improvements

- Information pages carrying the draft marker stay accessible to visitors, with `noindex, follow`, and are excluded from the sitemap. Removing the marker after editorial review makes them eligible for indexing again.
- The existing category SEO guide overrides the shipped buying advice for chandelier, lamp and wall-light categories. Clean category pages link to relevant published imported guides, and articles link to their matching catalog categories.
- The block's responsive hero image uses a single `picture` source selected by the browser. Clean category pagination reads one product listing from the API.
- `ProductGroup` is emitted when distinct offer URLs and supported, populated variant axes (color, size, material or pattern) identify variants. Lighting-specific attributes, such as wattage and color temperature, retain the Product/Offer representation. Product specs use `additionalProperty`.
- The Organization markup links to the reviewed return-policy page using `MerchantReturnPolicy.merchantReturnLink`. Article covers appear in article markup and image sitemaps, and the XML contains the supported `image:loc` element.
- Run `node scripts/seo/check.mjs https://YOUR-DOMAIN` from the storefront after deployment. It checks robots.txt, sitemap integrity, HTTP 404 and 410, and a sample of indexable pages for status, robots directives, canonical URLs, titles and descriptions. Add `--all` to check every sitemap URL with up to four concurrent requests.

## G4 (2026-11-22): remaining essentials

An audit first (file:line checklist, not reproduced here) found most of the essentials already in place from E3/E4: titles/descriptions, canonical, OG/Twitter, Product/BreadcrumbList/FAQPage JSON-LD, split sitemaps with lastmod, robots.txt, 404/410, and the shape-validator test suite. It found these real gaps, now closed:

- **BlogPosting** gets `image` from the article cover, article share image or configured site share image, plus `author` and `publisher` from the shop's organization.
- **Store (a LocalBusiness subtype) JSON-LD**, not just a plain `Organization`, now also appears on the **home** page (previously contact-page only) — `contactJsonLd` is reused there with the real store settings. Free-text `WorkingHours` stays visible on the contact page but is omitted from JSON-LD until settings can represent a structured weekly schedule; unstructured Persian text is not a valid `openingHours` value. No `geo` is ever emitted: no coordinates are stored anywhere in the settings, and none are invented.
- **`ItemList`/`CollectionPage`** JSON-LD on category/listing pages: one `ListItem` per product currently shown on that page, in on-page order.
- **Image sitemap entries** use `<image:image>` and `<image:loc>` for product photos and published article covers. Descriptive alt text appears on the actual images.
- **Product `Offer.shippingDetails`**: the store's real flat shipping fee (`StoreSettings.ShippingFlatFee`), when known. **`hasMerchantReturnPolicy` is deliberately not emitted**: there is no admin-managed, structured return-window setting anywhere — the returns page is free-text content editable independently of any number a return policy would need, so encoding "7 days" into structured data would risk silently going stale. Omitted per the "never invented, omit what is unknown" rule, not implemented.
- New e2e test: every indexable page type (`/`, a category, a product, `/blog`, a blog post, an info page) has exactly one canonical link (absolute), exactly one `<h1>` (non-empty), a non-empty `<title>` and a non-empty meta description.
- `tests/helpers/jsonld-shapes.ts` gained validators for `Store` (aliases `LocalBusiness`), `CollectionPage`/`ItemList`, `OfferShippingDetails`, and `author` on `BlogPosting`.

## 2026-12-28: image previews and GA4 commands

- Indexable pages now carry `max-image-preview:large, max-snippet:-1`: without it search engines show only small thumbnails. Pages with their own `robots` value (noindex pages) are unchanged.
- **GA4 commands were queued as arrays.** `gtag.js` runs only `arguments` objects and silently ignores plain arrays, so `js` and `config` never took effect. `Analytics.tsx` now pushes `arguments`; the e2e test checks the shape. The test uses a stub of Google's script: confirm in GA4's Realtime report after deployment.
- Core Web Vitals of real visitors (LCP, INP, CLS, FCP, TTFB) are sent to GA4 as events (`metric_value`, `metric_id`), only when a measurement id is configured.
