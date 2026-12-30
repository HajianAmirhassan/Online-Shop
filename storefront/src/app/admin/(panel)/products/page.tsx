import Link from 'next/link';
import { ButtonLink } from '@/components/Button';
import { Form, SelectField, SubmitButton, TextField } from '@/components/form';
import { adminGet } from '@/lib/admin/api';
import { adminMessages } from '@/lib/admin/messages';
import { transferMessages } from '@/lib/admin/transfer-messages';
import { apiProductStatus, parseProductStatus, PRODUCT_STATUSES } from '@/lib/admin/product-status';
import type { AdminProductListItem, PagedList } from '@/lib/admin/types';
import { formatJalaliDate, formatNumber } from '@/lib/format';
import { messages } from '@/lib/messages';
import type { SearchParams } from '@/lib/paging';
import { BulkStatusForm, ProductCheck, SelectAllProducts } from './BulkStatusForm';
import styles from '../../admin.module.css';

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) ?? '';

export default async function ProductsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const sp = await searchParams;
  const q = first(sp.q).trim();
  const status = parseProductStatus(first(sp.status));
  const page = Math.max(Number.parseInt(first(sp.page), 10) || 1, 1);
  const query = new URLSearchParams({ page: String(page) });
  if (q) query.set('q', q);
  if (status) query.set('status', apiProductStatus(status));
  const list = await adminGet<PagedList<AdminProductListItem>>(`/admin/products?${query}`);
  if (!list) throw new Error('Products are unavailable.');
  const lastPage = Math.max(Math.ceil(list.total / list.pageSize), 1);
  const link = (target: number) => {
    const next = new URLSearchParams();
    if (q) next.set('q', q);
    if (status) next.set('status', status);
    if (target > 1) next.set('page', String(target));
    return `/admin/products?${next}`;
  };

  return (
    <>
      <div className={styles.row}>
        <h1 className="ui-heading-2">{adminMessages.products.title}</h1>
        <ButtonLink href="/admin/products/new">
          {adminMessages.products.new}
        </ButtonLink>
      </div>
      <p>
        <Link href="/admin/products/transfer">{transferMessages.link}</Link>
        {' · '}
        <Link href="/admin/products/low-stock">{adminMessages.products.lowStock}</Link>
        {' · '}
        <Link href="/admin/products/attributes">{adminMessages.products.attributes}</Link>
      </p>

      <Form method="get" inline className={styles.orderFilters}>
        <TextField name="q" label={adminMessages.products.search} type="search" defaultValue={q} autoComplete="off" />
        <SelectField name="status" label={adminMessages.products.status} defaultValue={status}>
          <option value="">{adminMessages.orders.allStatuses}</option>
          {PRODUCT_STATUSES.map((s) => (
            <option key={s} value={s}>
              {adminMessages.products.statuses[s]}
            </option>
          ))}
        </SelectField>
        <SubmitButton variant="secondary">{adminMessages.orders.filter}</SubmitButton>
      </Form>

      <BulkStatusForm empty={list.items.length === 0}>
        {list.items.length === 0 ? (
          <p>{adminMessages.products.empty}</p>
        ) : (
          <div className={styles.tableWrap} tabIndex={0} role="region" aria-label={adminMessages.scrollableTable}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>
                    <SelectAllProducts />
                  </th>
                  <th>{adminMessages.products.name}</th>
                  <th>{adminMessages.products.category}</th>
                  <th>{adminMessages.products.brand}</th>
                  <th>{adminMessages.products.status}</th>
                  <th>{adminMessages.products.variants}</th>
                  <th>{adminMessages.products.price}</th>
                  <th>{adminMessages.products.stock}</th>
                  <th>{adminMessages.products.views}</th>
                  <th>{adminMessages.orders.date}</th>
                </tr>
              </thead>
              <tbody>
                {list.items.map((p) => (
                  <tr key={p.id}>
                    <td>
                      <ProductCheck id={p.id} name={p.name} />
                    </td>
                    <td className={styles.productName}>
                      <Link href={`/admin/products/${p.id}`}>{p.name}</Link>
                    </td>
                    <td>{p.category}</td>
                    <td>{p.brand ?? adminMessages.none}</td>
                    <td>
                      <span className={`${styles.badge} ${p.status === 'published' ? styles.ok : p.status === 'draft' ? styles.flag : ''}`}>{adminMessages.products.statuses[p.status]}</span>
                    </td>
                    <td className={styles.num}>{formatNumber(p.variantCount)}</td>
                    <td className={styles.num}>{p.minPrice === null ? adminMessages.none : formatNumber(p.minPrice)}</td>
                    <td className={styles.num}>{formatNumber(p.totalStock)}</td>
                    <td className={styles.num}>{formatNumber(p.viewCount)}</td>
                    <td className={styles.num}>{formatJalaliDate(p.updatedAtUtc)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </BulkStatusForm>

      {(lastPage > 1 || page > 1) && (
        <nav className={styles.pager} aria-label={messages.pagination}>
          {page > 1 && <Link href={link(page - 1)}>{messages.previousPage}</Link>}
          <span>
            {formatNumber(page)} / {formatNumber(lastPage)}
          </span>
          {page < lastPage && <Link href={link(page + 1)}>{messages.nextPage}</Link>}
        </nav>
      )}
    </>
  );
}
