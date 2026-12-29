'use client';

import { useEffect, useState } from 'react';
import { formatNumber } from '@/lib/format';
import { countdownParts } from '@/lib/countdown';
import { messages } from '@/lib/messages';
import styles from './Countdown.module.css';

/** Time left until a campaign ends. The numbers appear after hydration, so server and browser clocks never disagree. */
export function Countdown({ endsAt }: { endsAt: string }) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const parts = now === null ? null : countdownParts(Date.parse(endsAt) - now);
  const labels = [messages.campaignDays, messages.campaignHours, messages.campaignMinutes, messages.campaignSeconds];
  return (
    <div className={styles.countdown} role="timer" aria-label={messages.campaignEndsIn}>
      <span className={styles.label} aria-hidden="true">{messages.campaignEndsIn}</span>
      {labels.map((label, i) => (
        <span key={label} className={styles.part}>
          <b>{parts ? formatNumber(parts[i]) : '–'}</b> <small>{label}</small>
        </span>
      ))}
    </div>
  );
}
