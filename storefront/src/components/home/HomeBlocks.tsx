import type { HomeBlock } from '@/lib/site-config';
import { BannerBlock } from './BannerBlock';
import { BlogPostsBlock } from './BlogPostsBlock';
import { CategoryTilesBlock } from './CategoryTilesBlock';
import { FeaturesBlock } from './FeaturesBlock';
import { HeroSlider } from './HeroSlider';
import { ProductRowBlock } from './ProductRowBlock';
import { TextBlock } from './TextBlock';

/** Blocks that render as a plain listing section; these alternate tint for visual rhythm (hero and banner keep their own background). */
const TINTABLE: ReadonlySet<HomeBlock['type']> = new Set(['categoryTiles', 'productRow', 'text', 'features', 'blogPosts']);

/** Maps the configured blocks to their components, in order. Each block is its own server component. */
export function HomeBlocks({ blocks }: { blocks: readonly HomeBlock[] }) {
  const firstRowId = blocks.find((b) => b.type === 'productRow')?.id;
  let tintIndex = 0;
  return (
    <>
      {blocks.map((block) => {
        const headingId = `block-${block.id}`;
        const tint = TINTABLE.has(block.type) && tintIndex++ % 2 === 1;
        const content = (() => {
          switch (block.type) {
            case 'hero':
              return <HeroSlider key={block.id} slides={block.data.slides} autoplaySeconds={block.data.autoplaySeconds} />;
            case 'categoryTiles':
              return <CategoryTilesBlock key={block.id} data={block.data} headingId={headingId} />;
            case 'productRow':
              return <ProductRowBlock key={block.id} data={block.data} headingId={headingId} firstRow={block.id === firstRowId} />;
            case 'text':
              return <TextBlock key={block.id} data={block.data} headingId={headingId} />;
            case 'banner':
              return <BannerBlock key={block.id} data={block.data} />;
            case 'features':
              return <FeaturesBlock key={block.id} data={block.data} />;
            case 'blogPosts':
              return <BlogPostsBlock key={block.id} data={block.data} headingId={headingId} />;
          }
        })();
        return tint ? (
          <div key={block.id} className="ui-tint">
            {content}
          </div>
        ) : (
          content
        );
      })}
    </>
  );
}
