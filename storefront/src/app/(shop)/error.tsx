'use client';

import { useEffect } from 'react';
import { Button, ButtonLink } from '@/components/Button';
import { StatusPage } from '@/components/StatusPage';
import { messages } from '@/lib/messages';

/**
 * Shown when a page fails while rendering, e.g. the API is unreachable or answered 5xx. Next.js answers with 500
 * (an App Router page can't choose another status); the response is no-store and this page is noindex. No search box:
 * whatever is down usually takes the search with it.
 */
export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <>
      <meta name="robots" content="noindex" />
      <StatusPage
        code={500}
        title={messages.unavailableTitle}
        text={`${messages.unavailableText} ${messages.unavailableHelp}`}
        actions={
          <>
            <Button type="button" onClick={reset}>
              {messages.retry}
            </Button>
            <ButtonLink href="/" variant="secondary">
              {messages.notFoundBack}
            </ButtonLink>
          </>
        }
      />
    </>
  );
}
