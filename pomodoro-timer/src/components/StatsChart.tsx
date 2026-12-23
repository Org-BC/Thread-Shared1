import type { DayStat } from '../engine/stats';
import styles from './StatsChart.module.css';

interface Props {
  days: DayStat[];
  totalMinutes: number;
}

const WIDTH = 350;
const HEIGHT = 160;
const PADDING = { top: 16, bottom: 28, side: 8 };
const SLOT = (WIDTH - PADDING.side * 2) / 7;
const BAR_WIDTH = SLOT * 0.6;

function weekday(date: string): string {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-US', { weekday: 'short' });
}

export function StatsChart({ days, totalMinutes }: Props) {
  const max = Math.max(1, ...days.map((d) => d.sessions));
  const plotHeight = HEIGHT - PADDING.top - PADDING.bottom;
  const total = days.reduce((sum, d) => sum + d.sessions, 0);

  return (
    <section className={styles.wrapper} aria-label="Last 7 days">
      <h2 className={styles.heading}>Last 7 days</h2>
      <svg
        className={styles.chart}
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        role="img"
        aria-label={`Focus sessions per day for the last 7 days: ${total} in total`}
      >
        {days.map((day, i) => {
          const barHeight = (day.sessions / max) * plotHeight;
          const x = PADDING.side + i * SLOT + (SLOT - BAR_WIDTH) / 2;
          const y = PADDING.top + plotHeight - barHeight;
          return (
            <g key={day.date} data-testid="bar-group">
              <rect
                className={styles.bar}
                data-testid="bar"
                x={x}
                y={y}
                width={BAR_WIDTH}
                height={barHeight}
                rx={3}
              >
                <title>{`${day.date}: ${day.sessions} sessions, ${day.minutes} min`}</title>
              </rect>
              <text className={styles.value} x={x + BAR_WIDTH / 2} y={y - 4} textAnchor="middle">
                {day.sessions}
              </text>
              <text className={styles.label} x={x + BAR_WIDTH / 2} y={HEIGHT - 10} textAnchor="middle">
                {weekday(day.date)}
              </text>
            </g>
          );
        })}
        <line
          className={styles.axis}
          x1={PADDING.side}
          x2={WIDTH - PADDING.side}
          y1={PADDING.top + plotHeight}
          y2={PADDING.top + plotHeight}
        />
      </svg>
      <p className={styles.total}>
        Total focus time: <strong>{totalMinutes} min</strong>
      </p>
    </section>
  );
}
