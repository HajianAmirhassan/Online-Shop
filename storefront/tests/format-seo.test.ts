import { describe, expect, it } from 'vitest';
import { formatNumber, formatToman, phoneNumbers } from '../src/lib/format';
import { entityMetaDescription, IRR_PER_TOMAN, productJsonLd, productPageJsonLd } from '../src/lib/seo';

describe('price formatting', () => {
  it('uses Persian digits and Persian thousands separators', () => {
    expect(formatNumber(1_250_000)).toBe('۱٬۲۵۰٬۰۰۰');
    expect(formatNumber(98_000)).toBe('۹۸٬۰۰۰');
    expect(formatNumber(500)).toBe('۵۰۰');
  });

  it('formats Toman amounts with the unit', () => {
    expect(formatToman(34_500_000)).toBe('۳۴٬۵۰۰٬۰۰۰ تومان');
  });
});

describe('phoneNumbers', () => {
  it('gives each number of the free-text setting its own dialable value', () => {
    expect(phoneNumbers('02133945319 / ۰۲۱-۳۳۹۴۵۵۱۶')).toEqual([
      { label: '02133945319', tel: '02133945319' },
      { label: '۰۲۱-۳۳۹۴۵۵۱۶', tel: '02133945516' },
    ]);
    expect(phoneNumbers('')).toEqual([]);
  });
});

describe('entityMetaDescription', () => {
  it('turns emoji bullets into separators and keeps the name when nothing is left', () => {
    expect(entityMetaDescription('Code: 8\r\n🔸 Brass\r\n🔸 ۸ شاخه', 'x')).toBe('Code: 8 | Brass | ۸ شاخه');
    expect(entityMetaDescription('🔸', 'نام')).toBe('نام');
  });
});

describe('productJsonLd', () => {
  const base = {
    name: 'لامپ LED حبابی پارس شهاب',
    description: 'توضیح',
    path: '/product/pars-shahab-led-bulb-e27',
    images: [],
    brand: 'پارس شهاب',
  };

  it('creates a group when supported variant attributes identify distinct offers', () => {
    const offers = [
      { sku: 'A', priceToman: 10, availability: 'InStock' as const, path: `${base.path}?color=white` },
      { sku: 'B', priceToman: 12, availability: 'OutOfStock' as const, path: `${base.path}?color=black` },
    ];
    const variants = offers.map((offer, i) => ({ offer, properties: { color: i ? 'Black' : 'White' } }));
    const group = productPageJsonLd({ ...base, offers }, 'lighting-model', variants);
    expect(group).toMatchObject({
      '@type': 'ProductGroup', productGroupID: 'lighting-model', variesBy: ['https://schema.org/color'],
      hasVariant: [{ sku: 'A', color: 'White' }, { sku: 'B', color: 'Black', offers: { availability: 'https://schema.org/OutOfStock' } }],
    });
    expect(productPageJsonLd({ ...base, offers }, 'lighting-model', variants.map(({ offer }) => ({ offer, properties: { wattage: '9W' } })))['@type']).toBe('Product');
  });

  it('has one Offer per variant, in IRR (Toman × 10), with per-variant availability', () => {
    const ld = productJsonLd({
      ...base,
      offers: [
        { sku: 'PS-9W-3000', priceToman: 98_000, availability: 'InStock', path: '/product/x?wattage=9w&cct=3000k' },
        { sku: 'PS-9W-6500', priceToman: 98_000, availability: 'OutOfStock', path: '/product/x?wattage=9w&cct=6500k' },
      ],
    });

    expect(IRR_PER_TOMAN).toBe(10);
    expect(ld.offers).toHaveLength(2);
    expect(ld.offers?.[0]).toMatchObject({
      '@type': 'Offer',
      sku: 'PS-9W-3000',
      priceCurrency: 'IRR',
      price: 980_000,
      availability: 'https://schema.org/InStock',
    });
    expect(ld.offers?.[1].availability).toBe('https://schema.org/OutOfStock');
    expect(ld.offers?.[0].url).toMatch(/\/product\/x\?wattage=9w&cct=3000k$/);
    expect(ld.brand).toEqual({ '@type': 'Brand', name: 'پارس شهاب' });
  });

  it('marks archived products Discontinued', () => {
    const ld = productJsonLd({ ...base, offers: [{ sku: 'A', priceToman: 135_000, availability: 'Discontinued', path: base.path }] });

    expect(ld.offers?.[0].availability).toBe('https://schema.org/Discontinued');
  });

  it('never contains ratings or reviews', () => {
    const json = JSON.stringify(productJsonLd({ ...base, offers: [{ sku: 'A', priceToman: 1, availability: 'InStock', path: base.path }] }));

    expect(json).not.toMatch(/aggregateRating|AggregateRating|review/i);
  });

  it('omits a missing description instead of repeating the product name', () => {
    const ld = productJsonLd({ ...base, description: null, offers: [{ sku: 'A', priceToman: 1, availability: 'InStock', path: base.path }] });

    expect(ld).not.toHaveProperty('description');
  });
});

describe('entityMetaDescription', () => {
  it('uses the entity name when its own description is missing or blank', () => {
    expect(entityMetaDescription(null, 'لامپ LED')).toBe('لامپ LED');
    expect(entityMetaDescription('  ', 'لامپ LED')).toBe('لامپ LED');
  });

  it('preserves a real entity description', () => {
    expect(entityMetaDescription('روشنایی گرم برای اتاق', 'لامپ LED')).toBe('روشنایی گرم برای اتاق');
  });
});
