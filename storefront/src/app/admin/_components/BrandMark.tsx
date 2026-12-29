import Image from 'next/image';
import { Icon } from '@/components/Icon';
import { getSiteConfig } from '@/lib/site-config';
import styles from '../admin.module.css';

/** The shop's published icon (favicon) next to the panel's title; a neutral icon while the shop has none. */
export async function BrandMark() {
  const { theme } = await getSiteConfig();
  return (
    <span className={styles.brandMark}>
      {theme.favicon ? <Image src="/site-icon/192" alt="" width={44} height={44} unoptimized /> : <Icon name="home" />}
    </span>
  );
}
