import { describe, expect, it } from "vitest";
import { randomCodeGenerator } from "./codeGenerator.js";

describe("randomCodeGenerator", () => {
  it("returns 7 letters/digits and varies", () => {
    const seen = new Set<string>();
    for (let i = 0; i < 500; i++) {
      const c = randomCodeGenerator();
      expect(c).toMatch(/^[A-Za-z0-9]{7}$/);
      seen.add(c);
    }
    expect(seen.size).toBe(500);
  });
});
