import type { SessionRecord } from '../models/types';

export interface DayStat {
  /** Local date, YYYY-MM-DD. */
  date: string;
  sessions: number;
  minutes: number;
}

const pad = (n: number) => String(n).padStart(2, '0');

function localDateKey(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Local calendar day of an epoch-ms instant or ISO string. */
export function dayKey(time: number | string): string {
  return localDateKey(new Date(time));
}

export function sessionsToday(history: SessionRecord[], now: number): number {
  const today = dayKey(now);
  return history.filter((s) => dayKey(s.completedAt) === today).length;
}

/** Oldest first; the last entry is today. Days without sessions are 0. */
export function lastDays(history: SessionRecord[], now: number, days = 7): DayStat[] {
  const today = new Date(now);
  const buckets: DayStat[] = [];
  for (let i = days - 1; i >= 0; i--) {
    // Calendar arithmetic (not 24h steps) so DST changes keep one bucket per day.
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i);
    buckets.push({ date: localDateKey(d), sessions: 0, minutes: 0 });
  }
  const byDate = new Map(buckets.map((b) => [b.date, b]));
  for (const s of history) {
    const bucket = byDate.get(dayKey(s.completedAt));
    if (bucket) {
      bucket.sessions += 1;
      bucket.minutes += s.minutes;
    }
  }
  return buckets;
}

export function totalFocusMinutes(stats: DayStat[]): number {
  return stats.reduce((sum, d) => sum + d.minutes, 0);
}
