import { act, renderHook } from '@testing-library/react';
import { DEFAULT_SETTINGS } from '../models/settings';
import type { Notifier } from '../services/notifier';
import { FakeClock } from '../services/clock';
import { STORAGE_KEYS, loadHistory, saveTimer, saveSettings as storeSettings } from '../storage/timerStorage';
import { initialTimerState } from '../engine/timerMachine';
import { useTimer } from './useTimer';

const MIN = 60_000;

function makeNotifier() {
  const phaseEnded = vi.fn<Notifier['phaseEnded']>();
  const requestPermission = vi.fn<Notifier['requestPermission']>(async () => true);
  return { phaseEnded, requestPermission };
}

function setup(options: { clock?: FakeClock } = {}) {
  const clock = options.clock ?? new FakeClock();
  const notifier = makeNotifier();
  const view = renderHook(() => useTimer({ clock, notifier, tickMs: 100 }));
  /** Move the fake clock and the interval timers together. */
  const advance = (ms: number) =>
    act(() => {
      clock.advance(ms);
      vi.advanceTimersByTime(ms);
    });
  return { clock, notifier, view, advance, get hook() { return view.result.current; } };
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('useTimer', () => {
  it('starts idle with the default focus duration', () => {
    const t = setup();
    expect(t.hook.timer).toMatchObject({ phase: 'focus', status: 'idle' });
    expect(t.hook.remainingMs).toBe(25 * MIN);
  });

  it('derives remaining time from the clock, even when no tick fired in between', () => {
    const t = setup();
    act(() => t.hook.start());
    // Simulate a background tab: the clock jumps, no timers run.
    act(() => t.clock.advance(10 * MIN));
    act(() => t.view.rerender());
    expect(t.hook.remainingMs).toBe(15 * MIN);
  });

  it('pauses and resumes', () => {
    const t = setup();
    act(() => t.hook.start());
    t.advance(5 * MIN);
    act(() => t.hook.pause());
    expect(t.hook.timer.status).toBe('paused');
    expect(t.hook.remainingMs).toBe(20 * MIN);
    t.advance(10 * MIN);
    expect(t.hook.remainingMs).toBe(20 * MIN);
    act(() => t.hook.resume());
    t.advance(MIN);
    expect(t.hook.remainingMs).toBe(19 * MIN);
  });

  it('completes a focus phase, records it, notifies and counts toward the goal', () => {
    const t = setup();
    act(() => t.hook.setLabel('Docs'));
    act(() => t.hook.start());
    t.advance(25 * MIN);
    expect(t.hook.timer).toMatchObject({ phase: 'shortBreak', status: 'idle' });
    expect(t.hook.history).toHaveLength(1);
    expect(t.hook.history[0].label).toBe('Docs');
    expect(t.hook.sessionsToday).toBe(1);
    expect(t.notifier.phaseEnded).toHaveBeenCalledTimes(1);
    expect(t.notifier.phaseEnded).toHaveBeenCalledWith('focus', expect.objectContaining({ soundEnabled: true }));
    expect(t.hook.days[6].sessions).toBe(1);
    expect(t.hook.totalMinutes).toBe(25);
  });

  it('auto-starts the next phase when enabled', () => {
    const t = setup();
    act(() => {
      t.hook.saveSettings({ ...DEFAULT_SETTINGS, autoStartNext: true });
    });
    act(() => t.hook.start());
    t.advance(25 * MIN);
    expect(t.hook.timer).toMatchObject({ phase: 'shortBreak', status: 'running' });
  });

  it('marks the goal reached', () => {
    const t = setup();
    act(() => {
      t.hook.saveSettings({ ...DEFAULT_SETTINGS, dailyGoal: 1, focusMinutes: 1 });
    });
    expect(t.hook.goalReached).toBe(false);
    act(() => t.hook.start());
    t.advance(MIN);
    expect(t.hook.goalReached).toBe(true);
  });

  it('rejects invalid settings without saving them', () => {
    const t = setup();
    let errors = {};
    act(() => {
      errors = t.hook.saveSettings({ ...DEFAULT_SETTINGS, focusMinutes: 0 });
    });
    expect(errors).toHaveProperty('focusMinutes');
    expect(t.hook.settings.focusMinutes).toBe(25);
  });

  it('applies saved settings to an idle phase', () => {
    const t = setup();
    act(() => {
      t.hook.saveSettings({ ...DEFAULT_SETTINGS, focusMinutes: 30 });
    });
    expect(t.hook.remainingMs).toBe(30 * MIN);
  });

  it('asks for notification permission when notifications are turned on', () => {
    const t = setup();
    act(() => {
      t.hook.saveSettings({ ...DEFAULT_SETTINGS, notificationsEnabled: true });
    });
    expect(t.notifier.requestPermission).toHaveBeenCalledTimes(1);
    act(() => {
      t.hook.saveSettings({ ...DEFAULT_SETTINGS, notificationsEnabled: true, dailyGoal: 3 });
    });
    expect(t.notifier.requestPermission).toHaveBeenCalledTimes(1);
  });

  it('persists settings, history and the timer', () => {
    const t = setup();
    act(() => t.hook.start());
    t.advance(25 * MIN);
    act(() => t.hook.start());
    expect(loadHistory()).toHaveLength(1);
    expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.timer)!)).toMatchObject({ phase: 'shortBreak', status: 'running' });
    expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.settings)!)).toEqual(DEFAULT_SETTINGS);
  });

  it('restores a running timer after a reload', () => {
    const clock = new FakeClock();
    const first = setup({ clock });
    act(() => first.hook.start());
    first.advance(5 * MIN);
    first.view.unmount();
    const second = setup({ clock });
    expect(second.hook.timer.status).toBe('running');
    expect(second.hook.remainingMs).toBe(20 * MIN);
  });

  it('completes an overdue timer exactly once on load', () => {
    const clock = new FakeClock();
    storeSettings(DEFAULT_SETTINGS);
    saveTimer({ ...initialTimerState(DEFAULT_SETTINGS), status: 'running', endsAt: clock.now() - MIN });
    const t = setup({ clock });
    expect(t.hook.timer).toMatchObject({ phase: 'shortBreak', status: 'idle' });
    expect(t.hook.history).toHaveLength(1);
    t.view.rerender();
    expect(t.hook.history).toHaveLength(1);
    expect(t.notifier.phaseEnded).toHaveBeenCalledTimes(1);
  });

  it('continues with auto-start after an overdue completion on load', () => {
    const clock = new FakeClock();
    storeSettings({ ...DEFAULT_SETTINGS, autoStartNext: true });
    saveTimer({ ...initialTimerState(DEFAULT_SETTINGS), status: 'running', endsAt: clock.now() - MIN });
    const t = setup({ clock });
    expect(t.hook.timer).toMatchObject({ phase: 'shortBreak', status: 'running' });
    expect(t.hook.remainingMs).toBe(5 * MIN);
  });
});
