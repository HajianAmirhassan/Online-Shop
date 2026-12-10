import type { Metadata } from 'next';
import { ButtonLink } from '@/components/Button';
import { adminMessages } from '@/lib/admin/messages';
import { AdminStatus } from '../_components/AdminStatus';

/**
 * Where a 403 from the admin API lands (`adminGet`): the account is signed in but its role lacks the permission this page
 * needs. It is outside `(panel)`, so it needs no permission of its own and renders without the panel's navigation.
 */
export const metadata: Metadata = { title: adminMessages.forbiddenTitle, robots: { index: false, follow: false } };

export default function AdminForbiddenPage() {
  return (
    <AdminStatus
      code={403}
      title={adminMessages.forbiddenTitle}
      text={adminMessages.forbiddenText}
      actions={<ButtonLink href="/admin">{adminMessages.nav.dashboard}</ButtonLink>}
    />
  );
}
