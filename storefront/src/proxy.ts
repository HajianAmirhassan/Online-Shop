import { NextResponse, type NextRequest } from 'next/server';
import { ADMIN_COOKIE, readSessionConfig, sealSession, sessionCookieOptions, sessionState, touchSession, unsealSession } from './lib/admin/session';
import { isReservedPath } from './lib/reserved-paths';
import { isResolvablePath, readResolution, RESOLVED_ROUTE_HEADER, type Resolution } from './lib/route-paths';
import { analyticsCspExtra } from './lib/analytics-config';
import { contentSecurityPolicy, newNonce } from './lib/csp';
import { securityHeaders } from './lib/security-headers';
import { PREVIEW_COOKIE } from './lib/site-preview';
import shopTexts from './lib/i18n/defaults.shop.json';

/**
 * Runs before every request (except static files and the streaming upload route):
 * 1. `/admin/**` gate: a missing, forged or expired (idle / absolute) session is sent to the login page and its cookie
 *    deleted; a valid one has its idle timer renewed. This is a convenience layer: every page, action and route handler also
 *    calls `requireAdmin()` itself.
 * 2. Headers on EVERY response: security headers, and noindex/nofollow unless SITE_ENV=production (see lib/security-headers).
 */
function adminGate(request: NextRequest, forward: Headers): NextResponse {
  const config = readSessionConfig();
  if (request.nextUrl.pathname === '/admin/login') return NextResponse.next({ request: { headers: forward } });

  const session = unsealSession(request.cookies.get(ADMIN_COOKIE)?.value, config.secret);
  if (!session || sessionState(session, Date.now(), config.limits) !== 'ok') {
    const redirect = NextResponse.redirect(new URL('/admin/login', request.url));
    redirect.cookies.set(ADMIN_COOKIE, '', { ...sessionCookieOptions(config), maxAge: 0 });
    return redirect;
  }

  const next = NextResponse.next({ request: { headers: forward } });
  next.cookies.set(ADMIN_COOKIE, sealSession(touchSession(session, Date.now()), config.secret), sessionCookieOptions(config));
  return next;
}

/**
 * A permanently deleted category or post answers 410, not 404 (docs/11 C-3). A Next page cannot choose its status, so the
 * proxy asks the API (an in-memory lookup there) about public-looking paths and, for a deleted one, rewrites to the /gone page
 * which returns status 410. Other answers are forwarded to the catch-all to avoid repeating the lookup during rendering.
 * On an API failure, pause these lookups briefly and leave the page's normal resolver in charge.
 */
const GONE_TTL_MS = 60_000;
const API_PAUSE_MS = 5_000;
const GONE_CACHE_MAX = 1000;
const goneCache = new Map<string, number>();
let apiPausedUntil = 0;

async function lookupPublicRoute(pathname: string): Promise<Resolution | null> {
  if (!isResolvablePath(pathname) || isReservedPath(pathname)) return null;
  const now = Date.now();
  const goneAt = goneCache.get(pathname);
  if (goneAt !== undefined && now - goneAt < GONE_TTL_MS) return { kind: 'gone' };
  if (now < apiPausedUntil) return null;
  const base = process.env.API_BASE_URL ?? (process.env.NODE_ENV === 'development' ? 'http://localhost:5167' : '');
  if (!base) return null;
  try {
    const response = await fetch(`${base.replace(/\/+$/, '')}/api/v1/catalog/resolve?path=${encodeURIComponent(pathname)}`, {
      headers: { accept: 'application/json' },
      cache: 'no-store',
      signal: AbortSignal.timeout(1500),
    });
    if (!response.ok) throw new Error(`resolve returned ${response.status}`);
    const body = (await response.json()) as { result?: unknown };
    const resolution = readResolution(body.result);
    if (resolution?.kind === 'gone') {
      if (goneCache.size >= GONE_CACHE_MAX) goneCache.clear();
      goneCache.set(pathname, now);
    } else {
      goneCache.delete(pathname);
    }
    return resolution;
  } catch {
    apiPausedUntil = now + API_PAUSE_MS;
    return null;
  }
}

