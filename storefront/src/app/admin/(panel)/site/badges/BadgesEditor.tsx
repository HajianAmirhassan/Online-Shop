'use client';

import { FormGrid, FormSection, TextField } from '@/components/form';
import { useState } from 'react';
import { Button } from '@/components/Button';
import { LinkField } from '../_components/LinkField';
import { adminMessages } from '@/lib/admin/messages';
import { siteMessages } from '@/lib/admin/site-messages';
import type { AdminSiteDocument, BadgesPayload, ProductAssuranceRule } from '@/lib/admin/site-types';
import { SiteEditor } from '../_components/SiteEditor';
import { badgesAction } from './actions';

const t = siteMessages.badges;

function BadgesFields({ doc }: { doc: AdminSiteDocument<BadgesPayload> }) {
  const payload = (doc.draft?.payload ?? doc.published?.payload) as BadgesPayload;
  const [rules, setRules] = useState<(ProductAssuranceRule & { key: number })[]>(() =>
    (payload.productRules ?? []).map((rule, key) => ({ ...rule, key })));
  const [nextKey, setNextKey] = useState(rules.length);
  const update = (key: number, patch: Partial<ProductAssuranceRule>) =>
    setRules((current) => current.map((rule) => rule.key === key ? { ...rule, ...patch } : rule));
  return (
    <>
      <FormSection card title={t.title} hint={t.explanation}>
        <p className="ui-hint">{t.footerNote}</p>
      </FormSection>
      <FormSection card title={t.enamad} hint={t.pairNote}>
        <FormGrid>
          <TextField name="enamad.id" label={t.enamadId} hint={t.enamadIdHint} defaultValue={payload.enamad?.id ?? ''} ltr autoComplete="off" maxLength={20} />
          <TextField name="enamad.code" label={t.enamadCode} hint={t.enamadCodeHint} defaultValue={payload.enamad?.code ?? ''} ltr autoComplete="off" maxLength={64} />
        </FormGrid>
      </FormSection>
      <FormSection card title={t.samandehi} hint={t.pairNote}>
        <FormGrid columns={3}>
          <TextField name="samandehi.id" label={t.samandehiId} hint={t.samandehiIdHint} defaultValue={payload.samandehi?.id ?? ''} ltr autoComplete="off" maxLength={20} />
          <TextField name="samandehi.verifyCode" label={t.samandehiVerify} hint={t.samandehiVerifyHint} defaultValue={payload.samandehi?.verifyCode ?? ''} ltr autoComplete="off" maxLength={64} />
          <TextField name="samandehi.logoCode" label={t.samandehiLogo} hint={t.samandehiLogoHint} defaultValue={payload.samandehi?.logoCode ?? ''} ltr autoComplete="off" maxLength={64} />
        </FormGrid>
      </FormSection>
      <FormSection card title={t.productAssurances} hint={t.productAssurancesHint}>
        <FormGrid>
          <TextField name="productWarranty" label={t.productWarranty} defaultValue={payload.productWarranty ?? ''} maxLength={160} />
          <TextField name="productInstallation" label={t.productInstallation} defaultValue={payload.productInstallation ?? ''} maxLength={160} />
          <TextField name="productSupport" label={t.productSupport} defaultValue={payload.productSupport ?? ''} maxLength={160} full />
          <TextField name="shippingEstimate" label={t.shippingEstimate} defaultValue={payload.shippingEstimate ?? ''} maxLength={300} full />
          <TextField name="pickupInstructions" label={t.pickupInstructions} defaultValue={payload.pickupInstructions ?? ''} maxLength={300} full />
        </FormGrid>
      </FormSection>
      <FormSection card title={t.productRules} hint={t.productRulesHint}>
        <input type="hidden" name="productRules" value={JSON.stringify(rules.map(({ key, ...rule }) => rule))} />
        {rules.map((rule, index) => (
          <FormSection key={rule.key} card>
            <FormGrid>
              <LinkField name={`productRules[${index}].entity`} label={t.productRuleTarget} kinds={['category', 'product']}
                value={{ link: null, entity: rule.entity }} known={doc.links} required onChange={(value) => update(rule.key, { entity: value.entity })} />
              <TextField name={`productRules[${index}].productWarranty`} label={t.productWarranty} value={rule.productWarranty ?? ''} maxLength={160} onChange={(event) => update(rule.key, { productWarranty: event.target.value })} />
              <TextField name={`productRules[${index}].productInstallation`} label={t.productInstallation} value={rule.productInstallation ?? ''} maxLength={160} onChange={(event) => update(rule.key, { productInstallation: event.target.value })} />
              <TextField name={`productRules[${index}].productSupport`} label={t.productSupport} value={rule.productSupport ?? ''} maxLength={160} onChange={(event) => update(rule.key, { productSupport: event.target.value })} />
            </FormGrid>
            <Button type="button" variant="secondary" onClick={() => setRules((current) => current.filter((entry) => entry.key !== rule.key))}>{adminMessages.delete}</Button>
          </FormSection>
        ))}
        <Button type="button" variant="secondary" disabled={rules.length >= 100} onClick={() => {
          setRules((current) => [...current, { key: nextKey, entity: null }]);
          setNextKey((key) => key + 1);
        }}>{t.addProductRule}</Button>
      </FormSection>
    </>
  );
}

export function BadgesEditor({ doc }: { doc: AdminSiteDocument<BadgesPayload> }) {
  return (
    <SiteEditor kind="badges" action={badgesAction} published={doc.published} draft={doc.draft}>
      <BadgesFields doc={doc} />
    </SiteEditor>
  );
}
