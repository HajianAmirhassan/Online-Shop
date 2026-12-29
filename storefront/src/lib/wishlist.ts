import { parseSlugList } from './slug-list';

/** Wishlist: products a visitor saved, remembered in a cookie (no login). */
export const WISHLIST_COOKIE = 'wishlist';
export const WISHLIST_MAX = 24;
export const WISHLIST_MAX_AGE_SECONDS = 180 * 24 * 60 * 60;

export const parseWishlist = (value: string | undefined | null) => parseSlugList(value, WISHLIST_MAX);
