import { getCategoryTree, type CategoryLinkDto } from '@/lib/catalog';
import type { HomeStyle } from '@/lib/home-layout';
import { messages } from '@/lib/messages';
import type { HeroSlide, HomeBlock, SiteImage } from '@/lib/site-config';
import { HeroFilm, PhotoFilm, type FilmChapter } from './HeroFilm';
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
 * The opening film's four captions, or null when the shop's own slides make the film: the admin uploaded a photo, or wrote
 * more slides than the film has chapters. Their own copy takes the last chapters, where the lights are on; the film's fills the rest.
 */
export function filmChapters(configured: readonly HeroSlide[]): FilmChapter[] | null {
  const story = messages.homeFilmChapters;
  if (configured.length > story.length + 1 || configured.some((slide) => slide.image || slide.mobileImage)) return null;
  const own = configured.length > 0 ? configured : [brandSlide()];
  return [
    ...story.slice(0, story.length + 1 - own.length).map((chapter) => ({ ...chapter, link: null, linkLabel: '' })),
    ...own.map(({ title, text, link, linkLabel }, i) => i < own.length - 1 ? { title, text, link, linkLabel } : {
      title: title || messages.homeHeroTitle,
      text: text || messages.homeHeroText,
      link: link || '/search',
      linkLabel: linkLabel || messages.homeDiscover,
    }),
  ];
}

/** The home hero: a scroll film (the chandelier, or the shop's own photos) or, in the other home styles, the slider. */
export async function HeroBlock({ data, style, categoryHref }: { data: Data; style: HomeStyle; categoryHref?: string }) {
  const chapters = style === 'film' ? filmChapters(data.slides) : null;
  if (chapters) return <HeroFilm chapters={chapters} categoryHref={categoryHref} />;
  const categories = data.autoFill ? await getCategoryTree().catch(() => []) : [];
  const slides = heroSlides(data.slides, categories, { autoFill: data.autoFill, maxSlides: data.maxSlides });
  // One photo has nothing to dissolve into.
  if (style === 'film' && slides.length > 1) return <PhotoFilm slides={slides} categoryHref={categoryHref} />;
  return <HeroSlider slides={slides} autoplaySeconds={data.autoplaySeconds} transition={data.transition} categoryHref={categoryHref} />;
}
