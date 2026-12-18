'use server';

import { revalidatePath } from 'next/cache';
import { adminFetch } from '@/lib/admin/api';
import { failState, okState, problemState, submittedFrom, type FormState } from '@/lib/admin/form-state';
import { checked, id as readId, text, whole } from '@/lib/admin/form-input';
import { adminMessages } from '@/lib/admin/messages';
import type { AdminCategory } from '@/lib/admin/types';
import { applyPathChange, refreshPublicPaths } from '@/lib/admin/route-actions';

export type CategoryFormState = FormState & { createdId?: number };

export async function saveCategoryAction(_previous: CategoryFormState, formData: FormData): Promise<CategoryFormState> {
  const id = readId(formData);
  const submitted = submittedFrom(formData);
  const body = {
    name: text(formData, 'name'),
    slug: id === null ? text(formData, 'slug') : null, // the slug is set on create only (immutable)
    parentId: whole(formData, 'parentId'),
    description: text(formData, 'description') || null,
    sortOrder: whole(formData, 'sortOrder') ?? 0,
    isActive: checked(formData, 'isActive'),
    path: id === null ? text(formData, 'path') || null : null, // create only; an edit changes it through the routes endpoint below
    ...(formData.has('coverMediaId') ? { cover: { mediaId: whole(formData, 'coverMediaId') } } : {}),
    ...(formData.has('filterCodes') ? { filters: { codes: checked(formData, 'customFilters') ? text(formData, 'filterCodes').split(/[\s,\u060c]+/).filter(Boolean) : null } } : {}),
  };
  if (id !== null) {
    // The URL first: a refused path stops here and nothing else is saved.
    const path = await applyPathChange('category', id, formData, submitted);
    if (!path.ok) return path.state;
  }
  const result = await adminFetch<AdminCategory>(id === null ? 'POST' : 'PUT', id === null ? '/admin/categories' : `/admin/categories/${id}`, { body });
  if (!result.ok) return problemState(result.problem, submitted);
  refreshPublicPaths();
  revalidatePath('/admin/categories');
  return { ...okState(adminMessages.saved), ...(id === null ? { createdId: result.body.id } : {}) };
}

export async function deleteCategoryAction(_previous: FormState, formData: FormData): Promise<FormState> {
  const id = readId(formData);
  if (id === null) return failState(adminMessages.failed);
  const result = await adminFetch<unknown>('DELETE', `/admin/categories/${id}`);
  if (!result.ok) return problemState(result.problem);
  refreshPublicPaths(); // the deleted category's paths answer 410 from now on
  revalidatePath('/admin/categories');
  return okState(adminMessages.taxonomy.deleted);
}
