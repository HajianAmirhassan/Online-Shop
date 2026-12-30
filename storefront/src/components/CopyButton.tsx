'use client';

import { useState } from 'react';
import { Button } from '@/components/Button';
import { t } from '@/lib/i18n/texts';

/** Copies one value (card number, tracking number); `label` names it for screen readers. */
export function CopyButton({ value, label }: { value: string; label: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // The browser refused the clipboard: the value is on the page and can be selected.
    }
  };
  return (
    <Button type="button" variant="secondary" size="sm" onClick={copy}>
      <span aria-live="polite">{copied ? t('shop.copied') : t('shop.copy')}</span>
      <span className="ui-visually-hidden"> {label}</span>
    </Button>
  );
}
