import { FakeClock, systemClock } from './clock';
import { DEFAULT_SETTINGS, phaseDurationMs } from '../models/settings';

describe('FakeClock', () => {
  it('only moves when advanced or set', () => {
    const clock = new FakeClock(1000);
    expect(clock.now()).toBe(1000);
    clock.advance(500);
    expect(clock.now()).toBe(1500);
    clock.set(42);
    expect(clock.now()).toBe(42);
  });
});

describe('systemClock', () => {
  it('returns a plausible epoch time', () => {
    expect(systemClock.now()).toBeGreaterThan(1_600_000_000_000);
  });
});

describe('settings defaults', () => {
  it('match the specification', () => {
    expect(DEFAULT_SETTINGS).toEqual({
      focusMinutes: 25,
      shortBreakMinutes: 5,
      longBreakMinutes: 15,
      sessionsBeforeLongBreak: 4,
      dailyGoal: 6,
      autoStartNext: false,
      notificationsEnabled: false,
      soundEnabled: true,
    });
  });

  it('computes phase durations in ms', () => {
    expect(phaseDurationMs('focus', DEFAULT_SETTINGS)).toBe(25 * 60_000);
    expect(phaseDurationMs('shortBreak', DEFAULT_SETTINGS)).toBe(5 * 60_000);
    expect(phaseDurationMs('longBreak', DEFAULT_SETTINGS)).toBe(15 * 60_000);
  });
});
