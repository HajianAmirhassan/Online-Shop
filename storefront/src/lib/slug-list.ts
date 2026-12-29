/** A short list of product slugs kept in a cookie (comparison, wishlist, recently viewed). Pages read each product again. */
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const isSlug = (value: string) => value.length > 0 && value.length <= 100 && SLUG.test(value);

/** The slugs in a cookie value: valid, unique, at most `max`; anything else is ignored. */
export function parseSlugList(value: string | undefined | null, max: number): string[] {
  if (!value) return [];
  const seen = new Set<string>();
  for (const part of value.split(',')) {
    const slug = part.trim();
    if (isSlug(slug)) seen.add(slug);
    if (seen.size === max) break;
  }
  return [...seen];
}

export type ToggleResult = { slugs: string[]; changed: 'added' | 'removed' | 'full' };

/** Adds the slug, or removes it when it is already there; refuses to grow past `max`. */
export function toggleSlug(current: readonly string[], slug: string, max: number): ToggleResult {
  if (current.includes(slug)) return { slugs: current.filter((s) => s !== slug), changed: 'removed' };
  if (current.length >= max) return { slugs: [...current], changed: 'full' };
  return { slugs: [...current, slug], changed: 'added' };
}

/** The cookie options of a list only the server reads. */
export const slugListCookie = (maxAge: number) =>
  ({ httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/', maxAge }) as const;

/** Only an address on this site is a valid place to go back to (no open redirect through a forged form). */
export function safeReturn(value: FormDataEntryValue | null, fallback: string): string {
  return typeof value === 'string' && /^\/(?!\/)[^\s\\]*$/.test(value) ? value : fallback;
}
