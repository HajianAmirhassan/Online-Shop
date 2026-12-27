import { storeFetch } from './store-api';
import { getPreviewConfig } from './site-config';

export async function recordShopActivity(kind: 'productView' | 'addToCart' | 'checkoutStart' | 'emptySearch', searchTerm?: string) {
  try {
    if (await getPreviewConfig()) return;
    await storeFetch('POST', '/activity', { body: { kind, searchTerm } });
  } catch {
    // Measurement must never block buying or browsing.
  }
}
