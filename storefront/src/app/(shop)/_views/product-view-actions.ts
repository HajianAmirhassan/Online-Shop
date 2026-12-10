'use server';

import { storeFetch } from '@/lib/store-api';

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export async function registerProductViewAction(slug: string): Promise<number> {
  if (!SLUG.test(slug)) throw new Error('Invalid product slug.');
  const result = await storeFetch<{ viewCount: number }>('POST', `/products/${encodeURIComponent(slug)}/view`);
  if (!result.ok) throw new Error(`Product view registration returned ${result.status}.`);
  return result.body.viewCount;
}
