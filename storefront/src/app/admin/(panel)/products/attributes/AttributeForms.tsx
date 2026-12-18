'use client';

import { useActionState } from 'react';
import { CheckField, Form, FormGrid, FormActions, TextField, SubmitButton } from '@/components/form';
import { INITIAL_FORM_STATE } from '@/lib/admin/form-state';
import { adminMessages } from '@/lib/admin/messages';
import type { AdminAttribute } from '@/lib/admin/types';
import { FormBanner } from '../../../_components/FormBits';
import { addOption, saveAttribute } from './actions';
import { t } from '@/lib/i18n/texts';

export function AttributeForm({ attribute }: { attribute?: AdminAttribute }) {
  const [state, action] = useActionState(saveAttribute, INITIAL_FORM_STATE);
  return <Form action={action} errors={state.errors} banner={<FormBanner state={state} />}>
    {attribute && <input type="hidden" name="id" value={attribute.id} />}
    <FormGrid>
      <TextField name="name" label={adminMessages.products.name} defaultValue={attribute?.name} required />
      {!attribute && <TextField name="code" label={adminMessages.products.slug} hint={adminMessages.products.slugHint} ltr required />}
      <TextField name="sortOrder" label={adminMessages.products.sortOrder} defaultValue={attribute?.sortOrder ?? 0} inputMode="numeric" ltr />
      {attribute?.type !== 'text' && <CheckField name="isFilterable" label={t('admin.attributes.filterable')} defaultChecked={attribute?.isFilterable ?? true} />}
    </FormGrid>
    <FormActions><SubmitButton>{attribute ? adminMessages.save : adminMessages.create}</SubmitButton></FormActions>
  </Form>;
}

export function OptionForm({ id }: { id: number }) {
  const [state, action] = useActionState(addOption.bind(null, id), INITIAL_FORM_STATE);
  return <Form action={action} errors={state.errors} banner={<FormBanner state={state} />} inline>
    <TextField name="value" label={adminMessages.products.name} required />
    <TextField name="slug" label={adminMessages.products.slug} ltr required />
    <TextField name="sortOrder" label={adminMessages.products.sortOrder} defaultValue={0} inputMode="numeric" ltr />
    <SubmitButton>{t('admin.attributes.add-option')}</SubmitButton>
  </Form>;
}
