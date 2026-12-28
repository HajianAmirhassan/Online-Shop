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

/** Tiles store a category slug; the link is that category's CURRENT path, so a renamed path never breaks the home page. */
export async function CategoryTilesBlock({ data, headingId }: { data: Data; headingId: string }) {
  const paths = categoryPaths(await getCategoryTree().catch(() => []));
  return (
    <section className="ui-container ui-section" aria-labelledby={headingId}>
      <h2 id={headingId} className="ui-heading-3">
        {data.title || messages.categories}
      </h2>
      <ul className={styles.tiles}>
        {data.items.map((item) => {
          const image = item.imageUrl || CATEGORY_PHOTOS[item.slug];
          return (
            <li key={item.slug} data-home-card>
              <Link className={styles.tile} href={paths.get(item.slug) ?? `/category/${item.slug}`}>
                <span className={styles.media}>
                  {image ? (
                    <Image className={styles.image} src={image} alt="" fill sizes="(min-width: 1280px) 400px, (min-width: 640px) 33vw, 50vw" />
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
      </ul>
    </section>
  );
}

export function CategoryTilesSkeleton({ data, headingId }: { data: Data; headingId: string }) {
  return (
    <section className="ui-container ui-section" aria-labelledby={`${headingId}-loading`} aria-busy="true">
      <h2 id={`${headingId}-loading`} className="ui-heading-3">
        {data.title || messages.categories}
      </h2>
      <ul className={styles.tiles} aria-hidden="true">
        {data.items.map((item) => (
          <li key={item.slug} className={styles.tile}>
            <span className={`${styles.media} ${styles.skeleton}`} />
            <span className={styles.label}>{item.label}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
