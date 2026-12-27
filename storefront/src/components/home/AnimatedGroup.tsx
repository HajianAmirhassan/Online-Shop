'use client';

import { Children, type ReactNode } from 'react';
import { motion, stagger, useReducedMotion, type Variants } from 'motion/react';

// Adapted from the Motion Primitives Animated Group registry component.
// https://motion-primitives.com/docs/animated-group
const group: Variants = {
  visible: { transition: { delayChildren: stagger(0.055) } },
};

const item: Variants = {
  hidden: { opacity: 0, y: 12 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.32, ease: [0.22, 1, 0.36, 1] } },
};

export function AnimatedGroup({ children, className, active }: { children: ReactNode; className: string; active: boolean }) {
  const reducedMotion = useReducedMotion();
  return (
    <motion.div key={String(active)} className={className} initial={active && !reducedMotion ? 'hidden' : false} animate="visible" variants={group}>
      {Children.map(children, (child) => child && <motion.div variants={item}>{child}</motion.div>)}
    </motion.div>
  );
}
