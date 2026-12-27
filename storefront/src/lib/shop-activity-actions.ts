'use server';

import { recordShopActivity } from './shop-activity';

export async function registerShopPageActivity(kind: 'checkoutStart' | 'emptySearch', searchTerm?: string) {
  if (kind !== 'checkoutStart' && kind !== 'emptySearch') return;
  if (searchTerm !== undefined && typeof searchTerm !== 'string') return;
  await recordShopActivity(kind, searchTerm?.slice(0, 100));
}
