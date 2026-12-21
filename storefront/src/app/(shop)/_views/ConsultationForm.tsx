'use client';

import { useActionState } from 'react';
import { Alert } from '@/components/Alert';
import { Form, FormActions, FormGrid, FormSection, SubmitButton, TextAreaField, TextField } from '@/components/form';
import { t } from '@/lib/i18n/texts';
import { messages } from '@/lib/messages';
import { submitConsultation, type ConsultationFormState } from './consultation-actions';
import styles from './info-page.module.css';

const initial: ConsultationFormState = { ok: false, message: '', errors: {}, values: { fullName: '', mobile: '', details: '' } };

export function ConsultationForm() {
  const [state, action] = useActionState(submitConsultation, initial);
  return (
    <section id="consultation" className={`ui-stack ${styles.consultation}`} aria-labelledby="consultation-title">
      <h2 id="consultation-title" className="ui-heading-4">{t('shop.consultation-title')}</h2>
      {state.ok ? <Alert variant="success">{state.message}</Alert> : (
        <Form action={action} errors={state.errors} banner={state.message && !Object.keys(state.errors).length ? <Alert variant="danger">{state.message}</Alert> : null}>
          <FormSection card>
            <FormGrid>
              <TextField name="fullName" label={messages.fullName} autoComplete="name" defaultValue={state.values.fullName} maxLength={100} required />
              <TextField name="mobile" label={messages.mobile} hint={messages.mobileHint} autoComplete="tel" type="tel" ltr inputMode="tel" defaultValue={state.values.mobile} maxLength={32} required />
              <TextAreaField name="details" label={t('shop.consultation-details')} hint={t('shop.consultation-details-hint')} defaultValue={state.values.details} maxLength={1000} rows={4} required />
            </FormGrid>
            <p className="ui-text-muted">{t('shop.consultation-contact-purpose')}</p>
            <FormActions><SubmitButton>{t('shop.consultation-submit')}</SubmitButton></FormActions>
          </FormSection>
        </Form>
      )}
    </section>
  );
}
