import { describe, expect, it } from 'vitest';
import { homeLayout } from '../src/lib/home-layout';
import type { HomeBlock } from '../src/lib/site-config';

describe('homeLayout', () => {
  it('places collections before products, preserves all blocks and does not mutate configuration', () => {
    const blocks = [{ id: 'p', type: 'productRow' }, { id: 'h', type: 'hero' }, { id: 'c', type: 'categoryTiles' }, { id: 't', type: 'text' }, { id: 'p2', type: 'productRow' }] as HomeBlock[];
    expect(homeLayout(blocks).map((block) => block.id)).toEqual(['h', 'c', 't', 'p', 'p2']);
    expect(blocks[0].id).toBe('p');
    expect(homeLayout([])).toEqual([]);
  });
});
