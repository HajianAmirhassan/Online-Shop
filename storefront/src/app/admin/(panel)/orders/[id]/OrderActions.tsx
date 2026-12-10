'use client';

import { useActionState, useRef } from 'react';
import { Alert } from '@/components/Alert';
import { Button } from '@/components/Button';
import { CheckField, Form, FormActions, FormSection, SubmitButton, TextField } from '@/components/form';
import { INITIAL_FORM_STATE } from '@/lib/admin/form-state';
import { adminMessages } from '@/lib/admin/messages';
import { messages } from '@/lib/messages';
import type { FulfillmentMethod, OrderStatus, PaymentMethod, PaymentStatus } from '@/lib/store-types';
import { FormBanner } from '../../../_components/FormBits';
import { advanceStatusAction, cancelOrderAction, confirmPaymentAction, setShipmentDetailsAction } from '../actions';
import styles from '../../../admin.module.css';

interface Props {
  id: number;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  paymentMethod: PaymentMethod;
  fulfillmentMethod: FulfillmentMethod;
  shipment: { carrier: string; trackingNumber: string } | null;
}

const NEXT: Partial<Record<OrderStatus, 'confirmed' | 'shipped' | 'delivered'>> = {
  pending: 'confirmed',
  confirmed: 'shipped',
  shipped: 'delivered',
};

/** The valid next steps only; everything is also checked again on the server. */
export function OrderActions({ id, status, paymentStatus, paymentMethod, fulfillmentMethod, shipment }: Props) {
  const [confirmState, confirmAction] = useActionState(confirmPaymentAction, INITIAL_FORM_STATE);
  const [advanceState, advanceAction] = useActionState(advanceStatusAction, INITIAL_FORM_STATE);
  const [shipmentState, shipmentAction] = useActionState(setShipmentDetailsAction, INITIAL_FORM_STATE);
  const [cancelState, cancelAction] = useActionState(cancelOrderAction, INITIAL_FORM_STATE);
  const dialog = useRef<HTMLDialogElement>(null);

  const paid = paymentStatus === 'paid';
  const pickup = fulfillmentMethod === 'pickup';
  const canConfirmPayment = paymentMethod === 'cardToCard' && status === 'awaitingPayment';
  // Cash on delivery is never marked paid automatically: an admin confirms the money arrived.
  const canConfirmCod = paymentMethod === 'cashOnDelivery' && !paid && (status === 'confirmed' || status === 'shipped' || status === 'delivered');
  // A pickup order is handed over at the store, so it skips Shipped and its tracking fields.
  const next = pickup && status === 'confirmed' ? 'delivered' : NEXT[status];
  const canCancel = status === 'awaitingPayment' || status === 'pending' || status === 'confirmed';
  const canSetShipment = !pickup && (status === 'shipped' || status === 'delivered');

  if (!canConfirmPayment && !canConfirmCod && !next && !canCancel && !canSetShipment) return null;

  return (
    <FormSection card title={adminMessages.orders.detail}>
      {canConfirmPayment && (
        <Form action={confirmAction} errors={confirmState.errors} banner={<FormBanner state={confirmState} />}>
          <input type="hidden" name="id" value={id} />
          <FormSection hint={adminMessages.orders.confirmPaymentHint}>
            <FormActions>
              <SubmitButton>{adminMessages.orders.confirmPayment}</SubmitButton>
            </FormActions>
          </FormSection>
        </Form>
      )}

      {canConfirmCod && (
        <Form action={confirmAction} errors={confirmState.errors} banner={<FormBanner state={confirmState} />}>
          <input type="hidden" name="id" value={id} />
          <FormSection hint={adminMessages.orders.confirmCodPaymentHint}>
            <FormActions>
              <SubmitButton>{adminMessages.orders.confirmCodPayment}</SubmitButton>
            </FormActions>
          </FormSection>
        </Form>
      )}

      {next && (
        <Form action={advanceAction} errors={advanceState.errors} banner={<FormBanner state={advanceState} />}>
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="status" value={next} />
          <FormActions>
            <SubmitButton>{adminMessages.orders.advanceTo(messages.statuses[next])}</SubmitButton>
          </FormActions>
        </Form>
      )}

      {canSetShipment && (
        <Form action={shipmentAction} errors={shipmentState.errors} banner={<FormBanner state={shipmentState} />}>
          <input type="hidden" name="id" value={id} />
          <FormSection title={adminMessages.orders.shipmentTitle}>
            <TextField name="carrier" label={adminMessages.orders.carrier} required maxLength={100} defaultValue={shipment?.carrier} />
            <TextField name="trackingNumber" label={adminMessages.orders.trackingNumber} required maxLength={64} ltr defaultValue={shipment?.trackingNumber} />
            <FormActions>
              <SubmitButton>{adminMessages.orders.saveShipment}</SubmitButton>
            </FormActions>
          </FormSection>
        </Form>
      )}

      {canCancel && (
        <>
          <FormActions>
            <Button type="button" variant="danger" onClick={() => dialog.current?.showModal()}>
              {adminMessages.orders.cancelOrder}
            </Button>
          </FormActions>
          <dialog ref={dialog} className={styles.dialog} aria-label={adminMessages.orders.cancelOrder}>
            <Form action={cancelAction} errors={cancelState.errors} banner={<FormBanner state={cancelState} />}>
              <input type="hidden" name="id" value={id} />
              <FormSection title={adminMessages.orders.cancelOrder} hint={adminMessages.orders.cancelWarning}>
                {paid && (
                  <>
                    <Alert variant="warning">{adminMessages.orders.cancelPaidWarning}</Alert>
                    <CheckField name="acknowledge" label={adminMessages.orders.acknowledgeRefund} />
                  </>
                )}
                <FormActions>
                  <SubmitButton variant="danger">{adminMessages.orders.confirmCancel}</SubmitButton>
                  <Button type="button" variant="secondary" onClick={() => dialog.current?.close()}>
                    {adminMessages.cancel}
                  </Button>
                </FormActions>
              </FormSection>
            </Form>
          </dialog>
        </>
      )}
    </FormSection>
  );
}
