import { Router } from "express";
import { HttpError } from "../middleware/errorHandler.js";
import { ExpiredError, type LinkService, NotFoundError } from "../services/linkService.js";

export function redirectRouter(service: LinkService): Router {
  const router = Router();

  router.get("/:code", (req, res) => {
    try {
      const url = service.resolve(req.params.code);
      res.setHeader("Cache-Control", "no-store");
      res.redirect(302, url);
    } catch (e) {
      if (e instanceof NotFoundError) throw new HttpError(404, "not_found", "Link not found");
      if (e instanceof ExpiredError) throw new HttpError(410, "link_expired", "Link has expired");
      throw e;
    }
  });

  return router;
}
