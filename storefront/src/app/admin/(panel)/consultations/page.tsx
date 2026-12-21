import { Form, SelectField, SubmitButton } from '@/components/form';
import { Pagination } from '@/components/Pagination';
import { adminGet, requireAdmin } from '@/lib/admin/api';
import { adminMessages } from '@/lib/admin/messages';
import type { AdminConsultation, PagedList } from '@/lib/admin/types';
import { formatJalaliDate } from '@/lib/format';
import { t } from '@/lib/i18n/texts';
import type { SearchParams } from '@/lib/paging';
import { StatusForm } from './StatusForm';
import styles from './consultations.module.css';

const statuses = ['new', 'contacted', 'closed'] as const;
const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) ?? '';

export default async function ConsultationsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const session = await requireAdmin();
  const canUpdate = session.perms?.includes('Orders.Update') ?? false;
  const sp = await searchParams;
  const status = statuses.find(value => value === first(sp.status)) ?? '';
  const page = Math.max(Number.parseInt(first(sp.page), 10) || 1, 1);
  const query = new URLSearchParams({ page: String(page), status });
  const data = await adminGet<PagedList<AdminConsultation>>(`/admin/consultations?${query}`);
  if (!data) throw new Error('Consultations are unavailable.');

  return (
    <>
      <h1 className="ui-heading-2">{t('admin.consultations.title')}</h1>
      <Form method="get" inline className={styles.filters}>
        <SelectField name="status" label={adminMessages.orders.status} defaultValue={status}>
          <option value="">{adminMessages.orders.allStatuses}</option>
          {statuses.map(value => <option value={value} key={value}>{t(`admin.consultations.${value}`)}</option>)}
        </SelectField>
        <SubmitButton variant="secondary">{adminMessages.orders.filter}</SubmitButton>
      </Form>
      {data.items.length ? <ul className={styles.requests}>
        {data.items.map(request => <li key={request.id} className={styles.request}>
          <dl className={styles.fields}>
            <div><dt>{adminMessages.orders.customer}</dt><dd>{request.fullName}</dd></div>
            <div><dt>{adminMessages.orders.mobile}</dt><dd><a href={`tel:${request.mobile}`}><bdi dir="ltr">{request.mobile}</bdi></a></dd></div>
            <div className={styles.details}><dt>{t('admin.consultations.details')}</dt><dd>{request.details}</dd></div>
            <div><dt>{t('admin.consultations.created')}</dt><dd>{formatJalaliDate(request.createdAtUtc)}</dd></div>
            <div className={styles.status}><dt>{adminMessages.orders.status}</dt><dd>{canUpdate ? <StatusForm request={request} /> : t(`admin.consultations.${request.status}`)}</dd></div>
          </dl>
        </li>)}
      </ul> : <p>{t('admin.consultations.empty')}</p>}
      <Pagination page={data.page} pageCount={Math.ceil(data.total / data.pageSize)} basePath="/admin/consultations" query={status ? { status } : {}} />
    </>
  );
}
