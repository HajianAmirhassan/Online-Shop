import type { Metadata } from 'next';
import { ButtonLink } from '@/components/Button';
import { StatusPage } from '@/components/StatusPage';
import { messages } from '@/lib/messages';

/** What every 410 response shows: the proxy rewrites a permanently deleted path to this page and sets the status. */
export const metadata: Metadata = { title: messages.goneTitle, robots: { index: false, follow: true } };

export default function GonePage() {
  return (
    <StatusPage
      code={410}
      title={messages.goneTitle}
      text={messages.goneText}
      search
      actions={
        <>
          <ButtonLink href="/">{messages.notFoundBack}</ButtonLink>
          <ButtonLink href="/blog" variant="secondary">
            {messages.blog}
          </ButtonLink>
        </>
      }
    />
  );
}
