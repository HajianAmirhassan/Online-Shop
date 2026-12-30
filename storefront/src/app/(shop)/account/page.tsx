import { cookies } from 'next/headers';
import Link from 'next/link';
import { Badge } from '@/components/Badge';
import { ButtonLink } from '@/components/Button';
import { Form, SubmitButton } from '@/components/form';
import { formatJalaliDate, formatNumber } from '@/lib/format';
import { t } from '@/lib/i18n/texts';
import { messages } from '@/lib/messages';
import { RECENT_ORDERS_COOKIE, parseRecentOrders } from '@/lib/recent-orders';
import { pageMetadata } from '@/lib/seo';
import { getOrder } from '@/lib/store';
import { forgetOrdersAction } from './actions';
import styles from './account.module.css';

export async function generateMetadata() {
  return pageMetadata({ title: messages.accountTitle, description: messages.accountTitle, path: '/account', noindex: true });
}

/** There are no customer accounts: this lists the orders placed from this browser, from an httpOnly cookie. */
export default async function AccountPage() {
  const tokens = parseRecentOrders((await cookies()).get(RECENT_ORDERS_COOKIE)?.value);
  const orders = (await Promise.all(tokens.map(async (token) => ({ token, order: await getOrder(token) })))).flatMap(({ token, order }) => (order ? [{ token, order }] : []));

  return (
    <div className="ui-container ui-section ui-stack">
      <h1 className="ui-heading-2">{messages.accountTitle}</h1>
      {orders.length === 0 ? (
        <>
          <p className="ui-text-muted">{t('shop.account-empty')}</p>
          <p>
            <ButtonLink href="/">{messages.continueShopping}</ButtonLink>
          </p>
        </>
      ) : (
        <>
          <p className="ui-text-muted">{t('shop.account-text')}</p>
          <ul className={styles.orders}>
            {orders.map(({ token, order }) => (
              <li key={token} className={styles.order}>
                {/* No prefetch: opening the list must not load every order page. */}
                <Link href={`/order/${token}`} prefetch={false} className={styles.link}>
                  {messages.orderNumber} {formatNumber(order.number)}
                </Link>
                <Badge>{messages.statuses[order.status] ?? order.status}</Badge>
                <span className="ui-text-muted">{formatJalaliDate(order.createdAtUtc)}</span>
                <strong className={styles.total}>
                  {formatNumber(order.total)} {messages.currencyUnit}
                </strong>
              </li>
            ))}
          </ul>
          <Form action={forgetOrdersAction}>
            <p className="ui-hint">{t('shop.account-forget-hint')}</p>
            <div>
              <SubmitButton variant="secondary">{t('shop.account-forget')}</SubmitButton>
            </div>
          </Form>
        </>
      )}
    </div>
  );
}
