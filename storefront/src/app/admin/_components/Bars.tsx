import Link from 'next/link';
import styles from './charts.module.css';

export interface BarItem {
  key?: string | number;
  name: string;
  value: number;
  /** The value as shown at the end of the row. */
  text: string;
  note?: string;
  href?: string;
}

/** Ranked horizontal bars. Each row carries its name and number as text, so the list needs no separate table. */
export function BarList({ items }: { items: BarItem[] }) {
  const max = Math.max(...items.map((i) => i.value), 1);
  return (
    <ul className={styles.bars}>
      {items.map((item) => (
        <li key={item.key ?? item.name}>
          <span className={styles.barName}>{item.href ? <Link href={item.href}>{item.name}</Link> : item.name}</span>
          <strong>{item.text}</strong>
          <span className={styles.track}>{item.value > 0 && <span className={styles.bar} style={{ inlineSize: `${(item.value / max) * 100}%` }} />}</span>
          {item.note && <span className={styles.barNote}>{item.note}</span>}
        </li>
      ))}
    </ul>
  );
}

/** One whole in two parts: a thin bar over a legend that carries the numbers. A part keeps its color when the other is empty. */
export function SplitBar({ title, parts }: { title: string; parts: { name: string; value: number; text: string }[] }) {
  return (
    <div className={styles.split}>
      <h3>{title}</h3>
      <div className={styles.splitBar} aria-hidden="true">
        {parts.map((part, i) => part.value > 0 && <span key={part.name} data-series={i + 1} style={{ flexGrow: part.value }} />)}
      </div>
      <ul className={styles.legend}>
        {parts.map((part, i) => <li key={part.name}><span className={styles.swatch} data-series={i + 1} />{part.name}: {part.text}</li>)}
      </ul>
    </div>
  );
}
