import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Alert } from '@/components/Alert';
import { ButtonLink } from '@/components/Button';
import { CopyButton } from '@/components/CopyButton';
import { Icon } from '@/components/Icon';
import { formatJalaliDate, formatNumber } from '@/lib/format';
import { t } from '@/lib/i18n/texts';
import { messages } from '@/lib/messages';
import type { OrderDto } from '@/lib/store-types';
import { getOrder } from '@/lib/store';
import { TransferReferenceForm } from './TransferReferenceForm';
import styles from './order.module.css';

// The token is the credential. No canonical / Open Graph URL (they would repeat it), never indexed, never cached, and
// the Referrer-Policy header (next.config.ts) keeps it from leaking to other sites.
export async function generateMetadata(): Promise<Metadata> {
  return { title: messages.orderPageTitle, robots: { index: false, follow: false }, referrer: 'no-referrer' };
}

const groupCard = (number: string) => number.replace(/\D/g, '').replace(/(\d{4})(?=\d)/g, '$1 ');

/** Where the order stands. A pickup order is never shipped; a cancelled one has no way forward to show. */
function OrderSteps({ order }: { order: OrderDto }) {
  const stages = order.fulfillmentMethod === 'pickup' ? ['confirmed', 'delivered'] : ['confirmed', 'shipped', 'delivered'];
  const reached = stages.indexOf(order.status) + 1; // 0 = only placed
  return (
    <ol className={styles.steps} aria-label={messages.orderStatus}>
      {[t('shop.order-step-placed'), ...stages.map((stage) => messages.statuses[stage])].map((label, i) => (
        <li key={label} data-done={i <= reached || undefined} aria-current={i === reached ? 'step' : undefined}>
          <span className={styles.stepMark} aria-hidden="true">
            {i <= reached && <Icon name="check" />}
          </span>
          {label}
        </li>
      ))}
    </ol>
  );
}

