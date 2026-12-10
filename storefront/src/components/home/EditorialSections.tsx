import Image from 'next/image';
import Link from 'next/link';
import { ProductCard } from '@/components/ProductCard';
import { Icon } from '@/components/Icon';
import { getProducts } from '@/lib/catalog';
import { messages } from '@/lib/messages';
import { renderMarkdown } from '@/lib/markdown';
import styles from './EditorialSections.module.css';

export async function FeaturedSelection() {
  const page = await getProducts({ inStock: true, pageSize: 60 });
  const products = page?.items.filter((product) => product.imageUrl).slice(0, 4) ?? [];
  if (!products.length) return null;
  return <section className={`ui-container ${styles.section}`} aria-labelledby="home-featured">
    <div className={styles.head}><div><p className={styles.eyebrow}>{messages.homeSelectionEyebrow}</p><h2 id="home-featured">{messages.featuredProducts}</h2></div><Link href="/search">{messages.viewAll}<Icon name="chevron-start" /></Link></div>
    <div className={`${styles.products} ${products.length === 1 ? styles.spotlight : ''}`}>{products.map((product) => <ProductCard key={product.slug} product={product} />)}{products.length === 1 && <div className={styles.selectionCopy}><p className={styles.eyebrow}>{messages.homeSelectionEyebrow}</p><h3>{products[0].name}</h3><p>{messages.homeSelectionText}</p><Link href={products[0].path}>{messages.homeSelectionDetails}<Icon name="chevron-start" /></Link></div>}</div>
  </section>;
}

export function LightingScene() {
  return <section className={`ui-container ${styles.section}`} aria-labelledby="home-scene">
    <div className={styles.scene}>
      <div className={styles.photo}><Image src="/home/interior.webp" alt={messages.homeSceneAlt} fill sizes="(min-width: 900px) 60vw, 100vw" /></div>
      <div className={styles.sceneCopy}><p className={styles.eyebrow}>{messages.homeSceneEyebrow}</p><h2 id="home-scene">{messages.homeSceneTitle}</h2><p>{messages.homeSceneText}</p><Link href="/search">{messages.homeDiscover}<Icon name="chevron-start" /></Link><small>{messages.homeHeritage}</small></div>
    </div>
  </section>;
}

export function TrustText({ heading, body, headingId }: { heading: string; body: string; headingId: string }) {
  const lines = body.split(/\r?\n/).filter((line) => line.trim());
  const list = lines.length > 0 && lines.every((line) => /^\s*[-*] /.test(line));
  return <section className={`ui-container ${styles.section}`} aria-labelledby={heading ? headingId : undefined}>
    {heading && <div className={styles.head}><h2 id={headingId}>{heading}</h2></div>}
    {list ? <ul className={styles.trust}>{lines.map((line, i) => <li key={i}><span className={styles.trustIcon}><Icon name={(['shield-check', 'home', 'truck'] as const)[i % 3]} /></span><div className="ui-prose" dangerouslySetInnerHTML={{ __html: renderMarkdown(line.replace(/^\s*[-*] /, '')) }} /></li>)}</ul> : <div className="ui-prose" dangerouslySetInnerHTML={{ __html: renderMarkdown(body) }} />}
  </section>;
}
