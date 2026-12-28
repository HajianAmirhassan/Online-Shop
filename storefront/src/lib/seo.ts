import type { Metadata } from 'next';
import type { EntitySeo } from './entity-seo';
import { messages } from './messages';
import { phoneNumbers } from './format';

/** Single source of truth for site-wide SEO values. Override per environment with env vars. */
export const site = {
  get name() {
    return messages.defaultSiteName;
  },
  get description() {
    return messages.defaultSiteDescription;
  },
  /** Absolute public origin, no trailing slash. Needed for canonical URLs, sitemap and JSON-LD. */
  url: (process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000').replace(/\/$/, ''),
  locale: 'fa_IR',
  currency: 'IRR',
};

export const absoluteUrl = (path: string) => `${site.url}${path.startsWith('/') ? path : `/${path}`}`;

/** A factual entity name is preferable to inheriting the site's generic description when an entity has no summary. */
export function entityMetaDescription(description: string | null | undefined, name: string): string {
  // Emoji used as list bullets would fill the search snippet: they become separators.
  const plain = description?.replace(/\s*[\p{Extended_Pictographic}\u{FE0F}]+\s*/gu, ' | ').replace(/^[\s|]+|[\s|]+$/g, '').replace(/\s+/g, ' ');
  const text = plain || name;
  return text.length > 160 ? `${text.slice(0, 159).trimEnd()}…` : text;
}

interface PageMetaInput {
  title: string;
  description?: string;
  /** Path starting with "/", used for the canonical link. */
  path: string;
  image?: string | null;
  type?: 'website' | 'article';
  publishedTime?: string;
  modifiedTime?: string;
  /**
   * Keep a page out of the index. `true`: noindex, nofollow (cart, account, search). `'follow'`: noindex, follow,
   * for filtered/sorted listings whose links should still be crawled.
   */
  noindex?: boolean | 'follow';
  /** The configured site name (SEO defaults); falls back to the built-in one. */
  siteName?: string;
  /** Emit a canonical link (default). Off for noindex listings: noindex must not be mixed with a cross-page canonical. */
  canonical?: boolean;
}

/** Builds title, description, canonical, Open Graph and Twitter tags in one place. */
export function pageMetadata({
  title, description, path, image, type = 'website', publishedTime, modifiedTime, noindex, canonical = true, siteName,
}: PageMetaInput): Metadata {
  const url = absoluteUrl(path);
  // A link shared with no picture of its own still shows the shop's logo.
  const shareImage = image?.startsWith('/') ? absoluteUrl(image) : image || absoluteUrl(FALLBACK_LOGO_PATH);
  return {
    title,
    ...(canonical ? { alternates: { canonical: url } } : {}),
    ...(noindex ? { robots: { index: false, follow: noindex === 'follow' } } : {}),
    ...(description ? { description } : {}),
    openGraph: {
      title,
      ...(description ? { description } : {}),
      url,
      siteName: siteName ?? site.name,
      locale: site.locale,
      ...(type === 'article' ? { type, publishedTime, modifiedTime } : { type }),
      images: [{ url: shareImage }],
    },
    twitter: { card: image ? 'summary_large_image' : 'summary', title, ...(description ? { description } : {}), images: [shareImage] },
  };
}

/** The built-in logo, served from the storefront's own public assets, used until a site logo is uploaded. */
const FALLBACK_LOGO_PATH = '/brand/logo.png';
const organizationId = absoluteUrl('/#organization');

export function organizationJsonLd(options?: { name?: string; logoUrl?: string | null; sameAs?: readonly string[]; returnPolicyPath?: string | null }) {
  const sameAs = (options?.sameAs ?? []).filter(Boolean);
  return {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    '@id': organizationId,
    name: options?.name ?? site.name,
    url: absoluteUrl('/'),
    logo: absoluteUrl(options?.logoUrl ?? FALLBACK_LOGO_PATH),
    ...(sameAs.length > 0 ? { sameAs } : {}),
    ...(options?.returnPolicyPath ? {
      hasMerchantReturnPolicy: { '@type': 'MerchantReturnPolicy', merchantReturnLink: absoluteUrl(options.returnPolicyPath) },
    } : {}),
  };
}

export function websiteJsonLd(name = site.name) {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name,
    url: absoluteUrl('/'),
    inLanguage: 'fa-IR',
    publisher: { '@id': organizationId },
  };
}

