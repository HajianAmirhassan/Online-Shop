import type { Metadata } from 'next';
import { Suspense } from 'react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { addToCartAction } from '@/app/(shop)/cart/actions';
import { Alert } from '@/components/Alert';
import { Badge } from '@/components/Badge';
import { Breadcrumb } from '@/components/Breadcrumb';
import { Form, SubmitButton, TextField } from '@/components/form';
import { JsonLd } from '@/components/JsonLd';
import { Price } from '@/components/Price';
import { ProductGallery } from '@/components/ProductGallery';
import { SpecsTable, type SpecRow } from '@/components/SpecsTable';
import { VariantSelector } from '@/components/VariantSelector';
import { ProductCard, ProductCardsSkeleton } from '@/components/ProductCard';
import { getProduct, getProducts, relatedProducts, type ProductDetailDto, type VariantDto } from '@/lib/catalog';
import { messages } from '@/lib/messages';
import type { SearchParams } from '@/lib/paging';
import { absoluteUrl, entityMetaDescription, pageMetadata, productPageJsonLd, withSeoOverrides, type Availability } from '@/lib/seo';
import { getEntitySeo } from '@/lib/entity-seo';
import { CompareButton } from '@/components/CompareButton';
import { RecentlyViewed } from '@/components/RecentlyViewed';
import { ShareButton } from '@/components/ShareButton';
import { WishlistButton } from '@/components/WishlistButton';
import { ProductAssurances } from '@/components/ProductAssurances';
import { ReviewStars, ReviewsSection } from '@/components/ReviewsSection';
import { getProductReviews } from '@/lib/reviews';
import { FaqSection } from '@/components/FaqSection';
import { seoDefaults } from '@/lib/site-config';
import { getStoreInfo } from '@/lib/store-info';
import { getSiteConfig } from '@/lib/site-config';
import { variantFromParams, variantQuery } from '@/lib/variants';
import { formatNumber } from '@/lib/format';
import { reviewMessages } from '@/lib/review-messages';
import styles from './ProductView.module.css';
import { ProductViewCounter } from './ProductViewCounter';
import { getContentPage } from '@/lib/content';
import { t } from '@/lib/i18n/texts';

type Props = { slug: string; searchParams: SearchParams };

type RelatedProps = { categorySlug: string; parentSlug?: string; currentSlug: string; alternatives: boolean };

async function RelatedProducts({ categorySlug, parentSlug, currentSlug, alternatives }: RelatedProps) {
  const page = await getProducts({ category: categorySlug, pageSize: 5, inStock: alternatives }).catch(() => null);
  let items = relatedProducts(page?.items ?? [], currentSlug);
  if (alternatives && items.length < 4 && parentSlug) {
    const parentPage = await getProducts({ category: parentSlug, pageSize: 5, inStock: true }).catch(() => null);
    const seen = new Set(items.map((item) => item.slug));
    items = [...items, ...relatedProducts(parentPage?.items.filter((item) => !seen.has(item.slug)) ?? [], currentSlug, 4 - items.length)];
  }
  if (items.length === 0) return null;

  return (
    <section className="ui-stack" aria-labelledby="related-products-heading" data-reveal>
      <h2 id="related-products-heading" className="ui-heading-3">
        {alternatives ? messages.productAlternatives : messages.relatedProducts}
      </h2>
      <div className="ui-product-grid">
        {items.map((item) => (
          <ProductCard key={item.slug} product={item} />
        ))}
      </div>
    </section>
  );
}

function RelatedProductsSkeleton({ alternatives }: { alternatives: boolean }) {
  return (
    <section className="ui-stack" aria-labelledby="related-products-heading" aria-busy="true">
      <h2 id="related-products-heading" className="ui-heading-3">
        {alternatives ? messages.productAlternatives : messages.relatedProducts}
      </h2>
      <ProductCardsSkeleton count={4} />
    </section>
  );
}

