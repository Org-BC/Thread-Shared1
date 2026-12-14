import { z } from "zod";
import { ALIAS_PATTERN, RESERVED_ALIASES } from "../models/link.js";

export const createLinkSchema = z
  .object({
    longUrl: z.string(),
    alias: z
      .string()
      .regex(ALIAS_PATTERN, "alias must be 3-30 letters, digits or hyphens")
      .refine((a) => !RESERVED_ALIASES.includes(a.toLowerCase()), "alias is reserved")
      .optional(),
    expiresAt: z.string().datetime({ message: "expiresAt must be an ISO date-time" }).optional(),
  })
  .strict();

export type CreateLinkInput = z.infer<typeof createLinkSchema>;
