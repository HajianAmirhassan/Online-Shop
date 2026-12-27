import { SITEMAP_NAMES, sitemapResponse } from '@/lib/sitemaps';

export async function GET(_request: Request, { params }: { params: Promise<{ name: string }> }) {
  const file = (await params).name;
  const name = SITEMAP_NAMES.find((part) => file === `${part}.xml`);
  if (!name) return new Response('Not found', { status: 404 });
  return sitemapResponse(name);
}
