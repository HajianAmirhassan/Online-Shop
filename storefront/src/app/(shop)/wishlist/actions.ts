'use server';

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { isSlug, safeReturn, slugListCookie, toggleSlug } from '@/lib/slug-list';
import { WISHLIST_COOKIE, WISHLIST_MAX, WISHLIST_MAX_AGE_SECONDS, parseWishlist } from '@/lib/wishlist';

/** Saves the product, or takes it out when it is already saved. */
export async function toggleWishlistAction(formData: FormData): Promise<void> {
  const slug = String(formData.get('slug') ?? '');
  const jar = await cookies();
  const result = toggleSlug(parseWishlist(jar.get(WISHLIST_COOKIE)?.value), slug, WISHLIST_MAX);
  if (isSlug(slug) && result.changed !== 'full') {
    if (result.slugs.length === 0) jar.delete(WISHLIST_COOKIE);
    else jar.set(WISHLIST_COOKIE, result.slugs.join(','), slugListCookie(WISHLIST_MAX_AGE_SECONDS));
  }
  redirect(safeReturn(formData.get('returnTo'), '/wishlist'));
}
