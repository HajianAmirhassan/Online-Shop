/** Frames of the hero film in the order they are fetched: every 8th first, then the gaps, so a slow line can scrub early. */
export function loadOrder(count: number): { coarse: number[]; rest: number[] } {
  const all = Array.from({ length: count }, (_, i) => i);
  const isCoarse = (i: number) => i % 8 === 0 || i === count - 1;
  const step = (i: number) => (i % 4 === 0 ? 0 : i % 2 === 0 ? 1 : 2);
  return { coarse: all.filter(isCoarse), rest: all.filter((i) => !isCoarse(i)).sort((a, b) => step(a) - step(b) || a - b) };
}

/** The loaded frame closest to `wanted`, or -1 while nothing has loaded. */
export function nearestFrame(loaded: ReadonlySet<number>, wanted: number): number {
  let best = -1;
  for (const i of loaded) if (best < 0 || Math.abs(i - wanted) < Math.abs(best - wanted)) best = i;
  return best;
}
