import { parseSlugList } from './slug-list';

export const RECENT_COOKIE = 'recent';
/** Four are shown; the spares cover the product on screen and any that is no longer public. */
export const RECENT_MAX = 8;
const MAX_AGE_SECONDS = 30 * 24 * 60 * 60;

export const parseRecent = (value: string | undefined | null) => parseSlugList(value, RECENT_MAX);

export const withRecent = (current: readonly string[], slug: string) => [slug, ...current.filter((s) => s !== slug)].slice(0, RECENT_MAX);

/** Written by the browser: setting it in a Server Action would make Next render the product page a second time. */
export function rememberViewed(slug: string) {
  const current = document.cookie.split('; ').find((part) => part.startsWith(`${RECENT_COOKIE}=`))?.slice(RECENT_COOKIE.length + 1);
  const secure = window.location.protocol === 'https:' ? '; secure' : '';
  document.cookie = `${RECENT_COOKIE}=${withRecent(parseRecent(current), slug).join(',')}; path=/; max-age=${MAX_AGE_SECONDS}; samesite=lax${secure}`;
}
