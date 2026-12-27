import { cache } from 'react';
import { headers } from 'next/headers';
import { apiGet } from './api';
import { isResolvablePath, readResolution, RESOLVED_ROUTE_HEADER, type Resolution } from './route-paths';

/**
 * Dynamic routing, storefront side (docs/11 C.4). The API owns the route table; a path is resolved by one cached call and the
 * answer says what to render, where to redirect (always ONE hop, to the current path) or that nothing is there (404/410).
 */

/** Data-cache tag of every resolve call; the admin action that changes a path invalidates it. */
export const ROUTES_TAG = 'routes';

/** Seconds a resolve answer is cached. The canonical tag already points at the new path, so a stale answer is harmless. */
export const ROUTES_REVALIDATE_SECONDS = 60;

/** One API call per distinct path per render; the Next data cache keeps the answer for a minute (tag `routes`). */
export const resolvePath = cache(async (path: string): Promise<Resolution> => {
  if (!isResolvablePath(path)) return { kind: 'notFound' };
  const forwarded = (await headers()).get(RESOLVED_ROUTE_HEADER);
  if (forwarded) {
    try {
      const { requestPath, resolution } = JSON.parse(decodeURIComponent(forwarded));
      const parsed = readResolution(resolution);
      if (requestPath === path && parsed) return parsed;
    } catch {
      // Fall back to the API if the header could not be decoded.
    }
  }

  const resolution = await apiGet<unknown>(
    `/catalog/resolve?path=${encodeURIComponent(path)}`,
    ROUTES_REVALIDATE_SECONDS,
    [ROUTES_TAG],
  );
  return readResolution(resolution) ?? { kind: 'notFound' };
});

export { isInternalPath, isResolvablePath, pathFromSegments, redirectUrl } from './route-paths';
export type { Resolution } from './route-paths';
