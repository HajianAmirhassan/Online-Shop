'use client';

import { useActionState, useEffect, useState } from 'react';
import { Alert } from '@/components/Alert';
import { ChoiceGroup, Form, FormActions, FormGrid, FormSection, RequiredNote, SubmitButton, TextAreaField, TextField } from '@/components/form';
import { INITIAL_CHECKOUT_STATE } from '@/lib/checkout-form';
import { messages } from '@/lib/messages';
import type { PaymentMethod } from '@/lib/store-types';
import { placeOrderAction } from './actions';
import { CheckoutAmount, checkoutShipping, useCheckoutChoice } from './CheckoutPricing';
import { provinces, citySuggestions, cityShippingRule } from '@/lib/shipping';
import { formatNumber } from '@/lib/format';
import { t } from '@/lib/i18n/texts';
import styles from './checkout.module.css';

interface CheckoutFormProps {
  idempotencyKey: string;
  expectedTotal: number;
  shippingFee: number;
  methods: readonly PaymentMethod[];
  shippingEstimate?: string;
  pickupInstructions?: string;
}

/**
 * The checkout form. A normal `<form>` whose action is a Server Action: it submits and shows errors without JavaScript;
 * with JavaScript the button also shows a pending state.
 */
export function CheckoutForm({ idempotencyKey, expectedTotal, shippingFee, methods, shippingEstimate, pickupInstructions }: CheckoutFormProps) {
  const [state, formAction] = useActionState(placeOrderAction, INITIAL_CHECKOUT_STATE);
  const { values, errors } = state;
  const choice = useCheckoutChoice();
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => setHydrated(true), []);
  const needsAddress = (hydrated ? choice.fulfillment : values.fulfillmentMethod) !== 'pickup';
  const quote = checkoutShipping(choice, shippingFee);
  const quotedFee = choice.city === undefined && state.quotedShippingFee !== undefined ? state.quotedShippingFee : quote;
  const cityRule = choice.quote && cityShippingRule(choice.quote, choice.province ?? '', choice.city ?? '');
  const selected = values.paymentMethod || (methods.length === 1 ? methods[0] : '');
  const options = [
    ...(methods.includes('cardToCard') ? [{ value: 'cardToCard', title: messages.cardToCard, description: messages.cardToCardHint }] : []),
    ...(methods.includes('cashOnDelivery') ? [{ value: 'cashOnDelivery', title: messages.cashOnDelivery, description: messages.cashOnDeliveryHint }] : []),
  ];

  return (
    <Form action={formAction} errors={errors} banner={state.formError && Object.keys(errors).length === 0 ? <Alert variant="danger">{state.formError}</Alert> : null}>
      {/* Same key for every submit of this page: a double click can only ever create one order. */}
      <input type="hidden" name="idempotencyKey" value={idempotencyKey} />
      <input type="hidden" name="expectedTotal" value={expectedTotal} />
      <input type="hidden" name="expectedShippingFee" value={shippingFee} />
      <input type="hidden" name="quotedShippingFee" value={quotedFee} />
      <RequiredNote />

      <FormSection title={messages.fulfillmentMethod}>
        <ChoiceGroup
          name="fulfillmentMethod"
          legend={messages.fulfillmentMethod}
          hideLegend
          options={[
            { value: 'shipping', title: messages.fulfillmentShipping, description: shippingEstimate || messages.fulfillmentShippingHint },
            { value: 'pickup', title: messages.fulfillmentPickup, description: pickupInstructions || messages.fulfillmentPickupHint },
          ]}
          defaultValue={values.fulfillmentMethod || 'shipping'}
          required
        />
      </FormSection>

      {needsAddress && cityRule?.estimate && <p className="ui-text-muted" aria-live="polite">{cityRule.estimate}</p>}
      {state.quotedShippingFee !== undefined && <Alert variant="info">{messages.shipping} {formatNumber(quotedFee)} {messages.currencyUnit} · {messages.total} {formatNumber(expectedTotal - shippingFee + quotedFee)} {messages.currencyUnit}</Alert>}

      <FormSection title={messages.paymentMethod}>
        <ChoiceGroup name="paymentMethod" legend={messages.paymentMethod} hideLegend options={options} defaultValue={selected} required />
      </FormSection>

      <FormSection title={needsAddress ? messages.shippingDetails : messages.contactDetails}>
        <FormGrid>
          <TextField name="fullName" label={messages.fullName} defaultValue={values.fullName} autoComplete="name" required />
          <TextField name="mobile" label={messages.mobile} hint={messages.mobileHint} defaultValue={values.mobile} type="tel" inputMode="tel" ltr autoComplete="tel" required />
          {/* Without hydration the server validates shipping fields, since native validation cannot follow the pickup radio. */}
          {needsAddress && (
            <>
              <TextField name="province" label={messages.province} defaultValue={values.province} autoComplete="address-level1" suggestions={provinces()} required={hydrated} />
              <TextField name="city" label={messages.city} defaultValue={values.city} autoComplete="address-level2" suggestions={citySuggestions(choice.quote?.shippingRules, choice.province ?? '')} required={hydrated} />
              <TextAreaField name="address" label={messages.address} defaultValue={values.address} rows={3} autoComplete="street-address" required={hydrated} />
              <TextField name="postalCode" label={messages.postalCode} hint={messages.postalCodeOptionalHint} defaultValue={values.postalCode} inputMode="numeric" ltr autoComplete="postal-code" maxLength={10} />
            </>
          )}
          <TextAreaField name="note" label={messages.note} defaultValue={values.note} rows={3} />
        </FormGrid>
      </FormSection>

      <dl className={styles.mobileTotal}>
        <div className={styles.row}>
          <dt>{messages.shipping}</dt>
          <dd><CheckoutAmount amount={shippingFee} shippingFee={shippingFee} shipping /></dd>
        </div>
        <div className={`${styles.row} ${styles.totalRow}`}>
          <dt>{messages.total}</dt>
          <dd><CheckoutAmount amount={expectedTotal} shippingFee={shippingFee} /></dd>
        </div>
      </dl>
      <FormActions stretch>
        <SubmitButton size="lg" pendingLabel={messages.placingOrder}>
          {messages.placeOrder}
        </SubmitButton>
      </FormActions>
    </Form>
  );
}
