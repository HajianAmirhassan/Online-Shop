import { adminGet, requireAdmin } from '@/lib/admin/api';
import { adminMessages } from '@/lib/admin/messages';
import { t } from '@/lib/i18n/texts';
import type { AdminAttribute } from '@/lib/admin/types';
import { AttributeForm, OptionForm } from './AttributeForms';
import styles from '../../../admin.module.css';

export default async function AttributesPage() {
  const [attributes, session] = await Promise.all([adminGet<AdminAttribute[]>('/admin/attributes'), requireAdmin()]);
  if (!attributes) throw new Error('Attributes are unavailable.');
  const canEdit = session.perms?.includes('Catalog.Update');
  return <>
    <h1 className="ui-heading-2">{adminMessages.products.attributes}</h1>
    {session.perms?.includes('Catalog.Create') && <section className={styles.panel}><h2 className="ui-heading-4">{t('admin.attributes.new')}</h2><AttributeForm /></section>}
    {attributes.map(attribute => <details key={attribute.id} className={styles.panel}>
      <summary>{attribute.name} <bdi dir="ltr">{attribute.code}</bdi></summary>
      {canEdit && <AttributeForm attribute={attribute} />}
      {attribute.type === 'option' && <>
        <ul>{attribute.options.map(option => <li key={option.id}>{option.value} <bdi dir="ltr">{option.slug}</bdi></li>)}</ul>
        {canEdit && <OptionForm id={attribute.id} />}
      </>}
    </details>)}
  </>;
}
