import { getBlogPost, type BlogPost } from './blog';
import { getCategoryTree } from './catalog';
import { getNoIndex } from './entity-seo';

// Editorial relationships for the imported lighting guides, keyed by stable entity slugs.
const guideCategories: Record<string, readonly string[]> = {
  'cfl-bulbs-health-risks': ['lamps', 'led-bulbs'],
  'energy-saving-tips-home-office': ['lamps', 'led-bulbs'],
  'common-lighting-mistakes': ['chandeliers', 'pendant-chandeliers', 'wall-lights'],
  'windowless-bedroom-decor-lighting': ['lamps', 'wall-lights', 'chandeliers', 'pendant-chandeliers'],
};

export async function categoriesForGuide(slug: string) {
  const wanted = guideCategories[slug] ?? [];
  if (!wanted.length) return [];
  const [roots, noindex] = await Promise.all([getCategoryTree(), getNoIndex()]);
  return roots.flatMap((root) => [root, ...root.children])
    .filter((category) => wanted.includes(category.slug) && !noindex.category.has(category.slug));
}

export async function guidesForCategory(slug: string) {
  const wanted = Object.keys(guideCategories).filter((guide) => guideCategories[guide].includes(slug));
  if (!wanted.length) return [];
  const [posts, noindex] = await Promise.all([
    Promise.all(wanted.map((guide) => getBlogPost(guide))),
    getNoIndex(),
  ]);
  return posts.filter((post): post is BlogPost => post !== null && !noindex.blogPost.has(post.slug));
}
