'use client';

import { useEffect, type RefObject } from 'react';

/** ScrollTrigger owns the home motion and reverts every inline style when unmounted. */
export function useHomeMotion(root: RefObject<HTMLDivElement | null>) {
  useEffect(() => {
    const container = root.current;
    if (!container) return;
    let disposed = false;
    let revert: (() => void) | undefined;
    void Promise.all([import('gsap'), import('gsap/ScrollTrigger')]).then(([{ gsap }, { ScrollTrigger }]) => {
      if (disposed) return;
      gsap.registerPlugin(ScrollTrigger);
      const media = gsap.matchMedia();
      media.add('(prefers-reduced-motion: no-preference)', () => {
        const context = gsap.context(() => {
          const scene = container.querySelector('[data-home-scene]');
          const image = scene?.querySelector('[data-scene-image]');
          if (scene && image) {
            gsap.fromTo(image, { yPercent: -4, scale: 1.16 }, {
              yPercent: 1, scale: 1.04, ease: 'none',
              scrollTrigger: { trigger: scene, start: 'top 85%', end: 'bottom 28%', scrub: true },
            });
          }
          const hero = container.querySelector('[data-home-hero]');
          const visual = hero?.querySelector('[data-home-parallax]');
          // The frame may never travel further than the zoom hides: scale 1.16 leaves (1.16 - 1) / 2 = 8% on each
          // side, so anything past that would slide the photo off its frame and show the hero's background.
          if (hero && visual) gsap.fromTo(visual, { yPercent: -3, scale: 1.10 }, {
            yPercent: 3, scale: 1.10, ease: 'none',
            scrollTrigger: { trigger: hero, start: 'top top', end: 'bottom top', scrub: true, invalidateOnRefresh: true },
          });
          // Products and categories can stream in after the triggers are measured.
          const layout = new ResizeObserver(() => ScrollTrigger.refresh(true));
          layout.observe(container);
          return () => layout.disconnect();
        }, container);
        return () => context.revert();
      });
      revert = () => media.revert();
    });
    return () => { disposed = true; revert?.(); };
  }, [root]);
}
