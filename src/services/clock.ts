export interface Clock {
  now(): Date;
}

export function normalizeIso(iso: string): string {
  return new Date(iso).toISOString();
}

export const systemClock: Clock = {
  now: () => new Date(),
};

export class FakeClock implements Clock {
  private ms: number;

  constructor(start: string | number = "2025-01-01T00:00:00.000Z") {
    this.ms = typeof start === "string" ? Date.parse(start) : start;
  }

  now(): Date {
    return new Date(this.ms);
  }

  set(iso: string): void {
    this.ms = Date.parse(iso);
  }

  advance(milliseconds: number): void {
    this.ms += milliseconds;
  }
}
