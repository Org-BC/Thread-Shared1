import React from 'react';
import { createRoot } from 'react-dom/client';
import { PomodoroTimer } from './components/PomodoroTimer';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <main className="app">
      <PomodoroTimer />
    </main>
  </React.StrictMode>,
);
