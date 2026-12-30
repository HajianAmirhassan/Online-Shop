import type { ReactNode } from 'react';
import styles from './HomeExperience.module.css';
import { messages } from '@/lib/messages';

/** Scroll-driven motion progressively enhances the page; content stays visible without JS and is skipped for prefers-reduced-motion. */
export function HomeExperience({ children, showBackTop = true, motion = true }: { children: ReactNode; showBackTop?: boolean; motion?: boolean }) {
  return (
    <div className={styles.home} data-home-motion={motion ? '' : undefined}>
      {motion && <div className={styles.progress} aria-hidden="true" />}
      {children}
      {showBackTop && <a className={styles.backTop} href="#home-start">{messages.homeBackTop} ↑</a>}
    </div>
  );
}
