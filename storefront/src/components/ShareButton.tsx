'use client';

import { useState } from 'react';
import { Button } from '@/components/Button';
import { t } from '@/lib/i18n/texts';

/** The device's share sheet where there is one, otherwise the link goes to the clipboard. */
export function ShareButton({ title, url }: { title: string; url: string }) {
  const [copied, setCopied] = useState(false);
  const share = async () => {
    try {
      if (navigator.share) {
        await navigator.share({ title, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // The visitor closed the share sheet, or the browser refused the clipboard: nothing to do.
    }
  };
  return (
    <Button type="button" variant="secondary" onClick={share}>
      <span aria-live="polite">{copied ? t('shop.share-copied') : t('shop.share')}</span>
    </Button>
  );
}
