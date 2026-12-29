import Image from 'next/image';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { Icon } from './Icon';
import type { HeaderLogo, NavItem } from './SiteHeader';
import { phoneNumbers } from '@/lib/format';
import { messages } from '@/lib/messages';
import styles from './SiteFooter.module.css';

export interface FooterGroup {
  title: string;
  links: readonly NavItem[];
}

interface SiteFooterProps {
  brandName: string;
  logo?: HeaderLogo | null;
  about?: string;
  groups?: readonly FooterGroup[];
  phone?: string;
  email?: string;
  address?: string;
  hours?: string;
  /** Instagram handle without the @. */
  instagram?: string;
  /** Social profiles from the site configuration. */
  social?: readonly { label: string; href: string }[];
  copyright: string;
  /** Trust marks (e.g. e-Namad) supplied by the shop owner. */
  badges?: ReactNode;
}

export function SiteFooter({ brandName, logo, about, groups = [], phone, email, address, hours, instagram, social = [], copyright, badges }: SiteFooterProps) {
  return (
    <footer className={styles.footer}>
      <div className={`ui-container ${styles.grid}`}>
        <section>
          {logo ? (
            /* Same `sizes` and quality as the header, so the browser reuses the file it already has. */
            <Image className={styles.logo} src={logo.url} alt={logo.alt} width={logo.width} height={logo.height} sizes="176px" quality={90} />
          ) : (
            <p className={styles.brand}>{brandName}</p>
          )}
          {about && <p className={styles.text}>{about}</p>}
          <address className={styles.contact}>
            {phoneNumbers(phone ?? '').map(({ label, tel }) => (
              <a key={tel} href={`tel:${tel}`}>
                <Icon name="phone" /> <bdi dir="ltr">{label}</bdi>
              </a>
            ))}
            {email && (
              <a href={`mailto:${email}`}>
                <Icon name="mail" /> <bdi dir="ltr">{email}</bdi>
              </a>
            )}
            {address && (
              <span>
                <Icon name="map-pin" /> {address}
              </span>
            )}
            {hours && <span>{messages.workingHours}: {hours}</span>}
            {instagram && (
              <a href={`https://www.instagram.com/${instagram}/`} rel="noopener noreferrer nofollow" target="_blank">
                {messages.instagram}: <bdi dir="ltr">@{instagram}</bdi>
              </a>
            )}
          </address>
          {social.length > 0 && (
            <ul className={styles.social} aria-label={messages.followUs}>
              {social.map((item) => (
                <li key={item.href}>
                  <a href={item.href} rel="noopener noreferrer nofollow" target="_blank">
                    {item.label}
                  </a>
                </li>
              ))}
            </ul>
          )}
        </section>

        <nav className={styles.groups} aria-label={messages.footerNavigation}>
          {groups.map((group) => (
            <section key={group.title}>
              <h2 className={styles.groupTitle}>{group.title}</h2>
              <ul>
                {group.links.map((link) => (
                  <li key={link.href}>
                    <Link href={link.href}>{link.label}</Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </nav>

        {badges && <div className={styles.badges}>{badges}</div>}
      </div>
      <div className={styles.legal}>
        <div className="ui-container">
          <small>{copyright}</small>
        </div>
      </div>
    </footer>
  );
}
