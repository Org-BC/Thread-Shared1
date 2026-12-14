import express from "express";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { FakeClock } from "../services/clock.js";
import { createRateLimiter } from "./rateLimiter.js";

function build(clock: FakeClock) {
  const app = express();
  app.set("trust proxy", true);
  app.use(createRateLimiter({ limit: 2, windowMs: 60_000 }, clock));
  app.get("/", (_req, res) => void res.send("ok"));
  return app;
}

describe("rate limiter", () => {
  it("limits, sets headers, and resets after the window", async () => {
    const clock = new FakeClock();
    const app = build(clock);
    const r1 = await request(app).get("/");
    expect(r1.status).toBe(200);
    expect(r1.headers["ratelimit-limit"]).toBe("2");
    expect(r1.headers["ratelimit-remaining"]).toBe("1");
    await request(app).get("/");
    const r3 = await request(app).get("/");
    expect(r3.status).toBe(429);
    expect(r3.headers["retry-after"]).toBe("60");
    expect(r3.body.error.code).toBe("rate_limited");
    clock.advance(60_000);
    expect((await request(app).get("/")).status).toBe(200);
  });
  it("counts IPs separately", async () => {
    const app = build(new FakeClock());
    await request(app).get("/").set("X-Forwarded-For", "1.1.1.1");
    await request(app).get("/").set("X-Forwarded-For", "1.1.1.1");
    expect((await request(app).get("/").set("X-Forwarded-For", "1.1.1.1")).status).toBe(429);
    expect((await request(app).get("/").set("X-Forwarded-For", "2.2.2.2")).status).toBe(200);
  });
  it("skips requests when applies returns false", async () => {
    const clock = new FakeClock();
    const app = express();
    app.use(createRateLimiter({ limit: 1, windowMs: 1000, applies: () => false }, clock));
    app.get("/", (_req, res) => void res.send("ok"));
    await request(app).get("/");
    expect((await request(app).get("/")).status).toBe(200);
  });
  it("cleans up old entries without breaking later requests", async () => {
    const clock = new FakeClock();
    const app = build(clock);
    await request(app).get("/").set("X-Forwarded-For", "3.3.3.3");
    clock.advance(120_000);
    const r = await request(app).get("/").set("X-Forwarded-For", "4.4.4.4");
    expect(r.headers["ratelimit-remaining"]).toBe("1");
  });
});
