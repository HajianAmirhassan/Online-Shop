'use server';

import { refresh } from 'next/cache';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { CART_COOKIE, cartCookieOptions } from '@/lib/cart-cookie';
import { cartErrorKey, parseQuantity, parseVariantId } from '@/lib/cart-input';
import { storeFetch } from '@/lib/store-api';
import type { CartDto, CartMutationDto } from '@/lib/store-types';
import { recordShopActivity } from '@/lib/shop-activity';
import { after } from 'next/server';

/**
 * Cart mutations. Plain `<form action>` targets: they work without JavaScript (a normal POST, then a redirect), and Next
 * checks the request's Origin against the Host, which is the CSRF protection for the browser → Next hop.
 */

async function mutate(method: 'POST' | 'PUT' | 'DELETE', path: string, body?: unknown, inPlace = false): Promise<void> {
  const jar = await cookies();
  const token = jar.get(CART_COOKIE)?.value;
  const result = await storeFetch<CartMutationDto>(method, path, { body, cartToken: token });

  if (!result.ok) redirect(`/cart?error=${cartErrorKey(result.status, result.problem.code)}`);

  // New cart → remember its token; existing cart → push the cookie's 30-day expiry forward.
  const active = result.body.newToken ?? token;
  if (active) jar.set(CART_COOKIE, active, cartCookieOptions());
  if (method === 'POST' && path === '/cart/items') after(() => recordShopActivity('addToCart'));
  // A redirect to the page we are on rebuilds it: the pressed button loses the keyboard focus and a long cart jumps to the top.
  if (inPlace && !result.body.clamped) return refresh();
  redirect(result.body.clamped ? '/cart?notice=clamped' : '/cart');
}

export async function addToCartAction(formData: FormData): Promise<void> {
  const variantId = parseVariantId(formData.get('variantId'));
  const quantity = parseQuantity(formData.get('quantity')) ?? 1;
  if (variantId === null) redirect('/cart?error=invalid');
  await mutate('POST', '/cart/items', { variantId, quantity });
}

/**
 * Same mutation as {@link addToCartAction}, for a card's one-click add: it stays on the page instead of redirecting to
 * /cart, so the caller can show inline feedback and refresh the header's cart count.
 */
export async function quickAddToCartAction(variantId: number): Promise<{ ok: boolean; errorKey?: string }> {
  if (!Number.isSafeInteger(variantId) || variantId <= 0) return { ok: false, errorKey: 'invalid' };

  const jar = await cookies();
  const token = jar.get(CART_COOKIE)?.value;
  const result = await storeFetch<CartMutationDto>('POST', '/cart/items', { body: { variantId, quantity: 1 }, cartToken: token });
  if (!result.ok) return { ok: false, errorKey: cartErrorKey(result.status, result.problem.code) };

  const active = result.body.newToken ?? token;
  if (active) jar.set(CART_COOKIE, active, cartCookieOptions());
  after(() => recordShopActivity('addToCart'));
  return { ok: true };
}

export async function updateQuantityAction(formData: FormData): Promise<void> {
  const variantId = parseVariantId(formData.get('variantId'));
  const quantity = parseQuantity(formData.get('quantity'), true);
  if (variantId === null || quantity === null) redirect('/cart?error=invalid');
  await mutate('PUT', `/cart/items/${variantId}`, { quantity }, formData.has('inPlace'));
}

export async function removeItemAction(formData: FormData): Promise<void> {
  const variantId = parseVariantId(formData.get('variantId'));
  if (variantId === null) redirect('/cart?error=invalid');
  await mutate('DELETE', `/cart/items/${variantId}`);
}

export async function applyDiscountAction(formData: FormData): Promise<void> {
  const code = String(formData.get('code') ?? '').trim();
  if (!code) redirect('/cart?error=invalid');

  const jar = await cookies();
  const token = jar.get(CART_COOKIE)?.value;
  const result = await storeFetch<CartDto>('POST', '/cart/discount', { body: { code }, cartToken: token });
  redirect(result.ok ? '/cart' : `/cart?error=${cartErrorKey(result.status, result.problem.code)}`);
}

export async function removeDiscountAction(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(CART_COOKIE)?.value;
  await storeFetch<CartDto>('DELETE', '/cart/discount', { cartToken: token });
  redirect('/cart');
}
