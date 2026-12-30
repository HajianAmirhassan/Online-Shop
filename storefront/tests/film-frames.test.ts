import { describe, expect, it } from 'vitest';
import { filmChapters } from '../src/components/home/HeroBlock';
import { loadOrder, nearestFrame } from '../src/lib/film-frames';
import type { HeroSlide } from '../src/lib/site-config';

const slide = (extra: Partial<HeroSlide> = {}): HeroSlide => ({ image: null, mobileImage: null, alt: '', title: 'own', text: '', linkLabel: '', link: null, overlay: 'strong', ...extra });

describe('hero film', () => {
  it('fetches every frame once, a coarse pass first', () => {
    const { coarse, rest } = loadOrder(97);
    expect(coarse).toHaveLength(13);
    expect(coarse.at(-1)).toBe(96);
    expect([...coarse, ...rest].sort((a, b) => a - b)).toEqual(Array.from({ length: 97 }, (_, i) => i));
    expect(loadOrder(10).coarse).toEqual([0, 8, 9]);
  });

  it('falls back to the closest loaded frame', () => {
    expect(nearestFrame(new Set(), 5)).toBe(-1);
    expect(nearestFrame(new Set([0, 8, 16]), 11)).toBe(8);
  });

  it('ends on the configured copy and fills what it leaves empty', () => {
    expect(filmChapters([])).toHaveLength(4);
    const chapters = filmChapters([slide()])!;
    expect(chapters).toHaveLength(4);
    expect(chapters[3]).toMatchObject({ title: 'own', link: '/search' });
    expect(chapters[3].linkLabel).not.toBe('');
    expect(filmChapters([slide({ title: 'a' }), slide({ title: 'b' })])!.slice(2).map((c) => c.title)).toEqual(['a', 'b']);
  });

  it('leaves the slider in charge once the admin uploads a photo or writes more slides than the film has chapters', () => {
    expect(filmChapters([slide(), slide({ image: { url: '/own.webp', width: 10, height: 10 } })])).toBeNull();
    expect(filmChapters(Array.from({ length: 5 }, () => slide()))).toBeNull();
  });
});
