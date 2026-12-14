import { describe, expect, it } from "vitest";
import { buildBlocklist } from "./blocklist.js";
import { createLinkSchema } from "./schemas.js";
import { checkLongUrl } from "./urlPolicy.js";

const opts = { blockedHosts: buildBlocklist("evil.test"), ownHost: "localhost:3004".split(":")[0] + ".example" };

describe("checkLongUrl", () => {
  it("accepts and normalizes", () => {
    expect(checkLongUrl("https://Example.com", opts)).toEqual({ ok: true, url: "https://example.com/" });
  });
  it.each([
    ["javascript:alert(1)"],
    ["data:text/html,hi"],
    ["file:///etc/passwd"],
    ["ftp://example.com"],
    ["not a url"],
    ["https://user:pw@example.com"],
    ["https://example.com/" + "a".repeat(2048)],
  ])("rejects invalid %s", (u) => {
    const r = checkLongUrl(u, opts);
    expect(r.ok === false && r.kind).toBe("invalid");
  });
  it("accepts length 2048 exactly", () => {
    expect(checkLongUrl("https://a.com/" + "a".repeat(2048 - 14), opts).ok).toBe(true);
  });
  it.each([
    "http://localhost/",
    "http://foo.localhost/",
    "http://127.0.0.1/",
    "http://0x7f.1/",
    "http://10.1.2.3/",
    "http://172.16.0.1/",
    "http://192.168.1.1/",
    "http://169.254.169.254/latest",
    "http://0.0.0.0/",
    "http://[::1]/",
    "http://[::]/",
    "http://[fe80::1]/",
    "http://[fd00::1]/",
    "http://[::ffff:127.0.0.1]/",
    "http://printer.local/",
    "http://db.internal/",
    "https://bit.ly/abc",
    "https://sub.evil.test/",
    "https://evil.test/",
    "https://localhost.example/x",
  ])("blocks %s", (u) => {
    const r = checkLongUrl(u, opts);
    expect(r.ok === false && r.kind).toBe("blocked");
  });
  it("does not block lookalike hosts", () => {
    expect(checkLongUrl("https://notevil.test/", opts).ok).toBe(true);
    expect(checkLongUrl("https://8.8.8.8/", opts).ok).toBe(true);
  });
});

describe("createLinkSchema", () => {
  it("accepts valid input", () => {
    expect(createLinkSchema.safeParse({ longUrl: "https://a.com", alias: "my-link", expiresAt: "2030-01-01T00:00:00Z" }).success).toBe(true);
  });
  it.each([
    [{}],
    [{ longUrl: 5 }],
    [{ longUrl: "https://a.com", alias: "ab" }],
    [{ longUrl: "https://a.com", alias: "bad_alias" }],
    [{ longUrl: "https://a.com", alias: "api" }],
    [{ longUrl: "https://a.com", expiresAt: "tomorrow" }],
    [{ longUrl: "https://a.com", extra: 1 }],
  ])("rejects %j", (body) => {
    expect(createLinkSchema.safeParse(body).success).toBe(false);
  });
});
