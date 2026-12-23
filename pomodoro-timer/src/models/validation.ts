import { SETTING_RANGES, type NumericSettingKey } from './settings';
import type { Settings } from './types';

export type SettingsErrors = Partial<Record<NumericSettingKey, string>>;

export const NUMERIC_KEYS = Object.keys(SETTING_RANGES) as NumericSettingKey[];

export function validateNumber(key: NumericSettingKey, value: unknown): string | null {
  const { min, max } = SETTING_RANGES[key];
  if (typeof value !== 'number' || !Number.isInteger(value) || value < min || value > max) {
    return `Enter a whole number from ${min} to ${max}.`;
  }
  return null;
}

export function validateSettings(settings: Settings): SettingsErrors {
  const errors: SettingsErrors = {};
  for (const key of NUMERIC_KEYS) {
    const message = validateNumber(key, settings[key]);
    if (message) errors[key] = message;
  }
  return errors;
}

export function isValidSettings(value: unknown): value is Settings {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as Record<string, unknown>;
  return (
    NUMERIC_KEYS.every((k) => validateNumber(k, v[k]) === null) &&
    typeof v.autoStartNext === 'boolean' &&
    typeof v.notificationsEnabled === 'boolean' &&
    typeof v.soundEnabled === 'boolean'
  );
}
