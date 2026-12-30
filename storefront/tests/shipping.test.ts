import { describe, expect, it } from 'vitest';
import '../src/lib/messages';
import { citySuggestions, deliveryFee, provinces, type ShippingQuote } from '../src/lib/shipping';

describe('city shipping quotes', () => {
  const cart: ShippingQuote = {
    subtotal: 100_000,
    shippingFee: 50_000,
    freeShippingThreshold: 400_000,
    shippingRules: [{ province: 'تهران', city: 'ری', fee: 90_000, estimate: '2' }],
  };

  it('finds the configured rate with equivalent Arabic and Persian letters and falls back for other cities', () => {
    expect(deliveryFee(cart, ' تهران ', 'ري', 'cardToCard', 'shipping')).toBe(90_000);
    expect(deliveryFee(cart, 'تهران', 'کرج', 'cardToCard', 'shipping')).toBe(50_000);
  });

  it('suggests every province, and the cities with a rule in the typed province', () => {
    expect(new Set(provinces()).size).toBe(31);
    const rules = [...cart.shippingRules!, { province: 'البرز', city: 'کرج', fee: 1, estimate: '' }];
    expect(citySuggestions(rules, '')).toEqual(['ری', 'کرج']);
    expect(citySuggestions(rules, ' تهران ')).toEqual(['ری']);
    expect(citySuggestions(null, 'تهران')).toEqual([]);
  });

  it('keeps existing free shipping and pickup rules', () => {
    expect(deliveryFee(cart, 'تهران', 'ری', 'cashOnDelivery', 'shipping')).toBe(0);
    expect(deliveryFee(cart, 'تهران', 'ری', 'cardToCard', 'pickup')).toBe(0);
    expect(deliveryFee({ ...cart, subtotal: 400_000 }, 'تهران', 'ری', 'cardToCard', 'shipping')).toBe(0);
  });
});
