import { browserNotifier } from './notifier';

const notificationCtor = vi.fn();
const beepStart = vi.fn();
const audioCtor = vi.fn();

function installNotification(permission: NotificationPermission, requestResult: NotificationPermission = permission) {
  class FakeNotification {
    static permission = permission;
    static requestPermission = vi.fn(async () => requestResult);
    constructor(title: string, options?: NotificationOptions) {
      notificationCtor(title, options);
    }
  }
  vi.stubGlobal('Notification', FakeNotification);
  return FakeNotification;
}

function installAudio() {
  class FakeAudioContext {
    currentTime = 0;
    destination = {};
    constructor() {
      audioCtor();
    }
    createOscillator() {
      return { type: '', frequency: { value: 0 }, connect: vi.fn(), start: beepStart, stop: vi.fn(), onended: null };
    }
    createGain() {
      return { gain: { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() }, connect: vi.fn() };
    }
    close = vi.fn(async () => undefined);
  }
  vi.stubGlobal('AudioContext', FakeAudioContext);
}

beforeEach(() => {
  notificationCtor.mockClear();
  beepStart.mockClear();
  audioCtor.mockClear();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('phaseEnded', () => {
  it('shows a notification and plays a sound when both are enabled and allowed', () => {
    installNotification('granted');
    installAudio();
    browserNotifier.phaseEnded('focus', { notificationsEnabled: true, soundEnabled: true });
    expect(notificationCtor).toHaveBeenCalledWith('Focus session complete', expect.any(Object));
    expect(beepStart).toHaveBeenCalledTimes(1);
  });

  it('does nothing when both are disabled', () => {
    installNotification('granted');
    installAudio();
    browserNotifier.phaseEnded('shortBreak', { notificationsEnabled: false, soundEnabled: false });
    expect(notificationCtor).not.toHaveBeenCalled();
    expect(audioCtor).not.toHaveBeenCalled();
  });

  it('skips the notification when permission is not granted', () => {
    installNotification('denied');
    installAudio();
    browserNotifier.phaseEnded('focus', { notificationsEnabled: true, soundEnabled: true });
    expect(notificationCtor).not.toHaveBeenCalled();
    expect(beepStart).toHaveBeenCalled();
  });

  it('does not throw when notifications and audio are unsupported', () => {
    vi.stubGlobal('Notification', undefined);
    vi.stubGlobal('AudioContext', undefined);
    vi.stubGlobal('webkitAudioContext', undefined);
    expect(() => browserNotifier.phaseEnded('longBreak', { notificationsEnabled: true, soundEnabled: true })).not.toThrow();
  });

  it('does not throw when the browser APIs throw', () => {
    vi.stubGlobal(
      'Notification',
      class {
        static permission = 'granted';
        constructor() {
          throw new Error('blocked');
        }
      },
    );
    vi.stubGlobal(
      'AudioContext',
      class {
        constructor() {
          throw new Error('autoplay');
        }
      },
    );
    expect(() => browserNotifier.phaseEnded('focus', { notificationsEnabled: true, soundEnabled: true })).not.toThrow();
  });
});

describe('requestPermission', () => {
  it('asks the browser and returns true when granted', async () => {
    const api = installNotification('default', 'granted');
    await expect(browserNotifier.requestPermission()).resolves.toBe(true);
    expect(api.requestPermission).toHaveBeenCalled();
  });

  it('returns false when denied by the user', async () => {
    installNotification('default', 'denied');
    await expect(browserNotifier.requestPermission()).resolves.toBe(false);
  });

  it('does not ask again when already granted or denied', async () => {
    const granted = installNotification('granted');
    await expect(browserNotifier.requestPermission()).resolves.toBe(true);
    expect(granted.requestPermission).not.toHaveBeenCalled();
    const denied = installNotification('denied');
    await expect(browserNotifier.requestPermission()).resolves.toBe(false);
    expect(denied.requestPermission).not.toHaveBeenCalled();
  });

  it('returns false when unsupported', async () => {
    vi.stubGlobal('Notification', undefined);
    await expect(browserNotifier.requestPermission()).resolves.toBe(false);
  });
});
