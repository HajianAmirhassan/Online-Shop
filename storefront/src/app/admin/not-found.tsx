import { ButtonLink } from '@/components/Button';
import { adminMessages } from '@/lib/admin/messages';
import { AdminStatus } from './_components/AdminStatus';

/** An admin URL that does not exist, or a record that was deleted. */
export default function AdminNotFound() {
  return (
    <AdminStatus
      code={404}
      title={adminMessages.notFound}
      text={adminMessages.notFoundText}
      actions={<ButtonLink href="/admin">{adminMessages.nav.dashboard}</ButtonLink>}
    />
  );
}
