import { useState, type FormEvent } from 'react';
import { SETTING_RANGES, type NumericSettingKey } from '../models/settings';
import type { Settings } from '../models/types';
import { NUMERIC_KEYS, type SettingsErrors } from '../models/validation';
import styles from './SettingsForm.module.css';

interface Props {
  settings: Settings;
  /** Returns validation errors; an empty object means the settings were saved. */
  onSave(next: Settings): SettingsErrors;
}

const NUMERIC_LABELS: Record<NumericSettingKey, string> = {
  focusMinutes: 'Focus (minutes)',
  shortBreakMinutes: 'Short break (minutes)',
  longBreakMinutes: 'Long break (minutes)',
  sessionsBeforeLongBreak: 'Sessions before long break',
  dailyGoal: 'Daily goal (sessions)',
};

type BooleanKey = 'autoStartNext' | 'notificationsEnabled' | 'soundEnabled';
const BOOLEAN_LABELS: Record<BooleanKey, string> = {
  autoStartNext: 'Start next phase automatically',
  notificationsEnabled: 'Browser notification at the end of a phase',
  soundEnabled: 'Play a sound at the end of a phase',
};

export function SettingsForm({ settings, onSave }: Props) {
  const [numbers, setNumbers] = useState<Record<NumericSettingKey, string>>(
    () => Object.fromEntries(NUMERIC_KEYS.map((k) => [k, String(settings[k])])) as Record<NumericSettingKey, string>,
  );
  const [flags, setFlags] = useState<Record<BooleanKey, boolean>>({
    autoStartNext: settings.autoStartNext,
    notificationsEnabled: settings.notificationsEnabled,
    soundEnabled: settings.soundEnabled,
  });
  const [errors, setErrors] = useState<SettingsErrors>({});
  const [saved, setSaved] = useState(false);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const next = { ...settings, ...flags } as Settings;
    for (const key of NUMERIC_KEYS) {
      const text = numbers[key].trim();
      next[key] = text === '' ? NaN : Number(text);
    }
    const result = onSave(next);
    setErrors(result);
    setSaved(Object.keys(result).length === 0);
  };

  return (
    <form className={styles.form} onSubmit={submit} noValidate aria-label="Settings">
      <h2 className={styles.heading}>Settings</h2>
      {NUMERIC_KEYS.map((key) => (
        <div className={styles.field} key={key}>
          <label htmlFor={`setting-${key}`}>{NUMERIC_LABELS[key]}</label>
          <input
            id={`setting-${key}`}
            type="number"
            inputMode="numeric"
            min={SETTING_RANGES[key].min}
            max={SETTING_RANGES[key].max}
            value={numbers[key]}
            aria-invalid={errors[key] ? true : undefined}
            aria-describedby={errors[key] ? `error-${key}` : undefined}
            onChange={(e) => {
              setNumbers({ ...numbers, [key]: e.target.value });
              setSaved(false);
            }}
          />
          {errors[key] && (
            <span id={`error-${key}`} role="alert" className={styles.error}>
              {errors[key]}
            </span>
          )}
        </div>
      ))}
      {(Object.keys(BOOLEAN_LABELS) as BooleanKey[]).map((key) => (
        <label className={styles.check} key={key}>
          <input
            type="checkbox"
            checked={flags[key]}
            onChange={(e) => {
              setFlags({ ...flags, [key]: e.target.checked });
              setSaved(false);
            }}
          />
          {BOOLEAN_LABELS[key]}
        </label>
      ))}
      <button type="submit">Save settings</button>
      {saved && (
        <span role="status" className={styles.saved}>
          Settings saved
        </span>
      )}
    </form>
  );
}
