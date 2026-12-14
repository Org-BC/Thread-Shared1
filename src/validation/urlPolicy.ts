import { isIPv4, isIPv6 } from "node:net";
import { MAX_URL_LENGTH } from "../models/link.js";

export type UrlCheck =
  | { ok: true; url: string }
  | { ok: false; kind: "invalid" | "blocked"; message: string };

export interface UrlPolicyOptions {
  blockedHosts: string[];
  ownHost: string;
}

function isPrivateIPv4(host: string): boolean {
  const [a, b] = host.split(".").map(Number);
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 100 && b >= 64 && b <= 127)
  );
}

function isPrivateIPv6(host: string): boolean {
  const h = host.toLowerCase();
  if (h === "::" || h === "::1") return true;
  if (/^f[cd]/.test(h) || /^fe[89ab]/.test(h)) return true;
  const mapped = /^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/.exec(h);
  if (mapped) {
    const hi = parseInt(mapped[1], 16);
    const lo = parseInt(mapped[2], 16);
    return isPrivateIPv4(`${hi >> 8}.${hi & 255}.${lo >> 8}.${lo & 255}`);
  }
  return false;
}

function matchesHost(host: string, listed: string): boolean {
  return host === listed || host.endsWith("." + listed);
}

export function checkLongUrl(input: string, options: UrlPolicyOptions): UrlCheck {
  if (input.length > MAX_URL_LENGTH) {
    return { ok: false, kind: "invalid", message: `longUrl must be at most ${MAX_URL_LENGTH} characters` };
  }
  let parsed: URL;
  try {
    parsed = new URL(input);
  } catch {
    return { ok: false, kind: "invalid", message: "longUrl must be an absolute URL" };
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return { ok: false, kind: "invalid", message: "longUrl must use http or https" };
  }
  if (parsed.username || parsed.password) {
    return { ok: false, kind: "invalid", message: "longUrl must not contain credentials" };
  }
  const blocked = (message: string): UrlCheck => ({ ok: false, kind: "blocked", message });
  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, "").replace(/\.$/, "");

  if (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    (isIPv4(host) && isPrivateIPv4(host)) ||
    (isIPv6(host) && isPrivateIPv6(host))
  ) {
    return blocked("longUrl points to a local or private address");
  }
  if (options.blockedHosts.some((b) => matchesHost(host, b))) {
    return blocked("longUrl host is blocked");
  }
  if (host === options.ownHost.toLowerCase()) {
    return blocked("longUrl must not point to this service");
  }
  return { ok: true, url: parsed.href };
}
