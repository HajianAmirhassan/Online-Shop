'use client';

import { useEffect, useRef, useState } from 'react';
import { registerProductViewAction } from './product-view-actions';
import { formatNumber } from '@/lib/format';
import { rememberViewed } from '@/lib/recently-viewed';
import { messages } from '@/lib/messages';

export function ProductViewCounter({ slug, initialCount, className }: { slug: string; initialCount: number; className: string }) {
  const [count, setCount] = useState(initialCount);
  const [failed, setFailed] = useState(false);
  const registeredSlug = useRef<string | null>(null);

  useEffect(() => {
    setCount(initialCount);
    setFailed(false);
    if (registeredSlug.current === slug) return;
    registeredSlug.current = slug;
    rememberViewed(slug);
    void registerProductViewAction(slug)
      .then(setCount)
      .catch(() => setFailed(true));
  }, [initialCount, slug]);

  return (
    <span className={className} aria-live={failed ? 'polite' : undefined}>
      {failed ? messages.productViewCountUnavailable : messages.productViewCount(formatNumber(count))}
    </span>
  );
}