export function breadcrumbJsonLd(items: readonly { label: string; href?: string }[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: item.label,
      ...(item.href ? { item: absoluteUrl(item.href) } : {}),
    })),
  };
}

/** Prices are stored in Toman; schema.org needs an ISO 4217 code, and Toman has none: 1 Toman = 10 Rial (IRR). */
export const IRR_PER_TOMAN = 10;

export type Availability = 'InStock' | 'OutOfStock' | 'Discontinued';

export interface OfferInput {
  sku: string;
  /** Toman, as everywhere else in the shop. Converted to IRR for the structured data. */
  priceToman: number;
  availability: Availability;
  /** Product URL that preselects this variant. */
  path: string;
}

export interface ReviewsInput {
  count: number;
  average: number;
  items: readonly { name: string; rating: number; text: string; createdAtUtc: string }[];
}

interface ProductJsonLdInput {
  name: string;
  description?: string | null;
  path: string;
  images: readonly string[];
  brand?: string | null;
  specs?: readonly { name: string; value: string }[];
  offers: readonly OfferInput[];
  /** Approved reviews only. Rating and Review are emitted only when there is at least one: never invented, never seeded. */
  reviews?: ReviewsInput;
  /** The store's real, admin-configured flat shipping fee (Toman), omitted when unknown. */
  shippingFeeToman?: number | null;
  freeShippingThresholdToman?: number | null;
}

const GROUP_PROPERTIES = new Set(['color', 'size', 'material', 'pattern']);

/** Google supports only specific variant properties. Emit a group when the stored axes identify every variant. */
export function productPageJsonLd(
  input: ProductJsonLdInput,
  groupId: string,
  variants: readonly { properties: Record<string, string>; offer: OfferInput }[],
) {
  const product = productJsonLd(input);
  const keys = Object.keys(variants[0]?.properties ?? {});
  const paths = new Set(variants.map((variant) => variant.offer.path));
  const combinations = new Set(variants.map(({ properties }) => JSON.stringify(keys.map((key) => properties[key]))));
  if (variants.length < 2 || paths.size !== variants.length || !keys.length
    || combinations.size !== variants.length
    || keys.some((key) => !GROUP_PROPERTIES.has(key))
    || variants.some(({ properties }) => Object.keys(properties).length !== keys.length || keys.some((key) => !properties[key]))) {
    return product;
  }

  const { offers: _offers, sku: _sku, ...common } = product;
  return {
    ...common,
    '@type': 'ProductGroup',
    productGroupID: groupId,
    variesBy: keys.map((key) => `https://schema.org/${key}`),
    hasVariant: variants.map(({ properties, offer }) => ({
      '@type': 'Product',
      name: `${input.name} – ${keys.map((key) => properties[key]).join(' / ')}`,
      sku: offer.sku,
      url: absoluteUrl(offer.path),
      ...(input.images.length ? { image: input.images } : {}),
      ...properties,
      offers: product.offers?.find((item) => item.sku === offer.sku),
    })),
  };
}

/** The date part of a UTC timestamp from the API (it has no zone suffix). */
const isoDate = (utc: string) => utc.slice(0, 10);

/**
 * Product with one Offer per variant. `aggregateRating` and `review` appear only when the product has at least one APPROVED
 * review (the caller passes only those): invented ratings in structured data violate Google's guidelines, so with none there is
 * no rating at all.
 */
