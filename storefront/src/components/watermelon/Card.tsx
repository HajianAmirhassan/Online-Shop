import type { ComponentProps } from 'react';
import styles from './Card.module.css';

// Watermelon UI's Card and CardContent, using the storefront's tokens and CSS Modules.
// https://ui.watermelon.sh
type CardProps = ComponentProps<'div'> & { as?: 'div' | 'article' };

export function Card({ as: Element = 'div', className = '', ...props }: CardProps) {
  return <Element {...props} data-slot="card" className={`${styles.card} ${className}`} />;
}

export function CardContent({ className = '', ...props }: ComponentProps<'div'>) {
  return <div {...props} data-slot="card-content" className={`${styles.content} ${className}`} />;
}
