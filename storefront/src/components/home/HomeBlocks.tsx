import { Suspense } from 'react';
import type { HomeBlock } from '@/lib/site-config';
import { BannerBlock } from './BannerBlock';
import { BlogPostsBlock } from './BlogPostsBlock';
import { CategoryTilesBlock, CategoryTilesSkeleton, isScene } from './CategoryTilesBlock';
import { FeaturesBlock } from './FeaturesBlock';
import { HeroBlock } from './HeroBlock';
import { ProductRowBlock, ProductRowSkeleton } from './ProductRowBlock';
import { TrustText } from './EditorialSections';
import { homeLayout, type HomeStyle } from '@/lib/home-layout';

/** Maps the configured blocks to their components, in order. Each block is its own server component. */
export function HomeBlocks({ blocks, style }: { blocks: readonly HomeBlock[]; style: HomeStyle }) {
  const motion = style !== 'classic';
  const categories = blocks.find((block) => block.type === 'categoryTiles' && block.data.items.length > 0);
  return (
    <>
      {homeLayout(blocks, motion).map(({ block, tint, firstProductRow, cinematic }, index) => {
        const headingId = `block-${block.id}`;
        const content = (() => {
          switch (block.type) {
            case 'hero':
              return <HeroBlock key={block.id} data={block.data} style={style} categoryHref={categories ? '#home-categories' : undefined} />;
            case 'categoryTiles':
              return (
                <Suspense key={block.id} fallback={<CategoryTilesSkeleton motion={motion} data={block.data} headingId={headingId} />}>
                  <CategoryTilesBlock motion={motion} data={block.data} headingId={headingId} />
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
              return <BannerBlock key={block.id} data={block.data} headingId={headingId} cinematic={cinematic} />;
            case 'features':
              return <FeaturesBlock key={block.id} data={block.data} />;
            case 'blogPosts':
              return <BlogPostsBlock key={block.id} data={block.data} headingId={headingId} />;
          }
        })();
        return (
          <div
            key={block.id}
            id={block === categories ? 'home-categories' : undefined}
            tabIndex={block === categories ? -1 : undefined}
            data-home-block
            data-home-dark={cinematic || (block.type === 'categoryTiles' && isScene(block.data, motion)) ? '' : undefined}
            data-home-scene={cinematic ? '' : undefined}
            data-home-products={block.type === 'productRow' ? '' : undefined}
            data-home-hero={block.type === 'hero' ? (index === 0 && motion ? 'first' : '') : undefined}
            className={tint ? 'ui-tint' : undefined}
          >
            {content}
          </div>
        );
      })}
    </>
  );
}
