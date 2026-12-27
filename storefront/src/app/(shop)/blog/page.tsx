import type { Metadata } from 'next';
import Link from 'next/link';
import Image from 'next/image';
import { notFound, permanentRedirect } from 'next/navigation';
import { Pagination } from '@/components/Pagination';
import { getBlogList } from '@/lib/blog';
import { formatJalaliDate } from '@/lib/format';
import { messages } from '@/lib/messages';
import { isPageInRange, pageOneRedirect, parsePageParam, type SearchParams } from '@/lib/paging';
import { pageMetadata } from '@/lib/seo';
import { seoDefaults } from '@/lib/site-config';
import styles from './blog.module.css';

type Props = { searchParams: Promise<SearchParams> };

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const query = await searchParams;
  const page = typeof query.page === 'string' || query.page === undefined ? parsePageParam(query.page) : null;
  if (page === null) notFound();
  const collections = query.collections === '1';
  const [defaults, list] = await Promise.all([seoDefaults(), getBlogList(page, collections)]);
  if (!isPageInRange(page, list.totalPages)) notFound();
  const title = collections ? messages.collectionsTitle : messages.blogTitle;
  const params = new URLSearchParams(collections ? { collections: '1' } : {});
  if (page && page > 1) params.set('page', String(page));
  return pageMetadata({
    siteName: defaults.siteName,
    image: defaults.image,
    title: page && page > 1 ? messages.blogPageTitle(title, String(page)) : title,
    description: messages.blogDescription,
    path: params.size ? `/blog?${params}` : '/blog',
    ...(list.total === 0 ? { noindex: 'follow', canonical: false } as const : {}),
  });
}

export default async function BlogListPage({ searchParams }: Props) {
  const query = await searchParams;
  const redirectTo = pageOneRedirect('/blog', query);
  if (redirectTo) permanentRedirect(redirectTo);

  const page = typeof query.page === 'string' || query.page === undefined ? parsePageParam(query.page) : null;
  if (page === null) notFound();
  const collections = query.collections === '1';
  const list = await getBlogList(page, collections);
  if (!isPageInRange(page, list.totalPages)) notFound();

  return (
    <div className="ui-container ui-section ui-stack">
      <h1 className="ui-heading-2">{collections ? messages.collectionsTitle : messages.blogTitle}</h1>
      <nav className="ui-cluster">
        <Link href="/blog" aria-current={!collections ? 'page' : undefined}>{messages.blogTitle}</Link>
        <Link href="/blog?collections=1" aria-current={collections ? 'page' : undefined}>{messages.collectionsTitle}</Link>
      </nav>
      {list.items.length === 0 ? (
        <p>{messages.blogEmpty}</p>
      ) : (
        <ul className={styles.list}>
          {list.items.map((post) => (
            <li key={post.slug} className={styles.card}>
              {post.coverUrl && <Link href={post.path} className={styles.cover}><Image src={post.coverUrl} alt={post.title} fill sizes="(min-width: 768px) 48rem, 100vw" /></Link>}
              <h2 className="ui-heading-4">
                <Link href={post.path}>{post.title}</Link>
              </h2>
              <time className={styles.date} dateTime={post.publishedAtUtc}>
                {messages.publishedOn(formatJalaliDate(post.publishedAtUtc))}
              </time>
              <p className={styles.excerpt}>{post.excerpt}</p>
              <Link href={post.path} className={styles.more}>
                {messages.readMore}
              </Link>
            </li>
          ))}
        </ul>
      )}
      <Pagination page={list.page} pageCount={list.totalPages} basePath="/blog" query={collections ? { collections: '1' } : {}} />
    </div>
  );
}
