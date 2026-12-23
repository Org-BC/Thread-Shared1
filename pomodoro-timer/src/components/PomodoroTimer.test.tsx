import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { FakeClock } from '../services/clock';
import type { Notifier } from '../services/notifier';
import { PomodoroTimer } from './PomodoroTimer';

const MIN = 60_000;

function setup() {
  const clock = new FakeClock();
  const notifier: Notifier = { phaseEnded: vi.fn(), requestPermission: vi.fn(async () => true) };
  render(<PomodoroTimer clock={clock} notifier={notifier} tickMs={100} />);
  const advance = (ms: number) =>
    act(() => {
      clock.advance(ms);
      vi.advanceTimersByTime(ms);
    });
  return { clock, notifier, advance };
}

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
});

afterEach(() => {
  vi.useRealTimers();
});

describe('PomodoroTimer', () => {
  it('runs a focus session end to end without waiting for real time', async () => {
    const { advance, notifier } = setup();
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });

    expect(screen.getByRole('timer')).toHaveTextContent('25:00');
    expect(screen.getByText('0/6')).toBeInTheDocument();

    await user.type(screen.getByLabelText(/working on/i), 'Write tests');
    await user.click(screen.getByRole('button', { name: 'Start' }));
    advance(10 * MIN);
    expect(screen.getByRole('timer')).toHaveTextContent('15:00');

    await user.click(screen.getByRole('button', { name: 'Pause' }));
    advance(5 * MIN);
    expect(screen.getByRole('timer')).toHaveTextContent('15:00');
    await user.click(screen.getByRole('button', { name: 'Resume' }));
    advance(15 * MIN);

    expect(screen.getByTestId('phase')).toHaveTextContent('Short break');
    expect(screen.getByRole('timer')).toHaveTextContent('05:00');
    expect(screen.getByText('1/6')).toBeInTheDocument();
    expect(screen.getByText('25 min')).toBeInTheDocument();
    expect(notifier.phaseEnded).toHaveBeenCalledTimes(1);
  });

  it('skips a phase without recording a session', async () => {
    setup();
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    await user.click(screen.getByRole('button', { name: 'Skip' }));
    expect(screen.getByTestId('phase')).toHaveTextContent('Short break');
    expect(screen.getByText('0/6')).toBeInTheDocument();
  });

  it('resets the current phase', async () => {
    const { advance } = setup();
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    await user.click(screen.getByRole('button', { name: 'Start' }));
    advance(3 * MIN);
    await user.click(screen.getByRole('button', { name: 'Reset' }));
    expect(screen.getByRole('timer')).toHaveTextContent('25:00');
    expect(screen.getByRole('button', { name: 'Start' })).toBeInTheDocument();
  });

  it('applies saved settings, updates the goal ring, and rejects invalid values', async () => {
    setup();
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const goal = screen.getByLabelText('Daily goal (sessions)');
    await user.clear(goal);
    await user.type(goal, '99');
    await user.click(screen.getByRole('button', { name: 'Save settings' }));
    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(screen.getByText('0/6')).toBeInTheDocument();

    await user.clear(goal);
    await user.type(goal, '3');
    const focus = screen.getByLabelText('Focus (minutes)');
    await user.clear(focus);
    await user.type(focus, '10');
    await user.click(screen.getByRole('button', { name: 'Save settings' }));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByText('0/3')).toBeInTheDocument();
    expect(screen.getByRole('timer')).toHaveTextContent('10:00');
  });
});
