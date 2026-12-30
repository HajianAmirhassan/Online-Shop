'use server';

import { revalidatePath } from 'next/cache';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { CART_COOKIE } from '@/lib/cart-cookie';
import { isIdempotencyKey, mapApiErrors, readCheckoutValues, type CheckoutState } from '@/lib/checkout-form';
import { messages } from '@/lib/messages';
import { RECENT_ORDERS_COOKIE, RECENT_ORDERS_MAX_AGE_SECONDS, withRecentOrder } from '@/lib/recent-orders';
import { slugListCookie } from '@/lib/slug-list';
import { storeFetch } from '@/lib/store-api';
import type { PlacedOrderDto } from '@/lib/store-types';
import { getCart } from '@/lib/store';
import { deliveryFee } from '@/lib/shipping';
import { t } from '@/lib/i18n/texts';

/**
 * Places the order. Used through `useActionState`, which keeps working without JavaScript: the form is a normal POST and
 * the server renders the page again with the returned state. Success redirects to the guest order page.
 */
export async function placeOrderAction(_previous: CheckoutState, formData: FormData): Promise<CheckoutState> {
  const values = readCheckoutValues(formData);
  const idempotencyKey = formData.get('idempotencyKey');
  const baseTotal = Number(formData.get('expectedTotal'));
  const shippingFee = Number(formData.get('expectedShippingFee'));
  const submittedFee = Number(formData.get('quotedShippingFee') ?? shippingFee);
  const expectedTotal = values.paymentMethod === 'cashOnDelivery' || values.fulfillmentMethod === 'pickup' ? baseTotal - shippingFee : baseTotal - shippingFee + submittedFee;
  const fail = (formError: string, errors: Record<string, string> = {}): CheckoutState => ({ values, errors, formError });

  if (!isIdempotencyKey(idempotencyKey) || !Number.isSafeInteger(shippingFee) || shippingFee < 0 || !Number.isSafeInteger(submittedFee) || submittedFee < 0 || !Number.isSafeInteger(expectedTotal) || expectedTotal < 0) {
    return fail(messages.checkoutFailed);
  }
  if (values.paymentMethod !== 'cardToCard' && values.paymentMethod !== 'cashOnDelivery') {
    return fail(messages.checkoutFixErrors, { paymentMethod: messages.paymentMethodRequired });
  }

  const jar = await cookies();
  const result = await storeFetch<PlacedOrderDto>('POST', '/orders', {
    cartToken: jar.get(CART_COOKIE)?.value,
    idempotencyKey,
    body: {
      fullName: values.fullName,
      mobile: values.mobile,
      fulfillmentMethod: values.fulfillmentMethod,
      province: values.province,
      city: values.city,
      address: values.address,
      postalCode: values.postalCode,
      note: values.note.trim() === '' ? null : values.note,
      paymentMethod: values.paymentMethod,
      expectedTotal,
    },
  });

  if (result.ok) {
    jar.delete(CART_COOKIE); // the server-side cart is gone; a replay (double submit) still resolves by key
    jar.set(RECENT_ORDERS_COOKIE, withRecentOrder(jar.get(RECENT_ORDERS_COOKIE)?.value, result.body.accessToken), slugListCookie(RECENT_ORDERS_MAX_AGE_SECONDS));
    redirect(`/order/${result.body.accessToken}`);
  }

  const { problem } = result;
  switch (problem.code) {
    case 'cart_empty':
      redirect('/cart?error=cart_empty');
    case 'price_changed': {
      const cart = await getCart();
      if (cart.lines.length > 0 && !cart.hasBlockingIssue && cart.total === baseTotal && cart.shippingFee === shippingFee) {
        const actualFee = deliveryFee(cart, values.province, values.city, values.paymentMethod, values.fulfillmentMethod);
        if (baseTotal - shippingFee + actualFee !== expectedTotal) {
          return { ...fail(t('shop.shipping-quote-changed')), quotedShippingFee: actualFee };
        }
      }
      redirect('/cart?error=price_changed');
    }
    case 'discount_unavailable':
      // The cart cannot know a usage limit is reached, so take the code off here; the page then shows the total without it.
      await storeFetch('DELETE', '/cart/discount', { cartToken: jar.get(CART_COOKIE)?.value });
      revalidatePath('/checkout');
      return fail(`${problem.detail ?? ''} ${t('shop.discount-removed-at-checkout')}`.trim());
    case 'stock_insufficient': {
      const ids = (problem.lines ?? []).map((line) => line.variantId).join(',');
      redirect(`/cart?error=stock_insufficient&short=${ids}`);
    }
    case 'unpaid_limit':
      return fail(problem.detail || messages.checkoutFailed);
    default:
      if (problem.status === 400 && problem.errors) return fail(messages.checkoutFixErrors, mapApiErrors(problem.errors));
      if (problem.status === 429) return fail(messages.cartErrors.rate_limited);
      return fail(messages.checkoutFailed);
  }
}
