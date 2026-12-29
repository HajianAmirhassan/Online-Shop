import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { InvoiceSheet, type SheetKind } from '@/components/invoice/InvoiceSheet';
import { PrintButton } from '@/components/invoice/PrintButton';
import styles from '@/components/invoice/invoice.module.css';
import { adminGet } from '@/lib/admin/api';
import { printMessages as p } from '@/lib/admin/print-messages';
import type { AdminOrder } from '@/lib/admin/types';
import { requestNonce } from '@/lib/nonce';
import { getSiteConfig } from '@/lib/site-config';
import { getStoreInfo } from '@/lib/store-info';

const KINDS: readonly SheetKind[] = ['invoice', 'packing-slip'];

export async function generateMetadata({ params }: { params: Promise<{ kind: string }> }): Promise<Metadata> {
  const { kind } = await params;
  return { title: kind === 'packing-slip' ? p.packingTitle : p.invoiceTitle, robots: { index: false, follow: false } };
}

/**
 * The printable invoice and packing slip of one order (A4 or A5, Persian, RTL). Same permission as the order screen: the API
 * answers 403 for an account without Orders.View (Orders.Print only gates the button/link to this page, since the data
 * read is the same order endpoint). No prices on the packing slip. The paper size is an @page rule, so it is injected
 * as a nonce-tagged style (the CSP allows no other inline style element).
 */
export default async function PrintPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string; kind: string }>;
  searchParams: Promise<{ size?: string }>;
}) {
  const { id: rawId, kind: rawKind } = await params;
  const id = Number(rawId);
  const kind = KINDS.find((k) => k === rawKind);
  if (!kind || !Number.isSafeInteger(id) || id <= 0) notFound();
  const size = (await searchParams).size === 'a5' ? 'a5' : 'a4';

  const [data, store, { seo, theme }, nonce] = await Promise.all([adminGet<AdminOrder>(`/admin/orders/${id}`), getStoreInfo(), getSiteConfig(), requestNonce()]);
  if (!data) notFound();
  const slip = kind === 'packing-slip';
  const base = `/admin/print/${id}/${kind}`;

  return (
    <main className={styles.desk}>
      <style nonce={nonce} dangerouslySetInnerHTML={{ __html: `@page { size: ${size === 'a5' ? 'A5' : 'A4'}; margin: ${size === 'a5' ? '8mm' : '12mm'}; }` }} />
      <div className={styles.controls}>
        <PrintButton label={p.print} />
        <Link href={`${base}?size=a4`} aria-current={size === 'a4' ? 'true' : undefined}>
          {p.sizeA4}
        </Link>
        <Link href={`${base}?size=a5`} aria-current={size === 'a5' ? 'true' : undefined}>
          {p.sizeA5}
        </Link>
        <Link href={`/admin/orders/${id}`}>{p.back}</Link>
        <Link href={`/admin/print/${id}/${slip ? 'invoice' : 'packing-slip'}?size=${size}`}>{slip ? p.openInvoice : p.openSlip}</Link>
        <p className={styles.hint}>{p.hint}</p>
      </div>

      <InvoiceSheet
        order={data.order}
        seller={{ name: seo.siteName, phone: store?.storePhone, address: store?.storeAddress, details: store?.invoiceDetails, logo: theme.logo }}
        kind={kind}
        size={size}
      />
    </main>
  );
}
