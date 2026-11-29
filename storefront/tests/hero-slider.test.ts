import { describe, expect, it } from 'vitest';
import { keyDelta, swipeDelta, wrapIndex } from '../src/components/home/HeroSlider';

describe('wrapIndex', () => {
  it('wraps forward and backward around the ends', () => {
    expect(wrapIndex(0, 1, 3)).toBe(1);
    expect(wrapIndex(2, 1, 3)).toBe(0); // last slide, next -> first
    expect(wrapIndex(0, -1, 3)).toBe(2); // first slide, previous -> last
  });

  it('a single slide always stays at 0', () => {
    expect(wrapIndex(0, 1, 1)).toBe(0);
    expect(wrapIndex(0, -1, 1)).toBe(0);
  });

  it('no slides never throws', () => {
    expect(wrapIndex(0, 1, 0)).toBe(0);
  });
});

describe('keyDelta (RTL: "next" is physically on the left)', () => {
  it('ArrowLeft advances, ArrowRight goes back', () => {
    expect(keyDelta('ArrowLeft')).toBe(1);
    expect(keyDelta('ArrowRight')).toBe(-1);
  });

  it('any other key is ignored', () => {
    expect(keyDelta('Enter')).toBeNull();
    expect(keyDelta('ArrowUp')).toBeNull();
  });
});

describe('swipeDelta', () => {
  it('a short drag (a tap) is ignored', () => {
    expect(swipeDelta(10)).toBeNull();
    expect(swipeDelta(-10)).toBeNull();
  });

  it('a drag to the left advances, to the right goes back (matches the visible arrows)', () => {
    expect(swipeDelta(-60)).toBe(1);
    expect(swipeDelta(60)).toBe(-1);
  });
});
