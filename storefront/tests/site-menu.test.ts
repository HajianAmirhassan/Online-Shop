import { describe, expect, it } from 'vitest';
import { buildMenu } from '../src/lib/site-menu';

const categories = [
  { slug: 'lamps', name: 'لامپ', path: '/category/lamps', children: [{ slug: 'led', name: 'ال‌ای‌دی', path: '/category/led' }] },
  { slug: 'chandeliers', name: 'لوستر', path: '/shop/chandeliers', children: [] },
];

describe('buildMenu', () => {
  it('is the categories plus the blog when nothing is configured', () => {
    expect(buildMenu([], categories)).toEqual([
      { label: 'لامپ', href: '/category/lamps', children: [{ label: 'ال‌ای‌دی', href: '/category/led' }] },
      { label: 'لوستر', href: '/shop/chandeliers' },
      { label: 'وبلاگ', href: '/blog' },
    ]);
  });

  it('replaces an "all categories" entry with one top-level menu per category, dropping its own label and children', () => {
    const menu = buildMenu([{ label: 'فروشگاه', link: '/', allCategories: true, children: [{ label: 'x', link: '/x' }] }], categories);
    expect(menu.map((node) => node.label)).toEqual(['لامپ', 'لوستر']);
    expect(menu[0].children).toEqual([{ label: 'ال‌ای‌دی', href: '/category/led' }]);
    // A category with no subcategories is a plain link, not an empty dropdown.
    expect(menu[1].children).toBeUndefined();
  });

  it('keeps the entries around an "all categories" one in order', () => {
    const menu = buildMenu(
      [
        { label: 'خانه', link: '/', allCategories: false, children: [] },
        { label: 'فروشگاه', link: '/', allCategories: true, children: [] },
        { label: 'تماس', link: '/contact', allCategories: false, children: [] },
      ],
      categories,
    );
    expect(menu.map((node) => node.label)).toEqual(['خانه', 'لامپ', 'لوستر', 'تماس']);
  });

  it('drops an "all categories" entry when there are no categories', () => {
    expect(buildMenu([{ label: 'فروشگاه', link: '/', allCategories: true, children: [] }], [])).toEqual([]);
  });

  it('keeps configured links and one level of children', () => {
    const menu = buildMenu([{ label: 'درباره ما', link: '/about', allCategories: false, children: [{ label: 'تماس', link: '/contact' }] }], categories);
    expect(menu).toEqual([{ label: 'درباره ما', href: '/about', children: [{ label: 'تماس', href: '/contact' }] }]);
  });
});
