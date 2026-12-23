import type { Phase, Settings } from '../models/types';

export interface Notifier {
  /** Alert the user that `endedPhase` finished, honouring the settings. Never throws. */
  phaseEnded(endedPhase: Phase, settings: Pick<Settings, 'notificationsEnabled' | 'soundEnabled'>): void;
  /** Ask the browser for notification permission. Resolves to true when granted. */
  requestPermission(): Promise<boolean>;
}

const MESSAGES: Record<Phase, { title: string; body: string }> = {
  focus: { title: 'Focus session complete', body: 'Time for a break.' },
  shortBreak: { title: 'Break over', body: 'Ready for the next focus session?' },
  longBreak: { title: 'Long break over', body: 'Ready for the next focus session?' },
};

type AudioContextCtor = typeof AudioContext;

function getNotificationApi(): typeof Notification | undefined {
  return typeof Notification === 'undefined' ? undefined : Notification;
}

function getAudioContextCtor(): AudioContextCtor | undefined {
  const w = globalThis as unknown as { AudioContext?: AudioContextCtor; webkitAudioContext?: AudioContextCtor };
  return w.AudioContext ?? w.webkitAudioContext;
}

function showNotification(phase: Phase): void {
  const api = getNotificationApi();
  if (!api || api.permission !== 'granted') return;
  const { title, body } = MESSAGES[phase];
  new api(title, { body });
}

function playBeep(): void {
  const Ctor = getAudioContextCtor();
  if (!Ctor) return;
  const ctx = new Ctor();
  const oscillator = ctx.createOscillator();
  const gain = ctx.createGain();
  oscillator.type = 'sine';
  oscillator.frequency.value = 880;
  gain.gain.setValueAtTime(0.2, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.6);
  oscillator.connect(gain);
  gain.connect(ctx.destination);
  oscillator.start();
  oscillator.stop(ctx.currentTime + 0.6);
  oscillator.onended = () => void ctx.close().catch(() => undefined);
}

export const browserNotifier: Notifier = {
  phaseEnded(endedPhase, settings) {
    if (settings.notificationsEnabled) {
      try {
        showNotification(endedPhase);
      } catch {
        // Unsupported or blocked: continue silently.
      }
    }
    if (settings.soundEnabled) {
      try {
        playBeep();
      } catch {
        // Autoplay blocked or no audio: continue silently.
      }
    }
  },

  async requestPermission() {
    const api = getNotificationApi();
    if (!api) return false;
    try {
      if (api.permission === 'granted') return true;
      if (api.permission === 'denied') return false;
      return (await api.requestPermission()) === 'granted';
    } catch {
      return false;
    }
  },
};
