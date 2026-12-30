'use client';

import { useState, type KeyboardEvent, type PointerEvent } from 'react';
import styles from './charts.module.css';

export interface ChartPoint {
  /** Short text under the axis; the chart shows only as many as fit. */
  label: string;
  /** Full text in the tooltip. */
  title: string;
  values: number[];
  /** The values as text, one per series. Formatted on the server, so both sides render the same characters. */
  texts: string[];
}

interface TimeChartProps {
  kind: 'line' | 'column';
  title: string;
  /** Accessible name of the plot, which the arrow keys move through. */
  keysLabel: string;
  series: string[];
  points: ChartPoint[];
  ticks: { value: number; text: string }[];
}

const HEIGHT = 220;
const TOP = 12;
const PLOT = 180;
const MAX_LABELS = 7;

/**
 * Lines (one axis, up to two series) or columns over time. Everything is placed in percent of the width, so text keeps its size
 * on every screen and the chart is complete before any script runs; hovering, touching or the arrow keys only add the tooltip.
 */
export function TimeChart({ kind, title, keysLabel, series, points, ticks }: TimeChartProps) {
  const [active, setActive] = useState<number | null>(null);
  const low = ticks[0].value;
  const high = ticks[ticks.length - 1].value;
  const x = (i: number) => ((i + 0.5) / points.length) * 100;
  const y = (value: number) => (1 - (value - low) / (high - low)) * PLOT;
  const labelStep = Math.ceil(points.length / MAX_LABELS);
  const barWidth = points.length <= 7 ? 22 : points.length <= 14 ? 12 : points.length <= 31 ? 6 : 3;
  const point = active === null ? null : points[active];

  function follow(event: PointerEvent<HTMLDivElement>) {
    const box = event.currentTarget.getBoundingClientRect();
    const index = Math.floor(((event.clientX - box.left) / box.width) * points.length);
    setActive(Math.min(Math.max(index, 0), points.length - 1));
  }

  function step(event: KeyboardEvent) {
    const last = points.length - 1;
    const from = active ?? last;
    const next = { ArrowLeft: Math.max(from - 1, 0), ArrowRight: Math.min(from + 1, last), Home: 0, End: last }[event.key];
    if (event.key === 'Escape') setActive(null);
    if (next === undefined) return;
    event.preventDefault();
    setActive(next);
  }

  return (
    <>
      {series.length > 1 && (
        <ul className={styles.legend}>
          {series.map((name, s) => <li key={name}><span className={styles.lineKey} data-series={s + 1} />{name}</li>)}
        </ul>
      )}
      <div className={styles.chart}>
        <svg className={styles.axis} height={HEIGHT} aria-hidden="true">
          {ticks.map((tick) => <text key={tick.value} x="100%" y={TOP + y(tick.value)} dy="0.35em" direction="rtl" textAnchor="start">{tick.text}</text>)}
        </svg>
        <div
          className={styles.plot}
          tabIndex={0}
          role="group"
          aria-label={keysLabel}
          onPointerMove={follow}
          onPointerDown={follow}
          // A finger "leaves" when it lifts: the tooltip stays until the next tap elsewhere (blur).
          onPointerLeave={(event) => { if (event.pointerType !== 'touch') setActive(null); }}
          onFocus={(event) => { if (event.currentTarget.matches(':focus-visible')) setActive((i) => i ?? points.length - 1); }}
          onBlur={() => setActive(null)}
          onKeyDown={step}
        >
          <svg width="100%" height={HEIGHT} role="img" aria-label={title}>
            {ticks.map((tick) => (
              <line key={tick.value} className={tick.value === 0 ? styles.baseline : styles.grid} x1="0" x2="100%" y1={TOP + y(tick.value)} y2={TOP + y(tick.value)} />
            ))}
            {active !== null && kind === 'line' && <line className={styles.crosshair} x1={`${x(active)}%`} x2={`${x(active)}%`} y1={TOP} y2={TOP + PLOT} />}
            {kind === 'line' ? (
              <>
                <svg y={TOP} width="100%" height={PLOT} viewBox={`0 0 100 ${PLOT}`} preserveAspectRatio="none" overflow="visible">
                  {series.length === 1 && points.length > 1 && (
                    <path className={styles.area} d={`M ${x(0)} ${y(0)} ${points.map((p, i) => `L ${x(i)} ${y(p.values[0])}`).join(' ')} L ${x(points.length - 1)} ${y(0)} Z`} />
                  )}
                  {series.map((name, s) => (
                    <path key={name} className={styles.line} data-series={s + 1} d={points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${x(i)} ${y(p.values[s])}`).join(' ')} />
                  ))}
                </svg>
                {/* One dot per series on the hovered point; a single-point period has no line, so its dots always show. */}
                {points.map((p, i) => (i === active || points.length === 1) && series.map((name, s) => (
                  <circle key={`${i}-${name}`} className={styles.dot} data-series={s + 1} cx={`${x(i)}%`} cy={TOP + y(p.values[s])} r="5" />
                )))}
              </>
            ) : (
              // The nested svg clips the bottom corners, so only the value end is rounded.
              <svg y={TOP} width="100%" height={PLOT}>
                {points.map((p, i) => p.values[0] > 0 && (
                  <rect
                    key={p.title}
                    className={styles.column}
                    data-active={i === active || undefined}
                    x={`${x(i)}%`}
                    transform={`translate(${-barWidth / 2} 0)`}
                    y={y(p.values[0])}
                    width={barWidth}
                    height={PLOT - y(p.values[0]) + 4}
                    rx={Math.min(4, barWidth / 2)}
                  />
                ))}
              </svg>
            )}
            {points.map((p, i) => i % labelStep === 0 && (
              <text key={p.title} x={`${x(i)}%`} y={HEIGHT - 8} textAnchor="middle" aria-hidden="true" data-optional={((i / labelStep) % 2 === 1 && p.label.length > 2) || undefined}>{p.label}</text>
            ))}
          </svg>
          <div aria-live="polite">
            {point && active !== null && (
              <div className={styles.tooltip} style={{ left: `${x(active)}%`, transform: `translateX(-${x(active)}%)` }}>
                <span>{point.title}</span>
                {point.texts.map((text, s) => (
                  <span key={series[s]} className={styles.tooltipRow}>
                    <span className={styles.lineKey} data-series={s + 1} />
                    <strong>{text}</strong>
                    {series[s]}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
