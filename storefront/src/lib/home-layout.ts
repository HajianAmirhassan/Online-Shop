import type { HomeBlock } from './site-config';

const TINTABLE: ReadonlySet<HomeBlock['type']> = new Set(['categoryTiles', 'productRow', 'text', 'features', 'blogPosts']);

/** Decorate published blocks in their saved order. */
export function homeLayout(blocks: readonly HomeBlock[]) {
  const firstProductRow = blocks.find((block) => block.type === 'productRow');
  const story = blocks.find((block) => block.type === 'banner' && block.data.height === 'lg' && (block.data.title || block.data.text));
  let tintIndex = 0;
  return blocks.map((block) => ({
    block,
    tint: TINTABLE.has(block.type) && tintIndex++ % 2 === 1,
    firstProductRow: block === firstProductRow,
    cinematic: block === story,
  }));
}
