import type { ProductCardModel } from '@/components/ProductCard';
import { getProduct } from './catalog';
import { cardFromDetail } from './home-products';

/** Cards of the given products, in order; one that is not public any more, or cannot be read right now, is left out. */
export async function loadCards(slugs: readonly string[]): Promise<ProductCardModel[]> {
  const details = await Promise.all(slugs.map((slug) => getProduct(slug).catch(() => null)));
  return details.flatMap((detail) => (detail && cardFromDetail(detail)) ?? []);
}
