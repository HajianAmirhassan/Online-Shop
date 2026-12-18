import Link from 'next/link';
import { adminGet } from '@/lib/admin/api';
import { adminMessages } from '@/lib/admin/messages';
import type { PagedList } from '@/lib/admin/types';
import { formatNumber } from '@/lib/format';
import { messages } from '@/lib/messages';
import type { SearchParams } from '@/lib/paging';
import styles from '../../../admin.module.css';
import { t as translate } from '@/lib/i18n/texts';

type LowStockVariant = {
  productId: number;
  productName: string;
  variantId: number;
  sku: string;
  stock: number;
  threshold: number;
};

const path = '/admin/products/low-stock';
const t = adminMessages.products;

export default async function LowStockPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const { page: rawPage } = await searchParams;
  const page = Math.max(Number.parseInt(Array.isArray(rawPage) ? rawPage[0] : rawPage ?? '', 10) || 1, 1);
  const list = await adminGet<PagedList<LowStockVariant>>(`${path}?page=${page}`);
  if (!list) throw new Error('Low-stock variants are unavailable.');
  const lastPage = Math.max(Math.ceil(list.total / list.pageSize), 1);

  return (
    <>
      <div className={styles.row}>
        <h1 className="ui-heading-2">{t.lowStock}</h1>
        <Link href="/admin/products">{t.title}</Link>
      </div>
      <p className={styles.hint}>{t.lowStockCount(formatNumber(list.total))}</p>
      {list.items.length === 0 ? (
        <p>{list.total === 0 ? t.lowStockEmpty : t.empty}</p>
      ) : (
        <div className={styles.tableWrap} tabIndex={0} role="region" aria-label={adminMessages.scrollableTable}>
          <table className={styles.table}>
            <thead>
              <tr><th scope="col">{t.name}</th><th scope="col">{t.sku}</th><th scope="col">{t.stock}</th><th scope="col">{translate('admin.products.low-stock-threshold')}</th></tr>
            </thead>
            <tbody>
              {list.items.map((row) => (
                <tr key={row.variantId}>
                  <td><Link href={`/admin/products/${row.productId}#variant-${row.variantId}`}>{row.productName}</Link></td>
                  <td><bdi dir="ltr">{row.sku}</bdi></td>
                  <td className={styles.num}>{formatNumber(row.stock)}</td>
                  <td className={styles.num}>{formatNumber(row.threshold)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {lastPage > 1 && (
        <nav className={styles.pager} aria-label={messages.pagination}>
          {page > 1 && <Link href={page === 2 ? path : `${path}?page=${page - 1}`}>{messages.previousPage}</Link>}
          <span>{formatNumber(page)} / {formatNumber(lastPage)}</span>
          {page < lastPage && <Link href={`${path}?page=${page + 1}`}>{messages.nextPage}</Link>}
        </nav>
      )}
    </>
  );
}