export function productJsonLd(p: ProductJsonLdInput) {
  return {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: p.name,
    ...(p.description ? { description: p.description } : {}),
    url: absoluteUrl(p.path),
    ...(p.images.length > 0 ? { image: p.images } : {}),
    ...(p.offers.length === 1 ? { sku: p.offers[0].sku } : {}),
    ...(p.brand ? { brand: { '@type': 'Brand', name: p.brand } } : {}),
    ...(p.specs?.length ? { additionalProperty: p.specs.map(({ name, value }) => ({ '@type': 'PropertyValue', name, value })) } : {}),
    ...(p.reviews && p.reviews.count > 0
      ? {
          aggregateRating: { '@type': 'AggregateRating', ratingValue: p.reviews.average, reviewCount: p.reviews.count, bestRating: 5, worstRating: 1 },
          review: p.reviews.items.slice(0, 10).map((r) => ({
            '@type': 'Review',
            author: { '@type': 'Person', name: r.name },
            datePublished: isoDate(r.createdAtUtc),
            reviewBody: r.text,
            reviewRating: { '@type': 'Rating', ratingValue: r.rating, bestRating: 5, worstRating: 1 },
          })),
        }
      : {}),
    ...(p.offers.length > 0
      ? {
          offers: p.offers.map((offer) => ({
            '@type': 'Offer',
            sku: offer.sku,
            url: absoluteUrl(offer.path),
            priceCurrency: site.currency,
            price: offer.priceToman * IRR_PER_TOMAN,
            availability: `https://schema.org/${offer.availability}`,
            itemCondition: 'https://schema.org/NewCondition',
            ...(p.shippingFeeToman != null
              ? {
                  shippingDetails: {
                    '@type': 'OfferShippingDetails',
                    shippingRate: {
                      '@type': 'MonetaryAmount',
                      value: p.freeShippingThresholdToman != null && offer.priceToman >= p.freeShippingThresholdToman
                        ? 0 : p.shippingFeeToman * IRR_PER_TOMAN,
                      currency: site.currency,
                    },
                    shippingDestination: { '@type': 'DefinedRegion', addressCountry: 'IR' },
                  },
                }
              : {}),
          })),
        }
      : {}),
  };
}

export interface ContactInfo {
  name?: string;
  phone: string;
  address: string;
  /** Instagram handle without the @. */
  instagram: string;
}

/**
 * Structured data for the home and contact pages: a Store (a LocalBusiness subtype) only when a street address is
 * set (it needs one to be valid), otherwise a plain Organization with a customer-service phone. `openingHours` is
 * omitted because the settings only store free-text hours, not a structured schedule; geo is never invented and
 * left out since no coordinates are stored anywhere. Empty fields are left out, never invented.
 */
export function contactJsonLd(info: ContactInfo) {
  const address = info.address.trim();
  const phone = phoneNumbers(info.phone)[0]?.label ?? '';
  const base = {
    '@context': 'https://schema.org',
    '@type': address ? 'Store' : 'Organization',
    '@id': organizationId,
    name: info.name ?? site.name,
    url: absoluteUrl('/'),
  };
  return {
    ...base,
    ...(phone && address ? { telephone: phone } : {}),
    ...(phone && !address ? { contactPoint: { '@type': 'ContactPoint', telephone: phone, contactType: 'customer service', availableLanguage: 'fa' } } : {}),
    ...(address ? { address: { '@type': 'PostalAddress', streetAddress: address, addressCountry: 'IR' } } : {}),
    ...(info.instagram ? { sameAs: [`https://www.instagram.com/${info.instagram}/`] } : {}),
  };
}

/**
 * The admin's overrides on top of the generated metadata: a filled title / description / share image replaces the default, a
 * noindex toggle keeps the page out of the index (links still followed). Empty fields change nothing.
 */
export function withSeoOverrides<T extends { title: string; description: string; image?: string | null; noindex?: boolean | 'follow' }>(input: T, seo: EntitySeo): T {
  return {
    ...input,
    title: seo.title ?? input.title,
    description: seo.description ?? input.description,
    image: seo.ogImageUrl ? absoluteUrl(seo.ogImageUrl) : input.image,
    noindex: seo.noIndex ? input.noindex || 'follow' : input.noindex,
  };
}

/** A category/listing page: its products as an ItemList, position = on-page order. Null when the page has none. */
export function collectionPageJsonLd(items: readonly { name: string; path: string }[]) {
  if (items.length === 0) return null;
  return {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    mainEntity: {
      '@type': 'ItemList',
      itemListElement: items.map((item, index) => ({
        '@type': 'ListItem',
        position: index + 1,
        url: absoluteUrl(item.path),
        name: item.name,
      })),
    },
  };
}

/** FAQPage for a product's or category's questions; null when there are none (an empty FAQPage is invalid). */
export function faqJsonLd(items: readonly { question: string; answer: string }[]) {
  if (items.length === 0) return null;
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: items.map((item) => ({
      '@type': 'Question',
      name: item.question,
      acceptedAnswer: { '@type': 'Answer', text: item.answer },
    })),
  };
}
