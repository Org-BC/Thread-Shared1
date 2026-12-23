import styles from './ProgressRing.module.css';

interface Props {
  completed: number;
  goal: number;
}

const SIZE = 120;
const STROKE = 10;
const RADIUS = (SIZE - STROKE) / 2;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

export function ProgressRing({ completed, goal }: Props) {
  const reached = completed >= goal;
  const fraction = reached ? 1 : completed / goal;
  return (
    <div className={styles.wrapper}>
      <svg
        className={styles.ring}
        width={SIZE}
        height={SIZE}
        viewBox={`0 0 ${SIZE} ${SIZE}`}
        role="img"
        aria-label={`Daily goal: ${completed} of ${goal} focus sessions`}
      >
        <circle className={styles.track} cx={SIZE / 2} cy={SIZE / 2} r={RADIUS} strokeWidth={STROKE} fill="none" />
        <circle
          className={reached ? styles.progressDone : styles.progress}
          data-testid="ring-progress"
          cx={SIZE / 2}
          cy={SIZE / 2}
          r={RADIUS}
          strokeWidth={STROKE}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={CIRCUMFERENCE}
          strokeDashoffset={CIRCUMFERENCE * (1 - fraction)}
          transform={`rotate(-90 ${SIZE / 2} ${SIZE / 2})`}
        />
        <text className={styles.text} x="50%" y="50%" textAnchor="middle" dominantBaseline="central">
          {completed}/{goal}
        </text>
      </svg>
      <p className={styles.caption}>{reached ? 'Daily goal reached 🎉' : 'Sessions today'}</p>
    </div>
  );
}
