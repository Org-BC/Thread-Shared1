import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";
import { createApp } from "./app.js";
import { FakeClock } from "./services/clock.js";

let clock: FakeClock;
let codes: string[];
let counter = 0;
let app: ReturnType<typeof createApp>;

function make(extra = {}) {
  return createApp({
    clock,
    generateCode: () => codes.shift() ?? `gen${++counter}`,
    config: { baseUrl: "http://short.test/", generalLimit: 1000, createLimit: 1000, ...extra },
  });
}

beforeEach(() => {
  clock = new FakeClock("2025-01-01T00:00:00.000Z");
  codes = [];
  app = make();
});

describe("POST /api/links", () => {
  it("creates 201 with shortUrl", async () => {
    codes = ["abcdefg"];
    const r = await request(app).post("/api/links").send({ longUrl: "https://example.com/a?b=1" });
    expect(r.status).toBe(201);
    expect(r.body).toEqual({
      code: "abcdefg",
      longUrl: "https://example.com/a?b=1",
      createdAt: "2025-01-01T00:00:00.000Z",
      expiresAt: null,
      clicks: 0,
      shortUrl: "http://short.test/abcdefg",
    });
  });
  it("uses alias and returns 409 on duplicate", async () => {
    const body = { longUrl: "https://example.com/", alias: "my-alias" };
    expect((await request(app).post("/api/links").send(body)).body.code).toBe("my-alias");
    const r = await request(app).post("/api/links").send({ ...body, longUrl: "https://other.com/" });
    expect(r.status).toBe(409);
    expect(r.body.error.code).toBe("alias_taken");
    const stats = await request(app).get("/api/links/my-alias/stats");
    expect(stats.body.longUrl).toBe("https://example.com/");
  });
  it.each([
    [{ longUrl: "https://a.com", alias: "x" }],
    [{ longUrl: "https://a.com", alias: "api" }],
    [{ longUrl: "https://a.com", expiresAt: "garbage" }],
    [{ longUrl: "https://a.com", expiresAt: "2024-12-31T00:00:00Z" }],
    [{ longUrl: "https://a.com", expiresAt: "2025-01-01T00:00:00.000Z" }],
    [{ longUrl: "https://a.com", extra: true }],
    [{}],
    [{ longUrl: 5 }],
    [{ longUrl: "javascript:alert(1)" }],
    [{ longUrl: "ftp://a.com" }],
    [{ longUrl: "https://u:p@a.com" }],
    [{ longUrl: "https://a.com/" + "a".repeat(2048) }],
  ])("returns 400 for %j", async (body) => {
    const r = await request(app).post("/api/links").send(body);
    expect(r.status).toBe(400);
    expect(r.body.error.code).toBe("validation_error");
    expect(Array.isArray(r.body.error.details)).toBe(true);
  });
  it("returns 400 for malformed JSON", async () => {
    const r = await request(app).post("/api/links").set("Content-Type", "application/json").send("{bad");
    expect(r.status).toBe(400);
  });
  it("returns 413 for large bodies", async () => {
    const r = await request(app).post("/api/links").send({ longUrl: "https://a.com/", pad: "x".repeat(11_000) });
    expect(r.status).toBe(413);
  });
  it.each([
    "http://localhost/x",
    "http://127.0.0.1/",
    "http://169.254.169.254/latest/meta-data",
    "http://[::1]/",
    "http://short.test/abc",
    "https://bit.ly/abc",
  ])("returns 422 for %s", async (longUrl) => {
    const r = await request(app).post("/api/links").send({ longUrl });
    expect(r.status).toBe(422);
    expect(r.body.error.code).toBe("url_blocked");
  });
  it("honours BLOCKED_HOSTS", async () => {
    const a = make({ blockedHosts: "bad.test" });
    expect((await request(a).post("/api/links").send({ longUrl: "https://x.bad.test/" })).status).toBe(422);
  });
  it("returns 503 when the generator keeps colliding", async () => {
    const a = createApp({ clock, generateCode: () => "same", config: { baseUrl: "http://short.test" } });
    await request(a).post("/api/links").send({ longUrl: "https://a.com/", alias: "same" });
    const r = await request(a).post("/api/links").send({ longUrl: "https://b.com/" });
    expect(r.status).toBe(503);
    expect((await request(a).get("/same")).headers.location).toBe("https://a.com/");
  });
  it("retries once on a forced collision", async () => {
    codes = ["dup1234", "dup1234", "new1234"];
    await request(app).post("/api/links").send({ longUrl: "https://a.com/" });
    const r = await request(app).post("/api/links").send({ longUrl: "https://b.com/" });
    expect(r.status).toBe(201);
    expect(r.body.code).toBe("new1234");
  });
});

