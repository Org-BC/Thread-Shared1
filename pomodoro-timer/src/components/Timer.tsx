import { MAX_LABEL_LENGTH, type Phase, type Status } from '../models/types';
import styles from './Timer.module.css';

interface Props {
  phase: Phase;
  status: Status;
  remainingMs: number;
  label: string;
  onStart(): void;
  onPause(): void;
  onResume(): void;
  onReset(): void;
  onSkip(): void;
  onLabelChange(label: string): void;
}

const PHASE_NAMES: Record<Phase, string> = {
  focus: 'Focus',
  shortBreak: 'Short break',
  longBreak: 'Long break',
};

export function formatTime(ms: number): string {
  const totalSeconds = Math.ceil(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export function Timer({
  phase,
  status,
  remainingMs,
  label,
  onStart,
  onPause,
  onResume,
  onReset,
  onSkip,
  onLabelChange,
}: Props) {
  return (
    <section className={styles.timer} aria-label="Timer">
      <p className={`${styles.phase} ${phase === 'focus' ? styles.focus : styles.rest}`} data-testid="phase">
        {PHASE_NAMES[phase]}
      </p>
      <p className={styles.time} role="timer" aria-live="off">
        {formatTime(remainingMs)}
      </p>

      <label className={styles.labelField}>
        What are you working on?
        <input
          type="text"
          value={label}
          maxLength={MAX_LABEL_LENGTH}
          placeholder="Session label"
          onChange={(e) => onLabelChange(e.target.value)}
        />
      </label>

      <div className={styles.controls}>
        {status === 'idle' && <button type="button" onClick={onStart}>Start</button>}
        {status === 'running' && <button type="button" onClick={onPause}>Pause</button>}
        {status === 'paused' && <button type="button" onClick={onResume}>Resume</button>}
        <button type="button" onClick={onReset}>Reset</button>
        <button type="button" onClick={onSkip}>Skip</button>
      </div>
    </section>
  );
}
