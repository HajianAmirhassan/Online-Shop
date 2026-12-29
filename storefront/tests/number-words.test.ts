import { describe, expect, it } from 'vitest';
import { numberToWords } from '@/lib/number-words';

describe('numberToWords', () => {
  it.each([
    [0, 'صفر'],
    [7, 'هفت'],
    [19, 'نوزده'],
    [20, 'بیست'],
    [100, 'یکصد'],
    [115, 'یکصد و پانزده'],
    [1_000, 'یک هزار'],
    [1_000_001, 'یک میلیون و یک'],
    [1_250_000, 'یک میلیون و دویست و پنجاه هزار'],
    [3_042_999_000, 'سه میلیارد و چهل و دو میلیون و نهصد و نود و نه هزار'],
  ])('%d', (value, words) => expect(numberToWords(value)).toBe(words));

  it('handles the largest safe amount and refuses anything that is not a whole amount', () => {
    expect(numberToWords(Number.MAX_SAFE_INTEGER)).toMatch(/^نه کوادریلیون/);
    expect(() => numberToWords(1.5)).toThrow(RangeError);
    expect(() => numberToWords(-1)).toThrow(RangeError);
  });
});
