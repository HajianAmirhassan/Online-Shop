'use server';

import { storeFetch } from '@/lib/store-api';
import { mapApiErrors } from '@/lib/checkout-form';
import { t } from '@/lib/i18n/texts';

export interface ConsultationFormState {
  ok: boolean;
  message: string;
  errors: Record<string, string>;
  values: { fullName: string; mobile: string; details: string };
}

export async function submitConsultation(_previous: ConsultationFormState, data: FormData): Promise<ConsultationFormState> {
  const field = (name: string) => String(data.get(name) ?? '').trim();
  const values = { fullName: field('fullName'), mobile: field('mobile'), details: field('details') };
  try {
    const result = await storeFetch<boolean>('POST', '/consultations', { body: values });
    if (result.ok) return { ok: true, message: t('shop.consultation-success'), errors: {}, values: { fullName: '', mobile: '', details: '' } };
    return { ok: false, message: result.problem.detail || t('shop.consultation-failed'), errors: mapApiErrors(result.problem.errors), values };
  } catch {
    return { ok: false, message: t('shop.consultation-failed'), errors: {}, values };
  }
}
