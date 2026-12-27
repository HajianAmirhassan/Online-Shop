import type { CartDto } from './store-types';
import { toAsciiDigits } from './format';

function locationKey(value: string) {
  return toAsciiDigits(value).replace(/[\u064a\u0649]/g, '\u06cc').replace(/\u0643/g, '\u06a9').replace(/[\s\u200c]+/g, ' ').trim().toLowerCase();
}

export type ShippingQuote = Pick<CartDto, 'subtotal' | 'shippingFee' | 'freeShippingThreshold' | 'shippingRules'>;

export function cityShippingRule(cart: ShippingQuote, province: string, city: string) {
  return cart.shippingRules?.find(rule => locationKey(rule.province) === locationKey(province) && locationKey(rule.city) === locationKey(city));
}

export function deliveryFee(cart: ShippingQuote, province: string, city: string, payment: string, fulfillment: string) {
  if (payment === 'cashOnDelivery' || fulfillment === 'pickup' || cart.subtotal <= 0 || (cart.freeShippingThreshold !== null && cart.subtotal >= cart.freeShippingThreshold)) return 0;
  return cityShippingRule(cart, province, city)?.fee ?? cart.shippingFee;
}
