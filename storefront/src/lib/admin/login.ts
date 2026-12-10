import { ApiUnavailableError, apiBaseUrl } from '../api';
import { clientIpForApi } from '../store-api';
import { cookieValue, fetchCsrf } from './api';

const TIMEOUT_MS = 15_000;

/**
 * Signs in against the API on the server. Returns the API's auth cookie value, or null for EVERY kind of failure (wrong
 * password, unknown username, locked account, throttled, correct password but not an admin), so the caller can show one text.
 * An API that is down throws (that is not a credentials problem).
 */
export async function apiAdminLogin(username: string, password: string): Promise<{ auth: string; username: string; perms: string[] } | null> {
  const ip = await clientIpForApi();
  const forwarded: Record<string, string> = ip ? { 'x-forwarded-for': ip } : {};

  const csrf = await fetchCsrf();
  let login: Response;
  try {
    login = await fetch(`${apiBaseUrl()}/api/v1/auth/login`, {
      method: 'POST',
      headers: {
        ...forwarded,
        accept: 'application/json',
        'content-type': 'application/json',
        cookie: `shop_csrf=${csrf.cookie}`,
        [csrf.headerName.toLowerCase()]: csrf.token,
      },
      body: JSON.stringify({ username, password }),
      cache: 'no-store',
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (error) {
    throw new ApiUnavailableError('POST /auth/login failed', { cause: error });
  }
  if (login.status >= 500) throw new ApiUnavailableError(`POST /auth/login returned ${login.status}`);
  if (!login.ok) return null;

  const auth = cookieValue(login.headers.getSetCookie(), 'shop_auth');
  if (!auth) return null;

  const envelope = (await login.json().catch(() => null)) as { result?: { username?: string; roles?: string[] } } | null;
  const account = envelope?.result ?? null;
  // Staff = any role other than Customer. What the account may open comes from /admin/me; a shopper has nothing there (403).
  const perms = account?.roles?.some((role) => role !== 'Customer') ? await fetchPermissions(auth, forwarded) : null;
  if (!account || !perms) {
    // A customer account (or a role without any permission): not allowed here. End that session again (this also revokes its other sessions).
    await endSession(auth, forwarded);
    return null;
  }
  return { auth, username: account.username ?? username, perms };
}

async function fetchPermissions(auth: string, forwarded: Record<string, string>): Promise<string[] | null> {
  let response: Response;
  try {
    response = await fetch(`${apiBaseUrl()}/api/v1/admin/me`, {
      headers: { ...forwarded, accept: 'application/json', cookie: `shop_auth=${auth}` },
      cache: 'no-store',
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (error) {
    throw new ApiUnavailableError('GET /admin/me failed', { cause: error });
  }
  if (response.status === 401 || response.status === 403) return null;
  if (response.status >= 500) throw new ApiUnavailableError(`GET /admin/me returned ${response.status}`);
  if (!response.ok) throw new Error(`GET /admin/me returned ${response.status}`);

  const body = (await response.json()) as { result?: { permissions?: string[] } };
  const list = body.result?.permissions;
  return Array.isArray(list) && list.length > 0 ? list : null;
}

async function endSession(auth: string, forwarded: Record<string, string>) {
  try {
    const csrf = await fetchCsrf(auth);
    await fetch(`${apiBaseUrl()}/api/v1/auth/logout`, {
      method: 'POST',
      headers: { ...forwarded, cookie: `shop_auth=${auth}; shop_csrf=${csrf.cookie}`, [csrf.headerName.toLowerCase()]: csrf.token },
      cache: 'no-store',
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    // best effort; the account is refused either way
  }
}
