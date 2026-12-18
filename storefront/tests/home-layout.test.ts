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
});
