import { Icon } from '@/components/Icon';
import { formatNumber } from '@/lib/format';
import { messages } from '@/lib/messages';
import type { Badges } from '@/lib/site-config';
import type { StoreInfo } from '@/lib/store-info';
import styles from './ProductAssurances.module.css';
import { t } from '@/lib/i18n/texts';

/** Shipping, authenticity and support, right under the buy button: the questions a buyer asks before adding to cart. */
export function ProductAssurances({ info, badges, paths }: { info: StoreInfo | null; badges: Badges; paths: readonly string[] }) {
  const rules = paths.map((path) => badges.productRules?.find((rule) => rule.path === path));
  const resolve = (field: 'productWarranty' | 'productInstallation' | 'productSupport') =>
    rules.find((rule) => rule?.[field])?.[field] || badges[field];
  const support = resolve('productSupport') || (info?.workingHours && messages.assuranceSupport(info.workingHours));
  const installation = resolve('productInstallation');
  const items = [
    info && (info.freeShippingThreshold !== null
      ? { icon: 'truck' as const, text: messages.assuranceFreeShipping(formatNumber(info.freeShippingThreshold)) }
      : { icon: 'truck' as const, text: info.hasCityShippingRules ? t('shop.shipping-city-hint') : messages.assuranceShipping(formatNumber(info.shippingFlatFee)) }),
    badges.shippingEstimate ? { icon: 'package' as const, text: badges.shippingEstimate } : null,
    { icon: 'shield-check' as const, text: resolve('productWarranty') || messages.assuranceAuthentic },
    installation ? { icon: 'home' as const, text: installation } : null,
    support ? { icon: 'phone' as const, text: support } : null,
  ].filter((item) => item !== null);
  if (items.length === 0) return null;
  return (
    <ul className={styles.list}>
      {items.map((item) => (
        <li key={item.icon} className={styles.item}>
          <span className={styles.icon}>
            <Icon name={item.icon} />
          </span>
          <span>{item.text}</span>
        </li>
      ))}
    </ul>
  );
}
