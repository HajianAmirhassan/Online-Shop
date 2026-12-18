import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { heroSlides } from '../src/components/home/HeroBlock';
import { HeroSlider } from '../src/components/home/HeroSlider';
import type { HeroSlide } from '../src/lib/site-config';

const slide = (extra: Partial<HeroSlide> = {}): HeroSlide => ({
  image: { url: '/own.webp', width: 10, height: 10 },
  mobileImage: null,
  alt: 'alt',
  title: 'title',
  text: 'text',
  linkLabel: 'label',
  link: '/own',
  overlay: 'light',
  ...extra,
});

const categories = [
  { slug: 'lamps', name: 'لامپ', path: '/category/lamps' },
  { slug: 'chandeliers', name: 'لوستر', path: '/category/chandeliers' },
  { slug: 'wall', name: 'دیواری', path: '/category/wall' },
  { slug: 'spare', name: 'یدکی', path: '/category/spare' },
];

describe('heroSlides', () => {
  it('renders one responsive image per slide and prioritizes the first image', () => {
    const slides = [
      slide({ image: { url: '/media/site/desktop.webp', width: 1200, height: 600 }, mobileImage: { url: '/media/site/mobile.webp', width: 600, height: 800 } }),
      slide({ image: { url: '/media/site/second.webp', width: 1200, height: 600 } }),
    ];
    const markup = renderToStaticMarkup(createElement(HeroSlider, { slides, autoplaySeconds: 0, transition: 'fade' }));
    expect(markup.match(/<img\b/g)).toHaveLength(2);
    expect(markup).toContain('<source media="(max-width: 767px)"');
    expect(markup).toContain('mobile.webp');
    expect(markup).toContain('fetchPriority="high"');
    expect(markup).toContain('loading="lazy"');
  });
  it('keeps two or more configured slides untouched', () => {
    const configured = [slide(), slide({ link: '/second' })];
    expect(heroSlides(configured, categories)).toEqual(configured);
  });

  it('fills an empty hero with the brand slide and one slide per category, capped at four', () => {
    const slides = heroSlides([], categories);
    expect(slides).toHaveLength(4);
    expect(slides.map((s) => s.link)).toEqual(['/search', '/category/lamps', '/category/chandeliers', '/category/wall']);
    expect(slides.every((s) => s.image !== null)).toBe(true);
  });

  it('keeps a lone configured slide first and generates the rest after it', () => {
    const slides = heroSlides([slide()], categories);
    expect(slides[0].link).toBe('/own');
    expect(slides.slice(1).map((s) => s.title)).toEqual(['لامپ', 'لوستر', 'دیواری']);
  });

  it('keeps a configured slide\'s own copy when it has no image', () => {
    const slides = heroSlides([slide({ image: null, title: 'عنوان خودم' })], []);
    expect(slides).toHaveLength(1);
    expect(slides[0].title).toBe('عنوان خودم');
    expect(slides[0].image?.url).toBe('/home/gallery.webp');
  });

  it('falls back to the brand slide alone when the catalog is unreachable', () => {
    expect(heroSlides([], [])).toHaveLength(1);
  });
});
