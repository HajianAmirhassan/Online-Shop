import type { MetadataRoute } from 'next';
import { getSiteConfig } from '@/lib/site-config';
import { themeColor } from '@/lib/theme-css';

// The name, colors and icon follow the published site configuration, so nothing is baked in at build time.
export const dynamic = 'force-dynamic';

/** Web app manifest: lets a visitor add the shop to the home screen. There is no service worker (prices must stay live). */
export default async function manifest(): Promise<MetadataRoute.Manifest> {
  const { seo, theme } = await getSiteConfig();
  return {
    id: '/',
    name: seo.siteName,
    short_name: seo.siteName,
    description: seo.defaultDescription,
    start_url: '/',
    display: 'standalone',
    lang: 'fa',
    dir: 'rtl',
    theme_color: themeColor(theme),
    background_color: theme.background,
    icons: theme.favicon ? [192, 512].map((size) => ({ src: `/site-icon/${size}`, sizes: `${size}x${size}`, type: 'image/png' })) : [],
  };
}
