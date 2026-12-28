'use client';

import { useEffect, useRef, type ReactNode } from 'react';

/**
 * Scroll-reveal for the storefront pages: every `[data-reveal]` section inside fades up once it comes into view,
 * staggering its own `[data-reveal-item]` children (or product cards) when it has any.
 *
 * Progressive enhancement: without JavaScript nothing is hidden, and `prefers-reduced-motion` skips the animation
 * entirely (matchMedia, so a mid-session change to the setting reverts the inline styles). The home page animates
 * itself in HomeExperience.module.css, whose blocks carry no `data-reveal`, so the two never fight over the same element.
 */
export function Reveal({ children }: { children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let disposed = false;
    let revert: (() => void) | undefined;
    void Promise.all([import('gsap'), import('gsap/ScrollTrigger')]).then(([{ gsap }, { ScrollTrigger }]) => {
      if (disposed || !root.current) return;
      gsap.registerPlugin(ScrollTrigger);
      const media = gsap.matchMedia();
      media.add('(prefers-reduced-motion: no-preference)', () => {
        const context = gsap.context(() => {
          gsap.utils.toArray<HTMLElement>('[data-reveal]').forEach((section) => {
            const items = gsap.utils.toArray<HTMLElement>(section.querySelectorAll('[data-reveal-item], .ui-product-grid > *'));
            gsap.from(items.length > 0 ? items : [section], {
              y: 28, opacity: 0, duration: 0.7, ease: 'power3.out', stagger: 0.06,
              scrollTrigger: { trigger: section, start: 'top 92%', once: true },
            });
          });
        }, root);
        return () => context.revert();
      });
      revert = () => media.revert();
    });
    return () => { disposed = true; revert?.(); };
  }, []);

  return <div ref={root}>{children}</div>;
}
