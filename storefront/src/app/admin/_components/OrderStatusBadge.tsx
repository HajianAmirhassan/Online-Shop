import type { AdminOrderListItem } from '@/lib/admin/types';
import { messages } from '@/lib/messages';
import styles from '../admin.module.css';

export function OrderStatusBadge({ status }: { status: AdminOrderListItem['status'] }) {
  const tone = status === 'awaitingPayment' || status === 'pending' ? styles.flag : status === 'delivered' ? styles.ok : status === 'cancelled' ? '' : styles.active;
  return <span><span className={`${styles.badge} ${tone}`}>{messages.statuses[status]}</span></span>;
}