export async function productMetadata({ slug }: Props): Promise<Metadata> {
  const product = await getProduct(slug);
  if (!product) return {};
  // Variant URLs (?wattage=…) canonicalize to the clean product URL. Archived products stay indexable.
  const [defaults, seo] = await Promise.all([seoDefaults(), getEntitySeo('product', slug)]);
  return pageMetadata(
    withSeoOverrides(
      {
        siteName: defaults.siteName,
        title: product.name,
        description: entityMetaDescription(product.description, [product.name, ...specRows(product, null).map((spec) => `${spec.label}: ${spec.value}`)].join(' | ')),
        path: product.path,
        image: product.images[0] ? absoluteUrl(product.images[0].url) : defaults.image,
      },
      seo,
    ),
  );
}

function specRows(product: ProductDetailDto, variant: VariantDto | null): SpecRow[] {
  const axisRows = product.axes.flatMap((axis) => {
    const value = axis.options.find((o) => o.slug === variant?.attributes[axis.code])?.value;
    return value ? [{ label: axis.name, value }] : [];
  });
  const specs = product.specs.map((spec) => ({ label: spec.name, value: spec.unit ? `${spec.value} ${spec.unit}` : spec.value }));
  return [
    ...(product.brand ? [{ label: messages.brandLabel, value: product.brand.name }] : []),
    ...axisRows,
    ...specs,
    ...(variant ? [{ label: messages.sku, value: variant.sku }] : []),
  ];
}

