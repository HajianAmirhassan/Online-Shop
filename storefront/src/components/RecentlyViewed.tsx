import { cookies } from 'next/headers';
import { ProductCard } from '@/components/ProductCard';
import { t } from '@/lib/i18n/texts';
import { loadCards } from '@/lib/product-cards';
import { RECENT_COOKIE, parseRecent } from '@/lib/recently-viewed';

/** The products this visitor opened last (cookie), without the one on screen. Renders nothing on a first visit. */
export async function RecentlyViewed({ exceptSlug }: { exceptSlug?: string }) {
  const slugs = parseRecent((await cookies()).get(RECENT_COOKIE)?.value).filter((slug) => slug !== exceptSlug);
  const products = (await loadCards(slugs)).slice(0, 4);
  if (products.length === 0) return null;
  return (
    <section className="ui-stack" aria-labelledby="recently-viewed-heading">
      <h2 id="recently-viewed-heading" className="ui-heading-3">
        {t('shop.recently-viewed')}
      </h2>
      <div className="ui-product-grid">
        {products.map((product) => (
          <ProductCard key={product.slug} product={product} />
        ))}
      </div>
    </section>
  );
}
