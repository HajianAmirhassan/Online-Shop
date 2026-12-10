import Link from 'next/link';
import { notFound, permanentRedirect } from 'next/navigation';
import { ListingFilters } from '@/components/ListingFilters';
import { ListingToolbar } from '@/components/ListingToolbar';
import { Pagination } from '@/components/Pagination';
import { ProductCard } from '@/components/ProductCard';
import { getProducts, type FacetsDto } from '@/lib/catalog';
import { clearFilters, hasFilters, listingHref, parseListing, serializeListing, withPage, type AllowedOptions } from '@/lib/listing';
import { isPageInRange, pageOneRedirect, type SearchParams } from '@/lib/paging';
import { messages } from '@/lib/messages';
import { suggestMessages } from '@/lib/suggest-messages';
import { pageMetadata } from '@/lib/seo';

export async function generateMetadata() {
  return pageMetadata({ title: messages.searchTitle, description: messages.searchDescription, path: '/search', noindex: true });
}

/** Option slugs the unfiltered result set actually contains; anything else in the URL is dropped. */
function allowedOptions(facets: FacetsDto): AllowedOptions {
  const slugs = (code: string) => new Set(facets.attributes.find((a) => a.code === code)?.options.map((o) => o.slug) ?? []);
  return { brand: new Set(facets.brands.map((b) => b.slug)), wattage: slugs('wattage'), base: slugs('base'), cct: slugs('cct') };
}

export default async function SearchPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const query = await searchParams;
  const redirectTo = pageOneRedirect('/search', query);
  if (redirectTo) permanentRedirect(redirectTo);

  const q = typeof query.q === 'string' ? query.q : '';
  // Only q reaches the API from the free-text side; the listing keys are validated against what the results contain.
  const all = (await getProducts({ q })) ?? { items: [], total: 0, page: 1, pageCount: 1, facets: { brands: [], attributes: [], price: null }, fuzzyMatched: false };
  const { state, invalidPage } = parseListing(query, allowedOptions(all.facets));
  if (invalidPage) notFound();
  const result = serializeListing(state) === '' ? all : ((await getProducts({ q, listing: state })) ?? all);
  if (!isPageInRange(state.page, result.pageCount)) notFound();

  // The page stays noindex, so the URL is used as it came in: no normalizing redirect, unlike a category listing.
  const basePath = q ? `/search?q=${encodeURIComponent(q)}` : '/search';

  return (
    <div className="ui-container ui-section ui-stack" data-reveal>
      <h1 className="ui-heading-2">{q ? messages.searchHeading(q) : messages.searchTitle}</h1>
      {result.fuzzyMatched && <p role="status">{suggestMessages.fuzzyNotice(q)}</p>}

      <div className="ui-listing-layout">
        <aside aria-label={messages.filters}>
          <ListingFilters basePath={basePath} state={state} facets={result.facets} allFacets={all.facets} />
        </aside>

        <div className="ui-stack">
          <ListingToolbar basePath={basePath} state={state} allFacets={all.facets} total={result.total} />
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
                <ProductCard key={p.slug} product={p} priority={i < 4} />
              ))}
            </div>
          )}
          <Pagination
            page={result.page}
            pageCount={result.pageCount}
            basePath={basePath}
            hrefFor={(page) => listingHref(basePath, withPage(state, page))}
          />
        </div>
      </div>
    </div>
  );
}
