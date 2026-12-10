import { NotFoundBody } from '@/components/NotFoundBody';

/** The shop's own 404 boundary: `(shop)/layout.tsx` already draws the header and footer around it. */
export default function ShopNotFound() {
  return <NotFoundBody />;
}
