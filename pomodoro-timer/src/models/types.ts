export type Phase = 'focus' | 'shortBreak' | 'longBreak';
export type Status = 'idle' | 'running' | 'paused';

export interface Settings {
  focusMinutes: number;
  shortBreakMinutes: number;
  longBreakMinutes: number;
  sessionsBeforeLongBreak: number;
  dailyGoal: number;
  autoStartNext: boolean;
  notificationsEnabled: boolean;
  soundEnabled: boolean;
}

export interface TimerState {
  phase: Phase;
  status: Status;
  /** Epoch ms when the running phase ends; null unless running. */
  endsAt: number | null;
  /** Time left in ms while idle (full phase) or paused; stale while running. */
  remainingMs: number;
  /** Focus sessions completed since the last long break. */
  cycleCount: number;
  label: string;
}

export interface SessionRecord {
  id: string;
  /** ISO 8601 completion time. */
  completedAt: string;
  minutes: number;
  label: string;
}

export const MAX_LABEL_LENGTH = 60;
