import { Suspense } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { Alert } from '@/components/Alert';
import { Button, ButtonLink } from '@/components/Button';
import { Icon } from '@/components/Icon';
import { RecentlyViewed } from '@/components/RecentlyViewed';
import { Form, SubmitButton, TextField } from '@/components/form';
import { formatNumber } from '@/lib/format';
import { messages } from '@/lib/messages';
import type { SearchParams } from '@/lib/paging';
import { pageMetadata } from '@/lib/seo';
import { getCart } from '@/lib/store';
import type { CartLineDto } from '@/lib/store-types';
import { applyDiscountAction, removeDiscountAction, removeItemAction, updateQuantityAction } from './actions';
import styles from './cart.module.css';
import { t, tf } from '@/lib/i18n/texts';

export async function generateMetadata() {
  return pageMetadata({ title: messages.cart, description: messages.cart, path: '/cart', noindex: true });
}

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function LineNotice({ line }: { line: CartLineDto }) {
  if (line.notice === 'unavailable') return <Alert variant="danger">{messages.noticeUnavailable}</Alert>;
  if (line.notice === 'quantity_exceeds') return <Alert variant="warning">{messages.noticeExceeds(formatNumber(line.maxQuantity))}</Alert>;
  if (line.notice === 'price_changed' && line.previousPrice !== null) {
    return <Alert variant="info">{messages.noticePriceChanged(formatNumber(line.previousPrice), formatNumber(line.unitPrice))}</Alert>;
  }
  return null;
}

/**
 * One press of − or +: a plain form that sets the resulting quantity, so it works without JavaScript.
 * `inPlace`: the address shows no message that the next page has to drop, so the page can be updated without a redirect.
 */
function StepButton({ line, to, icon, label, inPlace }: { line: CartLineDto; to: number; icon: 'minus' | 'plus'; label: string; inPlace: boolean }) {
  const off = to < 1 || to > line.maxQuantity;
  return (
    <Form action={updateQuantityAction} inline>
      <input type="hidden" name="variantId" value={line.variantId} />
      <input type="hidden" name="quantity" value={off ? line.quantity : to} />
      {inPlace && <input type="hidden" name="inPlace" value="1" />}
      <SubmitButton variant="secondary" iconOnly aria-disabled={off} aria-label={label}>
        <Icon name={icon} />
      </SubmitButton>
    </Form>
  );
}

