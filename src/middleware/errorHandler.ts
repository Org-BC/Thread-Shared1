import type { ErrorRequestHandler, RequestHandler } from "express";

export class HttpError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public details?: unknown[],
  ) {
    super(message);
  }
}

export const notFoundHandler: RequestHandler = (_req, res) => {
  res.status(404).json({ error: { code: "not_found", message: "Route not found" } });
};

export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof HttpError) {
    res.status(err.status).json({
      error: { code: err.code, message: err.message, ...(err.details ? { details: err.details } : {}) },
    });
    return;
  }
  const type = (err as { type?: string } | null)?.type;
  if (type === "entity.too.large") {
    res.status(413).json({ error: { code: "payload_too_large", message: "Request body too large" } });
    return;
  }
  if (type === "entity.parse.failed" || type === "encoding.unsupported") {
    res.status(400).json({ error: { code: "invalid_json", message: "Request body is not valid JSON" } });
    return;
  }
  res.status(500).json({ error: { code: "internal_error", message: "Internal server error" } });
};
