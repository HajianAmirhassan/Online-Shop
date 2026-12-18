'use server';

import { revalidatePath } from 'next/cache';
import { adminFetch } from '@/lib/admin/api';
import { checked, text, whole } from '@/lib/admin/form-input';
import { okState, problemState, submittedFrom, type FormState } from '@/lib/admin/form-state';
import { adminMessages } from '@/lib/admin/messages';
import { refreshCatalog } from '@/lib/admin/route-actions';

export async function saveAttribute(_state: FormState, data: FormData): Promise<FormState> {
  const id = whole(data, 'id');
  const body = { name: text(data, 'name'), code: text(data, 'code'), isFilterable: checked(data, 'isFilterable'), sortOrder: whole(data, 'sortOrder') ?? 0 };
  const result = await adminFetch(id ? 'PUT' : 'POST', id ? `/admin/attributes/${id}` : '/admin/attributes', { body });
  if (!result.ok) return problemState(result.problem, submittedFrom(data));
  refreshCatalog();
  revalidatePath('/admin/products/attributes');
  return okState(adminMessages.saved);
}

export async function addOption(id: number, _state: FormState, data: FormData): Promise<FormState> {
  const body = { value: text(data, 'value'), slug: text(data, 'slug'), sortOrder: whole(data, 'sortOrder') ?? 0 };
  const result = await adminFetch('POST', `/admin/attributes/${id}/options`, { body });
  if (!result.ok) return problemState(result.problem, submittedFrom(data));
  refreshCatalog();
  revalidatePath('/admin/products/attributes');
  return okState(adminMessages.saved);
}
