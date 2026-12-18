'use client';

import { useActionState, useState } from 'react';
import { INITIAL_FORM_STATE } from '@/lib/admin/form-state';
import { adminMessages } from '@/lib/admin/messages';
import type { AdminBlogPost, RouteTarget } from '@/lib/admin/types';
import { PathField } from '../../_components/PathField';
import { renderMarkdown } from '@/lib/markdown';
import { CheckField, Form, FormActions, FormBlock, FormGrid, FormSection, RequiredNote, SubmitButton, TextAreaField, TextField } from '@/components/form';
import { ComboField } from '@/components/form';
import { Button } from '@/components/Button';
import { ImageUploadField } from '../site/_components/ImageUploadField';
import type { LinkTarget } from '@/lib/admin/site-types';
import { siteEditorMessages } from '@/lib/admin/site-messages';
import { formatNumber } from '@/lib/format';
import { FormBanner } from '../../_components/FormBits';
import { deleteBlogAction, saveBlogAction, searchBlogCatalog } from './actions';

const t = adminMessages.blog;

/** Create (no `post`) or edit a post: title, excerpt, Markdown body with a live preview from the storefront's safe renderer. */
export function BlogEditor({ post, route, canUpload }: { post?: AdminBlogPost; route?: RouteTarget; canUpload: boolean }) {
  const [state, action] = useActionState(saveBlogAction, INITIAL_FORM_STATE);
  const [body, setBody] = useState(post?.body ?? '');
  const [version, setVersion] = useState(post?.rowVersion);

  // After a save (or a reload following a conflict) the server's text replaces what is in the box.
  if (post && version !== post.rowVersion) {
    setVersion(post.rowVersion);
    setBody(post.body);
  }

  return (
    <Form action={action} errors={state.errors} banner={<FormBanner state={state} />}>
      {post && <input type="hidden" name="id" value={post.id} />}
      {post && <input type="hidden" name="rowVersion" value={post.rowVersion} />}
      <RequiredNote />

      <FormGrid>
        <div key={post?.rowVersion ?? 'new'} style={{ display: 'contents' }}>
          <TextField name="title" label={t.postTitle} defaultValue={post?.title} required full maxLength={150} />
          {!post && <TextField name="slug" label={t.slug} hint={t.slugHint} ltr required maxLength={100} />}
          <TextAreaField name="excerpt" label={t.excerpt} defaultValue={post?.excerpt} required rows={3} maxLength={300} />
        </div>
        <PathField key={route?.rowVersion ?? 'new'} route={route} defaultPattern="/blog/<slug>" />

        <TextAreaField name="body" label={t.body} value={body} onChange={(event) => setBody(event.target.value)} rows={22} code />

        <FormBlock title={t.preview}>
          {/* Safe: raw HTML is disabled and only safe links survive (lib/markdown.ts), same as on the public page. */}
          <div className="ui-prose" dangerouslySetInnerHTML={{ __html: renderMarkdown(body) }} />
        </FormBlock>

        <div key={`publish-${post?.rowVersion ?? 'new'}`} style={{ display: 'contents' }}>
          <CheckField name="publish" label={t.publish} hint={t.publishHint} defaultChecked={post?.isPublished} full />
        </div>
      </FormGrid>
      <BlogMerchandising key={post?.rowVersion ?? 'new'} post={post} canUpload={canUpload} />

      <FormActions>
        <SubmitButton>{adminMessages.save}</SubmitButton>
      </FormActions>
    </Form>
  );
}

function BlogMerchandising({ post, canUpload }: { post?: AdminBlogPost; canUpload: boolean }) {
  const data = post?.merchandising;
  const [products, setProducts] = useState((data?.products ?? []).filter((target) => target.exists));
  const [categories, setCategories] = useState((data?.categories ?? []).filter((target) => target.exists));
  return (
    <FormSection card title={t.catalogLinks}>
      <CheckField name="isCollection" label={t.isCollection} defaultChecked={data?.isCollection ?? false} />
      {canUpload ? (
        <ImageUploadField name="coverMediaId" label={t.cover} purpose="banner" initial={data?.cover ?? null} removable />
      ) : <input type="hidden" name="coverMediaId" value={data?.cover?.id ?? ''} />}
      <CatalogPicker type="product" selected={products} onChange={setProducts} />
      <CatalogPicker type="category" selected={categories} onChange={setCategories} />
    </FormSection>
  );
}

function CatalogPicker({ type, selected, onChange }: { type: 'product' | 'category'; selected: LinkTarget[]; onChange: (value: LinkTarget[]) => void }) {
  const label = type === 'product' ? t.relatedProducts : t.relatedCategories;
  const field = type === 'product' ? 'relatedProductId' : 'relatedCategoryId';
  const link = siteEditorMessages.link;
  return (
    <FormSection title={label}>
      {selected.map((target) => (
        <div key={target.id} className="ui-cluster">
          <input type="hidden" name={field} value={target.id} />
          <span>{target.label}</span>
          <Button type="button" variant="secondary" onClick={() => onChange(selected.filter((item) => item.id !== target.id))}>{adminMessages.delete}</Button>
        </div>
      ))}
      <ComboField name={`${field}Search`} label={label} selectedLabel="" disabled={selected.length >= 12}
        messages={{ searching: link.searching, noResults: link.noResults, results: link.results }} formatCount={formatNumber}
        search={async (query) => (await searchBlogCatalog(type, query)).filter((target) => !selected.some((item) => item.id === target.id))
          .map((target) => ({ value: String(target.id), label: target.label, detail: target.path ?? undefined }))}
        onSelect={(option) => onChange([...selected, { id: Number(option.value), type, label: option.label, path: null, exists: true, state: 'published' }])} />
    </FormSection>
  );
}

/** Deleting is irreversible, so it sits behind a disclosure with a warning. */
export function DeleteBlogForm({ id, slug }: { id: number; slug: string }) {
  const [state, action] = useActionState(deleteBlogAction, INITIAL_FORM_STATE);
  return (
    <details>
      <summary>{t.deleteTitle}</summary>
      <Form action={action} errors={state.errors} banner={<FormBanner state={state} />}>
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="slug" value={slug} />
        <FormSection hint={t.deleteWarning}>
          <FormActions>
            <SubmitButton variant="danger">{t.deleteConfirm}</SubmitButton>
          </FormActions>
        </FormSection>
      </Form>
    </details>
  );
}
