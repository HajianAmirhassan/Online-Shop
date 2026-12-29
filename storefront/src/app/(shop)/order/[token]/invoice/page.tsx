import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { InvoiceSheet } from '@/components/invoice/InvoiceSheet';
import { PrintButton } from '@/components/invoice/PrintButton';
import styles from '@/components/invoice/invoice.module.css';
import { printMessages as p } from '@/lib/admin/print-messages';
import { messages } from '@/lib/messages';
import { requestNonce } from '@/lib/nonce';
import { getSiteConfig } from '@/lib/site-config';
import { getOrder } from '@/lib/store';
import { getStoreInfo } from '@/lib/store-info';

// The token is the credential, so this page is never indexed and never leaks its URL as a referrer, like the order page.
export async function generateMetadata(): Promise<Metadata> {
  return { title: p.invoiceTitle, robots: { index: false, follow: false }, referrer: 'no-referrer' };
}

/**
 * The customer's own printable invoice for a placed order, reached from the order page with the same token. Same sheet as the
 * admin print screen (`InvoiceSheet`); A4 or A5 through `?size=`, and the paper size is a nonce-tagged @page rule because the
 * CSP allows no other inline style element.
 */
export default async function CustomerInvoicePage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ size?: string }>;
}) {
  const { token } = await params;
  const size = (await searchParams).size === 'a5' ? 'a5' : 'a4';
  const [order, store, { seo, theme }, nonce] = await Promise.all([getOrder(token), getStoreInfo(), getSiteConfig(), requestNonce()]);
  if (!order) notFound();
  const base = `/order/${token}/invoice`;

  return (
    <div className={styles.desk}>
      <style nonce={nonce} dangerouslySetInnerHTML={{ __html: `@page { size: ${size === 'a5' ? 'A5' : 'A4'}; margin: ${size === 'a5' ? '8mm' : '12mm'}; }` }} />
      <div className={styles.controls}>
        <PrintButton label={p.print} />
        <Link href={`${base}?size=a4`} aria-current={size === 'a4' ? 'true' : undefined}>
          {p.sizeA4}
        </Link>
        <Link href={`${base}?size=a5`} aria-current={size === 'a5' ? 'true' : undefined}>
          {p.sizeA5}
        </Link>
        <Link href={`/order/${token}`}>{messages.backToOrder}</Link>
        <p className={styles.hint}>{p.hint}</p>
      </div>

      <InvoiceSheet
        order={order}
        seller={{ name: seo.siteName, phone: store?.storePhone, address: store?.storeAddress, details: store?.invoiceDetails, logo: theme.logo }}
        kind="invoice"
        size={size}
      />
    </div>
  );
}
