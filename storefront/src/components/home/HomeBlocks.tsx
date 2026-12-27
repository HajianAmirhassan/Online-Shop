import { Suspense } from 'react';
import type { HomeBlock } from '@/lib/site-config';
import { BannerBlock } from './BannerBlock';
import { BlogPostsBlock } from './BlogPostsBlock';
import { CategoryTilesBlock, CategoryTilesSkeleton } from './CategoryTilesBlock';
import { FeaturesBlock } from './FeaturesBlock';
import { HeroBlock } from './HeroBlock';
import { ProductRowBlock, ProductRowSkeleton } from './ProductRowBlock';
import { TrustText } from './EditorialSections';
import { homeLayout } from '@/lib/home-layout';

/** Maps the configured blocks to their components, in order. Each block is its own server component. */
export function HomeBlocks({ blocks }: { blocks: readonly HomeBlock[] }) {
  return (
    <>
      {homeLayout(blocks).map(({ block, tint, firstProductRow }) => {
        const headingId = `block-${block.id}`;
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
                  <ProductRowBlock data={block.data} headingId={headingId} firstRow={firstProductRow} />
                </Suspense>
              );
            case 'text':
              return <TrustText key={block.id} heading={block.data.heading} body={block.data.body} headingId={headingId} />;
            case 'banner':
              return <BannerBlock key={block.id} data={block.data} headingId={headingId} />;
            case 'features':
              return <FeaturesBlock key={block.id} data={block.data} />;
            case 'blogPosts':
              return <BlogPostsBlock key={block.id} data={block.data} headingId={headingId} />;
          }
        })();
        return (
          <div key={block.id} data-home-block data-home-products={block.type === 'productRow' ? '' : undefined} data-home-hero={block.type === 'hero' ? '' : undefined} className={tint ? 'ui-tint' : undefined}>
            {content}
          </div>
        );
      })}
    </>
  );
}
