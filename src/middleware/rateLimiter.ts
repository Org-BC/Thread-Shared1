import type { NextFunction, Request, Response } from "express";
import type { Clock } from "../services/clock.js";

export interface RateLimiterOptions {
  limit: number;
  windowMs: number;
  /** Return false to skip limiting for a request. */
  applies?: (req: Request) => boolean;
}

export function createRateLimiter(options: RateLimiterOptions, clock: Clock) {
  const entries = new Map<string, { count: number; windowStart: number }>();
  let lastSweep = clock.now().getTime();

  return (req: Request, res: Response, next: NextFunction): void => {
    if (options.applies && !options.applies(req)) return next();
    const now = clock.now().getTime();

    if (now - lastSweep >= options.windowMs) {
      for (const [ip, e] of entries) if (now - e.windowStart >= options.windowMs) entries.delete(ip);
      lastSweep = now;
    }

    const ip = req.ip ?? req.socket.remoteAddress ?? "unknown";
    let entry = entries.get(ip);
    if (!entry || now - entry.windowStart >= options.windowMs) {
      entry = { count: 0, windowStart: now };
      entries.set(ip, entry);
    }
    const resetSeconds = Math.max(1, Math.ceil((entry.windowStart + options.windowMs - now) / 1000));
    res.setHeader("RateLimit-Limit", String(options.limit));

    if (entry.count >= options.limit) {
      res.setHeader("RateLimit-Remaining", "0");
      res.setHeader("RateLimit-Reset", String(resetSeconds));
      res.setHeader("Retry-After", String(resetSeconds));
      res.status(429).json({ error: { code: "rate_limited", message: "Too many requests" } });
      return;
    }
    entry.count += 1;
    res.setHeader("RateLimit-Remaining", String(options.limit - entry.count));
    res.setHeader("RateLimit-Reset", String(resetSeconds));
    next();
  };
}
