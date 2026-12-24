import type { Metadata } from 'next';
import { StatusPage } from '@/components/StatusPage';
import { messages } from '@/lib/messages';

/** Preview of the maintenance copy while the shop is open. The proxy serves the outage response directly. */
export const metadata: Metadata = { title: messages.maintenanceTitle, robots: { index: false, follow: false } };

export default function MaintenancePage() {
  return <StatusPage code={503} title={messages.maintenanceTitle} text={messages.maintenanceText} />;
}
