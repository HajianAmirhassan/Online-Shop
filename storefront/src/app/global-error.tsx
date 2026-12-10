'use client';

import { Button } from '@/components/Button';
import { messages } from '@/lib/messages';
import styles from './global-error.module.css';
import './globals.css';

/**
 * The root layout itself failed (it reads the site configuration from the API), so this renders its own document — which
 * means it must import the stylesheet too, and cannot reuse `StatusPage` (no shop chrome, no router-backed search).
 * No inline `style` attributes: the CSP allows none (see lib/csp).
 */
export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="fa" dir="rtl">
      <body>
        <meta name="robots" content="noindex" />
        <main className={styles.page}>
          <div className={`ui-surface ${styles.card}`}>
            <h1 className="ui-heading-3">{messages.unavailableTitle}</h1>
            <p className={styles.text}>{messages.unavailableText}</p>
            <Button type="button" onClick={reset}>
              {messages.retry}
            </Button>
          </div>
        </main>
      </body>
    </html>
  );
}
