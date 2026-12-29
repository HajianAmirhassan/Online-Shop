'use client';

import { TextField } from '@/components/form';
import { siteMessages } from '@/lib/admin/site-messages';
import type { SiteMediaInfo, ThemePayload } from '@/lib/admin/site-types';
import { ImageUploadField, type UploadedImage } from './ImageUploadField';

const t = siteMessages.theme;

function imageOf(media: Record<string, SiteMediaInfo>, id: number | undefined): UploadedImage | null {
  const info = id === undefined ? undefined : media[String(id)];
  return id !== undefined && info ? { id, url: info.url, width: info.width, height: info.height } : null;
}

/** Logo, its alternative text and the favicon (names are the theme payload's paths). */
export function BrandFields({ theme, media }: { theme: ThemePayload; media: Record<string, SiteMediaInfo> }) {
  return (
    <>
      <ImageUploadField name="logo.mediaId" label={t.logo} hint={t.logoHint} purpose="logo" initial={imageOf(media, theme.logo?.mediaId)} removable onPrimary />
      <TextField name="logo.alt" label={t.logoAlt} defaultValue={theme.logo?.alt ?? ''} maxLength={100} />
      <ImageUploadField name="favicon.mediaId" label={t.favicon} hint={t.faviconHint} purpose="favicon" initial={imageOf(media, theme.favicon?.mediaId)} removable onPrimary />
    </>
  );
}
