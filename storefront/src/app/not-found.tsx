import { ShopChrome } from '@/components/ShopChrome';
import { NotFoundBody } from '@/components/NotFoundBody';

/** URLs outside the shop's route group: the chrome has to come from here (see `(shop)/not-found.tsx` for the rest). */
export default function NotFound() {
  return (
    <ShopChrome>
      <NotFoundBody />
    </ShopChrome>
  );
}
