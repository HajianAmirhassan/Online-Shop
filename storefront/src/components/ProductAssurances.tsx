import { Icon } from '@/components/Icon';
import { formatNumber } from '@/lib/format';
import { messages } from '@/lib/messages';
import type { StoreInfo } from '@/lib/store-info';
import styles from './ProductAssurances.module.css';

/** Shipping, authenticity and support, right under the buy button: the questions a buyer asks before adding to cart. */
export function ProductAssurances({ info }: { info: StoreInfo | null }) {
  const items = [
    info && (info.freeShippingThreshold !== null
      ? { icon: 'truck' as const, text: messages.assuranceFreeShipping(formatNumber(info.freeShippingThreshold)) }
      : { icon: 'truck' as const, text: messages.assuranceShipping(formatNumber(info.shippingFlatFee)) }),
    { icon: 'shield-check' as const, text: messages.assuranceAuthentic },
    info?.workingHours ? { icon: 'phone' as const, text: messages.assuranceSupport(info.workingHours) } : null,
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
