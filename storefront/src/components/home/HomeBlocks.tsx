import { Fragment, Suspense } from 'react';
import type { HomeBlock } from '@/lib/site-config';
import { BannerBlock } from './BannerBlock';
import { BlogPostsBlock } from './BlogPostsBlock';
import { CategoryTilesBlock, CategoryTilesSkeleton } from './CategoryTilesBlock';
import { FeaturesBlock } from './FeaturesBlock';
import { HeroBlock } from './HeroBlock';
import { ProductRowBlock, ProductRowSkeleton } from './ProductRowBlock';
import { FeaturedSelection, LightingScene, TrustText } from './EditorialSections';
import { homeLayout } from '@/lib/home-layout';

/** Blocks that render as a plain listing section; these alternate tint for visual rhythm (hero and banner keep their own background). */
const TINTABLE: ReadonlySet<HomeBlock['type']> = new Set(['categoryTiles', 'productRow', 'text', 'features', 'blogPosts']);

/** Maps the configured blocks to their components, in order. Each block is its own server component. */
export function HomeBlocks({ blocks }: { blocks: readonly HomeBlock[] }) {
  const ordered = homeLayout(blocks);
  const lastCollection = ordered.filter((block) => block.type === 'categoryTiles').at(-1)?.id;
  const firstRowId = blocks.find((b) => b.type === 'productRow')?.id;
  let tintIndex = 0;
  return (
    <>
      {ordered.map((block) => {
        const headingId = `block-${block.id}`;
        const tint = TINTABLE.has(block.type) && tintIndex++ % 2 === 1;
        const content = (() => {
          switch (block.type) {
            case 'hero':
              return <HeroBlock key={block.id} data={block.data} />;
            case 'categoryTiles':
              return (
                <Suspense key={block.id} fallback={<CategoryTilesSkeleton data={block.data} headingId={headingId} />}>
                  <CategoryTilesBlock data={block.data} headingId={headingId} />
                </Suspense>
              );
            case 'productRow':
              return (
                <Suspense key={block.id} fallback={<ProductRowSkeleton data={block.data} headingId={headingId} />}>
                  <ProductRowBlock data={block.data} headingId={headingId} firstRow={block.id === firstRowId} />
                </Suspense>
              );
            case 'text':
              return <TrustText key={block.id} heading={block.data.heading} body={block.data.body} headingId={headingId} />;
            case 'banner':
              return <BannerBlock key={block.id} data={block.data} />;
            case 'features':
              return <FeaturesBlock key={block.id} data={block.data} />;
            case 'blogPosts':
              return <BlogPostsBlock key={block.id} data={block.data} headingId={headingId} />;
          }
        })();
        return (
          <Fragment key={block.id}>
          <div data-home-block data-home-products={block.type === 'productRow' ? '' : undefined} data-home-hero={block.type === 'hero' ? '' : undefined} className={tint ? 'ui-tint' : undefined}>
            {content}
          </div>
          {block.id === lastCollection && <><div data-home-block data-home-products><Suspense><FeaturedSelection /></Suspense></div><div data-home-block><LightingScene /></div></>}
          </Fragment>
        );
      })}
    </>
  );
}
