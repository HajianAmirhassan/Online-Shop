import { randomUUID } from 'node:crypto';
import { ButtonLink } from '@/components/Button';
import { redirect } from 'next/navigation';
import { formatNumber } from '@/lib/format';
import { messages } from '@/lib/messages';
import { pageMetadata } from '@/lib/seo';
import { t } from '@/lib/i18n/texts';
import { getCart } from '@/lib/store';
import { getSiteConfig } from '@/lib/site-config';
import { ShopActivityEvent } from '@/components/ShopActivityEvent';
import type { PaymentMethod } from '@/lib/store-types';
import { CheckoutForm } from './CheckoutForm';
import { CheckoutAmount, CheckoutPricing } from './CheckoutPricing';
import styles from './checkout.module.css';

export async function generateMetadata() {
  return pageMetadata({ title: messages.checkout, description: messages.checkout, path: '/checkout', noindex: true });
}

export default async function CheckoutPage() {
  const [cart, { badges }] = await Promise.all([getCart(), getSiteConfig()]);
  // Nothing to buy, or something the customer must fix first: the cart page explains.
  if (cart.lines.length === 0 || cart.hasBlockingIssue) redirect('/cart');

  const methods: PaymentMethod[] = [
    ...(cart.paymentMethods.cardToCard ? (['cardToCard'] as const) : []),
    ...(cart.paymentMethods.cashOnDelivery ? (['cashOnDelivery'] as const) : []),
  ];

  return (
    <div className="ui-container ui-section ui-stack">
      <ShopActivityEvent kind="checkoutStart" />
      <h1 className="ui-heading-2">{messages.checkout}</h1>
      <CheckoutPricing className={styles.layout} initialMethod={methods.length === 1 ? methods[0] : ''} quote={{ subtotal: cart.subtotal, shippingFee: cart.shippingFee, freeShippingThreshold: cart.freeShippingThreshold, shippingRules: cart.shippingRules }}>
        <CheckoutForm idempotencyKey={randomUUID()} expectedTotal={cart.total} shippingFee={cart.shippingFee} methods={methods} shippingEstimate={badges.shippingEstimate} pickupInstructions={badges.pickupInstructions} />

        <aside className={styles.summary} aria-label={messages.orderSummary}>
          <h2 className="ui-heading-4">{messages.orderSummary}</h2>
          <ul className={styles.summaryLines}>
            {cart.lines.map((line) => (
              <li key={line.variantId} className={styles.row}>
                <span>
                  {line.productName}
                  {line.variantLabel ? ` (${line.variantLabel})` : ''} × {formatNumber(line.quantity)}
                </span>
                <span>{formatNumber(line.lineTotal)}</span>
              </li>
            ))}
          </ul>
          <div className={styles.row}>
            <span>{messages.subtotal}</span>
            <span>
              {formatNumber(cart.subtotal)} {messages.currencyUnit}
            </span>
          </div>
          <div className={styles.row}>
            <span>{messages.shipping}</span>
            <CheckoutAmount amount={cart.shippingFee} shippingFee={cart.shippingFee} shipping />
          </div>
          {cart.discount && cart.discount.amount > 0 && (
            <div className={styles.row}>
              <span>
                {messages.discountLabel} ({cart.discount.code})
              </span>
              <span>
                − {formatNumber(cart.discount.amount)} {messages.currencyUnit}
              </span>
            </div>
          )}
          <div className={`${styles.row} ${styles.totalRow}`}>
            <span>{messages.total}</span>
            <span>
              <CheckoutAmount amount={cart.total} shippingFee={cart.shippingFee} />
            </span>
          </div>
          <ButtonLink href="/cart" variant="ghost">{t('shop.back-to-cart')}</ButtonLink>
        </aside>
      </CheckoutPricing>
    </div>
  );
}
