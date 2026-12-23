import { useTimer, type UseTimerOptions } from '../hooks/useTimer';
import { ProgressRing } from './ProgressRing';
import { SettingsForm } from './SettingsForm';
import { StatsChart } from './StatsChart';
import { Timer } from './Timer';
import styles from './PomodoroTimer.module.css';

/** Drop-in Pomodoro timer: place `<PomodoroTimer />` on any page. */
export function PomodoroTimer(options: UseTimerOptions) {
  const t = useTimer(options);

  return (
    <div className={styles.root}>
      <h1 className={styles.title}>Pomodoro Focus Timer</h1>
      <Timer
        phase={t.timer.phase}
        status={t.timer.status}
        remainingMs={t.remainingMs}
        label={t.timer.label}
        onStart={t.start}
        onPause={t.pause}
        onResume={t.resume}
        onReset={t.reset}
        onSkip={t.skip}
        onLabelChange={t.setLabel}
      />
      <ProgressRing completed={t.sessionsToday} goal={t.settings.dailyGoal} />
      <StatsChart days={t.days} totalMinutes={t.totalMinutes} />
      <SettingsForm settings={t.settings} onSave={t.saveSettings} />
    </div>
  );
}
