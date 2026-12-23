import { DEFAULT_SETTINGS } from '../models/settings';
import type { SessionRecord, TimerState } from '../models/types';
import { initialTimerState } from '../engine/timerMachine';
import { validateSettings } from '../models/validation';
import {
  STORAGE_KEYS,
  loadHistory,
  loadSettings,
  loadTimer,
  saveHistory,
  saveSettings,
  saveTimer,
} from './timerStorage';

const record: SessionRecord = { id: 'a', completedAt: '2024-03-15T10:00:00.000Z', minutes: 25, label: 'x' };

describe('settings storage', () => {
  it('returns defaults when nothing is stored', () => {
    expect(loadSettings()).toEqual(DEFAULT_SETTINGS);
  });

  it('round-trips settings', () => {
    const settings = { ...DEFAULT_SETTINGS, focusMinutes: 50, autoStartNext: true };
    saveSettings(settings);
    expect(loadSettings()).toEqual(settings);
  });

  it.each([
    ['corrupt JSON', '{not json'],
    ['wrong type', '"hello"'],
    ['out of range', JSON.stringify({ ...DEFAULT_SETTINGS, focusMinutes: 500 })],
    ['non integer', JSON.stringify({ ...DEFAULT_SETTINGS, dailyGoal: 2.5 })],
    ['missing field', JSON.stringify({ focusMinutes: 25 })],
  ])('falls back to defaults on %s', (_name, raw) => {
    localStorage.setItem(STORAGE_KEYS.settings, raw);
    expect(loadSettings()).toEqual(DEFAULT_SETTINGS);
  });
});

describe('history storage', () => {
  it('round-trips and drops invalid records', () => {
    saveHistory([record]);
    expect(loadHistory()).toEqual([record]);
    localStorage.setItem(STORAGE_KEYS.history, JSON.stringify([record, { id: 1 }, null, { ...record, completedAt: 'nope' }]));
    expect(loadHistory()).toEqual([record]);
  });

  it('returns an empty list for corrupt data', () => {
    localStorage.setItem(STORAGE_KEYS.history, '{{');
    expect(loadHistory()).toEqual([]);
    localStorage.setItem(STORAGE_KEYS.history, '{"a":1}');
    expect(loadHistory()).toEqual([]);
  });
});

describe('timer storage', () => {
  it('round-trips a running timer', () => {
    const timer: TimerState = { ...initialTimerState(DEFAULT_SETTINGS), status: 'running', endsAt: 12345, label: 'work' };
    saveTimer(timer);
    expect(loadTimer(DEFAULT_SETTINGS)).toEqual(timer);
  });

  it.each([
    ['corrupt JSON', 'oops'],
    ['bad phase', JSON.stringify({ ...initialTimerState(DEFAULT_SETTINGS), phase: 'nap' })],
    ['running without endsAt', JSON.stringify({ ...initialTimerState(DEFAULT_SETTINGS), status: 'running' })],
    ['too long label', JSON.stringify({ ...initialTimerState(DEFAULT_SETTINGS), label: 'x'.repeat(61) })],
  ])('falls back to an idle focus timer on %s', (_name, raw) => {
    localStorage.setItem(STORAGE_KEYS.timer, raw);
    expect(loadTimer(DEFAULT_SETTINGS)).toEqual(initialTimerState(DEFAULT_SETTINGS));
  });
});

describe('unavailable localStorage', () => {
  afterEach(() => vi.restoreAllMocks());

  it('does not throw when reading or writing fails', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('denied');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('full');
    });
    expect(loadSettings()).toEqual(DEFAULT_SETTINGS);
    expect(loadHistory()).toEqual([]);
    expect(loadTimer(DEFAULT_SETTINGS)).toEqual(initialTimerState(DEFAULT_SETTINGS));
    expect(() => saveSettings(DEFAULT_SETTINGS)).not.toThrow();
    expect(() => saveHistory([])).not.toThrow();
    expect(() => saveTimer(initialTimerState(DEFAULT_SETTINGS))).not.toThrow();
  });
});

describe('validateSettings', () => {
  it('accepts the defaults and the range limits', () => {
    expect(validateSettings(DEFAULT_SETTINGS)).toEqual({});
    expect(
      validateSettings({
        ...DEFAULT_SETTINGS,
        focusMinutes: 90,
        shortBreakMinutes: 1,
        longBreakMinutes: 60,
        sessionsBeforeLongBreak: 2,
        dailyGoal: 20,
      }),
    ).toEqual({});
  });

  it('rejects out-of-range, fractional and NaN values with a message', () => {
    const errors = validateSettings({
      ...DEFAULT_SETTINGS,
      focusMinutes: 0,
      shortBreakMinutes: 31,
      longBreakMinutes: 1.5,
      sessionsBeforeLongBreak: 9,
      dailyGoal: NaN,
    });
    expect(Object.keys(errors).sort()).toEqual(
      ['dailyGoal', 'focusMinutes', 'longBreakMinutes', 'sessionsBeforeLongBreak', 'shortBreakMinutes'],
    );
    expect(errors.focusMinutes).toMatch(/1 to 90/);
  });
});
