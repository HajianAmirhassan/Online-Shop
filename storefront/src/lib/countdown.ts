/** Milliseconds left as [days, hours, minutes, seconds]; a past moment is all zeros. */
export function countdownParts(ms: number): [number, number, number, number] {
  const seconds = Math.max(0, Math.floor(ms / 1000));
  return [Math.floor(seconds / 86_400), Math.floor(seconds / 3600) % 24, Math.floor(seconds / 60) % 60, seconds % 60];
}
