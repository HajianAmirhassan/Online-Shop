import { describe, expect, it } from 'vitest';
import { homeLayout } from '../src/lib/home-layout';
import type { HomeBlock } from '../src/lib/site-config';

describe('homeLayout', () => {
  it('preserves the published order and decorates rows without mutating configuration', () => {
    const blocks = [{ id: 'p', type: 'productRow' }, { id: 'h', type: 'hero' }, { id: 'c', type: 'categoryTiles' }, { id: 't', type: 'text' }, { id: 'p2', type: 'productRow' }] as HomeBlock[];
    const layout = homeLayout(blocks);
    expect(layout.map(({ block }) => block.id)).toEqual(['p', 'h', 'c', 't', 'p2']);
    expect(layout.filter((row) => row.tint).map(({ block }) => block.id)).toEqual(['c', 'p2']);
    expect(layout.filter((row) => row.firstProductRow).map(({ block }) => block.id)).toEqual(['p']);
    expect(blocks[0].id).toBe('p');
    expect(homeLayout([])).toEqual([]);
  });

  it('uses the first large banner with editorial copy for the cinematic section', () => {
    const banner = (id: string, height: 'md' | 'lg', title: string): HomeBlock => ({
      id, type: 'banner', data: {
        height, title, text: '', alt: '', link: null, linkLabel: '', image: { url: '/home/interior.webp', width: 1600, height: 806 },
      },
    });
    const blocks = [banner('promo', 'md', 'Promo'), banner('photo', 'lg', ''), banner('story', 'lg', 'Story'), banner('later', 'lg', 'Later')];
    expect(homeLayout(blocks).filter(({ cinematic }) => cinematic).map(({ block }) => block.id)).toEqual(['story']);
    expect(homeLayout(blocks, false).some(({ cinematic }) => cinematic)).toBe(false);
  });
});