export default async function CartPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;
  const cart = await getCart();
  const errorKey = first(params.error);
  const noticeKey = first(params.notice);
  const shortIds = new Set((first(params.short) ?? '').split(',').map(Number));
  const shortNames = cart.lines.filter((l) => shortIds.has(l.variantId)).map((l) => l.productName);

  return (
    <div className="ui-container ui-section ui-stack">
      <h1 className="ui-heading-2">{messages.cart}</h1>

      {errorKey && messages.cartErrors[errorKey] && (
        <Alert variant="danger">
          <p>{messages.cartErrors[errorKey]}</p>
          {shortNames.length > 0 && (
            <p>
              {messages.shortItems} {shortNames.join(messages.listSeparator)}
            </p>
          )}
        </Alert>
      )}
      {noticeKey && messages.notices[noticeKey] && <Alert variant="info">{messages.notices[noticeKey]}</Alert>}

      {cart.lines.length === 0 ? (
        <div className={styles.emptyState}>
          <span className={styles.emptyIcon} aria-hidden="true">
            <Icon name="cart" />
          </span>
          <div className={styles.emptyCopy}>
            <h2 className="ui-heading-4">{messages.cartEmptyTitle}</h2>
            <p className="ui-text-muted">{messages.cartEmptyText}</p>
          </div>
          <div>
            <ButtonLink href="/">{messages.continueShopping}</ButtonLink>
          </div>
        </div>
      ) : (
        <div className={styles.layout}>
          <ul className={styles.lines} aria-label={messages.cartItems}>
            {cart.lines.map((line) => (
              <li key={line.variantId} className={styles.line}>
                {line.imageUrl ? (
                  <Image className={styles.thumb} src={line.imageUrl} alt="" width={80} height={80} />
                ) : (
                  <div className={styles.noThumb} aria-hidden="true" />
                )}
                <div className={styles.info}>
                  <Link className={styles.name} href={line.productPath}>
                    {line.productName}
                  </Link>
                  {line.variantLabel && <span className={styles.meta}>{line.variantLabel}</span>}
                  <span className={styles.meta}>
                    {formatNumber(line.unitPrice)} {messages.currencyUnit}
                  </span>
                  <LineNotice line={line} />
                  <div className={styles.controls}>
                    {line.available && (
                      <div className={styles.quantity}>
                        <StepButton line={line} to={Math.min(line.quantity - 1, line.maxQuantity)} icon="minus" label={tf('shop.quantity-decrease', { name: line.productName })} inPlace={!errorKey && !noticeKey} />
                        <Form id={`quantity-${line.variantId}`} action={updateQuantityAction} inline>
                          <input type="hidden" name="variantId" value={line.variantId} />
                          <TextField key={line.quantity} name="quantity" label={messages.quantity} defaultValue={line.quantity} inputMode="numeric" ltr autoComplete="off" maxLength={String(line.maxQuantity).length} compact />
                        </Form>
                        <StepButton line={line} to={line.quantity + 1} icon="plus" label={tf('shop.quantity-increase', { name: line.productName })} inPlace={!errorKey && !noticeKey} />
                        <Button type="submit" variant="ghost" form={`quantity-${line.variantId}`}>
                          {messages.cartUpdate}
                        </Button>
                      </div>
                    )}
                    <Form action={removeItemAction} inline>
                      <input type="hidden" name="variantId" value={line.variantId} />
                      <SubmitButton variant="ghost" aria-label={messages.cartRemoveItem(line.productName)}>
                        {messages.cartRemove}
                      </SubmitButton>
                    </Form>
                    {line.available && (
                      <span className={styles.lineTotal}>
                        {formatNumber(line.lineTotal)} {messages.currencyUnit}
                      </span>
                    )}
                  </div>
                </div>
              </li>
            ))}
          </ul>

          <aside className={styles.summary} aria-label={messages.orderSummary}>
            <div className={styles.row}>
              <span>{messages.subtotal}</span>
              <span>
                {formatNumber(cart.subtotal)} {messages.currencyUnit}
              </span>
            </div>
            <div className={styles.row}>
              <span>{messages.shipping}</span>
              <span>{cart.shippingFee === 0 ? messages.shippingFree : `${formatNumber(cart.shippingFee)} ${messages.currencyUnit}`}</span>
            </div>
            {cart.freeShippingThreshold !== null && cart.subtotal < cart.freeShippingThreshold && (
              <p className="ui-text-sm ui-text-muted">{messages.freeShippingHint(formatNumber(cart.freeShippingThreshold - cart.subtotal))}</p>
            )}
            {Boolean(cart.shippingRules?.length) && <p className="ui-text-sm ui-text-muted">{t('shop.shipping-city-hint')}</p>}

            {cart.discount ? (
              <>
                <div className={styles.row}>
                  <span>
                    {messages.discountLabel} ({cart.discount.code})
                  </span>
                  <span>
                    {cart.discount.amount > 0 ? `− ${formatNumber(cart.discount.amount)} ${messages.currencyUnit}` : '—'}
                  </span>
                </div>
                {cart.discount.reason && (
                  <Alert variant="warning">{messages.discountNotUsable[cart.discount.reason] ?? messages.discountNotUsable['api.error.discount-code-not-found']}</Alert>
                )}
                <Form action={removeDiscountAction} inline>
                  <SubmitButton variant="ghost">{messages.discountRemove}</SubmitButton>
                </Form>
              </>
            ) : (
              <Form action={applyDiscountAction} inline>
                <TextField name="code" label={messages.discountCode} ltr autoComplete="off" />
                <SubmitButton variant="secondary">{messages.discountApply}</SubmitButton>
              </Form>
            )}

            <div className={`${styles.row} ${styles.totalRow}`}>
              <span>{messages.total}</span>
              <span>
                {formatNumber(cart.total)} {messages.currencyUnit}
              </span>
            </div>
            {cart.hasBlockingIssue ? (
              <Alert variant="warning">{messages.fixCartFirst}</Alert>
            ) : (
              <ButtonLink href="/checkout" block size="lg">
                {messages.proceedToCheckout}
              </ButtonLink>
            )}
          </aside>
        </div>
      )}
      <Suspense>
        <RecentlyViewed />
      </Suspense>
    </div>
  );
}
