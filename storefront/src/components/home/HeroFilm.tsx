'use client';

import Link from 'next/link';
import { useEffect, useRef, type CSSProperties, type FocusEvent } from 'react';
import { Icon } from '@/components/Icon';
import { loadOrder, nearestFrame } from '@/lib/film-frames';
import { formatNumber } from '@/lib/format';
import { messages } from '@/lib/messages';
import type { HeroSlide } from '@/lib/site-config';
import styles from './HeroFilm.module.css';
import { HeroPicture } from './HeroSlider';

export type FilmChapter = { title: string; text: string; link: string | null; linkLabel: string };

/** Frames rendered from one 3D scene; a new render goes in a new folder because browsers keep these for a year. */
const WIDE = { dir: '/home/film-1/wide', count: 97, width: 1440, height: 810, lit: 78 };
const TALL = { dir: '/home/film-1/tall', count: 65, width: 600, height: 1067, lit: 52 };
const TALL_QUERY = '(max-aspect-ratio: 4/5)';
/** Where each chapter is fully readable, as a share of the scroll; matches the ranges in the stylesheet. */
const CHAPTER_AT = [0, 0.33, 0.57, 0.9];

const frameUrl = (film: typeof WIDE, i: number) => `${film.dir}/${String(i).padStart(3, '0')}.webp`;

/**
 * The opening film: scattered crystals gather into a chandelier whose lights come on, driven by the scroll. The captions
 * run on CSS scroll timelines; this script only paints frames. Without scroll timelines, or with reduced motion, the
 * stylesheet lays everything out as a still section and the lit chandelier is shown.
 */
export function HeroFilm({ chapters, categoryHref }: { chapters: readonly FilmChapter[]; categoryHref?: string }) {
  const root = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const box = root.current!;
    const target = canvas.current!;
    const context = target.getContext('2d');
    if (!context) return;
    const queries = [TALL_QUERY, '(prefers-reduced-motion: reduce)', '(min-height: 480px)'].map((query) => window.matchMedia(query));
    let stop = () => {};

    const start = () => {
      stop();
      const film = queries[0].matches ? TALL : WIDE;
      const pinned = getComputedStyle(stage.current!).position === 'sticky';
      const images = new Map<number, HTMLImageElement>();
      const loaded = new Set<number>();
      let alive = true;
      let raf = 0;
      let shown = -1;
      let position = -1;
      target.width = film.width;
      target.height = film.height;

      const wanted = () => {
        if (!pinned) return film.lit;
        const rect = box.getBoundingClientRect();
        const travel = rect.height - window.innerHeight;
        return Math.min(1, Math.max(0, travel > 0 ? -rect.top / travel : 0)) * (film.count - 1);
      };
      const paint = () => {
        raf = 0;
        const goal = wanted();
        // Eased towards the scroll position, so a mouse wheel's steps do not show.
        position = position < 0 || Math.abs(goal - position) < 0.3 ? goal : position + (goal - position) * 0.22;
        const frame = nearestFrame(loaded, Math.round(position));
        if (frame >= 0 && frame !== shown) {
          context.drawImage(images.get(frame)!, 0, 0, film.width, film.height);
          shown = frame;
        }
        if (position !== goal) schedule();
      };
      const schedule = () => { if (alive && !raf) raf = requestAnimationFrame(paint); };

      const load = async (frames: readonly number[]) => {
        const queue = [...frames];
        const worker = async () => {
          for (let i = queue.shift(); alive && i !== undefined; i = queue.shift()) {
            const image = new Image();
            image.src = frameUrl(film, i);
            // A frame that fails to load is skipped: its neighbour is shown instead.
            if (await image.decode().then(() => true, () => false)) {
              images.set(i, image);
              loaded.add(i);
              schedule();
            }
          }
        };
        await Promise.all(Array.from({ length: 6 }, worker));
      };

      const { coarse, rest } = loadOrder(film.count);
      const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData === true;
      let started: Promise<void> | null = null;
      // Every 8th frame waits for the page itself; the others for the first sign that the visitor scrolls.
      const begin = () => { started ??= load(pinned ? coarse : [film.lit]); };
      const onScroll = () => {
        schedule();
        if (pinned && !saveData && window.scrollY > 0) {
          window.removeEventListener('scroll', onScroll);
          window.addEventListener('scroll', schedule, { passive: true });
          begin();
          void started!.then(() => load(rest));
        }
      };
      if (pinned) window.addEventListener('scroll', onScroll, { passive: true });
      if (document.readyState === 'complete') begin();
      else window.addEventListener('load', begin, { once: true });
      if (window.scrollY > 0) onScroll();

      stop = () => {
        alive = false;
        cancelAnimationFrame(raf);
        window.removeEventListener('scroll', onScroll);
        window.removeEventListener('scroll', schedule);
        window.removeEventListener('load', begin);
        for (const image of images.values()) image.src = '';
      };
    };

    start();
    for (const query of queries) query.addEventListener('change', start);
    return () => {
      stop();
      for (const query of queries) query.removeEventListener('change', start);
    };
  }, []);

  return (
    <div ref={root} className={styles.film} data-hero-film>
      <div ref={stage} className={styles.stage}>
        <div className={styles.picture}>
          <picture>
            <source media={`(prefers-reduced-motion: reduce) and ${TALL_QUERY}`} srcSet={frameUrl(TALL, TALL.lit)} />
            <source media="(prefers-reduced-motion: reduce)" srcSet={frameUrl(WIDE, WIDE.lit)} />
            <source media={TALL_QUERY} srcSet={frameUrl(TALL, 0)} />
            {/* A plain <img>: next/image would re-encode a frame that has to match the canvas above it. */}
            <img src={frameUrl(WIDE, 0)} alt={messages.homeFilmAlt} width={WIDE.width} height={WIDE.height} fetchPriority="high" />
          </picture>
          <canvas ref={canvas} aria-hidden="true" />
        </div>
        <FilmChapters chapters={chapters} labels={messages.homeFilmLabels} at={CHAPTER_AT} categoryHref={categoryHref} />
      </div>
    </div>
  );
}

