import type { SessionRecord } from '../models/types';
import { dayKey, lastDays, sessionsToday, totalFocusMinutes } from './stats';

function session(date: Date, minutes = 25): SessionRecord {
  return { id: String(date.getTime()), completedAt: date.toISOString(), minutes, label: '' };
}

const now = new Date(2024, 2, 15, 10, 0, 0).getTime();

describe('sessionsToday', () => {
  it('counts only sessions on the current local day', () => {
    const history = [
      session(new Date(2024, 2, 15, 0, 0, 0)),
      session(new Date(2024, 2, 15, 23, 59, 59)),
      session(new Date(2024, 2, 14, 23, 59, 59)),
      session(new Date(2024, 2, 16, 0, 0, 0)),
    ];
    expect(sessionsToday(history, now)).toBe(2);
  });

  it('is 0 for an empty history', () => {
    expect(sessionsToday([], now)).toBe(0);
  });
});

describe('lastDays', () => {
  it('returns 7 buckets, oldest first, ending today, with zeros', () => {
    const stats = lastDays([], now);
    expect(stats).toHaveLength(7);
    expect(stats[0].date).toBe('2024-03-09');
    expect(stats[6].date).toBe('2024-03-15');
    expect(stats.every((d) => d.sessions === 0 && d.minutes === 0)).toBe(true);
  });

  it('buckets sessions and minutes by local day and ignores older ones', () => {
    const history = [
      session(new Date(2024, 2, 15, 9), 25),
      session(new Date(2024, 2, 15, 9, 30), 50),
      session(new Date(2024, 2, 9, 0, 0, 0), 25),
      session(new Date(2024, 2, 8, 23, 59, 59), 25),
    ];
    const stats = lastDays(history, now);
    expect(stats[6]).toMatchObject({ sessions: 2, minutes: 75 });
    expect(stats[0]).toMatchObject({ sessions: 1, minutes: 25 });
    expect(totalFocusMinutes(stats)).toBe(100);
  });

  it('crosses month boundaries', () => {
    const stats = lastDays([], new Date(2024, 2, 2, 12).getTime());
    expect(stats.map((d) => d.date)).toEqual([
      '2024-02-25',
      '2024-02-26',
      '2024-02-27',
      '2024-02-28',
      '2024-02-29',
      '2024-03-01',
      '2024-03-02',
    ]);
  });
});

describe('dayKey', () => {
  it('formats the local date', () => {
    expect(dayKey(new Date(2024, 0, 5, 3).getTime())).toBe('2024-01-05');
  });
});
