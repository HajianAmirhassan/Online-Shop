import Image from 'next/image';
import { printMessages as p } from '@/lib/admin/print-messages';
import { formatDigits, formatJalaliDate, formatNumber } from '@/lib/format';
import { messages } from '@/lib/messages';
import { numberToWords } from '@/lib/number-words';
import type { SiteLogo } from '@/lib/site-config';
import type { OrderDto } from '@/lib/store-types';
import styles from './invoice.module.css';

export type SheetKind = 'invoice' | 'packing-slip';
export type SheetSize = 'a4' | 'a5';

export interface Seller {
  name: string;
  phone?: string;
  address?: string;
  /** Legal lines (national id, economic code…), one per line; invoice only. */
  details?: string | null;
  logo?: SiteLogo | null;
}

/**
 * One order as a printable sheet: the invoice (prices and totals) or the packing slip (quantities and a tick column, no
 * prices). Used by the admin print screen and by the customer's own invoice, so both documents stay identical.
 *
 * shortcut: the labels are the admin.print.* texts, and only the admin translations endpoint serves those, so an edited
 * label is not guaranteed to reach the customer's sheet; move the keys to shop.print.* if a shop owner starts editing them.
 */
export function InvoiceSheet({ order, seller, kind, size }: { order: OrderDto; seller: Seller; kind: SheetKind; size: SheetSize }) {
  const slip = kind === 'packing-slip';
  const units = order.lines.reduce((sum, line) => sum + line.quantity, 0);
  // A pickup order has no address; the sheet shows what the customer chose instead of three empty fields.
  const pickup = order.fulfillmentMethod === 'pickup';
  const address = pickup ? messages.fulfillments.pickup : [order.province, order.city, order.address].join(messages.listSeparator);

  return (
    <article className={`${styles.sheet} ${styles[size]}`}>
      {order.status === 'cancelled' && <p className={styles.cancelled}>{p.cancelled}</p>}
      <header className={styles.head}>
        {/* Decorative: the seller's name is printed next to it. Eager, so it is there when the print dialog opens. */}
        {seller.logo && <Image className={styles.logo} src={seller.logo.url} alt="" width={seller.logo.width} height={seller.logo.height} sizes="384px" quality={90} priority />}
        <div className={styles.title}>
          <h1>{slip ? p.packingTitle : p.invoiceTitle}</h1>
          <ul className={styles.meta}>
            <li>
              {p.orderNumber}: <strong>{formatDigits(order.number)}</strong>
            </li>
            <li>
              {p.date}: <strong>{formatJalaliDate(order.createdAtUtc)}</strong>
            </li>
          </ul>
        </div>
        <p className={styles.seller}>
          <strong>{seller.name}</strong>
          {seller.phone && (
            <>
              <br />
              {p.phone}: <span className={styles.ltr}>{seller.phone}</span>
            </>
          )}
          {seller.address && (
            <>
              <br />
              {seller.address}
            </>
          )}
          {!slip && seller.details && <span className={styles.details}>{seller.details}</span>}
        </p>
      </header>

      <section className={styles.box} aria-labelledby="recipient">
        <h2 id="recipient">{p.recipient}</h2>
        <p className={slip ? styles.recipientLarge : undefined}>
          <strong>{order.fullName}</strong> — <span className={styles.ltr}>{order.mobile}</span>
        </p>
        <p className={slip ? styles.recipientLarge : undefined}>{address}</p>
        {!pickup && (
          <p>
            {p.postalCode}: <span className={styles.ltr}>{order.postalCode}</span>
          </p>
        )}
        {order.note && (
          <p>
            {p.note}: {order.note}
          </p>
        )}
      </section>

      <table className={styles.table}>
        <thead>
          <tr>
            <th scope="col">{p.row}</th>
            <th scope="col">{p.item}</th>
            <th scope="col">{p.sku}</th>
            <th scope="col" className={styles.num}>
              {p.quantity}
            </th>
            {slip ? (
              <th scope="col">{p.packed}</th>
            ) : (
              <>
                <th scope="col" className={styles.num}>
                  {p.unitPrice}
                </th>
                <th scope="col" className={styles.num}>
                  {p.lineTotal}
                </th>
              </>
            )}
          </tr>
        </thead>
        <tbody>
          {order.lines.map((line, index) => (
            <tr key={line.sku}>
              <td className={styles.num}>{formatNumber(index + 1)}</td>
              <td>
                {line.productName}
                {line.variantLabel ? ` (${line.variantLabel})` : ''}
              </td>
              <td className={styles.ltr}>{line.sku}</td>
              <td className={styles.num}>{formatNumber(line.quantity)}</td>
              {slip ? (
                <td>
                  <span className={styles.tick} aria-hidden="true" />
                </td>
              ) : (
                <>
                  <td className={styles.num}>{formatNumber(line.unitPrice)}</td>
                  <td className={styles.num}>{formatNumber(line.lineTotal)}</td>
                </>
              )}
            </tr>
          ))}
        </tbody>
      </table>

      {slip ? (
        <p>
          {p.itemsCount}: <strong>{formatNumber(units)}</strong>
        </p>
      ) : (
        <>
          <div className={styles.totals}>
            <div>
              <span>{messages.subtotal}</span>
              <span className={styles.num}>{formatNumber(order.subtotal)}</span>
            </div>
            <div>
              <span>{messages.shipping}</span>
              <span className={styles.num}>{order.shippingFee === 0 ? messages.shippingFree : formatNumber(order.shippingFee)}</span>
            </div>
            {order.discountCode && (
              <div>
                <span>
                  {messages.discountLabel} ({order.discountCode})
                </span>
                <span className={styles.num}>− {formatNumber(order.discountAmount)}</span>
              </div>
            )}
            <div className={styles.grand}>
              <span>{messages.total}</span>
              <span className={styles.num}>{formatNumber(order.total)}</span>
            </div>
          </div>
          <p>
            {p.amountInWords}: <strong>{numberToWords(order.total)} {messages.currencyUnit}</strong>
          </p>
          <p>
            {p.itemsCount}: {formatNumber(units)}
          </p>
          <p>
            {p.payment}: {messages.methods[order.paymentMethod]} — {p.paymentStatus}: {messages.paymentStatuses[order.paymentStatus]}
          </p>
          {order.transferReference && (
            <p>
              {messages.transferTracking}: <span className={styles.ltr}>{order.transferReference.tracking}</span>
            </p>
          )}
          {order.shipment && (
            <p>
              {messages.shippingCarrier}: {order.shipment.carrier} — {messages.shippingTrackingNumber}: <span className={styles.ltr}>{order.shipment.trackingNumber}</span>
            </p>
          )}
          <p>{p.currency}</p>
          <div className={styles.signatures}>
            {[p.sellerSign, p.buyerSign].map((label) => (
              <div key={label}>
                <strong>{label}</strong>
                <span>{p.signDate}:</span>
              </div>
            ))}
          </div>
          <p className={styles.foot}>{p.thanks}</p>
        </>
      )}
    </article>
  );
}
