'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { messages } from '@/lib/messages';
import { formatNumber } from '@/lib/format';
import type { HeroSlide } from '@/lib/site-config';
import styles from './HeroSlider.module.css';

interface HeroSliderProps {
  slides: readonly HeroSlide[];
  autoplaySeconds: number;
}

function SlideLink({ href, children }: { href: string; children: string }) {
  const external = /^https:/i.test(href);
  return external ? (
    <a className={styles.cta} href={href} rel="noopener noreferrer nofollow" target="_blank">
      {children}
    </a>
  ) : (
    <Link className={styles.cta} href={href}>
      {children}
    </Link>
  );
}

const OVERLAY_CLASS: Record<HeroSlide['overlay'], string> = { none: '', light: styles.overlayLight, strong: styles.overlayStrong };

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
 * The home hero. Only the first slide's image is loaded with priority. Autoplay (0 = off) never runs for visitors who prefer
 * reduced motion, stops for good once the visitor interacts (arrow, dot, keyboard or swipe), and can be paused with a button
 * while running (WCAG 2.2.2). In this RTL layout "next" is physically on the left (see HeroSlider.module.css), so the left
 * arrow key and a right-to-left swipe both advance, matching the visible controls.
 */
export function HeroSlider({ slides, autoplaySeconds }: HeroSliderProps) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [reduced, setReduced] = useState(true);
  const [hover, setHover] = useState(false);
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

  useEffect(() => {
    if (!autoplay || paused || hover) return;
    const timer = window.setInterval(() => setIndex((i) => (i + 1) % slides.length), autoplaySeconds * 1000);
    return () => window.clearInterval(timer);
  }, [autoplay, paused, hover, autoplaySeconds, slides.length]);

  /** Any deliberate interaction stops autoplay for good, not just while hovering. */
  const goTo = (next: number) => {
    setIndex(next);
    setPaused(true);
  };
  const goBy = (delta: number) => goTo(wrapIndex(index, delta, slides.length));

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
      className={styles.hero}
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
        {slides.map((slide, i) => (
          <div
            key={i}
            className={`${styles.slide} ${slide.image ? styles.withImage : styles.textOnly} ${i === index ? styles.active : ''} ${slide.image ? OVERLAY_CLASS[slide.overlay] : ''}`}
            role="group"
            aria-roledescription="slide"
            aria-label={messages.slideOf(formatNumber(i + 1), formatNumber(slides.length))}
            aria-hidden={i !== index}
            inert={i !== index}
          >
            {slide.image && (
              <>
                <Image
                  className={`${styles.image} ${slide.mobileImage ? styles.desktopImage : ''}`}
                  src={slide.image.url}
                  alt={slide.alt}
                  fill
                  sizes="100vw"
                  priority={i === 0}
                  fetchPriority={i === 0 ? 'high' : undefined}
                  loading={i === 0 ? undefined : 'lazy'}
                />
                {slide.mobileImage && (
                  <Image
                    className={`${styles.image} ${styles.mobileImage}`}
                    src={slide.mobileImage.url}
                    alt={slide.alt}
                    fill
                    sizes="100vw"
                    priority={i === 0}
                    fetchPriority={i === 0 ? 'high' : undefined}
                    loading={i === 0 ? undefined : 'lazy'}
                  />
                )}
              </>
            )}
            {(slide.title || slide.text || (slide.link && slide.linkLabel)) && (
              <div className={`ui-container ${styles.caption}`}>
                <div className={styles.captionBox}>
                  {slide.title && <h2 className={styles.title}>{slide.title}</h2>}
                  {slide.text && <p className={styles.text}>{slide.text}</p>}
                  {slide.link && slide.linkLabel && <SlideLink href={slide.link}>{slide.linkLabel}</SlideLink>}
                </div>
              </div>
            )}
          </div>
        ))}
      </div>

      {many && (
        <div className={styles.controls}>
          <button type="button" className={`${styles.arrow} ${styles.prev}`} aria-label={messages.heroPrev} onClick={() => goBy(-1)} />
          <ul className={styles.dots}>
            {slides.map((_, i) => (
              <li key={i}>
                <button
                  type="button"
                  className={styles.dot}
                  aria-label={messages.slideOf(formatNumber(i + 1), formatNumber(slides.length))}
                  aria-current={i === index ? 'true' : undefined}
                  onClick={() => goTo(i)}
                />
              </li>
            ))}
          </ul>
          <button type="button" className={`${styles.arrow} ${styles.next}`} aria-label={messages.heroNext} onClick={() => goBy(1)} />
          {autoplay && (
            <button type="button" className={styles.pause} aria-pressed={paused} onClick={() => setPaused((p) => !p)}>
              {paused ? messages.heroPlay : messages.heroPause}
            </button>
          )}
        </div>
      )}
    </section>
  );
}
