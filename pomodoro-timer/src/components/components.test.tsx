import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { DEFAULT_SETTINGS } from '../models/settings';
import type { Settings } from '../models/types';
import type { DayStat } from '../engine/stats';
import { ProgressRing } from './ProgressRing';
import { SettingsForm } from './SettingsForm';
import { StatsChart } from './StatsChart';
import { Timer, formatTime } from './Timer';

describe('formatTime', () => {
  it('formats mm:ss and rounds partial seconds up', () => {
    expect(formatTime(25 * 60_000)).toBe('25:00');
    expect(formatTime(61_000)).toBe('01:01');
    expect(formatTime(59_001)).toBe('01:00');
    expect(formatTime(0)).toBe('00:00');
  });
});

describe('Timer', () => {
  const handlers = () => ({
    onStart: vi.fn(),
    onPause: vi.fn(),
    onResume: vi.fn(),
    onReset: vi.fn(),
    onSkip: vi.fn(),
    onLabelChange: vi.fn(),
  });

  it('shows Start when idle and calls the handlers', async () => {
    const h = handlers();
    render(<Timer phase="focus" status="idle" remainingMs={25 * 60_000} label="" {...h} />);
    expect(screen.getByRole('timer')).toHaveTextContent('25:00');
    expect(screen.getByTestId('phase')).toHaveTextContent('Focus');
    expect(screen.queryByRole('button', { name: 'Pause' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Start' }));
    await userEvent.click(screen.getByRole('button', { name: 'Reset' }));
    await userEvent.click(screen.getByRole('button', { name: 'Skip' }));
    expect(h.onStart).toHaveBeenCalled();
    expect(h.onReset).toHaveBeenCalled();
    expect(h.onSkip).toHaveBeenCalled();
  });

  it('shows Pause when running and Resume when paused', async () => {
    const h = handlers();
    const { rerender } = render(<Timer phase="shortBreak" status="running" remainingMs={1000} label="" {...h} />);
    expect(screen.getByTestId('phase')).toHaveTextContent('Short break');
    await userEvent.click(screen.getByRole('button', { name: 'Pause' }));
    expect(h.onPause).toHaveBeenCalled();
    rerender(<Timer phase="longBreak" status="paused" remainingMs={1000} label="" {...h} />);
    expect(screen.getByTestId('phase')).toHaveTextContent('Long break');
    await userEvent.click(screen.getByRole('button', { name: 'Resume' }));
    expect(h.onResume).toHaveBeenCalled();
  });

  it('limits the label to 60 characters and reports changes', async () => {
    const h = handlers();
    render(<Timer phase="focus" status="idle" remainingMs={1000} label="" {...h} />);
    const input = screen.getByLabelText(/working on/i);
    expect(input).toHaveAttribute('maxlength', '60');
    await userEvent.type(input, 'a');
    expect(h.onLabelChange).toHaveBeenCalledWith('a');
  });
});

describe('ProgressRing', () => {
  it('shows partial progress', () => {
    render(<ProgressRing completed={3} goal={6} />);
    expect(screen.getByRole('img')).toHaveAccessibleName('Daily goal: 3 of 6 focus sessions');
    expect(screen.getByText('3/6')).toBeInTheDocument();
    const circle = screen.getByTestId('ring-progress');
    const circumference = Number(circle.getAttribute('stroke-dasharray'));
    expect(Number(circle.getAttribute('stroke-dashoffset'))).toBeCloseTo(circumference / 2);
    expect(screen.queryByText(/goal reached/i)).not.toBeInTheDocument();
  });

  it('shows a full ring and marks the goal reached when met or exceeded', () => {
    render(<ProgressRing completed={8} goal={6} />);
    expect(Number(screen.getByTestId('ring-progress').getAttribute('stroke-dashoffset'))).toBe(0);
    expect(screen.getByText(/goal reached/i)).toBeInTheDocument();
  });

  it('shows an empty ring with no sessions', () => {
    render(<ProgressRing completed={0} goal={6} />);
    const circle = screen.getByTestId('ring-progress');
    expect(circle.getAttribute('stroke-dashoffset')).toBe(circle.getAttribute('stroke-dasharray'));
  });
});

describe('StatsChart', () => {
  const days: DayStat[] = Array.from({ length: 7 }, (_, i) => ({
    date: `2024-03-${String(9 + i).padStart(2, '0')}`,
    sessions: i === 6 ? 4 : i === 2 ? 2 : 0,
    minutes: i === 6 ? 100 : i === 2 ? 50 : 0,
  }));

  it('draws seven bars, with zero-days flat, and the total minutes', () => {
    render(<StatsChart days={days} totalMinutes={150} />);
    const bars = screen.getAllByTestId('bar');
    expect(bars).toHaveLength(7);
    const heights = bars.map((b) => Number(b.getAttribute('height')));
    expect(heights[0]).toBe(0);
    expect(heights[6]).toBeGreaterThan(heights[2]);
    expect(heights[2]).toBeCloseTo(heights[6] / 2);
    expect(screen.getByText('150 min')).toBeInTheDocument();
    expect(screen.getByRole('img')).toHaveAccessibleName(/6 in total/);
    expect(within(screen.getAllByTestId('bar-group')[6]).getByText('4')).toBeInTheDocument();
  });

  it('copes with no data', () => {
    render(<StatsChart days={days.map((d) => ({ ...d, sessions: 0, minutes: 0 }))} totalMinutes={0} />);
    expect(screen.getAllByTestId('bar')).toHaveLength(7);
    expect(screen.getByText('0 min')).toBeInTheDocument();
  });
});

describe('SettingsForm', () => {
  it('saves valid values', async () => {
    const onSave = vi.fn((_: Settings) => ({}));
    render(<SettingsForm settings={DEFAULT_SETTINGS} onSave={onSave} />);
    const focus = screen.getByLabelText('Focus (minutes)');
    await userEvent.clear(focus);
    await userEvent.type(focus, '30');
    await userEvent.click(screen.getByLabelText(/start next phase/i));
    await userEvent.click(screen.getByRole('button', { name: 'Save settings' }));
    expect(onSave).toHaveBeenCalledWith({ ...DEFAULT_SETTINGS, focusMinutes: 30, autoStartNext: true });
    expect(screen.getByRole('status')).toHaveTextContent('Settings saved');
  });

  it('shows validation messages returned for invalid values', async () => {
    const onSave = vi.fn(() => ({ focusMinutes: 'Enter a whole number from 1 to 90.' }));
    render(<SettingsForm settings={DEFAULT_SETTINGS} onSave={onSave} />);
    const focus = screen.getByLabelText('Focus (minutes)');
    await userEvent.clear(focus);
    await userEvent.type(focus, '500');
    await userEvent.click(screen.getByRole('button', { name: 'Save settings' }));
    expect(screen.getByRole('alert')).toHaveTextContent('1 to 90');
    expect(focus).toHaveAttribute('aria-invalid', 'true');
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('sends NaN for an empty field so it is rejected', async () => {
    const onSave = vi.fn((_: Settings) => ({}));
    render(<SettingsForm settings={DEFAULT_SETTINGS} onSave={onSave} />);
    await userEvent.clear(screen.getByLabelText('Daily goal (sessions)'));
    await userEvent.click(screen.getByRole('button', { name: 'Save settings' }));
    expect(onSave.mock.calls[0][0].dailyGoal).toBeNaN();
  });
});
