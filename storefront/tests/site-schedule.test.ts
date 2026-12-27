import { describe, expect, it } from 'vitest';
import { isWithinSiteSchedule, readSiteSchedule } from '../src/lib/site-schedule';

describe('site campaign schedule', () => {
  it('starts inclusively, ends exclusively and leaves older content available', () => {
    const startsAt = '2027-01-05T09:00:00+03:30';
    const endsAt = '2027-01-05T11:00:00+03:30';
    const schedule = readSiteSchedule({ startsAt, endsAt });
    expect(isWithinSiteSchedule({}, Date.parse(startsAt) - 1)).toBe(true);
    expect(isWithinSiteSchedule(schedule, Date.parse(startsAt) - 1)).toBe(false);
    expect(isWithinSiteSchedule(schedule, Date.parse(startsAt))).toBe(true);
    expect(isWithinSiteSchedule(schedule, Date.parse(endsAt) - 1)).toBe(true);
    expect(isWithinSiteSchedule(schedule, Date.parse(endsAt))).toBe(false);
  });
});
