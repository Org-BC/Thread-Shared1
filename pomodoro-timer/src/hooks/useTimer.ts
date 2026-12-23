import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import {
  createModel,
  isExpired,
  reduce,
  remainingMs,
  type TimerAction,
  type TimerModel,
} from '../engine/timerMachine';
import { lastDays, sessionsToday, totalFocusMinutes, type DayStat } from '../engine/stats';
import type { Settings, TimerState } from '../models/types';
import { validateSettings, type SettingsErrors } from '../models/validation';
import { browserNotifier, type Notifier } from '../services/notifier';
import { systemClock, type Clock } from '../services/clock';
import {
  loadHistory,
  loadSettings,
  loadTimer,
  saveHistory,
  saveSettings as persistSettings,
  saveTimer,
} from '../storage/timerStorage';

export interface UseTimerOptions {
  clock?: Clock;
  notifier?: Notifier;
  /** How often a running timer re-renders and checks for completion. */
  tickMs?: number;
}

interface Dispatched {
  action: TimerAction;
  settings: Settings;
  now: number;
}

function modelReducer(model: TimerModel, { action, settings, now }: Dispatched): TimerModel {
  return reduce(model, action, settings, now);
}

function initModel(clock: Clock, settings: Settings): TimerModel {
  const model = createModel(settings, loadTimer(settings), loadHistory());
  // A timer that ended while the page was closed completes exactly once.
  return reduce(model, { type: 'complete' }, settings, clock.now());
}

export interface UseTimer {
  timer: TimerState;
  remainingMs: number;
  settings: Settings;
  history: TimerModel['history'];
  sessionsToday: number;
  goalReached: boolean;
  days: DayStat[];
  totalMinutes: number;
  start(): void;
  pause(): void;
  resume(): void;
  reset(): void;
  skip(): void;
  setLabel(label: string): void;
  /** Validates and saves; returns the errors (empty when saved). */
  saveSettings(next: Settings): SettingsErrors;
}

export function useTimer({ clock = systemClock, notifier = browserNotifier, tickMs = 250 }: UseTimerOptions = {}): UseTimer {
  const [settings, setSettings] = useState<Settings>(loadSettings);
  const settingsRef = useRef(settings);
  const [model, dispatchRaw] = useReducer(modelReducer, undefined, () => initModel(clock, settingsRef.current));
  const [, setTick] = useState(0);

  const dispatch = useCallback(
    (action: TimerAction) => dispatchRaw({ action, settings: settingsRef.current, now: clock.now() }),
    [clock],
  );

  const running = model.timer.status === 'running';

  useEffect(() => {
    if (!running) return;
    const check = () => {
      if (isExpired(model.timer, clock.now())) dispatch({ type: 'complete' });
      setTick((n) => n + 1);
    };
    const id = setInterval(check, tickMs);
    document.addEventListener('visibilitychange', check);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', check);
    };
  }, [running, model.timer, clock, dispatch, tickMs]);

  useEffect(() => saveTimer(model.timer), [model.timer]);
  useEffect(() => saveHistory(model.history), [model.history]);
  useEffect(() => persistSettings(settings), [settings]);

  const notifiedId = useRef(0);
  const completion = model.lastCompletion;
  useEffect(() => {
    if (completion && completion.id !== notifiedId.current) {
      notifiedId.current = completion.id;
      notifier.phaseEnded(completion.phase, settingsRef.current);
    }
  }, [completion, notifier]);

  const saveSettings = useCallback(
    (next: Settings): SettingsErrors => {
      const errors = validateSettings(next);
      if (Object.keys(errors).length > 0) return errors;
      if (next.notificationsEnabled && !settingsRef.current.notificationsEnabled) {
        void notifier.requestPermission();
      }
      settingsRef.current = next;
      setSettings(next);
      dispatchRaw({ action: { type: 'applySettings' }, settings: next, now: clock.now() });
      return {};
    },
    [clock, notifier],
  );

  const now = clock.now();
  const days = lastDays(model.history, now);
  const today = sessionsToday(model.history, now);

  return {
    timer: model.timer,
    remainingMs: remainingMs(model.timer, now),
    settings,
    history: model.history,
    sessionsToday: today,
    goalReached: today >= settings.dailyGoal,
    days,
    totalMinutes: totalFocusMinutes(days),
    start: () => dispatch({ type: 'start' }),
    pause: () => dispatch({ type: 'pause' }),
    resume: () => dispatch({ type: 'resume' }),
    reset: () => dispatch({ type: 'reset' }),
    skip: () => dispatch({ type: 'skip' }),
    setLabel: (label) => dispatch({ type: 'setLabel', label }),
    saveSettings,
  };
}
