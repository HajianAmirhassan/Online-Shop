import { getCategoryTree, type CategoryLinkDto } from '@/lib/catalog';
import { messages } from '@/lib/messages';
import type { HeroSlide, HomeBlock, SiteImage } from '@/lib/site-config';
import { HeroSlider } from './HeroSlider';

type Data = Extract<HomeBlock, { type: 'hero' }>['data'];

/** The bundled lifestyle photos the generated slides rotate through, with their real pixel sizes. */
const SCENES: readonly SiteImage[] = [
  { url: '/home/gallery.webp', width: 1920, height: 1071 },
  { url: '/home/interior.webp', width: 1600, height: 806 },
  { url: '/home/lamps.webp', width: 1920, height: 1080 },
];

function scene(index: number): SiteImage {
  return SCENES[index % SCENES.length];
}

/** The brand slide: shown first whenever the admin configured no usable slide of their own. */
function brandSlide(): HeroSlide {
  return {
    image: scene(0),
    mobileImage: null,
    alt: messages.homeHeroAlt,
    title: messages.homeHeroTitle,
    text: messages.homeHeroText,
    linkLabel: messages.homeDiscover,
    link: '/search',
    overlay: 'strong',
  };
}

/**
 * The slides the hero shows: the ones the admin configured, or, when they left fewer than two, those plus the brand
 * slide and one per top-level category (in catalog order) so the slider follows the real store. Each category slide
 * links to that category's CURRENT path, like the category tiles do.
 */
export function heroSlides(
  configured: readonly HeroSlide[],
  categories: readonly CategoryLinkDto[],
  { autoFill = true, maxSlides = 4 }: { autoFill?: boolean; maxSlides?: number } = {},
): HeroSlide[] {
  // A configured slide with no image of its own still keeps its own copy; only what it leaves empty falls back.
  const base = configured.map((slide, i) => slide.image ? slide : {
    ...slide,
    image: scene(i),
    alt: slide.alt || messages.homeHeroAlt,
    title: slide.title || messages.homeHeroTitle,
    text: slide.text || messages.homeHeroText,
    link: slide.link || '/search',
    linkLabel: slide.linkLabel || messages.homeDiscover,
    overlay: 'strong' as const,
  });
  if (base.length > 1 || !autoFill) return base.length > 0 ? base : [brandSlide()];
  const start = base.length > 0 ? base : [brandSlide()];
  const generated = categories.slice(0, Math.max(0, maxSlides - start.length)).map((category, i) => ({
    image: scene(start.length + i),
    mobileImage: null,
    alt: messages.homeHeroAlt,
    title: category.name,
    text: messages.homeHeroText,
    linkLabel: messages.homeDiscover,
    link: category.path,
    overlay: 'strong' as const,
  }));
  return [...start, ...generated];
}

/**
 * The home hero. The configured hero keeps its own autoplay setting (0 = off); a hero the admin never filled in gets the
 * generated slides and rotates on its own.
 */
export async function HeroBlock({ data, categoryHref }: { data: Data; categoryHref?: string }) {
  const categories = data.autoFill ? await getCategoryTree().catch(() => []) : [];
  const slides = heroSlides(data.slides, categories, { autoFill: data.autoFill, maxSlides: data.maxSlides });
  return <HeroSlider slides={slides} autoplaySeconds={data.autoplaySeconds} transition={data.transition} categoryHref={categoryHref} />;
}
