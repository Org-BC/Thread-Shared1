import { Router } from "express";
import { HttpError } from "../middleware/errorHandler.js";
import {
  AliasTakenError,
  CodeGenerationError,
  type LinkService,
  NotFoundError,
} from "../services/linkService.js";
import { createLinkSchema } from "../validation/schemas.js";
import { checkLongUrl, type UrlPolicyOptions } from "../validation/urlPolicy.js";

export function linksRouter(service: LinkService, policy: UrlPolicyOptions, baseUrl: string): Router {
  const router = Router();

  router.post("/", (req, res) => {
    const parsed = createLinkSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new HttpError(400, "validation_error", "Invalid request", parsed.error.issues.map((i) => ({
        field: i.path.join("."),
        message: i.message,
      })));
    }
    const { longUrl, alias, expiresAt } = parsed.data;
    const check = checkLongUrl(longUrl, policy);
    if (!check.ok) {
      if (check.kind === "blocked") throw new HttpError(422, "url_blocked", check.message);
      throw new HttpError(400, "validation_error", "Invalid request", [{ field: "longUrl", message: check.message }]);
    }
    try {
      const link = service.create({ longUrl: check.url, alias, expiresAt });
      res.status(201).json({ ...link, shortUrl: `${baseUrl}/${link.code}` });
    } catch (e) {
      if (e instanceof RangeError) {
        throw new HttpError(400, "validation_error", "Invalid request", [
          { field: "expiresAt", message: "expiresAt must be in the future" },
        ]);
      }
      if (e instanceof AliasTakenError) throw new HttpError(409, "alias_taken", "Alias is already in use");
      if (e instanceof CodeGenerationError) {
        throw new HttpError(503, "code_generation_failed", "Could not generate a unique code, try again");
      }
      throw e;
    }
  });

  router.get("/:code/stats", (req, res) => {
    try {
      res.status(200).json(service.getStats(req.params.code));
    } catch (e) {
      if (e instanceof NotFoundError) throw new HttpError(404, "not_found", "Link not found");
      throw e;
    }
  });

  router.delete("/:code", (req, res) => {
    try {
      service.delete(req.params.code);
      res.status(204).end();
    } catch (e) {
      if (e instanceof NotFoundError) throw new HttpError(404, "not_found", "Link not found");
      throw e;
    }
  });

  return router;
}