/**
 * Serve maintenance HTML here so an API outage cannot break the response through page or layout rendering.
 */
function maintenanceResponse(pathname: string, method: string): NextResponse {
  const nonce = newNonce();
  const title = shopTexts['shop.maintenance-title'];
  const message = shopTexts['shop.maintenance-text'];
  const html = `<!doctype html>
<html lang="fa" dir="rtl">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${title}</title>
  <style nonce="${nonce}">
    body { font-family: system-ui, sans-serif; line-height: 1.7; padding: 2rem; }
    main { max-width: 42rem; margin: 10vh auto; }
  </style>
</head>
<body><main><h1>${title}</h1><p>${message}</p></main></body>
</html>`;
  return new NextResponse(method === 'HEAD' ? null : html, {
    status: 503,
    headers: {
      ...securityHeaders(pathname),
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Security-Policy': contentSecurityPolicy({ nonce }),
      'Retry-After': '600',
      'Cache-Control': 'no-store',
      'X-Robots-Tag': 'noindex, nofollow',
    },
  });
}

/** Home, search, the blog and every catalog or content page; never the cart, checkout, orders, personal lists or the admin. */
const isPublicPage = (pathname: string) =>
  pathname === '/' || pathname === '/search' || pathname === '/blog' || (isResolvablePath(pathname) && !isReservedPath(pathname));

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const isAdmin = pathname === '/admin' || pathname.startsWith('/admin/');
  if (process.env.MAINTENANCE === '1' && !isAdmin && pathname !== '/health') {
    return maintenanceResponse(pathname, request.method);
  }
  const readOnly = request.method === 'GET' || request.method === 'HEAD';
  // The nonce goes to Next on the REQUEST (Next tags its own scripts with it) and the policy on the response.
  const nonce = newNonce();
  // The shop (never the admin) may load the analytics tag, but only while the owner has configured one.
  const [extra, resolution] = await Promise.all([
    isAdmin ? undefined : analyticsCspExtra(),
    !isAdmin && readOnly ? lookupPublicRoute(pathname) : null,
  ]);
  const csp = contentSecurityPolicy({ nonce, development: process.env.NODE_ENV === 'development', extra });
  const forward = new Headers(request.headers);
  forward.delete(RESOLVED_ROUTE_HEADER);
  if (resolution && resolution.kind !== 'gone') {
    forward.set(RESOLVED_ROUTE_HEADER, encodeURIComponent(JSON.stringify({ requestPath: pathname, resolution })));
  }
  forward.set('x-nonce', nonce);
  forward.set('content-security-policy', csp);
  const response = isAdmin
    ? adminGate(request, forward)
    : resolution?.kind === 'gone'
      ? NextResponse.rewrite(new URL('/gone', request.url), { request: { headers: forward } })
      : NextResponse.next({ request: { headers: forward } });
  response.headers.set('Content-Security-Policy', csp);

  for (const [name, value] of Object.entries(securityHeaders(pathname))) response.headers.set(name, value);
  // Next marks every dynamic page `no-store`, which also bars it from the browser's back/forward cache, so leaving the shop and
  // coming back reloads everything. Catalog and content pages hold no private data: "ask again each time" is enough for them.
  if (readOnly && isPublicPage(pathname)) response.headers.set('Cache-Control', 'private, no-cache');
  // A draft preview is for one admin only: never cached, never indexed.
  if (request.cookies.has(PREVIEW_COOKIE)) {
    response.headers.set('Cache-Control', 'private, no-store');
    response.headers.set('X-Robots-Tag', 'noindex, nofollow');
  }
  if (pathname === '/admin' || pathname.startsWith('/admin/')) {
    response.headers.set('X-Robots-Tag', 'noindex, nofollow'); // the admin is never indexed, in any environment
    response.headers.set('Cache-Control', 'no-store');
  }
  return response;
}

// All pages and route handlers except Next's static files and the admin upload handler (/admin/api/...), whose body must be
// streamed, not buffered by the proxy. That handler gets its headers from next.config.ts and checks the session itself.
export const config = { matcher: ['/((?!_next/static|_next/image|admin/api/).*)'] };
