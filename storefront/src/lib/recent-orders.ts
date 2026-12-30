/**
 * The last orders placed from this browser, so a guest who lost the order link can still find it. The value is a list of order
 * access tokens (each one is the credential of its order), so the cookie is httpOnly and the visitor can clear it.
 */
export const RECENT_ORDERS_COOKIE = 'recent_orders';
export const RECENT_ORDERS_MAX = 5;
export const RECENT_ORDERS_MAX_AGE_SECONDS = 90 * 24 * 60 * 60;

const TOKEN = /^[A-Za-z0-9_-]{43}$/;

/** Newest first; anything that is not a token is ignored. */
export function parseRecentOrders(value: string | undefined | null): string[] {
  return [...new Set((value ?? '').split(',').filter((part) => TOKEN.test(part)))].slice(0, RECENT_ORDERS_MAX);
}

export function withRecentOrder(value: string | undefined | null, token: string): string {
  return parseRecentOrders([token, ...parseRecentOrders(value)].join(',')).join(',');
}
