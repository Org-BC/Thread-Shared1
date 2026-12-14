import { describe, expect, it } from "vitest";
import { FakeClock, systemClock } from "./clock.js";

describe("clock", () => {
  it("fake clock is controllable", () => {
    const c = new FakeClock("2025-01-01T00:00:00.000Z");
    c.advance(1500);
    expect(c.now().toISOString()).toBe("2025-01-01T00:00:01.500Z");
    c.set("2030-01-01T00:00:00.000Z");
    expect(c.now().getUTCFullYear()).toBe(2030);
  });
  it("system clock returns a date", () => {
    expect(systemClock.now()).toBeInstanceOf(Date);
  });
});
