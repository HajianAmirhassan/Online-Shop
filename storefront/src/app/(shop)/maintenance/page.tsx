import type { Metadata } from 'next';
import { StatusPage } from '@/components/StatusPage';
import { messages } from '@/lib/messages';

/**
 * What every 503 response shows while the shop is switched off for maintenance: the proxy rewrites every public path here
 * (and sets the status plus `Retry-After`) while `MAINTENANCE=1`. The admin panel and /health stay reachable, so the owner
 * can keep working. No search box and no category links: the API is usually the reason the shop is off.
 */
export const metadata: Metadata = { title: messages.maintenanceTitle, robots: { index: false, follow: false } };

export default function MaintenancePage() {
  return <StatusPage code={503} title={messages.maintenanceTitle} text={messages.maintenanceText} />;
}
