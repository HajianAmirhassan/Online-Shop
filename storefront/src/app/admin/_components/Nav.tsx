'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { adminMessages } from '@/lib/admin/messages';
import styles from '../admin.module.css';
import { Icon } from '@/components/Icon';
import type { IconName } from '@/lib/icons';

interface Item {
  href: string;
  label: string;
  icon: IconName;
  exact?: boolean;
  /** The item shows only for accounts that hold it (none: everyone). The API checks every call anyway. */
  permission?: string;
}

const groups = (): { title?: string; items: Item[] }[] => [
  { items: [{ href: '/admin', icon: 'dashboard', label: adminMessages.nav.dashboard, exact: true }] },
  {
    title: adminMessages.nav.groupSales,
    items: [
      { href: '/admin/orders', icon: 'cart', permission: 'Orders.View', label: adminMessages.nav.orders },
      { href: '/admin/consultations', icon: 'chat', permission: 'Orders.View', label: adminMessages.nav.consultations },
      { href: '/admin/discounts', icon: 'percent', permission: 'Discounts.View', label: adminMessages.nav.discounts },
      { href: '/admin/reports', icon: 'chart', permission: 'Reports.View', label: adminMessages.nav.reports },
    ],
  },
  {
    title: adminMessages.nav.groupCatalog,
    items: [
      { href: '/admin/products', icon: 'package', permission: 'Catalog.View', label: adminMessages.nav.products },
      { href: '/admin/categories', icon: 'layers', permission: 'Catalog.View', label: adminMessages.nav.categories },
      { href: '/admin/brands', icon: 'tag', permission: 'Catalog.View', label: adminMessages.nav.brands },
      { href: '/admin/reviews', icon: 'star', permission: 'Reviews.View', label: adminMessages.nav.reviews },
    ],
  },
  {
    title: adminMessages.nav.groupContent,
    items: [
      { href: '/admin/site', icon: 'palette', permission: 'Site.View', label: adminMessages.nav.site },
      { href: '/admin/content', icon: 'file', permission: 'Content.View', label: adminMessages.nav.content },
      { href: '/admin/blog', icon: 'edit', permission: 'Blog.View', label: adminMessages.nav.blog },
      { href: '/admin/translations', icon: 'text', permission: 'Translations.View', label: adminMessages.nav.translations },
    ],
  },
  {
    title: adminMessages.nav.groupSystem,
    items: [
      { href: '/admin/settings', icon: 'sliders', permission: 'Settings.View', label: adminMessages.nav.settings },
      { href: '/admin/redirects', icon: 'compare', permission: 'Routes.View', label: adminMessages.nav.routes },
      { href: '/admin/staff', icon: 'users', permission: 'User.Manage', label: adminMessages.nav.staff },
      { href: '/admin/account', icon: 'user', label: adminMessages.nav.account },
    ],
  },
];

/** The panel's menu: a sidebar on wide screens, behind a menu button below that. */
export function Nav({ permissions }: { permissions?: string[] }) {
  const pathname = usePathname();
  const navRef = useRef<HTMLElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    setOpen(false);
    const nav = navRef.current;
    const current = nav?.querySelector('[aria-current="page"]');
    if (!nav || !current) return;

    const viewport = nav.getBoundingClientRect();
    const link = current.getBoundingClientRect();
    const top = Math.min(0, link.top - viewport.top) + Math.max(0, link.bottom - viewport.top - nav.clientHeight);
    if (top) nav.scrollBy({ top });
  }, [pathname]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setOpen(false);
      toggleRef.current?.focus();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  const visible = groups()
    .map((group) => ({ ...group, items: group.items.filter((item) => !item.permission || !permissions || permissions.includes(item.permission)) }))
    .filter((group) => group.items.length > 0);

  return (
    <>
      <button
        ref={toggleRef}
        type="button"
        className={styles.navToggle}
        aria-label={adminMessages.nav.menu}
        aria-expanded={open}
        aria-controls="admin-menu"
        onClick={() => setOpen((value) => !value)}
      >
        <Icon name={open ? 'x' : 'menu'} />
      </button>
      <nav ref={navRef} id="admin-menu" aria-label={adminMessages.title} className={styles.navWrap} data-open={open}>
        {visible.map((group, index) => (
          <div key={group.title ?? 'main'} className={styles.navGroup}>
            {group.title && <p id={`admin-menu-${index}`} className={styles.navTitle}>{group.title}</p>}
            <ul className={styles.nav} aria-labelledby={group.title ? `admin-menu-${index}` : undefined}>
              {group.items.map((item) => {
                const current = item.exact ? pathname === item.href : pathname === item.href || pathname.startsWith(`${item.href}/`);
                return (
                  <li key={item.href}>
                    {/* onClick too: choosing the page that is already open changes no path. */}
                    <Link href={item.href} aria-current={current ? 'page' : undefined} onClick={() => setOpen(false)}>
                      <Icon name={item.icon} />
                      {item.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>
    </>
  );
}
