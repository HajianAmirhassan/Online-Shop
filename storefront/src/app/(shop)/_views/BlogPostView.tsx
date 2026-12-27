import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { Breadcrumb } from '@/components/Breadcrumb';
import { JsonLd } from '@/components/JsonLd';
import { getBlogPost } from '@/lib/blog';
import { formatJalaliDate } from '@/lib/format';
import { renderMarkdown } from '@/lib/markdown';
import { messages } from '@/lib/messages';
import { absoluteUrl, entityMetaDescription, organizationJsonLd, pageMetadata, withSeoOverrides } from '@/lib/seo';
import { getEntitySeo } from '@/lib/entity-seo';
import { getSiteConfig, seoDefaults } from '@/lib/site-config';
import { categoriesForGuide } from '@/lib/related-guides';
import { getProduct, parseUtc } from '@/lib/catalog';
import { cardFromDetail } from '@/lib/home-products';
import { ProductCard } from '@/components/ProductCard';
import styles from '../blog/blog.module.css';

type Props = { slug: string };

export async function blogPostMetadata({ slug }: Props): Promise<Metadata> {
  const post = await getBlogPost(slug);
  if (!post) return {};
  const [defaults, seo] = await Promise.all([seoDefaults(), getEntitySeo('blogPost', slug)]);
  return pageMetadata(withSeoOverrides({
    title: post.title,
    description: entityMetaDescription(post.excerpt, post.title),
    path: post.path,
    type: 'article' as const,
    siteName: defaults.siteName,
    image: post.coverUrl ?? defaults.image,
    publishedTime: parseUtc(post.publishedAtUtc)?.toISOString(),
    modifiedTime: parseUtc(post.updatedAtUtc)?.toISOString(),
  }, seo));
}

async function RelatedArticleProducts({ slugs }: { slugs: readonly string[] }) {
  const products = (await Promise.all(slugs.map((slug) => getProduct(slug).catch(() => null))))
    .flatMap((product) => {
      const card = product && cardFromDetail(product);
      return card ? [card] : [];
    });
  if (!products.length) return null;

  return (
    <section className="ui-stack">
      <h2 className="ui-heading-3">{messages.relatedCatalog}</h2>
      <div className="ui-product-grid">{products.map((product) => <ProductCard key={product.slug} product={product} />)}</div>
    </section>
  );
}

export async function BlogPostView({ slug }: Props) {
  const post = await getBlogPost(slug);
  if (!post) notFound();

  const path = post.path;
  const crumbs = [{ label: messages.home, href: '/' }, { label: messages.blog, href: '/blog' }, { label: post.title }];
  const [{ theme, seo }, entitySeo, categories] = await Promise.all([
    getSiteConfig(), getEntitySeo('blogPost', slug), categoriesForGuide(slug).catch(() => []),
  ]);
  const organization = organizationJsonLd({ name: seo.siteName, logoUrl: theme.logo?.url });
  const imagePath = post.coverUrl ?? entitySeo.ogImageUrl ?? seo.defaultOgImage?.url;
  const image = imagePath ? absoluteUrl(imagePath) : undefined;
  const cover = post.coverUrl ?? entitySeo.ogImageUrl;
  const publishedTime = parseUtc(post.publishedAtUtc)?.toISOString();
  const linkedCategories = [...new Map([...(post.categories ?? []), ...categories].map((category) => [category.slug, category])).values()];

  return (
    <article className="ui-container ui-section ui-stack">
      <JsonLd
        data={{
          '@context': 'https://schema.org',
          '@type': 'BlogPosting',
          headline: post.title,
          description: post.excerpt,
          ...(image ? { image } : {}),
          datePublished: publishedTime,
          dateModified: parseUtc(post.updatedAtUtc)?.toISOString(),
          inLanguage: 'fa-IR',
          mainEntityOfPage: absoluteUrl(path),
          author: organization,
          publisher: organization,
        }}
      />
      <Breadcrumb items={crumbs} />
      <h1 className="ui-heading-2">{post.title}</h1>
      <time className={styles.date} dateTime={publishedTime}>
        {messages.publishedOn(formatJalaliDate(post.publishedAtUtc))}
      </time>
      {cover && (
        <div style={{ position: 'relative', aspectRatio: '16 / 9' }}>
          <Image src={cover} alt={post.title} fill sizes="(min-width: 1024px) 70vw, 100vw" loading="eager" fetchPriority="high"
            style={{ objectFit: 'contain' }} />
        </div>
      )}
      {/* Safe by construction: raw HTML is disabled and links are filtered (see lib/markdown.ts). */}
      <div className={`ui-prose ${styles.body}`} dangerouslySetInnerHTML={{ __html: renderMarkdown(post.body) }} />
      {linkedCategories.length > 0 && (
        <section className="ui-stack" aria-labelledby="guide-categories">
          <h2 id="guide-categories" className="ui-heading-3">{messages.categories}</h2>
          <ul className="ui-cluster">
            {linkedCategories.map((category) => <li key={category.slug}><Link href={category.path}>{category.name}</Link></li>)}
          </ul>
        </section>
      )}
      {!!post.productSlugs?.length && (
        <Suspense fallback={null}>
          <RelatedArticleProducts slugs={post.productSlugs} />
        </Suspense>
      )}
    </article>
  );
}
