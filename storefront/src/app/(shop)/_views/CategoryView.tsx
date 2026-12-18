import type { Metadata } from 'next';
import { Suspense } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { notFound, permanentRedirect } from 'next/navigation';
import { Breadcrumb } from '@/components/Breadcrumb';
import { ListingFilters } from '@/components/ListingFilters';
import { ListingToolbar } from '@/components/ListingToolbar';
import { Pagination } from '@/components/Pagination';
import { ProductCard } from '@/components/ProductCard';
import { formatNumber } from '@/lib/format';
import { getCategory, getProducts, type FacetsDto } from '@/lib/catalog';
import {
  clearFilters,
  hasFilters,
  listingHref,
  listingIndexing,
  parseListing,
  productLinkQuery,
  serializeListing,
  serializeRequest,
  withPage,
  type AllowedOptions,
} from '@/lib/listing';
import { messages } from '@/lib/messages';
import { isPageInRange, type SearchParams } from '@/lib/paging';
import { absoluteUrl, collectionPageJsonLd, entityMetaDescription, pageMetadata, withSeoOverrides } from '@/lib/seo';
import { JsonLd } from '@/components/JsonLd';
import { EMPTY_SEO, getEntitySeo } from '@/lib/entity-seo';
import { plainDescription, renderMarkdown } from '@/lib/markdown';
import { FaqSection } from '@/components/FaqSection';
import { seoDefaults } from '@/lib/site-config';
import { guidesForCategory } from '@/lib/related-guides';
import { defaultCategoryGuide } from '@/lib/category-guides';
import styles from './CategoryView.module.css';

/** `path` is the category's current public path (the listing's base: filters, sort and paging are appended to it). */
type Props = { slug: string; path: string; searchParams: SearchParams };

/** Option slugs that exist in the category, from the unfiltered listing's facets. */
function allowedOptions(facets: FacetsDto): AllowedOptions {
  const slugs = (code: string) => new Set(facets.attributes.find((a) => a.code === code)?.options.map((o) => o.slug) ?? []);
  return { brand: new Set(facets.brands.map((b) => b.slug)), wattage: slugs('wattage'), base: slugs('base'), cct: slugs('cct') };
}

/**
 * Resolves category + listing, or null for a 404 (unknown category, invalid or out-of-range page).
 * A URL that is not in normalized form (key order, sorted values, invalid keys/values, page=1) 308-redirects to it.
 */
async function load({ slug, path, searchParams: query }: Props) {
  const needsOptionValidation = Object.keys(query).some(key => !['minprice', 'maxprice', 'instock', 'sort', 'page'].includes(key.toLowerCase()));
  const preliminary = parseListing(query, { brand: new Set(), wattage: new Set(), base: new Set(), cct: new Set() });
  if (preliminary.invalidPage) return null;
  const simple = !needsOptionValidation && !hasFilters(preliminary.state);
  const [category, all] = await Promise.all([
    getCategory(slug),
    getProducts({ category: slug, listing: simple ? preliminary.state : undefined }),
  ]);
  if (!category) return null;

  if (!all) return null;

  const basePath = path;
  const { state, invalidPage } = parseListing(query, allowedOptions(all.facets));
  if (invalidPage) return null;
  if (serializeRequest(query) !== serializeListing(state)) permanentRedirect(listingHref(basePath, state));

  const result = simple || serializeListing(state) === '' ? all : await getProducts({ category: slug, listing: state });
  if (!result || !isPageInRange(state.page, result.pageCount)) return null;
  return { slug, basePath, category, state, result, allFacets: all.facets };
}

export async function categoryMetadata(props: Props): Promise<Metadata> {
  const data = await load(props);
  if (!data) return {};
  const { basePath, category, state, result } = data;
  const [defaults, seo] = await Promise.all([seoDefaults(), getEntitySeo('category', props.slug)]);
  const metadata = withSeoOverrides(
    {
      siteName: defaults.siteName,
      image: category.cover ? absoluteUrl(category.cover.url) : defaults.image,
      title: category.name,
      description: entityMetaDescription(category.description || plainDescription(seo.intro || defaultCategoryGuide(category.slug)), category.name),
      path: listingHref(basePath, state),
      ...listingIndexing(state),
    },
    seo,
  );
  if (result.page > 1) metadata.title = messages.listingPageTitle(metadata.title, formatNumber(result.page));
  return pageMetadata(metadata);
}

