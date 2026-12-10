'use client';

import { useEffect, type RefObject } from 'react';

/** ScrollTrigger owns the home motion and reverts every inline style when unmounted. */
export function useHomeMotion(root: RefObject<HTMLDivElement | null>) {
  useEffect(() => {
    let disposed = false;
    let revert: (() => void) | undefined;
    void Promise.all([import('gsap'), import('gsap/ScrollTrigger')]).then(([{ gsap }, { ScrollTrigger }]) => {
      if (disposed || !root.current) return;
      gsap.registerPlugin(ScrollTrigger);
      const media = gsap.matchMedia();
      media.add('(prefers-reduced-motion: no-preference)', () => {
        const context = gsap.context(() => {
          gsap.utils.toArray<HTMLElement>('[data-home-block]:not([data-home-hero])').forEach((section) => {
            const cards = gsap.utils.toArray<HTMLElement>(section.querySelectorAll('[data-home-card], .ui-product-grid > *'));
            const reveal = cards.length > 0 ? cards : [section];
            gsap.from(reveal, {
              y: 56, opacity: 0, scale: 0.98, duration: 0.9, ease: 'power3.out', stagger: 0.08,
              scrollTrigger: { trigger: section, start: 'top 88%', once: true },
            });
          });
          const hero = root.current?.querySelector('[data-home-hero]');
          const visual = hero?.querySelector('[data-home-parallax]');
          // The frame may never travel further than the zoom hides: scale 1.16 leaves (1.16 - 1) / 2 = 8% on each
          // side, so anything past that would slide the photo off its frame and show the hero's background.
          if (hero && visual) gsap.fromTo(visual, { yPercent: -6, scale: 1.16 }, {
            yPercent: 6, scale: 1.16, ease: 'none',
            scrollTrigger: { trigger: hero, start: 'top top', end: 'bottom top', scrub: 0.6, invalidateOnRefresh: true },
          });
        }, root);
        return () => context.revert();
      });
      revert = () => media.revert();
    });
    return () => { disposed = true; revert?.(); };
  }, [root]);
}
