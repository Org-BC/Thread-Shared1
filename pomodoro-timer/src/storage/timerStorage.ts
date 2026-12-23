import { DEFAULT_SETTINGS } from '../models/settings';
import {
  MAX_LABEL_LENGTH,
  type SessionRecord,
  type Settings,
  type TimerState,
} from '../models/types';
import { isValidSettings } from '../models/validation';
import { initialTimerState } from '../engine/timerMachine';

export const STORAGE_KEYS = {
  settings: 'pomodoro.v1.settings',
  history: 'pomodoro.v1.history',
  timer: 'pomodoro.v1.timer',
} as const;

const PHASES = ['focus', 'shortBreak', 'longBreak'];
const STATUSES = ['idle', 'running', 'paused'];

function getStorage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function read(key: string): unknown {
  try {
    const raw = getStorage()?.getItem(key);
    return raw ? JSON.parse(raw) : undefined;
  } catch {
    return undefined;
  }
}

function write(key: string, value: unknown): void {
  try {
    getStorage()?.setItem(key, JSON.stringify(value));
  } catch {
    // Storage unavailable or full: the app keeps working without persistence.
  }
}

const isFiniteNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

function isSessionRecord(v: unknown): v is SessionRecord {
  if (typeof v !== 'object' || v === null) return false;
  const r = v as Record<string, unknown>;
  return (
    typeof r.id === 'string' &&
    typeof r.completedAt === 'string' &&
    !Number.isNaN(Date.parse(r.completedAt)) &&
    isFiniteNumber(r.minutes) &&
    typeof r.label === 'string'
  );
}

function isTimerState(v: unknown): v is TimerState {
  if (typeof v !== 'object' || v === null) return false;
  const t = v as Record<string, unknown>;
  const statusOk = typeof t.status === 'string' && STATUSES.includes(t.status);
  const endsAtOk = t.status === 'running' ? isFiniteNumber(t.endsAt) : t.endsAt === null;
  return (
    typeof t.phase === 'string' &&
    PHASES.includes(t.phase) &&
    statusOk &&
    endsAtOk &&
    isFiniteNumber(t.remainingMs) &&
    t.remainingMs >= 0 &&
    Number.isInteger(t.cycleCount) &&
    (t.cycleCount as number) >= 0 &&
    typeof t.label === 'string' &&
    t.label.length <= MAX_LABEL_LENGTH
  );
}

export function loadSettings(): Settings {
  const stored = read(STORAGE_KEYS.settings);
  return isValidSettings(stored) ? { ...DEFAULT_SETTINGS, ...stored } : { ...DEFAULT_SETTINGS };
}

export function saveSettings(settings: Settings): void {
  write(STORAGE_KEYS.settings, settings);
}

export function loadHistory(): SessionRecord[] {
  const stored = read(STORAGE_KEYS.history);
  return Array.isArray(stored) ? stored.filter(isSessionRecord) : [];
}

export function saveHistory(history: SessionRecord[]): void {
  write(STORAGE_KEYS.history, history);
}

export function loadTimer(settings: Settings): TimerState {
  const stored = read(STORAGE_KEYS.timer);
  return isTimerState(stored) ? stored : initialTimerState(settings);
}

export function saveTimer(timer: TimerState): void {
  write(STORAGE_KEYS.timer, timer);
}
