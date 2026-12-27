export interface SiteSchedule {
  startsAt?: string | null;
  endsAt?: string | null;
}

export function readSiteSchedule(value: Record<string, unknown>): SiteSchedule {
  const startsAt = value.startsAt;
  const endsAt = value.endsAt;
  return {
    ...(typeof startsAt === 'string' && Number.isFinite(Date.parse(startsAt)) ? { startsAt } : {}),
    ...(typeof endsAt === 'string' && Number.isFinite(Date.parse(endsAt)) ? { endsAt } : {}),
  };
}

export function isWithinSiteSchedule({ startsAt, endsAt }: SiteSchedule, now: number): boolean {
  return (!startsAt || now >= Date.parse(startsAt)) && (!endsAt || now < Date.parse(endsAt));
}