export async function ProductView({ slug, searchParams }: Props) {
  const [product, seo, reviews, storeInfo, { badges }, contactPage] = await Promise.all([getProduct(slug), getEntitySeo('product', slug), getProductReviews(slug), getStoreInfo(), getSiteConfig(), getContentPage('contact')]);
  if (!product) notFound();

  const basePath = product.path;
  const archived = product.status === 'archived';
  const variant = variantFromParams(product.axes, product.variants, searchParams);
  const rows = specRows(product, variant);
  const category = product.breadcrumb.at(-1);
  const alternatives = archived || !variant?.inStock;
  const related = category && (
    <Suspense fallback={<RelatedProductsSkeleton alternatives={alternatives} />}>
      <RelatedProducts categorySlug={category.slug} parentSlug={product.breadcrumb.at(-2)?.slug} currentSlug={product.slug} alternatives={alternatives} />
    </Suspense>
  );
  const availability = (v: VariantDto): Availability => (archived ? 'Discontinued' : v.inStock ? 'InStock' : 'OutOfStock');
  const variants = product.variants.map((v) => ({
    properties: Object.fromEntries(product.axes.map((axis) => [
      axis.code, axis.options.find((option) => option.slug === v.attributes[axis.code])?.value ?? '',
    ])),
    offer: {
      sku: v.sku, priceToman: v.price, availability: availability(v), path: `${basePath}${variantQuery(product.axes, v, product.variants)}`,
    },
  }));

  return (
    <div className={`ui-container ui-section ui-stack ${styles.page}`}>
      <JsonLd
        data={productPageJsonLd({
          name: product.name,
          description: product.description,
          path: basePath,
          images: product.images.map((image) => absoluteUrl(image.url)),
          brand: product.brand?.name,
          specs: product.specs.map((spec) => ({ name: spec.name, value: spec.unit ? `${spec.value} ${spec.unit}` : spec.value })),
          reviews,
          shippingFeeToman: storeInfo?.hasCityShippingRules ? null : storeInfo?.shippingFlatFee ?? null,
          freeShippingThresholdToman: storeInfo?.freeShippingThreshold,
          offers: variants.map((variant) => variant.offer),
        }, product.slug, variants)}
      />
      <Breadcrumb
        items={[
          { label: messages.home, href: '/' },
          ...product.breadcrumb.map((c) => ({ label: c.name, href: c.path })),
          { label: product.name },
        ]}
      />

      <div className="ui-product-layout">
        <ProductGallery images={product.images} name={product.name} />

        <div className={`ui-stack ${styles.detailsPanel}`}>
          <div className={styles.productHeader}>
            <h1 className={`ui-heading-2 ${styles.productTitle}`}>{product.name}</h1>
            <div className={styles.productMeta}>
              {product.brand && <p className={styles.brand}>{product.brand.name}</p>}
              <ProductViewCounter slug={product.slug} initialCount={product.viewCount} className={styles.viewCount} />
              {product.status === 'published' && (
                <a className={styles.reviewLink} href="#reviews">
                  {reviews.count > 0 ? (
                    <>
                      <ReviewStars rating={reviews.average} />
                      <span>{reviewMessages.summary(formatNumber(reviews.average), formatNumber(reviews.count))}</span>
                    </>
                  ) : (
                    reviewMessages.none
                  )}
                </a>
              )}
            </div>
          </div>

          {archived ? (
            <Alert variant="warning" heading={messages.discontinued}>
              <p>{messages.discontinuedNote}</p>
              {category && <Link href={category.path}>{messages.seeCategory(category.name)}</Link>}
            </Alert>
          ) : variant ? (
              <div className={styles.purchaseDetails}>
                {product.axes.length > 0 && (
                  <VariantSelector basePath={basePath} axes={product.axes} variants={product.variants} selected={variant} />
                )}
                <Price amount={variant.price} compareAt={variant.inStock ? variant.compareAtPrice : null} size="lg" />
                {variant.inStock ? (
                  <>
                    <Badge variant="success" className={styles.stock}>{messages.inStock}</Badge>
                    {/* A plain form posting to a Server Action: adds the selected variant with no JavaScript needed. */}
                    <Form action={addToCartAction} inline className={styles.mobilePurchase}>
                      <input type="hidden" name="variantId" value={variant.id} />
                      <div className={styles.mobilePrice}>
                        <Price amount={variant.price} showBadge={false} />
                      </div>
                      <TextField name="quantity" label={messages.quantity} defaultValue={1} inputMode="numeric" ltr autoComplete="off" maxLength={3} compact />
                      <SubmitButton>{messages.addToCart}</SubmitButton>
                    </Form>
                  </>
                ) : (
                  <>
                    <Badge className={styles.stock}>{messages.outOfStock}</Badge>
                    <div className={`${styles.mobilePurchase} ${styles.mobileUnavailable}`}>
                      <Price amount={variant.price} showBadge={false} />
                      <Badge>{messages.outOfStock}</Badge>
                    </div>
                  </>
                )}
              </div>
          ) : (
            <Badge>{messages.outOfStock}</Badge>
          )}

          <div className="ui-cluster">
            <WishlistButton slug={product.slug} returnTo={basePath} />
            <CompareButton slug={product.slug} returnTo={basePath} />
            <ShareButton title={product.name} url={absoluteUrl(basePath)} />
          </div>

          {!archived && <ProductAssurances info={storeInfo} badges={badges} paths={[product.path, ...product.breadcrumb.map((entry) => entry.path).reverse()]} />}
          {contactPage && <Link href={`${contactPage.path}#consultation`}>{t('shop.consultation-title')}</Link>}
        </div>
      </div>

      {alternatives && related}
      <div className={styles.info}>
        {rows.length > 0 && (
          <section aria-labelledby="specs" className={styles.infoCard}>
            <h2 id="specs" className="ui-heading-4">
              {messages.specs}
            </h2>
            <SpecsTable caption={messages.specs} rows={rows} />
          </section>
        )}
        {product.description && (
          <section aria-labelledby="desc" className={styles.infoCard}>
            <h2 id="desc" className="ui-heading-4">
              {messages.description}
            </h2>
            <p className={styles.descriptionText}>{product.description}</p>
          </section>
        )}
      </div>
      <FaqSection items={seo.faq} />
      {product.status === 'published' && <ReviewsSection productSlug={product.slug} reviews={reviews} />}
      {!alternatives && related}
      <Suspense>
        <RecentlyViewed exceptSlug={product.slug} />
      </Suspense>
    </div>
  );
}
