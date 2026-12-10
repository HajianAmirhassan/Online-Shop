import type { ReactNode } from 'react';
import { requireAdmin } from '@/lib/admin/api';
import { adminMessages } from '@/lib/admin/messages';
import { logoutAction } from '../actions';
import { Nav } from '../_components/Nav';
import { Form, SubmitButton } from '@/components/form';
import styles from '../admin.module.css';
import Link from 'next/link';
import { Icon } from '@/components/Icon';

/** Everything under /admin except the login page: signed-in admins only (checked here and again in every action). */
export default async function PanelLayout({ children }: { children: ReactNode }) {
  const session = await requireAdmin();
  return (
    <div className={styles.shell}>
      <header className={styles.topbar}>
        <Link href="/admin" className={styles.brand}><span className={styles.brandMark}><Icon name="package" /></span>{adminMessages.title}</Link>
        <Nav permissions={session.perms} />
        <div className={styles.who}>
          <bdi dir="ltr">{session.username}</bdi>
          <Form action={logoutAction} inline>
            <SubmitButton variant="secondary">
              {adminMessages.logout}
            </SubmitButton>
          </Form>
        </div>
      </header>
      <main id="main" className={styles.content} tabIndex={-1}>
        {children}
      </main>
    </div>
  );
}
