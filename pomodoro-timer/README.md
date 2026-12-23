# Pomodoro Focus Timer

A React + TypeScript Pomodoro timer. No backend: settings, history and the in-progress timer are saved in the browser's `localStorage`.

Features: Start / Pause / Resume / Reset / Skip; Focus (25 min), Short Break (5 min) and a Long Break (15 min) after every 4th focus session; configurable lengths; optional auto-start of the next phase; a session label (up to 60 characters); a daily goal with an SVG progress ring; a 7-day SVG bar chart with total focus minutes; optional browser notification and sound at the end of a phase.

## Setup

Requires Node.js 20 or newer.

```bash
cd pomodoro-timer
npm install
```

## Run

```bash
npm run dev      # development server with hot reload
npm run build    # type check and production build into dist/
npm run preview  # serve the production build
```

## Test

```bash
npm test             # run all tests once (Vitest + React Testing Library)
npm run test:watch   # watch mode
npm run typecheck    # tsc --noEmit
```

Tests never wait for real time: they inject a `FakeClock` and advance it by hand.

## Use it on any page

```tsx
import { PomodoroTimer } from './components/PomodoroTimer';

export function FocusPage() {
  return <PomodoroTimer />;
}
```

`PomodoroTimer` accepts optional `clock`, `notifier` and `tickMs` props (used by the tests).

## Structure

| Folder | Contents |
| --- | --- |
| `src/engine/` | `timerMachine.ts`: pure reducer for all phase transitions. `stats.ts`: pure 7-day statistics. |
| `src/models/` | Types, default settings, ranges and validation. |
| `src/services/` | `clock.ts` (the only time source, with a `FakeClock`), `notifier.ts` (notification and sound). |
| `src/storage/` | `timerStorage.ts`: every `localStorage` read and write, with fallbacks to defaults for missing or corrupt data. |
| `src/hooks/` | `useTimer.ts`: connects the reducer to the clock, storage and notifier. |
| `src/components/` | Presentational components with CSS modules. |

## Behaviour notes

- Remaining time is always computed from the end time (`endsAt`) and the clock, so it stays correct in background tabs and after a reload. A timer that ended while the page was closed completes once on load.
- "Today" and the 7-day window use the browser's local time zone.
- Settings saved while a phase is running or paused apply from the next phase; while idle they apply at once.
- Skipping a focus phase does not record a session or advance the long-break cycle.
- Notifications ask for browser permission when switched on. Denied or unsupported notifications and audio are ignored silently.

## Settings ranges

| Setting | Range | Default |
| --- | --- | --- |
| Focus minutes | 1–90 | 25 |
| Short break minutes | 1–30 | 5 |
| Long break minutes | 1–60 | 15 |
| Sessions before long break | 2–8 | 4 |
| Daily goal | 1–20 | 6 |
| Auto-start next phase | on/off | off |
| Browser notification | on/off | off |
| Sound | on/off | on |
