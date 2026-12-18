'use client';

import { createContext, useContext, useState, type ReactNode } from 'react';
import { formatNumber } from '@/lib/format';
import { messages } from '@/lib/messages';
import type { FulfillmentMethod, PaymentMethod } from '@/lib/store-types';
import { deliveryFee, type ShippingQuote } from '@/lib/shipping';

interface Choice {
  payment: PaymentMethod | '';
  fulfillment: FulfillmentMethod;
  province?: string;
  city?: string;
  quote?: ShippingQuote;
}

const ChoiceContext = createContext<Choice>({ payment: '', fulfillment: 'shipping' });

/** The shipping fee is free for cash on delivery and for pickup; the server applies the same rule (OrderPricing). */
export function shippingApplies({ payment, fulfillment }: Choice): boolean {
  return payment !== 'cashOnDelivery' && fulfillment !== 'pickup';
}

/** What the customer has picked so far (payment and how to receive the order), shared by the form and the summary. */
export function useCheckoutChoice(): Choice {
  return useContext(ChoiceContext);
}

export function CheckoutPricing({ initialMethod, children, className, quote }: { initialMethod: PaymentMethod | ''; children: ReactNode; className: string; quote?: ShippingQuote }) {
  const [choice, setChoice] = useState<Choice>({ payment: initialMethod, fulfillment: 'shipping', quote });
  return (
    <ChoiceContext.Provider value={choice}>
      <div className={className} onInputCapture={(event) => {
        const target = event.target;
        if (target instanceof HTMLInputElement && (target.name === 'province' || target.name === 'city')) {
          setChoice(current => ({ ...current, [target.name]: target.value }));
        }
      }} onChangeCapture={(event) => {
        const target = event.target;
        if (!(target instanceof HTMLInputElement)) return;
        if (target.name === 'paymentMethod' && (target.value === 'cashOnDelivery' || target.value === 'cardToCard')) {
          setChoice((current) => ({ ...current, payment: target.value as PaymentMethod }));
        } else if (target.name === 'fulfillmentMethod' && (target.value === 'shipping' || target.value === 'pickup')) {
          setChoice((current) => ({ ...current, fulfillment: target.value as FulfillmentMethod }));
        }
      }}>
        {children}
      </div>
    </ChoiceContext.Provider>
  );
}

export function CheckoutAmount({ amount, shippingFee, shipping = false }: { amount: number; shippingFee: number; shipping?: boolean }) {
  const choice = useCheckoutChoice();
  const fee = checkoutShipping(choice, shippingFee);
  const value = shipping ? fee : amount - shippingFee + fee;
  return <span aria-live="polite">{shipping && value === 0 ? messages.shippingFree : `${formatNumber(value)} ${messages.currencyUnit}`}</span>;
}

export function checkoutShipping(choice: Choice, shippingFee: number) {
  if (!shippingApplies(choice)) return 0;
  return choice.quote ? deliveryFee(choice.quote, choice.province ?? '', choice.city ?? '', choice.payment, choice.fulfillment) : shippingFee;
}
