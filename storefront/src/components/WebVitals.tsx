'use client';

import { useReportWebVitals } from 'next/web-vitals';

const VITALS = new Set(['CLS', 'INP', 'LCP', 'FCP', 'TTFB']);

/** Real visitors' Core Web Vitals as GA4 events, in the shape Google's web-vitals documentation uses. */
function report({ name, value, delta, id }: { name: string; value: number; delta: number; id: string }) {
  if (!VITALS.has(name)) return;
  window.gtag?.('event', name, { value: delta, metric_id: id, metric_value: value, metric_delta: delta, non_interaction: true });
}

export default function WebVitals() {
  useReportWebVitals(report);
  return null;
}
