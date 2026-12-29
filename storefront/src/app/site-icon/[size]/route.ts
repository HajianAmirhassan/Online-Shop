import sharp from 'sharp';
import { apiBaseUrl } from '@/lib/api';
import { getSiteConfig } from '@/lib/site-config';

/**
 * Derives the 32 / 180 / 192 / 512 px icons from the published favicon (one square PNG uploaded in the admin). The browser asks
 * for these through the <link rel="icon"> / apple-touch-icon tags the root layout writes,
 * and through the web app manifest.
 */
const SIZES = new Set([32, 180, 192, 512]);

export async function GET(_request: Request, context: { params: Promise<{ size: string }> }) {
  const { size: raw } = await context.params;
  const size = Number(raw);
  if (!SIZES.has(size)) return new Response(null, { status: 404 });

  const { theme } = await getSiteConfig();
  if (!theme.favicon) return new Response(null, { status: 404 });

  try {
    const source = await fetch(`${apiBaseUrl()}${theme.favicon.url}`, { signal: AbortSignal.timeout(5_000), next: { revalidate: 3600 } });
    if (!source.ok) return new Response(null, { status: 404 });
    const png = await sharp(Buffer.from(await source.arrayBuffer()))
      .resize(size, size, { fit: 'cover' })
      // A 256-color palette: the 192 px icon is 10 KB instead of 26 KB, and browsers fetch it for the manifest on every first visit.
      .png({ palette: true, effort: 10 })
      .toBuffer();
    return new Response(new Uint8Array(png), { headers: { 'Content-Type': 'image/png', 'Cache-Control': 'public, max-age=3600' } });
  } catch {
    return new Response(null, { status: 404 });
  }
}
