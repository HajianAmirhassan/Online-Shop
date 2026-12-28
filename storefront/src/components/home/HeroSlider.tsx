'use client';

import { Button } from '@heroui/react/button';
import { getImageProps } from 'next/image';
import Link from 'next/link';
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react';
import { Icon } from '@/components/Icon';
import { messages } from '@/lib/messages';
import { formatNumber } from '@/lib/format';
import type { HeroSlide, HeroTransition } from '@/lib/site-config';
import { AnimatedGroup } from './AnimatedGroup';
import styles from './HeroSlider.module.css';

interface HeroSliderProps {
  slides: readonly HeroSlide[];
  autoplaySeconds: number;
  transition: HeroTransition;
  categoryHref?: string;
}

function HeroPicture({ slide, first }: { slide: HeroSlide; first: boolean }) {
  if (!slide.image) return null;
  const common = {
    alt: slide.alt, fill: true, sizes: '100vw', className: styles.image,
    loading: first ? 'eager' as const : 'lazy' as const,
    fetchPriority: first ? 'high' as const : undefined,
  };
  const { props } = getImageProps({ ...common, src: slide.image.url });
  const mobile = slide.mobileImage && getImageProps({ ...common, src: slide.mobileImage.url }).props;
  return (
    <div className={styles.imageFrame} data-home-parallax>
      <picture>
        {mobile && <source media="(max-width: 767px)" srcSet={mobile.srcSet} sizes={mobile.sizes} />}
        {/* getImageProps applies Next's image optimization while picture chooses one source before download. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img {...props} />
      </picture>
    </div>
  );
}

function SlideLink({ href, children }: { href: string; children: string }) {
  const external = /^https:/i.test(href);
  return external ? (
    <a className={styles.cta} href={href} rel="noopener noreferrer nofollow" target="_blank">
      {children}
      <Icon name="chevron-end" className={styles.ctaArrow} />
    </a>
  ) : (
    <Link className={styles.cta} href={href}>
      {children}
      <Icon name="chevron-end" className={styles.ctaArrow} />
    </Link>
  );
}

const OVERLAY_CLASS: Record<HeroSlide['overlay'], string> = { none: '', light: styles.overlayLight, strong: styles.overlayStrong };
const TRANSITION_CLASS: Record<HeroTransition, string> = { fade: styles.tFade, slide: styles.tSlide, zoom: styles.tZoom };

/** How long a slide change's entrance/exit transition runs (matches HeroSlider.module.css's `--hero-duration`). */
const TRANSITION_MS = 700;

/** A horizontal drag past this many pixels counts as a swipe, not a tap. */
const SWIPE_THRESHOLD = 40;

/** `index + delta`, wrapped into `[0, length)`; `length <= 0` always stays at 0. */
export function wrapIndex(index: number, delta: number, length: number): number {
  if (length <= 0) return 0;
  return (((index + delta) % length) + length) % length;
}

/**
 * +1 (next) or -1 (previous) for an arrow key, or `null` for any other key. In this RTL layout "next" is physically
 * on the left (the visible arrow buttons point that way), so the left arrow key advances and the right one goes back.
 */
export function keyDelta(key: string): 1 | -1 | null {
  if (key === 'ArrowLeft') return 1;
  if (key === 'ArrowRight') return -1;
  return null;
}

/** +1/-1 for a horizontal drag past {@link SWIPE_THRESHOLD}, or `null` for a short drag (a tap, not a swipe). */
export function swipeDelta(deltaX: number): 1 | -1 | null {
  if (Math.abs(deltaX) < SWIPE_THRESHOLD) return null;
  return deltaX < 0 ? 1 : -1;
}

/**
 * The shortest circular direction from `index` to `i` (+1 if reached by advancing, -1 by going back); 0 for `i === index`.
 * Used to rest every non-active slide on the side it would enter/exit from, so the "slide" transition never has an
 * undefined starting position (and rapid navigation never snaps a slide through the center).
 */
export function circularSide(i: number, index: number, length: number): -1 | 0 | 1 {
  if (length <= 0 || i === index) return 0;
  let delta = i - index;
  if (delta > length / 2) delta -= length;
  if (delta < -length / 2) delta += length;
  return delta > 0 ? -1 : 1;
}

/**
 * The home hero. Only the first slide's image is loaded with priority. Autoplay (0 = off) never runs for visitors who prefer
 * reduced motion, stops for good once the visitor interacts (arrow, dot, keyboard or swipe), and can be paused with a button
 * while running (WCAG 2.2.2). In this RTL layout "next" is physically on the left (see HeroSlider.module.css), so the left
 * arrow key and a right-to-left swipe both advance, matching the visible controls.
 *
 * Slide changes animate per `transition` (fade/slide/zoom, picked in the admin editor); `prefers-reduced-motion: reduce`
 * collapses all of it to an instant cut via the global safety net in `base.css`, so no per-component guard is needed here.
 */
export function HeroSlider({ slides, autoplaySeconds, transition, categoryHref }: HeroSliderProps) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [reduced, setReduced] = useState(true);
  const [hover, setHover] = useState(false);
  const [hasNavigated, setHasNavigated] = useState(false);
  const [transit, setTransit] = useState<{ from: number; dir: 1 | -1; phase: 'start' | 'run' } | null>(null);
  const pointerStart = useRef<number | null>(null);

  const many = slides.length > 1;
  const autoplay = many && autoplaySeconds >= 4 && !reduced;

  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReduced(query.matches);
    const onChange = () => setReduced(query.matches);
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, []);

  /** Moves to `next` (one step away, direction `dir`), animating per the configured transition. `pause` stops autoplay for good. */
  function advance(next: number, dir: 1 | -1, pause: boolean) {
    setHasNavigated(true);
    setTransit({ from: index, dir, phase: 'start' });
    setIndex(next);
    if (pause) setPaused(true);
  }

  useEffect(() => {
    if (!autoplay || paused || hover) return;
    const timer = window.setInterval(() => advance(wrapIndex(index, 1, slides.length), 1, false), autoplaySeconds * 1000);
    return () => window.clearInterval(timer);
  }, [autoplay, paused, hover, autoplaySeconds, slides.length, index]);

  // The incoming slide needs one already-painted frame at its entry position before the transition to its resting
  // position (0) can play; otherwise the browser has nothing to transition *from* and the move never animates.
  useLayoutEffect(() => {
    if (!transit || transit.phase !== 'start') return;
    const raf = requestAnimationFrame(() => setTransit((t) => (t && t.phase === 'start' ? { ...t, phase: 'run' } : t)));
    return () => cancelAnimationFrame(raf);
  }, [transit]);

  useEffect(() => {
    if (!transit) return;
    const timer = window.setTimeout(() => setTransit((t) => (t === transit ? null : t)), TRANSITION_MS);
    return () => window.clearTimeout(timer);
  }, [transit]);

  const goTo = (next: number) => {
    if (next === index) return;
    const dir: 1 | -1 = circularSide(next, index, slides.length) === -1 ? 1 : -1; // the direction that reaches `next` from `index`
    advance(next, dir, true);
  };
  const goBy = (delta: 1 | -1) => advance(wrapIndex(index, delta, slides.length), delta, true);

  function onKeyDown(event: KeyboardEvent) {
    const delta = keyDelta(event.key);
    if (delta !== null) goBy(delta);
  }

  function onPointerDown(event: PointerEvent) {
    pointerStart.current = event.clientX;
  }

  function onPointerUp(event: PointerEvent) {
    if (pointerStart.current === null) return;
    const delta = swipeDelta(event.clientX - pointerStart.current);
    pointerStart.current = null;
    if (delta !== null) goBy(delta);
  }

  return (
    <section
      className={`${styles.hero} ${TRANSITION_CLASS[transition]}`}
      data-multiple={many || undefined}
      aria-roledescription="carousel"
      aria-label={messages.heroLabel}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      onFocus={() => setHover(true)}
      onBlur={() => setHover(false)}
      onKeyDown={many ? onKeyDown : undefined}
    >
      <div
        className={styles.viewport}
        aria-live={autoplay && !paused && !hover ? 'off' : 'polite'}
        onPointerDown={many ? onPointerDown : undefined}
        onPointerUp={many ? onPointerUp : undefined}
      >
        {slides.map((slide, i) => {
          const isActive = i === index;
          const isOutgoing = transit !== null && i === transit.from && !isActive;
          const entering = transit !== null && transit.phase === 'start' && isActive;
          const side = entering ? (transit!.dir === 1 ? -1 : 1) : circularSide(i, index, slides.length);
          const style: CSSProperties & Record<'--side', number> = {
            '--side': side,
            transitionProperty: entering ? 'none' : undefined,
          };
          return (
            <div
              key={i}
              className={[
                styles.slide,
                slide.image ? styles.withImage : styles.textOnly,
                isActive ? styles.active : '',
                isOutgoing ? styles.outgoing : '',
              ]
                .filter(Boolean)
                .join(' ')}
              style={style}
              role="group"
              aria-roledescription="slide"
              aria-label={messages.slideOf(formatNumber(i + 1), formatNumber(slides.length))}
              aria-hidden={i !== index}
              inert={i !== index}
            >
              {slide.image && <HeroPicture slide={slide} first={i === 0} />}
              {slide.image && OVERLAY_CLASS[slide.overlay] && <div className={OVERLAY_CLASS[slide.overlay]} />}
              {(slide.title || slide.text || (slide.link && slide.linkLabel)) && (
                <div className={`ui-container ${styles.caption}`} data-home-caption>
                  <AnimatedGroup className={styles.captionBox} active={isActive && hasNavigated}>
                    {slide.title && <h2 className={styles.title}>{slide.title}</h2>}
                    {slide.text && <p className={styles.text}>{slide.text}</p>}
                    {((slide.link && slide.linkLabel) || categoryHref) && <div className={styles.actions}>
                      {slide.link && slide.linkLabel && <SlideLink href={slide.link}>{slide.linkLabel}</SlideLink>}
                      {categoryHref && slide.link !== categoryHref && (
                        <a className={styles.categories} href={categoryHref}>
                          {messages.categories}<Icon name="chevron-down" />
                        </a>
                      )}
                    </div>}
                  </AnimatedGroup>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {many && (
        <div className={styles.controls}>
          <Button isIconOnly type="button" className={`${styles.arrow} ${styles.prev}`} aria-label={messages.heroPrev} onPress={() => goBy(-1)} />
          <ul className={styles.dots}>
            {slides.map((_, i) => (
              <li key={i}>
                <Button
                  isIconOnly
                  type="button"
                  className={styles.dot}
                  aria-label={messages.slideOf(formatNumber(i + 1), formatNumber(slides.length))}
                  aria-current={i === index ? 'true' : undefined}
                  onPress={() => goTo(i)}
                />
              </li>
            ))}
          </ul>
          <bdi dir="ltr" className={styles.slideCount} aria-hidden="true">{formatNumber(index + 1)} / {formatNumber(slides.length)}</bdi>
          <Button isIconOnly type="button" className={`${styles.arrow} ${styles.next}`} aria-label={messages.heroNext} onPress={() => goBy(1)} />
          {autoplay && (
            <Button
              isIconOnly
              type="button"
              className={styles.pause}
              aria-pressed={paused}
              aria-label={paused ? messages.heroPlay : messages.heroPause}
              onPress={() => setPaused((p) => !p)}
            >
              <Icon name={paused ? 'play' : 'pause'} filled={paused} />
            </Button>
          )}
        </div>
      )}
    </section>
  );
}
