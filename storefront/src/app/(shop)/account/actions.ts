'use server';

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { RECENT_ORDERS_COOKIE } from '@/lib/recent-orders';

/** Forgets the list on this device (a shared computer). The orders themselves stay. */
export async function forgetOrdersAction(): Promise<void> {
  (await cookies()).delete(RECENT_ORDERS_COOKIE);
  redirect('/account');
}
