import { sitemapResponse } from '@/lib/sitemaps';

/** The sitemap index lists the non-empty child sitemaps. */
export function GET() {
  return sitemapResponse();
}
