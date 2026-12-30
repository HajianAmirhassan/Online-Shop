import type { CartDto } from './store-types';
import { toAsciiDigits } from './format';
import { t } from './i18n/texts';

function locationKey(value: string) {
  return toAsciiDigits(value).replace(/[\u064a\u0649]/g, '\u06cc').replace(/\u0643/g, '\u06a9').replace(/[\s\u200c]+/g, ' ').trim().toLowerCase();
}

/** Offered while typing an address, so a spelling slip does not miss a city's shipping rule. */
export const provinces = () => t('common.provinces').split('|');

/** The cities with their own shipping rule: those of the typed province, or all of them before one is typed. */
export function citySuggestions(rules: CartDto['shippingRules'], province: string): string[] {
  const wanted = locationKey(province);
  return [...new Set((rules ?? []).filter((rule) => !wanted || locationKey(rule.province) === wanted).map((rule) => rule.city))];
}

export type ShippingQuote = Pick<CartDto, 'subtotal' | 'shippingFee' | 'freeShippingThreshold' | 'shippingRules'>;

export function cityShippingRule(cart: ShippingQuote, province: string, city: string) {
  return cart.shippingRules?.find(rule => locationKey(rule.province) === locationKey(province) && locationKey(rule.city) === locationKey(city));
}

export function deliveryFee(cart: ShippingQuote, province: string, city: string, payment: string, fulfillment: string) {
  if (payment === 'cashOnDelivery' || fulfillment === 'pickup' || cart.subtotal <= 0 || (cart.freeShippingThreshold !== null && cart.subtotal >= cart.freeShippingThreshold)) return 0;
  return cityShippingRule(cart, province, city)?.fee ?? cart.shippingFee;
}
