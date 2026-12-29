import Link from 'next/link';
import { Icon } from '@/components/Icon';
import { ProductCard, ProductCardSkeleton, ProductCardsSkeleton, type ProductCardModel } from '@/components/ProductCard';
import { getProduct, getProducts } from '@/lib/catalog';
import { cardFromDetail, isCampaignRow, isSliderRow, rowQuery, rowTitle } from '@/lib/home-products';
import { messages } from '@/lib/messages';
import type { HomeBlock } from '@/lib/site-config';
import { Countdown } from './Countdown';
import { ProductSlider } from './ProductSlider';
import styles from './ProductRowBlock.module.css';

type Data = Extract<HomeBlock, { type: 'productRow' }>['data'];
const IMAGE_SIZES = '(min-width: 1280px) 304px, (min-width: 1024px) 25vw, (min-width: 640px) 33vw, 50vw';

/** Products are resolved at render time, so prices and stock are never stale; a row with no products renders nothing. */
async function loadProducts(data: Data): Promise<ProductCardModel[]> {
  try {
    const query = rowQuery(data);
    if (query) {
      const products = (await getProducts(query))?.items ?? [];
      return products.filter((p) => !data.requireImage || p.imageUrl).slice(0, data.limit);
    }
    const slugs = data.requireImage ? data.productSlugs : data.productSlugs.slice(0, data.limit);
    const details = await Promise.all(slugs.map((slug) => getProduct(slug).catch(() => null)));
    return details.flatMap((detail) => {
      const card = detail ? cardFromDetail(detail) : null;
      return card && (!data.requireImage || card.imageUrl) ? [card] : [];
    }).slice(0, data.limit);
  } catch {
    return [];
  }
}

export async function ProductRowBlock({ data, headingId, firstRow }: { data: Data; headingId: string; firstRow: boolean }) {
  const products = await loadProducts(data);
  if (products.length === 0) return null;

  const cards = products.map((product, i) => (
    <ProductCard key={product.slug} product={product} priority={firstRow && i < 4} imageSizes={IMAGE_SIZES} />
  ));
  return (
    <section className={`ui-container ui-section ${isCampaignRow(data) ? styles.campaign : ''}`} aria-labelledby={headingId}>
      <div className={styles.head}>
        <h2 id={headingId} className="ui-heading-3">
          {rowTitle(data)}
        </h2>
        {data.endsAt && <Countdown endsAt={data.endsAt} />}
        {data.viewAllHref && (
          <Link className={styles.all} href={data.viewAllHref}>
            {messages.viewAll}<span className="ui-visually-hidden"> {rowTitle(data)}</span><Icon name="chevron-end" />
          </Link>
        )}
      </div>
      {isSliderRow(data) ? <ProductSlider labelledBy={headingId}>{cards}</ProductSlider> : <div className="ui-product-grid">{cards}</div>}
    </section>
  );
}

export function ProductRowSkeleton({ data, headingId }: { data: Data; headingId: string }) {
  return (
    <section className={`ui-container ui-section ${isCampaignRow(data) ? styles.campaign : ''}`} aria-labelledby={`${headingId}-loading`} aria-busy="true">
      <div className={styles.head}>
        <h2 id={`${headingId}-loading`} className="ui-heading-3">
          {rowTitle(data)}
        </h2>
        {data.viewAllHref && <span className={styles.all} aria-hidden="true">{messages.viewAll}<Icon name="chevron-end" /></span>}
      </div>
      {isSliderRow(data)
        ? <ProductSlider labelledBy={`${headingId}-loading`}>{Array.from({ length: data.limit }, (_, i) => <ProductCardSkeleton key={i} />)}</ProductSlider>
        : <ProductCardsSkeleton count={data.limit} />}
    </section>
  );
}
