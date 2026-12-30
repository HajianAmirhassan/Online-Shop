import Link from 'next/link';
import { notFound, permanentRedirect } from 'next/navigation';
import { ListingFilters } from '@/components/ListingFilters';
import { ListingToolbar } from '@/components/ListingToolbar';
import { Pagination } from '@/components/Pagination';
import { ProductCard } from '@/components/ProductCard';
import { getCategoryTree, getProducts } from '@/lib/catalog';
import { allowedOptions, clearFilters, hasFilters, listingHref, parseListing, productLinkQuery, serializeListing, withPage } from '@/lib/listing';
import { isPageInRange, pageOneRedirect, type SearchParams } from '@/lib/paging';
import { messages } from '@/lib/messages';
import { suggestMessages } from '@/lib/suggest-messages';
import { pageMetadata } from '@/lib/seo';
import { ShopActivityEvent } from '@/components/ShopActivityEvent';

export async function generateMetadata() {
  return pageMetadata({ title: messages.searchTitle, description: messages.searchDescription, path: '/search', noindex: true });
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
  const categories = result.items.length === 0 ? await getCategoryTree() : [];

  return (
    <div className="ui-container ui-section ui-stack" data-reveal>
      {q && all.total === 0 && <ShopActivityEvent kind="emptySearch" searchTerm={q} />}
      <h1 className="ui-heading-2">{q ? messages.searchHeading(q) : messages.searchTitle}</h1>
      {result.fuzzyMatched && <p role="status">{suggestMessages.fuzzyNotice(q)}</p>}

      {/* Nothing matched the words at all: there is nothing to filter or sort. */}
      <div className={all.total > 0 ? 'ui-listing-layout' : undefined}>
        {all.total > 0 && (
          <aside aria-label={messages.filters}>
            <ListingFilters basePath={basePath} state={state} facets={result.facets} allFacets={all.facets} />
          </aside>
        )}

        <div className="ui-stack">
          {all.total > 0 && <ListingToolbar basePath={basePath} state={state} allFacets={all.facets} total={result.total} />}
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
              <Link href="/search">{messages.productsHeading}</Link>
              {categories.length > 0 && (
                <section className="ui-stack">
                  <h2 className="ui-heading-4">{messages.categories}</h2>
                  <ul className="ui-cluster ui-chips">{categories.map(category => <li key={category.slug}><Link href={category.path}>{category.name}</Link></li>)}</ul>
                </section>
              )}
            </div>
          ) : (
            <div className="ui-product-grid ui-product-grid--listing">
              <h2 className="ui-visually-hidden">{messages.productsHeading}</h2>
              {result.items.map((p, i) => (
                <ProductCard key={p.slug} product={p} linkQuery={productLinkQuery(state)} priority={i < 4} />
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
