import { describe, expect, it } from 'vitest';
import { pageMetadata } from '@/lib/seo';

describe('share image', () => {
  it('falls back to the logo with a small card', () => {
    const meta = pageMetadata({ title: 't', path: '/x' });
    expect(meta.openGraph?.images).toEqual([{ url: expect.stringMatching(/^http.*\/brand\/logo\.png$/) }]);
    expect(meta.twitter).toMatchObject({ card: 'summary' });
  });
  it('keeps a real picture with a large card', () => {
    const meta = pageMetadata({ title: 't', path: '/x', image: '/media/a.webp' });
    expect(meta.openGraph?.images).toEqual([{ url: expect.stringMatching(/\/media\/a\.webp$/) }]);
    expect(meta.twitter).toMatchObject({ card: 'summary_large_image' });
  });
});
