'use client';

import { useRef, type ReactNode } from 'react';
import styles from './HomeExperience.module.css';
import { messages } from '@/lib/messages';
import { useHomeMotion } from './useHomeMotion';

/** Scroll-driven motion progressively enhances the page; content stays visible without JS and is skipped for prefers-reduced-motion. */
export function HomeExperience({ children, showBackTop = true }: { children: ReactNode; showBackTop?: boolean }) {
  const root = useRef<HTMLDivElement>(null);
  useHomeMotion(root);
  return (
    <div ref={root} className={styles.home}>
      <div className={styles.progress} aria-hidden="true" />
      {children}
      {showBackTop && <a className={styles.backTop} href="#home-start">{messages.homeBackTop} ↑</a>}
    </div>
  );
}
