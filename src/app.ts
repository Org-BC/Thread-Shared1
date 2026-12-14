import express from "express";
import { errorHandler, notFoundHandler } from "./middleware/errorHandler.js";
import { createRateLimiter } from "./middleware/rateLimiter.js";
import { linksRouter } from "./routes/links.js";
import { redirectRouter } from "./routes/redirect.js";
import type { Clock } from "./services/clock.js";
import type { CodeGenerator } from "./services/codeGenerator.js";
import { LinkService } from "./services/linkService.js";
import { buildBlocklist } from "./validation/blocklist.js";

export interface AppConfig {
  baseUrl: string;
  blockedHosts?: string;
  trustProxy?: boolean;
  createLimit?: number;
  generalLimit?: number;
  windowMs?: number;
}

export interface AppDeps {
  clock: Clock;
  generateCode: CodeGenerator;
  config: AppConfig;
}

export function createApp({ clock, generateCode, config }: AppDeps): express.Express {
  const baseUrl = config.baseUrl.replace(/\/+$/, "");
  const service = new LinkService(clock, generateCode);
  const windowMs = config.windowMs ?? 60_000;
  const isCreate = (req: express.Request) => req.method === "POST" && req.path === "/api/links";

  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", config.trustProxy ?? false);

  app.get("/health", (_req, res) => void res.status(200).json({ status: "ok" }));

  app.use(createRateLimiter({ limit: config.createLimit ?? 10, windowMs, applies: isCreate }, clock));
  app.use(createRateLimiter({ limit: config.generalLimit ?? 120, windowMs, applies: (r) => !isCreate(r) }, clock));
  app.use(express.json({ limit: "10kb" }));

  const policy = { blockedHosts: buildBlocklist(config.blockedHosts), ownHost: new URL(baseUrl).hostname };
  app.use("/api/links", linksRouter(service, policy, baseUrl));
  app.use(redirectRouter(service));
  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
