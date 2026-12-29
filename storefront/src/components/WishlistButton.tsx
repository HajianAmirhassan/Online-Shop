import { cookies } from 'next/headers';
import { toggleWishlistAction } from '@/app/(shop)/wishlist/actions';
import { Form, SubmitButton } from '@/components/form';
import { Icon } from '@/components/Icon';
import { formatNumber } from '@/lib/format';
import { t, tf } from '@/lib/i18n/texts';
import { WISHLIST_COOKIE, WISHLIST_MAX, parseWishlist } from '@/lib/wishlist';

/** "Save" / "Saved" on the product page: a plain form posting to a Server Action, no script needed. */
export async function WishlistButton({ slug, returnTo }: { slug: string; returnTo: string }) {
  const list = parseWishlist((await cookies()).get(WISHLIST_COOKIE)?.value);
  const saved = list.includes(slug);
  if (!saved && list.length >= WISHLIST_MAX) return <p className="ui-text-muted">{tf('shop.wishlist.full', { max: formatNumber(WISHLIST_MAX) })}</p>;
  return (
    <Form action={toggleWishlistAction} inline>
      <input type="hidden" name="slug" value={slug} />
      <input type="hidden" name="returnTo" value={returnTo} />
      <SubmitButton variant="secondary">
        <Icon name="heart" />
        {saved ? t('shop.wishlist.remove') : t('shop.wishlist.add')}
      </SubmitButton>
    </Form>
  );
}
