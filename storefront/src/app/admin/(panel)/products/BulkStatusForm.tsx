'use client';

import { createContext, useActionState, useContext, type ReactNode } from 'react';
import { Form, SelectField, SubmitButton } from '@/components/form';
import { INITIAL_FORM_STATE } from '@/lib/admin/form-state';
import { adminMessages } from '@/lib/admin/messages';
import { PRODUCT_STATUSES } from '@/lib/admin/product-status';
import { FormBanner } from '../../_components/FormBits';
import { bulkStatusAction } from './actions';
import styles from '../../admin.module.css';

const t = adminMessages.products;

/** Rows of a refused submit: React empties the form after every action, so they come back as the default. */
const TickedContext = createContext<readonly string[]>([]);

/** Wraps the product table: the checked rows get one status. Stays mounted over an empty list, so the result is still shown. */
export function BulkStatusForm({ empty, children }: { empty: boolean; children: ReactNode }) {
  const [state, action] = useActionState(bulkStatusAction, INITIAL_FORM_STATE);
  const { productId = '', status = '' } = state.submitted;
  return (
    <Form action={action} errors={state.errors} banner={<FormBanner state={state} />}>
      {!empty && (
        <div className={styles.bulkBar}>
          <SelectField key={status} name="status" label={t.bulkStatus} defaultValue={status}>
            <option value="">{adminMessages.none}</option>
            {PRODUCT_STATUSES.map((s) => (
              <option key={s} value={s}>
                {t.statuses[s]}
              </option>
            ))}
          </SelectField>
          <SubmitButton variant="secondary">{t.apply}</SubmitButton>
        </div>
      )}
      <TickedContext value={productId.split(',')}>{children}</TickedContext>
    </Form>
  );
}

export function ProductCheck({ id, name }: { id: number; name: string }) {
  const ticked = useContext(TickedContext).includes(String(id));
  return (
    <label className={styles.rowCheck}>
      <input type="checkbox" className="ui-check" name="productId" value={id} defaultChecked={ticked} aria-label={t.selectOne(name)} />
    </label>
  );
}

/** Header checkbox: checks every row of this page (a convenience; without JavaScript the rows are checked one by one). */
export function SelectAllProducts() {
  return (
    <label className={styles.rowCheck}>
      <input
        type="checkbox"
        className="ui-check"
        aria-label={t.selectAll}
        onChange={(e) =>
          e.target.form?.querySelectorAll<HTMLInputElement>('input[name="productId"]').forEach((box) => {
            box.checked = e.target.checked;
          })
        }
      />
    </label>
  );
}
