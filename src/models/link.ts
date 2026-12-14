export interface Link {
  code: string;
  longUrl: string;
  createdAt: string;
  expiresAt: string | null;
  clicks: number;
}

export const ALIAS_PATTERN = /^[A-Za-z0-9-]{3,30}$/;
export const RESERVED_ALIASES = ["api", "health", "docs"];
export const MAX_URL_LENGTH = 2048;
