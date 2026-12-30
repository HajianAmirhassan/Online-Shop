'use client';

import Link from 'next/link';
import { useActionState } from 'react';
import { ChoiceGroup, Form, FormActions, FormSection, SubmitButton } from '@/components/form';
import { INITIAL_FORM_STATE } from '@/lib/admin/form-state';
import { siteEditorMessages, siteMessages } from '@/lib/admin/site-messages';
import { HOME_STYLES, type HomeStyle } from '@/lib/home-layout';
import { FormBanner } from '../../_components/FormBits';
import { publishHomeStyleAction } from './actions';

const t = siteMessages.homeStyle;
const { styles } = siteEditorMessages.home;

export function HomeStyleForm({ style, version }: { style: HomeStyle; version: number }) {
  const [state, action] = useActionState(publishHomeStyleAction, INITIAL_FORM_STATE);
  return (
    <Form action={action} errors={state.errors} banner={<FormBanner state={state} />}>
      <FormSection card title={t.title} hint={t.hint}>
        <ChoiceGroup key={version} name="homeStyle" legend={t.title} hideLegend defaultValue={style} options={HOME_STYLES.map((value) => ({ value, title: styles[value].title, description: styles[value].description }))} />
        <p><Link href="/admin/site/home">{t.edit}</Link></p>
      </FormSection>
      <FormActions>
        <SubmitButton>{t.save}</SubmitButton>
      </FormActions>
    </Form>
  );
}
