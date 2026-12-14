import { beforeEach, describe, expect, it } from "vitest";
import { FakeClock } from "./clock.js";
import {
  AliasTakenError,
  CodeGenerationError,
  ExpiredError,
  LinkService,
  NotFoundError,
} from "./linkService.js";

let clock: FakeClock;
let seq: string[];
let svc: LinkService;

beforeEach(() => {
  clock = new FakeClock("2025-01-01T00:00:00.000Z");
  seq = [];
  svc = new LinkService(clock, () => seq.shift() ?? "fallback");
});

describe("LinkService", () => {
  it("creates with generated code", () => {
    seq = ["abc1234"];
    const l = svc.create({ longUrl: "https://a.com/" });
    expect(l).toEqual({ code: "abc1234", longUrl: "https://a.com/", createdAt: "2025-01-01T00:00:00.000Z", expiresAt: null, clicks: 0 });
  });
  it("uses alias and rejects duplicates, case-sensitive", () => {
    svc.create({ longUrl: "https://a.com/", alias: "promo" });
    expect(() => svc.create({ longUrl: "https://b.com/", alias: "promo" })).toThrow(AliasTakenError);
    expect(svc.create({ longUrl: "https://b.com/", alias: "Promo" }).code).toBe("Promo");
    expect(svc.getStats("promo").longUrl).toBe("https://a.com/");
  });
  it("rejects past expiry", () => {
    expect(() => svc.create({ longUrl: "https://a.com/", expiresAt: "2025-01-01T00:00:00.000Z" })).toThrow(RangeError);
  });
  it("retries on collision then succeeds", () => {
    seq = ["same", "same", "same", "other"];
    svc.create({ longUrl: "https://a.com/" });
    expect(svc.create({ longUrl: "https://b.com/" }).code).toBe("other");
  });
  it("fails after 5 collisions without overwriting", () => {
    seq = ["same"];
    svc.create({ longUrl: "https://a.com/" });
    const gen = new LinkService(clock, () => "same");
    gen.create({ longUrl: "https://a.com/", alias: "same" });
    expect(() => gen.create({ longUrl: "https://b.com/" })).toThrow(CodeGenerationError);
    expect(gen.getStats("same").longUrl).toBe("https://a.com/");
  });
  it("counts clicks and expires at the boundary", () => {
    seq = ["c1"];
    svc.create({ longUrl: "https://a.com/", expiresAt: "2025-01-01T00:01:00.000Z" });
    expect(svc.resolve("c1")).toBe("https://a.com/");
    clock.advance(59_999);
    svc.resolve("c1");
    clock.advance(1);
    expect(() => svc.resolve("c1")).toThrow(ExpiredError);
    const s = svc.getStats("c1");
    expect(s.clicks).toBe(2);
    expect(s.expired).toBe(true);
  });
  it("stats do not count clicks; unknown is not found", () => {
    seq = ["c1"];
    svc.create({ longUrl: "https://a.com/" });
    svc.getStats("c1");
    expect(svc.getStats("c1").clicks).toBe(0);
    expect(() => svc.resolve("nope")).toThrow(NotFoundError);
    expect(() => svc.getStats("nope")).toThrow(NotFoundError);
  });
  it("deletes and allows re-creation", () => {
    svc.create({ longUrl: "https://a.com/", alias: "gone" });
    svc.delete("gone");
    expect(() => svc.delete("gone")).toThrow(NotFoundError);
    expect(() => svc.resolve("gone")).toThrow(NotFoundError);
    expect(svc.create({ longUrl: "https://b.com/", alias: "gone" }).clicks).toBe(0);
  });
});
