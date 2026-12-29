import { cookies } from 'next/headers';
import { Button, ButtonLink } from '@/components/Button';
import { Form } from '@/components/form';
import { ProductCard } from '@/components/ProductCard';
import { loadCards } from '@/lib/product-cards';
import { messages } from '@/lib/messages';
import { pageMetadata } from '@/lib/seo';
import { t, tf } from '@/lib/i18n/texts';
import { WISHLIST_COOKIE, parseWishlist } from '@/lib/wishlist';
import { toggleWishlistAction } from './actions';

/** A personal list in a cookie: never indexed, and not worth a canonical. */
export async function generateMetadata() {
  return pageMetadata({ title: t('shop.wishlist.title'), description: t('shop.wishlist.title'), path: '/wishlist', noindex: true, canonical: false });
}

export default async function WishlistPage() {
  // Newest first. A product that is no longer public drops out.
  const products = await loadCards(parseWishlist((await cookies()).get(WISHLIST_COOKIE)?.value).reverse());

  return (
    <div className="ui-container ui-section ui-stack">
      <h1 className="ui-heading-2">{t('shop.wishlist.title')}</h1>
      {products.length === 0 ? (
        <>
          <p className="ui-text-muted">{t('shop.wishlist.empty')}</p>
          <p>
            <ButtonLink href="/">{messages.continueShopping}</ButtonLink>
          </p>
        </>
      ) : (
        <div className="ui-product-grid">
          <h2 className="ui-visually-hidden">{messages.productsHeading}</h2>
          {products.map((product, i) => (
            <div key={product.slug} className="ui-stack">
              <ProductCard product={product} priority={i < 4} />
              <Form action={toggleWishlistAction}>
                <input type="hidden" name="slug" value={product.slug} />
                <input type="hidden" name="returnTo" value="/wishlist" />
                <Button type="submit" variant="secondary" size="sm" block aria-label={tf('shop.wishlist.remove-named', { name: product.name })}>
                  {t('shop.wishlist.remove')}
                </Button>
              </Form>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
