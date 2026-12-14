import type { Link } from "../models/link.js";
import { type Clock, normalizeIso } from "./clock.js";
import type { CodeGenerator } from "./codeGenerator.js";

export class AliasTakenError extends Error {}
export class NotFoundError extends Error {}
export class ExpiredError extends Error {}
export class CodeGenerationError extends Error {}

export interface LinkStats extends Link {
  expired: boolean;
}

const MAX_ATTEMPTS = 5;

export class LinkService {
  private links = new Map<string, Link>();

  constructor(
    private clock: Clock,
    private generateCode: CodeGenerator,
  ) {}

  create(input: { longUrl: string; alias?: string; expiresAt?: string }): Link {
    const now = this.clock.now();
    if (input.expiresAt !== undefined && Date.parse(input.expiresAt) <= now.getTime()) {
      throw new RangeError("expiresAt must be in the future");
    }
    let code: string | undefined;
    if (input.alias !== undefined) {
      if (this.links.has(input.alias)) throw new AliasTakenError("alias already in use");
      code = input.alias;
    } else {
      for (let i = 0; i < MAX_ATTEMPTS; i++) {
        const candidate = this.generateCode();
        if (!this.links.has(candidate)) {
          code = candidate;
          break;
        }
      }
      if (code === undefined) throw new CodeGenerationError("could not generate a unique code");
    }
    const link: Link = {
      code,
      longUrl: input.longUrl,
      createdAt: now.toISOString(),
      expiresAt: input.expiresAt === undefined ? null : normalizeIso(input.expiresAt),
      clicks: 0,
    };
    this.links.set(code, link);
    return { ...link };
  }

  private isExpired(link: Link): boolean {
    return link.expiresAt !== null && Date.parse(link.expiresAt) <= this.clock.now().getTime();
  }

  private get(code: string): Link {
    const link = this.links.get(code);
    if (!link) throw new NotFoundError("link not found");
    return link;
  }

  resolve(code: string): string {
    const link = this.get(code);
    if (this.isExpired(link)) throw new ExpiredError("link expired");
    link.clicks += 1;
    return link.longUrl;
  }

  getStats(code: string): LinkStats {
    const link = this.get(code);
    return { ...link, expired: this.isExpired(link) };
  }

  delete(code: string): void {
    this.get(code);
    this.links.delete(code);
  }
}
