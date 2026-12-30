'use client';

import { useState, useTransition } from 'react';
import { Button, ButtonLink } from '@/components/Button';
import { ComboField, Form, FormActions, FormGrid, SelectField, TextAreaField, TextField } from '@/components/form';
import { adminMessages } from '@/lib/admin/messages';
import { formatNumber } from '@/lib/format';
import { messages } from '@/lib/messages';
import type { CartDto } from '@/lib/store-types';
import { provinces, citySuggestions, deliveryFee } from '@/lib/shipping';
import {
  addDraftItemAction,
  applyDraftDiscountAction,
  placeDraftOrderAction,
  removeDraftDiscountAction,
  searchVariantsAction,
  setDraftQuantityAction,
} from './actions';
import styles from '../../../admin.module.css';

const t = adminMessages.orders.newOrder;

export function NewOrderForm({ initial }: { initial: CartDto }) {
  const [cart, setCart] = useState(initial);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [discountCode, setDiscountCode] = useState('');
  const [placed, setPlaced] = useState<{ number: number; accessToken: string } | null>(null);
  const [copied, setCopied] = useState(false);

  const [fullName, setFullName] = useState('');
  const [mobile, setMobile] = useState('');
  const [province, setProvince] = useState('');
  const [city, setCity] = useState('');
  const [address, setAddress] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [note, setNote] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'cardToCard' | 'cashOnDelivery'>(cart.paymentMethods.cardToCard ? 'cardToCard' : 'cashOnDelivery');
  const [fulfillmentMethod, setFulfillmentMethod] = useState<'shipping' | 'pickup'>('shipping');
  const needsAddress = fulfillmentMethod === 'shipping';
  // Same rule as the server (OrderPricing): no shipping fee for cash on delivery or pickup.
  const shippingFee = deliveryFee(cart, province, city, paymentMethod, fulfillmentMethod);
  const total = cart.total - cart.shippingFee + shippingFee;

  function applyOutcome(outcome: { ok: true; value: CartDto } | { ok: false; message: string }) {
    if (outcome.ok) {
      setCart(outcome.value);
      setError(null);
    } else {
      setError(outcome.message);
    }
  }

  function addVariant(variantId: number) {
    startTransition(async () => applyOutcome(await addDraftItemAction(variantId, 1)));
  }

  function setQuantity(variantId: number, quantity: number) {
    startTransition(async () => applyOutcome(await setDraftQuantityAction(variantId, quantity)));
  }

  function applyDiscount() {
    if (!discountCode.trim()) return;
    startTransition(async () => applyOutcome(await applyDraftDiscountAction(discountCode.trim())));
  }

  function removeDiscount() {
    startTransition(async () => applyOutcome(await removeDraftDiscountAction()));
  }

  function place() {
    startTransition(async () => {
      const outcome = await placeDraftOrderAction({ fullName, mobile, province, city, address, postalCode, note, paymentMethod, fulfillmentMethod, expectedTotal: total });
      if (outcome.ok) {
        setPlaced({ number: outcome.value.number, accessToken: outcome.value.accessToken });
        setError(null);
      } else {
        setError(outcome.message);
      }
    });
  }

  if (placed) {
    const link = typeof window === 'undefined' ? '' : `${window.location.origin}/order/${placed.accessToken}`;
    return (
      <div className={styles.panel}>
        <h2 className="ui-heading-3">{t.placedTitle(formatNumber(placed.number))}</h2>
        <p>{t.trackingLink}</p>
        <p>
          <bdi dir="ltr">
            <code style={{ color: 'var(--color-text)' }}>{link}</code>
          </bdi>
        </p>
        <FormActions>
          <Button
            type="button"
            onClick={() => {
              navigator.clipboard.writeText(link).then(() => {
                setCopied(true);
                setTimeout(() => setCopied(false), 2000);
              });
            }}
          >
            {copied ? t.copied : t.copyLink}
          </Button>
          {/* The invoice of a phone order: the same printable sheet as the admin print screen, reached with the order's own
              token, so it needs no order id and is the very link the customer gets. */}
          <ButtonLink href={`/order/${placed.accessToken}/invoice`} variant="secondary" target="_blank" rel="noopener">
            {messages.viewInvoice}
          </ButtonLink>
          <ButtonLink href="/admin/orders/new" variant="secondary">
            {t.another}
          </ButtonLink>
        </FormActions>
      </div>
    );
  }

  return (
    <Form banner={error ? <p className="ui-error" role="alert">{error}</p> : undefined}>
      <section className={styles.panel}>
        <h2 className="ui-heading-3">{t.lines}</h2>
        <ComboField
          name="variantSearch"
          label={t.searchLabel}
          placeholder={t.searchPlaceholder}
          selectedLabel=""
          search={searchVariantsAction}
          onSelect={(option) => addVariant(Number(option.value))}
          messages={{ searching: t.searching, noResults: t.noResults, results: t.results }}
        />
        {cart.lines.length === 0 ? (
          <p className="ui-hint">{t.noLines}</p>
        ) : (
          <div className={styles.tableWrap} tabIndex={0} role="region" aria-label={`${adminMessages.scrollableTable}: ${t.lines}`}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>{t.product}</th>
                  <th>{t.quantity}</th>
                  <th>{adminMessages.orders.total}</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {cart.lines.map((line) => (
                  <tr key={line.variantId}>
                    <td>
                      {line.productName}
                      {line.variantLabel ? ` — ${line.variantLabel}` : ''} <bdi dir="ltr">({line.sku})</bdi>
                    </td>
                    <td>
                      <input
                        type="number"
                        min={0}
                        max={line.maxQuantity}
                        value={line.quantity}
                        className="ui-control"
                        style={{ inlineSize: '5rem' }}
                        onChange={(e) => setQuantity(line.variantId, Math.max(0, Number(e.target.value) || 0))}
                        disabled={pending}
                      />
                    </td>
                    <td>{formatNumber(line.lineTotal)}</td>
                    <td>
                      <Button type="button" variant="secondary" onClick={() => setQuantity(line.variantId, 0)} disabled={pending}>
                        {t.remove}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="ui-form--inline">
          <TextField name="discountCode" label={t.discountCode} value={discountCode} onChange={(e) => setDiscountCode(e.target.value)} ltr />
          {cart.discount ? (
            <Button type="button" variant="secondary" onClick={removeDiscount} disabled={pending}>
              {t.removeDiscount}
            </Button>
          ) : (
            <Button type="button" variant="secondary" onClick={applyDiscount} disabled={pending || !discountCode.trim()}>
              {t.applyDiscount}
            </Button>
          )}
        </div>

        <p>
          {t.subtotal}: {formatNumber(cart.subtotal)} — {t.shippingFee}: {formatNumber(shippingFee)} — <strong>{t.total}: {formatNumber(total)}</strong>
        </p>
      </section>

      <section className={styles.panel}>
        <FormGrid columns="pair">
          <TextField name="fullName" label={t.fullName} required value={fullName} onChange={(e) => setFullName(e.target.value)} />
          <TextField name="mobile" label={t.mobile} required ltr value={mobile} onChange={(e) => setMobile(e.target.value)} />
          <SelectField name="fulfillmentMethod" label={messages.fulfillmentMethod} value={fulfillmentMethod} onChange={(e) => setFulfillmentMethod(e.target.value as 'shipping' | 'pickup')}>
            <option value="shipping">{messages.fulfillments.shipping}</option>
            <option value="pickup">{messages.fulfillments.pickup}</option>
          </SelectField>
          <SelectField name="paymentMethod" label={t.paymentMethod} value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value as 'cardToCard' | 'cashOnDelivery')}>
            {cart.paymentMethods.cardToCard && <option value="cardToCard">{t.cardToCard}</option>}
            {cart.paymentMethods.cashOnDelivery && <option value="cashOnDelivery">{t.cashOnDelivery}</option>}
          </SelectField>
        </FormGrid>
        {/* Address fields only for a shipped order; a pickup order has no address. */}
        {needsAddress && (
          <>
            <FormGrid columns="pair">
              <TextField name="province" label={t.province} suggestions={provinces()} required value={province} onChange={(e) => setProvince(e.target.value)} />
              <TextField name="city" label={t.city} suggestions={citySuggestions(cart.shippingRules, province)} required value={city} onChange={(e) => setCity(e.target.value)} />
            </FormGrid>
            <TextAreaField name="address" label={t.address} required value={address} onChange={(e) => setAddress(e.target.value)} />
            <TextField name="postalCode" label={t.postalCode} ltr value={postalCode} onChange={(e) => setPostalCode(e.target.value)} />
          </>
        )}
        <TextAreaField name="note" label={t.note} value={note} onChange={(e) => setNote(e.target.value)} />

        <FormActions>
          <Button type="button" loading={pending} onClick={place} disabled={pending || cart.lines.length === 0 || !fullName || !mobile || (needsAddress && (!province || !city || !address))}>
            {pending ? t.placing : t.place}
          </Button>
        </FormActions>
      </section>
    </Form>
  );
}
