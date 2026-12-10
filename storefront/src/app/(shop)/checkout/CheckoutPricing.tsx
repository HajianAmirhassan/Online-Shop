'use client';

import { createContext, useContext, useState, type ReactNode } from 'react';
import { formatNumber } from '@/lib/format';
import { messages } from '@/lib/messages';
import type { FulfillmentMethod, PaymentMethod } from '@/lib/store-types';

interface Choice {
  payment: PaymentMethod | '';
  fulfillment: FulfillmentMethod;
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

export function CheckoutPricing({ initialMethod, children, className }: { initialMethod: PaymentMethod | ''; children: ReactNode; className: string }) {
  const [choice, setChoice] = useState<Choice>({ payment: initialMethod, fulfillment: 'shipping' });
  return (
    <ChoiceContext.Provider value={choice}>
      <div className={className} onChangeCapture={(event) => {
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
  const value = shippingApplies(useCheckoutChoice()) ? amount : amount - shippingFee;
  return <span aria-live="polite">{shipping && value === 0 ? messages.shippingFree : `${formatNumber(value)} ${messages.currencyUnit}`}</span>;
}
