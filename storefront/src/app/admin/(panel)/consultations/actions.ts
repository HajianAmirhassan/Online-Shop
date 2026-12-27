'use server';

import { revalidatePath } from 'next/cache';
import { adminFetch } from '@/lib/admin/api';
import { id, text } from '@/lib/admin/form-input';
import { failState, okState, problemState, type FormState } from '@/lib/admin/form-state';
import { adminMessages } from '@/lib/admin/messages';

export async function updateConsultationAction(_previous: FormState, data: FormData): Promise<FormState> {
  const requestId = id(data);
  if (requestId === null) return failState(adminMessages.failed);
  const result = await adminFetch<boolean>('PUT', `/admin/consultations/${requestId}`, { body: { status: text(data, 'status'), rowVersion: text(data, 'rowVersion') } });
  if (!result.ok) return problemState(result.problem);
  revalidatePath('/admin/consultations');
  revalidatePath('/admin');
  return okState(adminMessages.saved);
}
