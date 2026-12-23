import { phaseDurationMs, MS_PER_MINUTE } from '../models/settings';
import {
  MAX_LABEL_LENGTH,
  type Phase,
  type SessionRecord,
  type Settings,
  type TimerState,
} from '../models/types';

export interface TimerModel {
  timer: TimerState;
  history: SessionRecord[];
  /** Set when a phase just completed; `id` increases with every completion. Not persisted. */
  lastCompletion: { id: number; phase: Phase } | null;
}

export type TimerAction =
  | { type: 'start' }
  | { type: 'pause' }
  | { type: 'resume' }
  | { type: 'reset' }
  | { type: 'skip' }
  | { type: 'complete' }
  | { type: 'setLabel'; label: string }
  | { type: 'applySettings' };

export function initialTimerState(settings: Settings): TimerState {
  return {
    phase: 'focus',
    status: 'idle',
    endsAt: null,
    remainingMs: phaseDurationMs('focus', settings),
    cycleCount: 0,
    label: '',
  };
}

export function createModel(
  settings: Settings,
  timer: TimerState = initialTimerState(settings),
  history: SessionRecord[] = [],
): TimerModel {
  return { timer, history, lastCompletion: null };
}

/** Milliseconds left, derived from the clock while running. */
export function remainingMs(timer: TimerState, now: number): number {
  if (timer.status === 'running' && timer.endsAt !== null) {
    return Math.max(0, timer.endsAt - now);
  }
  return timer.remainingMs;
}

export function isExpired(timer: TimerState, now: number): boolean {
  return timer.status === 'running' && timer.endsAt !== null && now >= timer.endsAt;
}

function idleAt(phase: Phase, timer: TimerState, settings: Settings, cycleCount: number): TimerState {
  return {
    ...timer,
    phase,
    status: 'idle',
    endsAt: null,
    remainingMs: phaseDurationMs(phase, settings),
    cycleCount,
  };
}

function runningAt(phase: Phase, timer: TimerState, settings: Settings, cycleCount: number, now: number): TimerState {
  const duration = phaseDurationMs(phase, settings);
  return { ...timer, phase, status: 'running', endsAt: now + duration, remainingMs: duration, cycleCount };
}

function complete(model: TimerModel, settings: Settings, now: number): TimerModel {
  const { timer } = model;
  if (!isExpired(timer, now)) return model;

  const completedPhase = timer.phase;
  const completionId = (model.lastCompletion?.id ?? 0) + 1;
  let history = model.history;
  let nextPhase: Phase;
  let cycleCount = timer.cycleCount;

  if (completedPhase === 'focus') {
    const completedAtMs = timer.endsAt as number;
    const record: SessionRecord = {
      id: `${completedAtMs}-${history.length}`,
      completedAt: new Date(completedAtMs).toISOString(),
      minutes: Math.round(phaseDurationMs('focus', settings) / MS_PER_MINUTE),
      label: timer.label,
    };
    history = [...history, record];
    cycleCount += 1;
    if (cycleCount >= settings.sessionsBeforeLongBreak) {
      nextPhase = 'longBreak';
      cycleCount = 0;
    } else {
      nextPhase = 'shortBreak';
    }
  } else {
    nextPhase = 'focus';
  }

  const next = settings.autoStartNext
    ? runningAt(nextPhase, timer, settings, cycleCount, now)
    : idleAt(nextPhase, timer, settings, cycleCount);

  return { timer: next, history, lastCompletion: { id: completionId, phase: completedPhase } };
}

/** Pure transition function: no clock, no storage, no React. */
export function reduce(model: TimerModel, action: TimerAction, settings: Settings, now: number): TimerModel {
  const { timer } = model;

  switch (action.type) {
    case 'start':
      if (timer.status !== 'idle') return model;
      return { ...model, timer: runningAt(timer.phase, timer, settings, timer.cycleCount, now) };

    case 'pause':
      if (timer.status !== 'running') return model;
      return {
        ...model,
        timer: { ...timer, status: 'paused', remainingMs: remainingMs(timer, now), endsAt: null },
      };

    case 'resume':
      if (timer.status !== 'paused') return model;
      return {
        ...model,
        timer: { ...timer, status: 'running', endsAt: now + timer.remainingMs },
      };

    case 'reset':
      return { ...model, timer: idleAt(timer.phase, timer, settings, timer.cycleCount) };

    case 'skip': {
      const next: Phase = timer.phase === 'focus' ? 'shortBreak' : 'focus';
      return { ...model, timer: idleAt(next, timer, settings, timer.cycleCount) };
    }

    case 'complete':
      return complete(model, settings, now);

    case 'setLabel':
      return { ...model, timer: { ...timer, label: action.label.slice(0, MAX_LABEL_LENGTH) } };

    case 'applySettings':
      if (timer.status !== 'idle') return model;
      return { ...model, timer: { ...timer, remainingMs: phaseDurationMs(timer.phase, settings) } };
  }
}
