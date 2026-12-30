import type { HomeBlock } from './site-config';

/** How much the home page moves (SiteValues.HomeStyles): the pinned film, the slider with scroll scenes, or nothing. */
export const HOME_STYLES = ['film', 'scenes', 'classic'] as const;
export type HomeStyle = (typeof HOME_STYLES)[number];

const TINTABLE: ReadonlySet<HomeBlock['type']> = new Set(['categoryTiles', 'productRow', 'text', 'features', 'blogPosts']);

/** Decorate published blocks in their saved order. */
export function homeLayout(blocks: readonly HomeBlock[], motion = true) {
  const firstProductRow = blocks.find((block) => block.type === 'productRow');
  const story = motion && blocks.find((block) => block.type === 'banner' && block.data.height === 'lg' && (block.data.title || block.data.text));
  let tintIndex = 0;
  return blocks.map((block) => ({
    block,
    tint: TINTABLE.has(block.type) && tintIndex++ % 2 === 1,
    firstProductRow: block === firstProductRow,
    cinematic: story !== false && block === story,
  }));
}
