'use client';

import { Children, useEffect, useRef, useState, type ReactNode } from 'react';
import { Icon } from '@/components/Icon';
import { messages } from '@/lib/messages';
import styles from './ProductSlider.module.css';

/** A native, swipeable scroll row; the arrows only appear when the cards do not all fit. */
export function ProductSlider({ labelledBy, children }: { labelledBy: string; children: ReactNode }) {
  const track = useRef<HTMLUListElement>(null);
  const [edge, setEdge] = useState({ start: true, end: true });

  useEffect(() => {
    const el = track.current;
    if (!el) return;
    const update = () => {
      const offset = Math.abs(el.scrollLeft); // negative in RTL
      const next = { start: offset < 2, end: offset + el.clientWidth > el.scrollWidth - 2 };
      setEdge((old) => (old.start === next.start && old.end === next.end ? old : next));
    };
    const observer = new ResizeObserver(update);
    observer.observe(el);
    el.addEventListener('scroll', update, { passive: true });
    return () => {
      observer.disconnect();
      el.removeEventListener('scroll', update);
    };
  }, []);

  // The shop is right-to-left: the next products are on the left.
  const move = (direction: 1 | -1) => track.current?.scrollBy({ left: -direction * track.current.clientWidth * 0.9 });

  return (
    <div className={styles.slider}>
      <ul ref={track} className={styles.track} aria-labelledby={labelledBy}>
        {Children.map(children, (child) => <li>{child}</li>)}
      </ul>
      {!(edge.start && edge.end) && (
        <>
          {/* aria-disabled, not disabled: the button keeps keyboard focus when it reaches the end. */}
          <button type="button" className={`${styles.arrow} ${styles.prev}`} aria-label={messages.rowPrev} aria-disabled={edge.start} onClick={() => move(-1)}>
            <Icon name="chevron-start" />
          </button>
          <button type="button" className={`${styles.arrow} ${styles.next}`} aria-label={messages.rowNext} aria-disabled={edge.end} onClick={() => move(1)}>
            <Icon name="chevron-end" />
          </button>
        </>
      )}
    </div>
  );
}
