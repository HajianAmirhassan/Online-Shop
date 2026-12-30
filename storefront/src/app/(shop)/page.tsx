import Link from 'next/link';
import { HomeBlocks } from '@/components/home/HomeBlocks';
import { HomeExperience } from '@/components/home/HomeExperience';
import { HeroFilm } from '@/components/home/HeroFilm';
import { filmChapters, heroSlides } from '@/components/home/HeroBlock';
import styles from '@/components/home/HomeExperience.module.css';
import { JsonLd } from '@/components/JsonLd';
import { ProductCard } from '@/components/ProductCard';
import { getCategoryTree, getProducts } from '@/lib/catalog';
import { messages } from '@/lib/messages';
import { contactJsonLd, pageMetadata, websiteJsonLd } from '@/lib/seo';
import { getPreviewConfig, getSiteConfig } from '@/lib/site-config';
import { isWithinSiteSchedule } from '@/lib/site-schedule';
import { getStoreInfo } from '@/lib/store-info';

/** The home title is used as is (not run through the title template). */
export async function generateMetadata() {
  const { seo, home } = await getSiteConfig();
  // Without a configured share image, the first hero photo represents the shop better than the logo.
  const hero = home.blocks.find((block) => block.type === 'hero');
  const image = seo.defaultOgImage?.url ?? (hero?.type === 'hero' ? heroSlides(hero.data.slides, [], { autoFill: false })[0].image?.url : undefined);
  return { ...pageMetadata({ title: seo.homeTitle, description: seo.defaultDescription, path: '/', siteName: seo.siteName, image }), title: { absolute: seo.homeTitle } };
}

const NEWEST_COUNT = 8;

/** Store/LocalBusiness structured data for the home page, from the same real settings the contact page uses. */
async function HomeJsonLd({ name }: { name: string }) {
  const info = await getStoreInfo();
  return (
    <>
      <JsonLd data={websiteJsonLd(name)} />
      {info && <JsonLd data={contactJsonLd({ name, phone: info.storePhone, address: info.storeAddress, instagram: info.instagramHandle })} />}
    </>
  );
}

export default async function HomePage() {
  const { home, seo } = await getSiteConfig();
  if (home.configured) {
    const preview = await getPreviewConfig();
    const now = Date.now();
    const blocks = preview ? home.blocks : home.blocks.filter((block) => (block.type !== 'banner' && block.type !== 'productRow') || isWithinSiteSchedule(block.data, now));
    return (
      <HomeExperience showBackTop={blocks.length > 0} motion={home.style !== 'classic'}>
        <span id="home-start" />
        <h1 className="ui-visually-hidden">{seo.siteName}</h1>
        <HomeJsonLd name={seo.siteName} />
        <HomeBlocks blocks={blocks} style={home.style} />
      </HomeExperience>
    );
  }

  const [categories, newest] = await Promise.all([getCategoryTree(), getProducts({ inStock: true, pageSize: NEWEST_COUNT })]);

  return (
    <HomeExperience>
      <span id="home-start" />
      <h1 className="ui-visually-hidden">{seo.siteName}</h1>
      <HomeJsonLd name={seo.siteName} />
      <div data-home-block data-home-hero="first">
        <HeroFilm chapters={filmChapters([])!} categoryHref={categories.length ? '#home-categories' : undefined} />
      </div>
      {(categories.length > 0 || (newest && newest.items.length > 0)) && (
        <div className={`ui-container ui-stack ${styles.fallback}`}>
          {categories.length > 0 && (
            <section id="home-categories" tabIndex={-1} data-home-block aria-labelledby="cats">
              <h2 id="cats" className="ui-heading-3">{messages.categories}</h2>
              <ul className={`ui-cluster ${styles.fallbackLinks}`}>
                {categories.map((category) => (
                  <li key={category.slug}><Link href={category.path}>{category.name}</Link></li>
                ))}
              </ul>
            </section>
          )}
          {newest && newest.items.length > 0 && (
            <section className="ui-stack" data-home-block aria-labelledby="latest">
              <h2 id="latest" className="ui-heading-3">{messages.newestProducts}</h2>
              <div className="ui-product-grid">
                {newest.items.map((product, index) => (
                  <ProductCard key={product.slug} product={product} priority={index < 4} />
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </HomeExperience>
  );
}
