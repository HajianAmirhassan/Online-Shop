import type { ReactNode } from 'react';
import { formatDigits } from '@/lib/format';
import { adminMessages } from '@/lib/admin/messages';
import styles from './AdminStatus.module.css';

/**
 * The admin panel's status screens — not found, no permission, failed to load. One card, the reason in plain words and a way
 * back, matching the panel's own surfaces.
 *
 * Deliberately not a `'use client'` module and never async, so `error.tsx` (which must be a client component) can use it too.
 */
export function AdminStatus({ code, title, text, actions }: { code?: number; title: string; text: string; actions?: ReactNode }) {
  return (
    <main className={styles.page}>
      <div className={`ui-surface ${styles.card}`}>
        {code !== undefined && <p className={styles.code}>{adminMessages.statusCode(formatDigits(code))}</p>}
        <h1 className={`ui-heading-3 ${styles.title}`}>{title}</h1>
        <p className={styles.text}>{text}</p>
        {actions && <div className={`ui-cluster ${styles.actions}`}>{actions}</div>}
      </div>
    </main>
  );
}
