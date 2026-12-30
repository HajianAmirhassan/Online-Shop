import { cookies } from 'next/headers';
import type { ReactNode } from 'react';
import { AnnouncementBar } from '@/components/AnnouncementBar';
import { Analytics } from '@/components/Analytics';
import { COMPARE_COOKIE, parseCompare } from '@/lib/compare';
import { WISHLIST_COOKIE, parseWishlist } from '@/lib/wishlist';
import { JsonLd } from '@/components/JsonLd';
import { PreviewBanner } from '@/components/PreviewBanner';
import { SiteFooter, type FooterGroup } from '@/components/SiteFooter';
import { SiteHeader } from '@/components/SiteHeader';
import { TrustBadges } from '@/components/TrustBadges';
import { ANNOUNCEMENT_COOKIE, isAnnouncementDismissed } from '@/lib/announcement';
import { getCategoryTree } from '@/lib/catalog';
import { getContentPages, getInfoLinks } from '@/lib/content';
import { getEntitySeo } from '@/lib/entity-seo';
import { messages } from '@/lib/messages';
import { organizationJsonLd } from '@/lib/seo';
import { buildMenu } from '@/lib/site-menu';
import { SOCIAL_PLATFORMS, getPreviewConfig, getSiteConfig } from '@/lib/site-config';
import { getCartCount } from '@/lib/store';
import { getStoreInfo } from '@/lib/store-info';
import { isWithinSiteSchedule } from '@/lib/site-schedule';

/** The public shop's header, footer and structured data around a page. The admin panel has its own shell. */
export async function ShopChrome({ children }: { children: ReactNode }) {
  const [categories, config, preview] = await Promise.all([getCategoryTree(), getSiteConfig(), getPreviewConfig()]);
  const [cartCount, info, infoLinks, pages] = await Promise.all([
    getCartCount(), getStoreInfo(), getInfoLinks(), getContentPages().catch(() => []),
  ]);
  const returnPage = pages.find((page) => page.slug === 'returns' && page.isDraft === false);
  const returnPolicyPath = returnPage && !(await getEntitySeo('contentPage', 'returns')).noIndex ? returnPage.path : null;
  const { seo, chrome, theme } = config;

  const categoryLinks = categories.map((c) => ({ label: c.name, href: c.path }));
  const groups: FooterGroup[] = [
    { title: messages.categories, links: categoryLinks },
    ...chrome.footer.columns.map((column) => ({ title: column.title, links: column.links.map((l) => ({ label: l.label, href: l.link })) })),
    { title: messages.infoPages, links: [{ label: messages.accountTitle, href: '/account' }, ...infoLinks, { label: messages.blog, href: '/blog' }] },
  ];
  const social = SOCIAL_PLATFORMS.flatMap((platform) => {
    const href = chrome.social[platform];
    return href ? [{ label: messages.socialNames[platform], href }] : [];
  });
  const instagram = info?.instagramHandle || undefined;
  const sameAs = [...social.map((s) => s.href), ...(instagram ? [`https://www.instagram.com/${instagram}/`] : [])];
  const announcement = chrome.announcement;
  const compareCount = parseCompare((await cookies()).get(COMPARE_COOKIE)?.value).length;
  const wishlistCount = parseWishlist((await cookies()).get(WISHLIST_COOKIE)?.value).length;
  const showAnnouncement = announcement.enabled && (preview || (
    isWithinSiteSchedule(announcement, Date.now()) &&
    !isAnnouncementDismissed((await cookies()).get(ANNOUNCEMENT_COOKIE)?.value, announcement.text)
  ));

  return (
    <>
      <JsonLd data={organizationJsonLd({ name: seo.siteName, logoUrl: theme.logo?.url, sameAs, returnPolicyPath })} />
      {preview && <PreviewBanner />}
      {/* Analytics: only with a configured id, never in a draft preview, started after the first interaction or idle time. */}
      {seo.ga4Id && !preview && <Analytics id={seo.ga4Id} />}
      {showAnnouncement && <AnnouncementBar text={announcement.text} href={announcement.link} style={announcement.style} dismissible={announcement.dismissible} />}
      <SiteHeader brandName={seo.siteName} logo={theme.logo} menu={buildMenu(chrome.headerMenu, categories)} cartCount={cartCount} compareCount={compareCount} wishlistCount={wishlistCount} />
      <main id="main" tabIndex={-1}>
        {children}
      </main>
      <SiteFooter
        brandName={seo.siteName}
        logo={theme.logo}
        about={chrome.footer.about}
        groups={groups}
        phone={info?.storePhone || undefined}
        address={info?.storeAddress || undefined}
        hours={info?.workingHours || undefined}
        instagram={instagram}
        social={social}
        copyright={`© ${seo.siteName}`}
        badges={config.badges.enamad || config.badges.samandehi ? <TrustBadges badges={config.badges} /> : undefined}
      />
    </>
  );
}
