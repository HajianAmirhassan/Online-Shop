'use client';

import { useActionState } from 'react';
import { Form, SelectField, SubmitButton } from '@/components/form';
import { INITIAL_FORM_STATE } from '@/lib/admin/form-state';
import { adminMessages } from '@/lib/admin/messages';
import type { AdminConsultation } from '@/lib/admin/types';
import { t } from '@/lib/i18n/texts';
import { FormBanner } from '../../_components/FormBits';
import { updateConsultationAction } from './actions';

export function StatusForm({ request }: { request: AdminConsultation }) {
  const [state, action] = useActionState(updateConsultationAction, INITIAL_FORM_STATE);
  return (
    <Form action={action} inline banner={<FormBanner state={state} />} errors={state.errors}>
      <input type="hidden" name="id" value={request.id} />
      <input type="hidden" name="rowVersion" value={request.rowVersion} />
      <SelectField name="status" label={adminMessages.orders.status} hideLabel defaultValue={request.status} key={request.rowVersion}>
        {(['new', 'contacted', 'closed'] as const).map(status => <option key={status} value={status}>{t(`admin.consultations.${status}`)}</option>)}
      </SelectField>
      <SubmitButton variant="secondary">{adminMessages.save}</SubmitButton>
    </Form>
  );
}