describe("redirect and stats", () => {
  it("redirects 302, counts clicks, not stats calls", async () => {
    await request(app).post("/api/links").send({ longUrl: "https://example.com/", alias: "goo" });
    const r = await request(app).get("/goo");
    expect(r.status).toBe(302);
    expect(r.headers.location).toBe("https://example.com/");
    expect(r.headers["cache-control"]).toBe("no-store");
    await request(app).get("/goo");
    await request(app).get("/api/links/goo/stats");
    const s = await request(app).get("/api/links/goo/stats");
    expect(s.status).toBe(200);
    expect(s.body).toEqual({
      code: "goo",
      longUrl: "https://example.com/",
      createdAt: "2025-01-01T00:00:00.000Z",
      expiresAt: null,
      clicks: 2,
      expired: false,
    });
  });
  it("is case-sensitive and 404s unknown codes", async () => {
    await request(app).post("/api/links").send({ longUrl: "https://example.com/", alias: "Case" });
    expect((await request(app).get("/case")).status).toBe(404);
    expect((await request(app).get("/Case")).status).toBe(302);
    expect((await request(app).get("/api/links/nope/stats")).status).toBe(404);
  });
  it("returns 410 after expiry without counting, stats still work", async () => {
    await request(app).post("/api/links").send({ longUrl: "https://example.com/", alias: "soon", expiresAt: "2025-01-01T01:00:00Z" });
    await request(app).get("/soon");
    clock.advance(3_600_000);
    const r = await request(app).get("/soon");
    expect(r.status).toBe(410);
    expect(r.body.error.code).toBe("link_expired");
    const s = await request(app).get("/api/links/soon/stats");
    expect(s.body.expired).toBe(true);
    expect(s.body.clicks).toBe(1);
  });
});

describe("DELETE /api/links/:code", () => {
  it("deletes with 204 then 404s", async () => {
    await request(app).post("/api/links").send({ longUrl: "https://example.com/", alias: "del" });
    expect((await request(app).delete("/api/links/del")).status).toBe(204);
    expect((await request(app).get("/del")).status).toBe(404);
    expect((await request(app).get("/api/links/del/stats")).status).toBe(404);
    expect((await request(app).delete("/api/links/del")).status).toBe(404);
    expect((await request(app).post("/api/links").send({ longUrl: "https://a.com/", alias: "del" })).status).toBe(201);
  });
});

describe("misc", () => {
  it("health is ok and unlimited", async () => {
    const a = make({ generalLimit: 1 });
    for (let i = 0; i < 3; i++) expect((await request(a).get("/health")).body).toEqual({ status: "ok" });
  });
  it("unknown route gives JSON 404", async () => {
    const r = await request(app).get("/a/b/c");
    expect(r.status).toBe(404);
    expect(r.body.error.code).toBe("not_found");
  });
  it("rate limits creation at 10 per minute and general at 120", async () => {
    const a = make({ createLimit: 10, generalLimit: 3 });
    for (let i = 0; i < 10; i++) {
      expect((await request(a).post("/api/links").send({ longUrl: "https://a.com/" })).status).toBe(201);
    }
    const r = await request(a).post("/api/links").send({ longUrl: "https://a.com/" });
    expect(r.status).toBe(429);
    expect(r.headers["retry-after"]).toBe("60");
    for (let i = 0; i < 3; i++) await request(a).get("/api/links/x/stats");
    expect((await request(a).get("/api/links/x/stats")).status).toBe(429);
    clock.advance(60_000);
    expect((await request(a).get("/api/links/x/stats")).status).toBe(404);
  });
  it("ignores X-Forwarded-For unless trusted", async () => {
    const a = make({ generalLimit: 1 });
    await request(a).get("/zz").set("X-Forwarded-For", "9.9.9.9");
    expect((await request(a).get("/zz").set("X-Forwarded-For", "8.8.8.8")).status).toBe(429);
  });
});
