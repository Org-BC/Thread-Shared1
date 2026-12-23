import type { Phase, Settings } from './types';

export const DEFAULT_SETTINGS: Settings = {
  focusMinutes: 25,
  shortBreakMinutes: 5,
  longBreakMinutes: 15,
  sessionsBeforeLongBreak: 4,
  dailyGoal: 6,
  autoStartNext: false,
  notificationsEnabled: false,
  soundEnabled: true,
};

export type NumericSettingKey =
  | 'focusMinutes'
  | 'shortBreakMinutes'
  | 'longBreakMinutes'
  | 'sessionsBeforeLongBreak'
  | 'dailyGoal';

export const SETTING_RANGES: Record<NumericSettingKey, { min: number; max: number }> = {
  focusMinutes: { min: 1, max: 90 },
  shortBreakMinutes: { min: 1, max: 30 },
  longBreakMinutes: { min: 1, max: 60 },
  sessionsBeforeLongBreak: { min: 2, max: 8 },
  dailyGoal: { min: 1, max: 20 },
};

export const MS_PER_MINUTE = 60_000;

export function phaseDurationMs(phase: Phase, settings: Settings): number {
  const minutes =
    phase === 'focus'
      ? settings.focusMinutes
      : phase === 'shortBreak'
        ? settings.shortBreakMinutes
        : settings.longBreakMinutes;
  return minutes * MS_PER_MINUTE;
}
