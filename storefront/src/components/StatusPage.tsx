import type { ReactNode } from 'react';
import { formatDigits } from '@/lib/format';
import { messages } from '@/lib/messages';
import { SearchBox } from './SearchBox';
import styles from './StatusPage.module.css';

/**
 * The shared body of every status page: 404, 410 (gone), 500 (error) and 503 (maintenance). The HTTP status itself comes from
 * Next or the proxy; this only renders what the visitor reads, so they always have a way on: the search box and some links.
 *
 * Deliberately not a `'use client'` module and never async, so the error boundaries (which must be client components) can
 * render it as well as the server-rendered pages.
 */
export function StatusPage({
  code,
  title,
  text,
  search = false,
  actions,
  links,
}: {
  code?: number;
  title: string;
  text?: string;
  /** The site search: useful on 404 and 410, pointless while the site or the API is down. */
  search?: boolean;
  actions?: ReactNode;
  /** "Useful links" — e.g. the categories a visitor who hit a dead URL probably wanted. */
  links?: ReactNode;
}) {
  return (
    <div className={`ui-container ui-section ${styles.root}`}>
      {code !== undefined && <p className={styles.code}>{messages.statusCode(formatDigits(code))}</p>}
      <h1 className={`ui-heading-2 ${styles.title}`}>{title}</h1>
      {text && <p className={styles.text}>{text}</p>}
      {search && (
        <div className={styles.search}>
          <SearchBox />
        </div>
      )}
      {actions && <div className={`ui-cluster ${styles.actions}`}>{actions}</div>}
      {links && (
        <div className={styles.divider}>
          <p className={styles.linksTitle}>{messages.usefulLinks}</p>
          <ul className={`ui-list ${styles.links}`}>{links}</ul>
        </div>
      )}
    </div>
  );
}