async function RelatedGuides({ slug }: { slug: string }) {
  const guides = await guidesForCategory(slug).catch(() => []);
  if (!guides.length) return null;
  return (
    <section className="ui-stack" aria-labelledby="related-guides">
      <h2 id="related-guides" className="ui-heading-3">{messages.blog}</h2>
      <ul className="ui-stack">
        {guides.map((guide) => <li key={guide.slug}><Link href={guide.path}>{guide.title}</Link></li>)}
      </ul>
    </section>
  );
}

export async function CategoryView(props: Props) {
  const data = await load(props);
  if (!data) notFound();
  const { basePath, category, state, result, allFacets } = data;
  const linkQuery = productLinkQuery(state);
  // The guide and the FAQ belong to the category itself: only on its clean address (no filter, no sort, first page).
  const clean = serializeListing(state) === '';
  const seo = clean ? await getEntitySeo('category', props.slug) : EMPTY_SEO;
  const intro = clean ? seo.intro || defaultCategoryGuide(category.slug) : '';

  return (
    <div className="ui-container ui-section ui-stack">
      <Breadcrumb
        items={[
          { label: messages.home, href: '/' },
          ...(category.parent ? [{ label: category.parent.name, href: category.parent.path }] : []),
          { label: category.name },
        ]}
      />
      {result.items.length > 0 && <JsonLd data={collectionPageJsonLd(result.items.map((p) => ({ name: p.name, path: p.path })))!} />}
      <header className={styles.intro} data-reveal>
        {category.cover && (
          <div className={styles.cover}>
            <Image src={category.cover.url} alt={category.cover.alt || category.name} fill sizes="(min-width: 1280px) 76rem, 100vw" loading="eager" fetchPriority="high" />
          </div>
        )}
        <h1 className={`ui-heading-2 ${styles.title}`}>{category.name}</h1>
        {category.description && <p className={`ui-text-muted ${styles.description}`}>{category.description}</p>}
        {category.children.length > 0 && (
          <nav aria-label={messages.subcategories}>
            <ul className={styles.subcategories}>
              {category.children.map((child) => (
                <li key={child.slug}>
                  <Link href={child.path}>{child.name}</Link>
                </li>
              ))}
            </ul>
          </nav>
        )}
      </header>

      <div className="ui-listing-layout" data-reveal>
        <aside aria-label={messages.filters}>
          <ListingFilters basePath={basePath} state={state} facets={result.facets} allFacets={allFacets} />
        </aside>

        <div className="ui-stack">
          <ListingToolbar basePath={basePath} state={state} allFacets={allFacets} total={result.total} />
          {result.items.length === 0 ? (
            <div className="ui-stack">
              <p>{hasFilters(state) ? messages.noFilterResults : messages.emptyTitle}</p>
              {hasFilters(state) && (
                <p>
                  <Link href={listingHref(basePath, clearFilters(state))} rel="nofollow">
                    {messages.clearFilters}
                  </Link>
                </p>
              )}
            </div>
          ) : (
            <div className="ui-product-grid ui-product-grid--listing">
              <h2 className="ui-visually-hidden">{messages.productsHeading}</h2>
              {result.items.map((p, i) => (
                <ProductCard key={p.slug} product={p} linkQuery={linkQuery} priority={!category.cover && i < 2} />
              ))}
            </div>
          )}
          <Pagination
            page={result.page}
            pageCount={result.pageCount}
            basePath={basePath}
            hrefFor={(page) => listingHref(basePath, withPage(state, page))}
            nofollow={!listingIndexing(state).canonical}
          />
        </div>
      </div>

      {intro && (
        <section aria-labelledby="guide" className="ui-stack" data-reveal>
          <h2 id="guide" className="ui-heading-3">
            {messages.guideTitle}
          </h2>
          {/* Safe by construction: raw HTML is disabled and links are filtered (see lib/markdown.ts). */}
          <div className="ui-prose" dangerouslySetInnerHTML={{ __html: renderMarkdown(intro) }} />
        </section>
      )}
      {clean && <FaqSection items={seo.faq} />}
      {clean && <Suspense fallback={null}><RelatedGuides slug={props.slug} /></Suspense>}
    </div>
  );
}
