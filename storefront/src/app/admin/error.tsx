'use client';

import { useEffect } from 'react';
import { Button, ButtonLink } from '@/components/Button';
import { adminMessages } from '@/lib/admin/messages';
import { AdminStatus } from './_components/AdminStatus';

/** An admin page failed to render (the API is down or answered an unexpected error). */
export default function AdminError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <AdminStatus
      title={adminMessages.failed}
      text={adminMessages.failedText}
      actions={
        <>
          <Button type="button" onClick={reset}>
            {adminMessages.reload}
          </Button>
          <ButtonLink href="/admin" variant="secondary">
            {adminMessages.nav.dashboard}
          </ButtonLink>
        </>
      }
    />
  );
}
