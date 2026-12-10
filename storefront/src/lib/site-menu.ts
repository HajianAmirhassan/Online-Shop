import type { MenuNode } from '@/components/SiteHeader';
import { messages } from './messages';
import type { MenuItem } from './site-config';

interface CategoryNode {
  slug: string;
  name: string;
  path: string;
  children: readonly { slug: string; name: string; path: string }[];
}

/**
 * The configured header menu. An "all categories" entry is replaced, in its own place, by one top-level menu per category
 * (its subcategories become that menu's dropdown): the categories are menus of their own, not one "shop" dropdown, and a
 * category added in the admin shows up without touching the menu. An empty configuration = the categories plus the blog.
 */
export function buildMenu(items: readonly MenuItem[], categories: readonly CategoryNode[]): MenuNode[] {
  const categoryNodes: MenuNode[] = categories.map((c) => ({
    label: c.name,
    href: c.path,
    // No empty `children`: that is what tells the header to render a plain link instead of a dropdown toggle.
    ...(c.children.length > 0 ? { children: c.children.map((child) => ({ label: child.name, href: child.path })) } : {}),
  }));
  if (items.length === 0) return [...categoryNodes, { label: messages.blog, href: '/blog' }];
  return items.flatMap((item) =>
    item.allCategories
      ? categoryNodes
      : [{ label: item.label, href: item.link, children: item.children.map((child) => ({ label: child.label, href: child.link })) }],
  );
}
