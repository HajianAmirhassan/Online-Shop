import Image from 'next/image';
import Link from 'next/link';
import type { HomeBlock } from '@/lib/site-config';
import { messages } from '@/lib/messages';
import styles from './BannerBlock.module.css';

type Data = Extract<HomeBlock, { type: 'banner' }>['data'];

export function BannerBlock({ data, headingId }: { data: Data; headingId: string }) {
  const external = data.link && /^https:/i.test(data.link);
  const picture = (
    <span className={`${styles.frame} ${styles[data.height]}`}>
      <Image src={data.image.url} alt={data.alt} fill sizes="(min-width: 1280px) 80rem, 100vw" />
    </span>
  );
  if (data.title || data.text || (data.link && data.linkLabel)) {
    const label = data.linkLabel || messages.viewAll;
    return (
      <section className="ui-container ui-section" aria-labelledby={data.title ? headingId : undefined}>
        <div className={styles.banner}>
          {picture}
          <div className={styles.copy}>
            {data.title && <h2 id={headingId} className="ui-heading-3">{data.title}</h2>}
            {data.text && <p>{data.text}</p>}
            {data.link && (external
              ? <a href={data.link} rel="noopener noreferrer nofollow" target="_blank">{label}</a>
              : <Link href={data.link}>{label}</Link>)}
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