/** The same pinned film made of the shop's own slides: each photo dissolves into the next as the page scrolls. CSS only. */
export function PhotoFilm({ slides, categoryHref }: { slides: readonly HeroSlide[]; categoryHref?: string }) {
  return (
    <div className={`${styles.film} ${styles.photos}`} style={{ '--count': slides.length } as CSSProperties} data-hero-film="photos">
      <div className={styles.stage}>
        <div className={styles.picture}>
          {slides.map((slide, i) => (
            <div key={i} className={styles.photo} style={{ '--i': i } as CSSProperties}><HeroPicture slide={slide} first={i === 0} /></div>
          ))}
        </div>
        <FilmChapters chapters={slides} at={slides.map((_, i) => (i === 0 ? 0 : (i + 0.5) / slides.length))} categoryHref={categoryHref} />
      </div>
    </div>
  );
}

/** The captions over a film. `at`: where each one is fully readable, as a share of the scroll. */
function FilmChapters({ chapters, labels, at, categoryHref }: { chapters: readonly FilmChapter[]; labels?: readonly string[]; at: readonly number[]; categoryHref?: string }) {
  /** Tabbing to a button of a chapter that is not on screen yet brings that chapter on. */
  const reveal = (event: FocusEvent<HTMLElement>, index: number) => {
    const box = event.currentTarget.closest<HTMLElement>('[data-hero-film]')!;
    if (getComputedStyle(box.firstElementChild!).position !== 'sticky' || !box.querySelector(':focus-visible')) return;
    const rect = box.getBoundingClientRect();
    window.scrollTo({ top: rect.top + window.scrollY + at[index] * (rect.height - window.innerHeight), behavior: 'instant' });
  };

  return (
    <>
      <div className={styles.frame} aria-hidden="true" />
      <div className={styles.chapters}>
        {chapters.map((chapter, i) => (
          <div key={i} className={styles.chapter} style={{ '--i': i } as CSSProperties} onFocus={(event) => reveal(event, i)}>
            <p className={styles.label}>
              <span className={styles.number} aria-hidden="true">{formatNumber(0)}{formatNumber(i + 1)}</span>
              {labels?.[i]}
            </p>
            {chapter.title && <h2 className={styles.title}>{chapter.title}</h2>}
            {chapter.text && <p className={styles.text}>{chapter.text}</p>}
            {chapter.link && chapter.linkLabel && (/^https:/i.test(chapter.link)
              ? <a className={styles.cta} href={chapter.link} rel="noopener noreferrer nofollow" target="_blank">{chapter.linkLabel}<Icon name="chevron-end" /></a>
              : <Link className={styles.cta} href={chapter.link}>{chapter.linkLabel}<Icon name="chevron-end" /></Link>)}
          </div>
        ))}
      </div>
      {categoryHref && <a className={styles.skip} href={categoryHref}>{messages.homeFilmSkip}<span aria-hidden="true">↓</span></a>}
      <div className={styles.rail} aria-hidden="true" />
    </>
  );
}
