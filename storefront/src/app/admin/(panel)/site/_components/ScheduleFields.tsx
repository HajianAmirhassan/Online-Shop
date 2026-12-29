'use client';

import { TextField } from '@/components/form';
import type { SiteSchedule } from '@/lib/site-schedule';
import { siteEditorMessages } from '@/lib/admin/site-messages';

function localDateTime(value?: string | null) {
  const timestamp = value ? Date.parse(value) : NaN;
  return Number.isFinite(timestamp) ? new Date(timestamp + 210 * 60_000).toISOString().slice(0, 16) : '';
}

export function ScheduleFields({ name, value, onChange, endHint }: {
  name: string; value: SiteSchedule; onChange: (change: SiteSchedule) => void; endHint?: string;
}) {
  return (
    <>
      <TextField name={`${name}.startsAt`} label={siteEditorMessages.scheduleStart} type="datetime-local" ltr
        value={localDateTime(value.startsAt)} onChange={(event) => onChange({ startsAt: event.target.value ? `${event.target.value}:00+03:30` : null })} />
      <TextField name={`${name}.endsAt`} label={siteEditorMessages.scheduleEnd} hint={endHint} type="datetime-local" ltr
        value={localDateTime(value.endsAt)} onChange={(event) => onChange({ endsAt: event.target.value ? `${event.target.value}:00+03:30` : null })} />
    </>
  );
}
