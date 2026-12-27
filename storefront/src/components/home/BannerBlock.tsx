import Image from 'next/image';
import Link from 'next/link';
import { Icon } from '@/components/Icon';
import type { HomeBlock } from '@/lib/site-config';
import { messages } from '@/lib/messages';
import styles from './BannerBlock.module.css';

type Data = Extract<HomeBlock, { type: 'banner' }>['data'];

export function BannerBlock({ data, headingId, cinematic = false }: { data: Data; headingId: string; cinematic?: boolean }) {
  const external = data.link && /^https:/i.test(data.link);
  const hasCopy = Boolean(data.title || data.text || (data.link && data.linkLabel));
  const sizes = cinematic ? '(min-width: 1280px) 48rem, (min-width: 960px) 60vw, 100vw'
    : hasCopy ? '(min-width: 1280px) 48rem, (min-width: 768px) 60vw, 100vw' : '(min-width: 1280px) 80rem, 100vw';
  const image = <Image src={data.image.url} alt={data.alt} fill sizes={sizes} />;
  const picture = (
    <span className={`${styles.frame} ${styles[data.height]}`}>
      {cinematic ? <span className={styles.sceneImage} data-scene-image>{image}</span> : image}
    </span>
  );
  if (hasCopy) {
    const label = <>{data.linkLabel || messages.viewAll}<Icon name="chevron-end" /></>;
    return (
      <section className="ui-container ui-section" aria-labelledby={data.title ? headingId : undefined}>
        <div className={cinematic ? styles.story : styles.banner}>
          {picture}
          <div className={styles.copy}>
            {data.title && <h2 id={headingId} className="ui-heading-3">{data.title}</h2>}
            {data.text && <p>{data.text}</p>}
            {data.link && (external
              ? <a className={styles.cta} href={data.link} rel="noopener noreferrer nofollow" target="_blank">{label}</a>
              : <Link className={styles.cta} href={data.link}>{label}</Link>)}
          </div>
        </div>
      </section>
    );
  }
  return (
    <section className="ui-container ui-section">
      {data.link ? (
        external ? (
          <a className={styles.link} href={data.link} rel="noopener noreferrer nofollow" target="_blank">
            {picture}
          </a>
        ) : (
          <Link className={styles.link} href={data.link}>
            {picture}
          </Link>
        )
      ) : (
        picture
      )}
    </section>
  );
}
