import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";

const doc = parse(readFileSync(new URL("../docs/openapi.yaml", import.meta.url), "utf8"));

describe("openapi.yaml", () => {
  it("is OpenAPI 3.0", () => {
    expect(doc.openapi).toMatch(/^3\.0\./);
  });
  it("documents every route of the app", () => {
    const ops = Object.entries(doc.paths).flatMap(([p, item]) =>
      Object.keys(item as object).map((m) => `${m.toUpperCase()} ${p}`),
    );
    expect(ops.sort()).toEqual(
      ["DELETE /api/links/{code}", "GET /api/links/{code}/stats", "GET /health", "GET /{code}", "POST /api/links"].sort(),
    );
  });
  it("documents all status codes", () => {
    const codes = new Set<string>();
    for (const item of Object.values(doc.paths)) {
      for (const op of Object.values(item as Record<string, { responses: object }>)) {
        Object.keys(op.responses).forEach((c) => codes.add(c));
      }
    }
    for (const c of ["200", "201", "204", "302", "400", "404", "409", "410", "413", "422", "429", "503"]) {
      expect(codes.has(c)).toBe(true);
    }
  });
});
