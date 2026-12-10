'use client';

import { useActionState, useState } from 'react';
import { Alert } from '@/components/Alert';
import { Form, FormActions, FormGrid, RequiredNote, SubmitButton, TextAreaField, TextField } from '@/components/form';
import { Icon } from '@/components/Icon';
import { useFieldIds } from '@/components/form/Form';
import { formatNumber } from '@/lib/format';
import { formMessages } from '@/lib/form-messages';
import { reviewMessages as t } from '@/lib/review-messages';
import { INITIAL_REVIEW_STATE } from '@/lib/review-form';
import { submitReviewAction } from './actions';
import styles from './ReviewForm.module.css';

function RatingField({ defaultValue }: { defaultValue: string }) {
  const [rating, setRating] = useState(Number.parseInt(defaultValue, 10) || 0);
  const { id, error, describedBy, invalid } = useFieldIds('rating', false);

  return (
    <fieldset id={id} className={`ui-field ui-field--full ${styles.rating}`} role="radiogroup" aria-invalid={invalid} aria-describedby={describedBy} aria-required="true">
      <legend className="ui-label">
        {t.rating}
        <span className="ui-required" aria-hidden="true">
          *
        </span>
      </legend>
      <div className={styles.stars} dir="ltr">
        {[1, 2, 3, 4, 5].map((value) => (
          <label key={value} className={styles.starOption}>
            <input
              className={styles.starInput}
              type="radio"
              name="rating"
              value={value}
              checked={rating === value}
              onChange={() => setRating(value)}
              required
            />
            <span className={`${styles.star} ${rating >= value ? styles.selected : ''}`} aria-hidden="true">
              <Icon name="star" filled={rating >= value} />
            </span>
            <span className="ui-visually-hidden">{t.ratingOption(formatNumber(value))}</span>
          </label>
        ))}
      </div>
      {error && (
        <p id={`${id}-error`} className="ui-error">
          <span className="ui-visually-hidden">{formMessages.errorPrefix} </span>
          {error}
        </p>
      )}
    </fieldset>
  );
}

/**
 * The guest review form: a normal `<form>` posting to a Server Action (works without JavaScript). Name, mobile number, 1–5 stars and
 * a text. The extra field `website` is hidden from people (a honeypot for scripts).
 */
export function ReviewForm({ productSlug }: { productSlug: string }) {
  const [state, action] = useActionState(submitReviewAction, INITIAL_REVIEW_STATE);
  const { values, errors } = state;
  return (
    <Form
      action={action}
      errors={errors}
      banner={state.message ? <Alert variant={state.ok ? 'success' : 'danger'}>{state.message}</Alert> : null}
    >
      <input type="hidden" name="productSlug" value={productSlug} />
      {/* Honeypot: off-screen for everyone, never reachable by keyboard or screen reader, tempting for a script. */}
      <div aria-hidden="true" style={{ position: 'absolute', insetInlineStart: '-10000px', blockSize: 0, overflow: 'hidden' }}>
        <label>
          {t.website}
          <input type="text" name="website" tabIndex={-1} autoComplete="off" defaultValue="" />
        </label>
      </div>
      <RequiredNote />
      <FormGrid>
        <TextField name="name" label={t.name} defaultValue={values.name} autoComplete="name" maxLength={60} required />
        <TextField name="mobile" label={t.mobile} defaultValue={values.mobile} type="tel" inputMode="tel" ltr autoComplete="tel" required />
        <RatingField key={values.rating} defaultValue={values.rating} />
        <TextAreaField name="text" label={t.text} hint={t.textHint} defaultValue={values.text} rows={4} maxLength={2000} required />
      </FormGrid>
      <p className="ui-hint">{t.hint}</p>
      <FormActions>
        <SubmitButton>{t.submit}</SubmitButton>
      </FormActions>
    </Form>
  );
}
