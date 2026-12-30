import type { CSSProperties, ReactNode } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { Icon } from '@/components/Icon';
import { categoryPaths, getCategoryTree } from '@/lib/catalog';
import { messages } from '@/lib/messages';
import type { HomeBlock } from '@/lib/site-config';
import styles from './CategoryTilesBlock.module.css';

type Data = Extract<HomeBlock, { type: 'categoryTiles' }>['data'];

const CATEGORY_PHOTOS: Readonly<Record<string, string>> = {
  lamps: '/home/lamps.webp',
  chandeliers: '/home/gallery.webp',
  'wall-lights': '/home/interior.webp',
};

/** From three categories on, the block is a pinned scene whose photos travel sideways with the scroll (CSS only). */
export const isScene = (data: Data, motion: boolean) => motion && data.items.length >= 3;

function TilesShell({ data, motion, headingId, busy, children }: { data: Data; motion: boolean; headingId: string; busy?: boolean; children: ReactNode }) {
  const scene = isScene(data, motion);
  const heading = <h2 id={headingId} className="ui-heading-3">{data.title || messages.categories}</h2>;
  const tiles = <ul className={styles.tiles} aria-hidden={busy}>{children}</ul>;
  if (!scene) return <section className="ui-container ui-section" aria-labelledby={headingId} aria-busy={busy}>{heading}{tiles}</section>;
  return (
    <section className={styles.scene} style={{ '--count': data.items.length } as CSSProperties} aria-labelledby={headingId} aria-busy={busy}>
      <p className={styles.ribbon} aria-hidden="true">
        {[...data.items, ...data.items].map((item, i) => <span key={i}>{item.label}</span>)}
      </p>
      <div className={`ui-container ${styles.stage}`}>
        <div className={styles.bar}>{heading}</div>
        {tiles}
      </div>
    </section>
  );
}

/** Tiles store a category slug; the link is that category's CURRENT path, so a renamed path never breaks the home page. */
export async function CategoryTilesBlock({ data, motion, headingId }: { data: Data; motion: boolean; headingId: string }) {
  const paths = categoryPaths(await getCategoryTree().catch(() => []));
  return (
    <TilesShell data={data} motion={motion} headingId={headingId}>
        {data.items.map((item) => {
          const image = item.imageUrl || CATEGORY_PHOTOS[item.slug];
          return (
            <li key={item.slug} data-home-card={isScene(data, motion) ? undefined : ''}>
              <Link className={styles.tile} draggable={false} href={paths.get(item.slug) ?? `/category/${item.slug}`}>
                <span className={styles.media}>
                  {image ? (
                    <Image className={styles.image} src={image} alt="" fill sizes={isScene(data, motion) ? '(min-width: 1024px) 60vw, 100vw' : '(min-width: 1280px) 400px, (min-width: 640px) 33vw, 50vw'} />
                  ) : <span className={styles.placeholder}><Icon name="image" /></span>}
                </span>
                <span className={styles.label}>
                  {item.label}
                  <span className={styles.arrow}><Icon name="chevron-end" /></span>
                </span>
              </Link>
            </li>
          );
        })}
    </TilesShell>
  );
}

export function CategoryTilesSkeleton({ data, motion, headingId }: { data: Data; motion: boolean; headingId: string }) {
  return (
    <TilesShell data={data} motion={motion} headingId={`${headingId}-loading`} busy>
        {data.items.map((item) => (
          <li key={item.slug} className={styles.tile}>
            <span className={`${styles.media} ${styles.skeleton}`} />
            <span className={styles.label}>{item.label}</span>
          </li>
        ))}
    </TilesShell>
  );
}
