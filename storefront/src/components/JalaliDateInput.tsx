'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { formatDigits, formatJalaliDate, toAsciiDigits } from '@/lib/format';
import { messages } from '@/lib/messages';
import styles from './JalaliDateInput.module.css';

const DAY_MS = 86_400_000;
const narrowWeekday = new Intl.DateTimeFormat('fa-IR', { weekday: 'narrow', timeZone: 'UTC' });
/** Saturday first, as an Iranian week runs; 2026-12-05 is a Saturday. */
const WEEKDAYS = Array.from({ length: 7 }, (_, i) => narrowWeekday.format(Date.UTC(2026, 11, 5) + i * DAY_MS));
const jalaliParts = new Intl.DateTimeFormat('fa-IR-u-ca-persian-nu-latn', { year: 'numeric', month: 'numeric', day: 'numeric', timeZone: 'UTC' });
const monthName = new Intl.DateTimeFormat('fa-IR-u-ca-persian', { month: 'long', timeZone: 'UTC' });

type Jalali = [year: number, month: number, day: number];

function jalaliOf(ms: number): Jalali {
  const p = Object.fromEntries(jalaliParts.formatToParts(ms).map((x) => [x.type, +x.value]));
  return [p.year, p.month, p.day];
}

/** Jalali y/m/d -> Gregorian yyyy-mm-dd, or null when that day does not exist. Walks one year of days through ICU, no library. */
function jalaliToIso(y: number, m: number, d: number): string | null {
  const start = Date.UTC(y + 621, 2, 19);
  for (let i = 0; i <= 367; i++) {
    const [jy, jm, jd] = jalaliOf(start + i * DAY_MS);
    if (jy === y && jm === m && jd === d) return new Date(start + i * DAY_MS).toISOString().slice(0, 10);
  }
  return null;
}

/** Typed Jalali date (۱۴۰۵/۰۷/۱۲, any digits) -> Gregorian yyyy-mm-dd, or null when empty/invalid. */
function parseJalali(text: string): string | null {
  const m = /^(\d{4})[/-](\d{1,2})[/-](\d{1,2})$/.exec(toAsciiDigits(text.trim()));
  return m ? jalaliToIso(+m[1], +m[2], +m[3]) : null;
}

const noon = (iso: string) => Date.parse(`${iso}T12:00:00Z`);

/**
 * A Jalali date field: the box is typed or picked in Jalali and the calendar opens as soon as it is focused or clicked; the
 * hidden input named `name` carries the Gregorian yyyy-mm-dd the server expects.
 */
export function JalaliDateInput({ name, id, defaultValue, required, className }: { name: string; id?: string; defaultValue?: string; required?: boolean; className?: string }) {
  const [text, setText] = useState(defaultValue ? formatJalaliDate(noon(defaultValue)) : '');
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const iso = parseJalali(text);
  const invalid = text.trim() !== '' && iso === null;
  const selected = iso ? jalaliOf(noon(iso)) : null;

  const today = useMemo(() => jalaliOf(Date.now()), []);
  const [view, setView] = useState<[number, number]>(() => {
    const [y, m] = defaultValue ? jalaliOf(noon(defaultValue)) : today;
    return [y, m];
  });

  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !root.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', close);
    document.addEventListener('focusin', close);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', close);
      document.removeEventListener('focusin', close);
    };
  }, [open]);

  const [vy, vm] = view;
  const first = useMemo(() => jalaliToIso(vy, vm, 1), [vy, vm]);
  const lastDay = vm <= 6 ? 31 : vm <= 11 ? 30 : jalaliToIso(vy, 12, 30) ? 30 : 29;
  const offset = first ? (new Date(noon(first)).getUTCDay() + 1) % 7 : 0; // week starts on Saturday
  const popupId = `${id ?? name}-calendar`;

  const shift = (by: number) => {
    const n = vy * 12 + (vm - 1) + by;
    setView([Math.floor(n / 12), (n % 12) + 1]);
  };
  const choose = (picked: string | null) => {
    if (!picked) return;
    setText(formatJalaliDate(noon(picked)));
    const [y, m] = jalaliOf(noon(picked));
    setView([y, m]);
    setOpen(false);
  };
  /** Typing a full date moves the calendar with it, so opening it never shows a different month. */
  const retype = (value: string) => {
    setText(value);
    const typed = parseJalali(value);
    if (typed) {
      const [y, m] = jalaliOf(noon(typed));
      setView([y, m]);
    }
  };
  const isDay = (p: Jalali | null, day: number) => p?.[0] === vy && p[1] === vm && p[2] === day;

  return (
    <div className={styles.root} ref={root}>
      <input
        id={id}
        type="text"
        inputMode="numeric"
        dir="ltr"
        placeholder={messages.dateExample}
        className={className}
        required={required}
        value={text}
        aria-invalid={invalid}
        role="combobox"
        aria-autocomplete="none"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? popupId : undefined}
        autoComplete="off"
        onFocus={() => setOpen(true)}
        onClick={() => setOpen(true)}
        onChange={(e) => retype(e.target.value)}
        ref={(el) => el?.setCustomValidity(invalid ? messages.dateInvalid(messages.dateExample) : '')}
      />
      <input type="hidden" name={name} value={iso ?? ''} />
      {open && first && (
        <div id={popupId} className={styles.popup} role="dialog" aria-label={messages.calendar}>
          <div className={styles.head}>
            {/* In RTL the "previous" arrow points to the right. */}
            <button type="button" className={styles.nav} aria-label={messages.calendarPrevMonth} onClick={() => shift(-1)}>›</button>
            <span className={styles.title} aria-live="polite">
              {monthName.format(noon(first))} {formatDigits(vy)}
            </span>
            <button type="button" className={styles.nav} aria-label={messages.calendarNextMonth} onClick={() => shift(1)}>‹</button>
          </div>
          <div className={styles.grid}>
            {WEEKDAYS.map((w) => (
              <span key={w} className={styles.weekday}>{w}</span>
            ))}
            {Array.from({ length: offset }, (_, i) => (
              <span key={`gap${i}`} />
            ))}
            {Array.from({ length: lastDay }, (_, i) => i + 1).map((day) => (
              <button
                key={day}
                type="button"
                className={`${styles.day} ${isDay(today, day) ? styles.today : ''} ${isDay(selected, day) ? styles.selected : ''}`}
                aria-pressed={isDay(selected, day)}
                onClick={() => choose(jalaliToIso(vy, vm, day))}
              >
                {formatDigits(day)}
              </button>
            ))}
          </div>
          <div className={styles.foot}>
            <button type="button" className={styles.link} onClick={() => choose(jalaliToIso(...today))}>
              {messages.calendarToday}
            </button>
            {!required && (
              <button type="button" className={styles.link} onClick={() => { setText(''); setOpen(false); }}>
                {messages.calendarClear}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
