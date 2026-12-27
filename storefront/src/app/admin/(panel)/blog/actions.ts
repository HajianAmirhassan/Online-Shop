'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { adminFetch } from '@/lib/admin/api';
import { checked, id as readId, text, whole } from '@/lib/admin/form-input';
import type { LinkTarget } from '@/lib/admin/site-types';
import { failState, okState, problemState, submittedFrom, type FormState } from '@/lib/admin/form-state';
import { adminMessages } from '@/lib/admin/messages';
import { applyPathChange, refreshPublicPaths } from '@/lib/admin/route-actions';
import type { AdminBlogPost } from '@/lib/admin/types';

/** What the storefront shows is cached for up to a minute; this refreshes the route caches right away. */
function refreshPublicPages(slug: string) {
  refreshPublicPaths(); // a new, changed or deleted post changes what the paths resolve to (and 404 → 410)
  revalidatePath('/blog');
  revalidatePath(`/blog/${slug}`);
  revalidatePath('/sitemap.xml');
}

/**
 * Creates (no id) or saves a post. `rowVersion` is the version the editor was loaded with, so saving over someone else's newer
 * edit is a 409 "data changed". The slug is only sent on create and never changes afterwards.
 */
export async function saveBlogAction(_previous: FormState, formData: FormData): Promise<FormState> {
  const postId = readId(formData);
  const submitted = submittedFrom(formData);
  const content = {
    title: text(formData, 'title'),
    excerpt: text(formData, 'excerpt'),
    body: String(formData.get('body') ?? ''),
    publish: checked(formData, 'publish'),
    merchandising: {
      isCollection: checked(formData, 'isCollection'),
      coverMediaId: whole(formData, 'coverMediaId'),
      productIds: formData.getAll('relatedProductId').map(Number),
      categoryIds: formData.getAll('relatedCategoryId').map(Number),
    },
  };

  if (postId === null) {
    const result = await adminFetch<AdminBlogPost>('POST', '/admin/blog', { body: { ...content, slug: text(formData, 'slug'), path: text(formData, 'path') || null } });
    if (!result.ok) return problemState(result.problem, submitted);
    refreshPublicPages(result.body.slug);
    revalidatePath('/admin/blog');
    redirect(`/admin/blog/${result.body.id}`);
  }

  // The URL first: a refused path stops here and nothing else is saved.
  const path = await applyPathChange('blogPost', postId, formData, submitted);
  if (!path.ok) return path.state;
  const result = await adminFetch<AdminBlogPost>('PUT', `/admin/blog/${postId}`, {
    body: { ...content, rowVersion: String(formData.get('rowVersion') ?? '') },
  });
  if (!result.ok) return problemState(result.problem, submitted);
  refreshPublicPages(result.body.slug);
  revalidatePath('/admin/blog');
  revalidatePath(`/admin/blog/${postId}`);
  return okState(adminMessages.saved);
}

export async function searchBlogCatalog(type: 'product' | 'category', query: string): Promise<LinkTarget[]> {
  const result = await adminFetch<LinkTarget[]>('GET', `/admin/blog/catalog-targets?type=${type}&q=${encodeURIComponent(query.trim().slice(0, 60))}`);
  return result.ok ? result.body : [];
}

export async function deleteBlogAction(_previous: FormState, formData: FormData): Promise<FormState> {
  const postId = readId(formData);
  const slug = text(formData, 'slug');
  if (postId === null) return failState(adminMessages.failed);
  const result = await adminFetch<unknown>('DELETE', `/admin/blog/${postId}`);
  if (!result.ok) return problemState(result.problem);
  refreshPublicPages(slug);
  revalidatePath('/admin/blog');
  redirect('/admin/blog');
}
