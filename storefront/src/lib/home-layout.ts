import type { HomeBlock } from './site-config';

/** Preserve the relative order within each group, and keep every configured block. */
export function homeLayout(blocks: readonly HomeBlock[]): HomeBlock[] {
  const rank = (block: HomeBlock) => block.type === 'hero' ? 0 : block.type === 'categoryTiles' ? 1 : block.type === 'text' || block.type === 'features' ? 2 : 3;
  return [...blocks].sort((a, b) => rank(a) - rank(b));
}
