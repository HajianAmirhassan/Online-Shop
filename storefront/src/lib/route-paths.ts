import type { SearchParams } from './paging';

export const RESOLVED_ROUTE_HEADER = 'x-shop-resolved-route';

type EntityKind = 'category' | 'product' | 'contentPage' | 'blogPost';

export type Resolution =
  | { kind: EntityKind; id: number; slug: string; path: string }
  | { kind: 'redirect'; to: string; status: 308 }
  | { kind: 'gone' }
  | { kind: 'notFound' };

/** Pure path helpers, free of React and Next imports so the proxy can use them too. */

const MAX_PATH = 200;
const MAX_SEGMENTS = 4;
const SEGMENT = /^[A-Za-z0-9]+(?:-[A-Za-z0-9]+)*$/;

/**
 * The shape a request path must have to be worth asking the API about (letters of either case, digits, single hyphens,
 * 1-4 segments): `/wp-login.php`, `/.env` or `/a//b` are 404s without a call. Mirrors the API's rule (case is folded there).
 */
export function isResolvablePath(path: string): boolean {
  if (path.length < 2 || path.length > MAX_PATH || path[0] !== '/') return false;
  const segments = path.slice(1).split('/');
  return segments.length <= MAX_SEGMENTS && segments.every((s) => SEGMENT.test(s));
}

/** `['product','x']` → `/product/x`. */
export function pathFromSegments(segments: readonly string[] | undefined): string {
  return `/${(segments ?? []).join('/')}`;
}

/** A redirect target must stay on this site: one leading slash, no scheme, no `//`, no backslash. */
export function isInternalPath(to: string): boolean {
  return /^\/(?![/\\])/.test(to) && !/[\u0000-\u001f\\]/.test(to);
}

export function readResolution(value: unknown): Resolution | null {
  if (!value || typeof value !== 'object' || !('kind' in value)) return null;
  const { kind } = value;
  if (kind === 'gone' || kind === 'notFound') return { kind };
  if (kind === 'redirect') {
    return 'to' in value && typeof value.to === 'string' && isResolvablePath(value.to)
      ? { kind, to: value.to, status: 308 }
      : null;
  }
  if (kind !== 'category' && kind !== 'product' && kind !== 'contentPage' && kind !== 'blogPost') return null;
  if (!('id' in value) || typeof value.id !== 'number' || !Number.isSafeInteger(value.id)
    || !('slug' in value) || typeof value.slug !== 'string'
    || !('path' in value) || typeof value.path !== 'string' || !isResolvablePath(value.path)) return null;
  return { kind, id: value.id, slug: value.slug, path: value.path };
}

/** The redirect URL: the current path plus the visitor's query string, untouched (filters, sort, page, variant choices). */
export function redirectUrl(to: string, query: SearchParams): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (Array.isArray(value)) value.forEach((v) => params.append(key, v));
    else if (value !== undefined) params.append(key, value);
  }
  const text = params.toString().replace(/%2C/gi, ','); // literal commas, as the listing URLs are written (`?wattage=12w,9w`)
  return text ? `${to}?${text}` : to;
}
