import { DEFAULT_SETTINGS } from '../models/settings';
import type { Settings } from '../models/types';
import { FakeClock } from '../services/clock';
import {
  createModel,
  isExpired,
  reduce,
  remainingMs,
  type TimerAction,
  type TimerModel,
} from './timerMachine';

const MIN = 60_000;

function setup(overrides: Partial<Settings> = {}) {
  const settings: Settings = { ...DEFAULT_SETTINGS, ...overrides };
  const clock = new FakeClock();
  let model = createModel(settings);
  const send = (action: TimerAction) => {
    model = reduce(model, action, settings, clock.now());
    return model;
  };
  /** Start the current phase and let it run to completion. */
  const runPhase = () => {
    send({ type: 'start' });
    clock.advance(model.timer.remainingMs);
    send({ type: 'complete' });
  };
  return { settings, clock, send, runPhase, get model(): TimerModel { return model; } };
}

describe('start / pause / resume / reset', () => {
  it('starts with endsAt = now + phase duration', () => {
    const t = setup();
    t.send({ type: 'start' });
    expect(t.model.timer.status).toBe('running');
    expect(t.model.timer.endsAt).toBe(t.clock.now() + 25 * MIN);
  });

  it('pauses by storing remaining time and clearing endsAt', () => {
    const t = setup();
    t.send({ type: 'start' });
    t.clock.advance(10 * MIN);
    t.send({ type: 'pause' });
    expect(t.model.timer).toMatchObject({ status: 'paused', endsAt: null, remainingMs: 15 * MIN });
  });

  it('resumes with endsAt = now + remainingMs', () => {
    const t = setup();
    t.send({ type: 'start' });
    t.clock.advance(10 * MIN);
    t.send({ type: 'pause' });
    t.clock.advance(30 * MIN);
    t.send({ type: 'resume' });
    expect(t.model.timer.status).toBe('running');
    expect(t.model.timer.endsAt).toBe(t.clock.now() + 15 * MIN);
  });

  it('computes remaining time from the clock, not from ticks', () => {
    const t = setup();
    t.send({ type: 'start' });
    t.clock.advance(7 * MIN + 500);
    expect(remainingMs(t.model.timer, t.clock.now())).toBe(25 * MIN - 7 * MIN - 500);
    t.clock.advance(60 * MIN);
    expect(remainingMs(t.model.timer, t.clock.now())).toBe(0);
  });

  it('ignores invalid transitions', () => {
    const t = setup();
    const before = t.model;
    expect(t.send({ type: 'pause' })).toBe(before);
    expect(t.send({ type: 'resume' })).toBe(before);
    t.send({ type: 'start' });
    const running = t.model;
    expect(t.send({ type: 'start' })).toBe(running);
  });

  it('reset returns to idle with the full duration and keeps history', () => {
    const t = setup();
    t.runPhase();
    t.runPhase();
    t.send({ type: 'start' });
    t.clock.advance(5 * MIN);
    t.send({ type: 'reset' });
    expect(t.model.timer).toMatchObject({ phase: 'focus', status: 'idle', endsAt: null, remainingMs: 25 * MIN });
    expect(t.model.history).toHaveLength(1);
  });
});

describe('phase cycle', () => {
  it('goes focus -> short break -> focus and records a session', () => {
    const t = setup();
    t.send({ type: 'setLabel', label: 'Write report' });
    t.runPhase();
    expect(t.model.timer).toMatchObject({ phase: 'shortBreak', status: 'idle', remainingMs: 5 * MIN, cycleCount: 1 });
    expect(t.model.history).toHaveLength(1);
    expect(t.model.history[0]).toMatchObject({ minutes: 25, label: 'Write report' });
    expect(t.model.history[0].id).toBeTruthy();
    expect(new Date(t.model.history[0].completedAt).toISOString()).toBe(t.model.history[0].completedAt);
    t.runPhase();
    expect(t.model.timer.phase).toBe('focus');
    expect(t.model.history).toHaveLength(1);
  });

  it('takes a long break after the 4th focus session and resets the cycle', () => {
    const t = setup();
    for (let i = 0; i < 3; i++) {
      t.runPhase(); // focus
      expect(t.model.timer.phase).toBe('shortBreak');
      t.runPhase(); // break
    }
    t.runPhase(); // 4th focus
    expect(t.model.timer).toMatchObject({ phase: 'longBreak', cycleCount: 0, remainingMs: 15 * MIN });
    expect(t.model.history).toHaveLength(4);
    t.runPhase();
    expect(t.model.timer.phase).toBe('focus');
  });

  it('honours sessionsBeforeLongBreak', () => {
    const t = setup({ sessionsBeforeLongBreak: 2 });
    t.runPhase();
    t.runPhase();
    t.runPhase();
    expect(t.model.timer.phase).toBe('longBreak');
  });

  it('does not complete before endsAt and completes only once', () => {
    const t = setup();
    t.send({ type: 'start' });
    t.clock.advance(25 * MIN - 1);
    const before = t.model;
    expect(isExpired(before.timer, t.clock.now())).toBe(false);
    expect(t.send({ type: 'complete' })).toBe(before);
    t.clock.advance(1);
    t.send({ type: 'complete' });
    const done = t.model;
    expect(done.history).toHaveLength(1);
    expect(t.send({ type: 'complete' })).toBe(done);
    expect(done.lastCompletion).toEqual({ id: 1, phase: 'focus' });
  });
});

describe('skip', () => {
  it('moves to the next phase idle without recording a focus session', () => {
    const t = setup();
    t.send({ type: 'start' });
    t.send({ type: 'skip' });
    expect(t.model.timer).toMatchObject({ phase: 'shortBreak', status: 'idle', endsAt: null, cycleCount: 0 });
    expect(t.model.history).toHaveLength(0);
    t.send({ type: 'skip' });
    expect(t.model.timer.phase).toBe('focus');
  });

  it('skipping a long break returns to focus', () => {
    const t = setup({ sessionsBeforeLongBreak: 2 });
    t.runPhase();
    t.runPhase();
    t.runPhase();
    expect(t.model.timer.phase).toBe('longBreak');
    t.send({ type: 'skip' });
    expect(t.model.timer.phase).toBe('focus');
  });
});

describe('auto start', () => {
  it('starts the next phase running when enabled', () => {
    const t = setup({ autoStartNext: true });
    t.runPhase();
    expect(t.model.timer.phase).toBe('shortBreak');
    expect(t.model.timer.status).toBe('running');
    expect(t.model.timer.endsAt).toBe(t.clock.now() + 5 * MIN);
  });

  it('leaves the next phase idle when disabled', () => {
    const t = setup({ autoStartNext: false });
    t.runPhase();
    expect(t.model.timer.status).toBe('idle');
  });
});

describe('label', () => {
  it('truncates to 60 characters', () => {
    const t = setup();
    t.send({ type: 'setLabel', label: 'x'.repeat(80) });
    expect(t.model.timer.label).toHaveLength(60);
  });
});

describe('applySettings', () => {
  it('applies the new duration to an idle phase', () => {
    const t = setup();
    const next = reduce(t.model, { type: 'applySettings' }, { ...DEFAULT_SETTINGS, focusMinutes: 40 }, t.clock.now());
    expect(next.timer.remainingMs).toBe(40 * MIN);
  });

  it('leaves a running phase unchanged', () => {
    const t = setup();
    t.send({ type: 'start' });
    const before = t.model;
    expect(reduce(before, { type: 'applySettings' }, { ...DEFAULT_SETTINGS, focusMinutes: 40 }, t.clock.now())).toBe(before);
  });
});