export default async function OrderPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const order = await getOrder(token);
  if (!order) notFound();

  const pay = order.paymentInstructions;
  const waiting = order.status === 'awaitingPayment' || order.status === 'pending';
  const cancelled = order.status === 'cancelled';
  const toman = (value: number) => `${formatNumber(value)} ${messages.currencyUnit}`;

  return (
    <div className="ui-container ui-section ui-stack">
      <h1 className="ui-heading-2">{waiting ? messages.orderPlacedTitle : messages.orderPageTitle}</h1>
      <Alert variant={cancelled ? 'warning' : 'success'}>
        <p>
          {messages.orderNumber}: <strong>{formatNumber(order.number)}</strong>
        </p>
        <p>{waiting ? messages.orderPlacedText : `${messages.orderStatus}: ${messages.statuses[order.status] ?? order.status}`}</p>
      </Alert>
      {!cancelled && <OrderSteps order={order} />}

      {/* The invoice carries the same token, so the customer can print or save it without an account. */}
      <p>
        <ButtonLink href={`/order/${token}/invoice`} variant="secondary">
          <Icon name="printer" />
          {messages.viewInvoice}
        </ButtonLink>
      </p>

      <div className={styles.layout}>
        <div className="ui-stack">
          {pay && (
            <section className={`${styles.card} ${styles.pay}`} aria-labelledby="pay">
              <h2 id="pay" className="ui-heading-4">
                {messages.payByCardTitle}
              </h2>
              <p>{messages.payByCardText(formatNumber(pay.amount))}</p>
              <dl>
                <div>
                  <dt>{messages.cardNumber}</dt>
                  <dd className={styles.copyRow}>
                    <span className={styles.cardNumber}>{groupCard(pay.cardNumber)}</span>
                    <CopyButton value={pay.cardNumber.replace(/\D/g, '')} label={messages.cardNumber} />
                  </dd>
                </div>
                <div>
                  <dt>{messages.cardHolder}</dt>
                  <dd>{pay.holderName}</dd>
                </div>
                {pay.bankName && (
                  <div>
                    <dt>{messages.cardBank}</dt>
                    <dd>{pay.bankName}</dd>
                  </div>
                )}
                <div>
                  <dt>{messages.exactAmount}</dt>
                  <dd>{toman(pay.amount)}</dd>
                </div>
              </dl>
            </section>
          )}

          {order.status === 'awaitingPayment' && order.paymentMethod === 'cardToCard' && (
            <section className={styles.card} aria-labelledby="transfer">
              <h2 id="transfer" className="ui-heading-4">
                {messages.transferTitle}
              </h2>
              {order.transferReference && (
                <Alert variant="info" heading={messages.transferRegistered}>
                  <p>
                    {messages.transferTracking}: {order.transferReference.tracking}
                  </p>
                  <p>
                    {messages.transferTime}: {order.transferReference.time}
                  </p>
                  <p>
                    {messages.transferLast4}: {order.transferReference.cardLast4}
                  </p>
                  <p>{messages.transferResubmitHint}</p>
                </Alert>
              )}
              <TransferReferenceForm token={token} />
            </section>
          )}
        </div>

        <div className="ui-stack">
          <section className={styles.card} aria-labelledby="status">
            <h2 id="status" className="ui-heading-4">
              {messages.orderStatus}
            </h2>
            <dl>
              <div>
                <dt>{messages.orderStatus}</dt>
                <dd>{messages.statuses[order.status] ?? order.status}</dd>
              </div>
              <div>
                <dt>{messages.paymentStatus}</dt>
                <dd>
                  {messages.methods[order.paymentMethod]} — {messages.paymentStatuses[order.paymentStatus]}
                </dd>
              </div>
              <div>
                <dt>{messages.orderDate}</dt>
                <dd>{formatJalaliDate(order.createdAtUtc)}</dd>
              </div>
            </dl>
          </section>

          {order.shipment && (
            <section className={styles.card} aria-labelledby="shipment">
              <h2 id="shipment" className="ui-heading-4">
                {messages.shipmentTitle}
              </h2>
              <dl>
                <div>
                  <dt>{messages.shippingCarrier}</dt>
                  <dd>{order.shipment.carrier}</dd>
                </div>
                <div>
                  <dt>{messages.shippingTrackingNumber}</dt>
                  <dd className={styles.copyRow}>
                    <bdi dir="ltr">{order.shipment.trackingNumber}</bdi>
                    <CopyButton value={order.shipment.trackingNumber} label={messages.shippingTrackingNumber} />
                  </dd>
                </div>
              </dl>
            </section>
          )}

          <section className={styles.card} aria-labelledby="items">
            <h2 id="items" className="ui-heading-4">
              {messages.orderItems}
            </h2>
            <ul className={styles.lines}>
              {order.lines.map((line) => (
                <li key={line.sku} className={styles.row}>
                  <span>
                    {line.productName}
                    {line.variantLabel ? ` (${line.variantLabel})` : ''} × {formatNumber(line.quantity)}
                  </span>
                  <span>{formatNumber(line.lineTotal)}</span>
                </li>
              ))}
            </ul>
            <div className={styles.row}>
              <span>{messages.subtotal}</span>
              <span>{toman(order.subtotal)}</span>
            </div>
            <div className={styles.row}>
              <span>{messages.shipping}</span>
              <span>{order.shippingFee === 0 ? messages.shippingFree : toman(order.shippingFee)}</span>
            </div>
            {order.discountCode && (
              <div className={styles.row}>
                <span>
                  {messages.discountLabel} ({order.discountCode})
                </span>
                <span>− {toman(order.discountAmount)}</span>
              </div>
            )}
            <div className={`${styles.row} ${styles.totalRow}`}>
              <span>{messages.total}</span>
              <span>{toman(order.total)}</span>
            </div>
          </section>

          <section className={styles.card} aria-labelledby="address">
            <h2 id="address" className="ui-heading-4">
              {order.fulfillmentMethod === 'pickup' ? messages.fulfillmentMethod : messages.deliveryAddress}
            </h2>
            <p>
              {order.fullName} — <span className={styles.ltr}>{order.mobile}</span>
            </p>
            {/* A pickup order has no address: the columns are empty, so show what the customer chose instead. */}
            {order.fulfillmentMethod === 'pickup' ? (
              <p>{messages.fulfillments.pickup}</p>
            ) : (
              <>
                <p>
                  {[order.province, order.city, order.address].join(messages.listSeparator)}
                </p>
                {order.postalCode && (
                  <p>
                    {messages.postalCode}: <span className={styles.ltr}>{order.postalCode}</span>
                  </p>
                )}
              </>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
