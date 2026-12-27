'use client';

import { useEffect, useRef } from 'react';
import { registerShopPageActivity } from '@/lib/shop-activity-actions';

export function ShopActivityEvent({ kind, searchTerm }: { kind: 'checkoutStart' | 'emptySearch'; searchTerm?: string }) {
  const last = useRef<string | null>(null);
  useEffect(() => {
    const key = `${kind}:${searchTerm ?? ''}`;
    if (last.current === key) return;
    last.current = key;
    void registerShopPageActivity(kind, searchTerm);
  }, [kind, searchTerm]);
  return null;
}
