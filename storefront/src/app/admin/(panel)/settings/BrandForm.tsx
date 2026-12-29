'use client';

import { useActionState } from 'react';
import { Form, FormActions, FormSection, SubmitButton } from '@/components/form';
import { INITIAL_FORM_STATE } from '@/lib/admin/form-state';
import { siteMessages } from '@/lib/admin/site-messages';
import type { SiteMediaInfo, ThemePayload } from '@/lib/admin/site-types';
import { FormBanner } from '../../_components/FormBits';
import { BrandFields } from '../site/_components/BrandFields';
import { publishBrandAction } from './actions';

const t = siteMessages.brand;

export function BrandForm({ theme, media, version }: { theme: ThemePayload; media: Record<string, SiteMediaInfo>; version: number | null }) {
  const [state, action] = useActionState(publishBrandAction, INITIAL_FORM_STATE);
  return (
    <Form action={action} errors={state.errors} banner={<FormBanner state={state} />}>
      <FormSection card title={t.title} hint={t.hint}>
        <BrandFields key={version} theme={theme} media={media} />
      </FormSection>
      <FormActions>
        <SubmitButton>{t.save}</SubmitButton>
      </FormActions>
    </Form>
  );
}
