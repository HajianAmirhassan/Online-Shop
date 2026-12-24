'use client';

import { useActionState, useEffect, useState } from 'react';
import { Alert } from '@/components/Alert';
import { ChoiceGroup, Form, FormActions, FormGrid, FormSection, RequiredNote, SubmitButton, TextAreaField, TextField } from '@/components/form';
import { INITIAL_CHECKOUT_STATE } from '@/lib/checkout-form';
import { messages } from '@/lib/messages';
import type { PaymentMethod } from '@/lib/store-types';
import { placeOrderAction } from './actions';
import { useCheckoutChoice } from './CheckoutPricing';

interface CheckoutFormProps {
  idempotencyKey: string;
  expectedTotal: number;
  shippingFee: number;
  methods: readonly PaymentMethod[];
}

/**
 * The checkout form. A normal `<form>` whose action is a Server Action: it submits and shows errors without JavaScript;
 * with JavaScript the button also shows a pending state.
 */
export function CheckoutForm({ idempotencyKey, expectedTotal, shippingFee, methods }: CheckoutFormProps) {
  const [state, formAction] = useActionState(placeOrderAction, INITIAL_CHECKOUT_STATE);
  const { values, errors } = state;
  const choice = useCheckoutChoice();
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => setHydrated(true), []);
  const needsAddress = (hydrated ? choice.fulfillment : values.fulfillmentMethod) !== 'pickup';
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
      <RequiredNote />

      <FormSection title={messages.fulfillmentMethod}>
        <ChoiceGroup
          name="fulfillmentMethod"
          legend={messages.fulfillmentMethod}
          hideLegend
          options={[
            { value: 'shipping', title: messages.fulfillmentShipping, description: messages.fulfillmentShippingHint },
            { value: 'pickup', title: messages.fulfillmentPickup, description: messages.fulfillmentPickupHint },
          ]}
          defaultValue={values.fulfillmentMethod || 'shipping'}
          required
        />
      </FormSection>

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
              <TextField name="province" label={messages.province} defaultValue={values.province} autoComplete="address-level1" required={hydrated} />
              <TextField name="city" label={messages.city} defaultValue={values.city} autoComplete="address-level2" required={hydrated} />
              <TextAreaField name="address" label={messages.address} defaultValue={values.address} rows={3} autoComplete="street-address" required={hydrated} />
              <TextField name="postalCode" label={messages.postalCode} hint={messages.postalCodeOptionalHint} defaultValue={values.postalCode} inputMode="numeric" ltr autoComplete="postal-code" maxLength={10} />
            </>
          )}
          <TextAreaField name="note" label={messages.note} defaultValue={values.note} rows={3} />
        </FormGrid>
      </FormSection>

      <FormActions stretch>
        <SubmitButton size="lg" pendingLabel={messages.placingOrder}>
          {messages.placeOrder}
        </SubmitButton>
      </FormActions>
    </Form>
  );
}
