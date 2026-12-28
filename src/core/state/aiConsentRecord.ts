/**
 * Metadata-only consent record for the AI features (ADR-0163, ADR-0203).
 *
 * Each feature keeps the latest grant or revoke as `{ action, at, via }`. The
 * record holds no document text, is never a gate (the persisted boolean flags
 * remain the gates), and is parsed strictly on every load so a malformed record
 * is discarded rather than trusted.
 */
import { z } from "zod";

export const AI_CONSENT_FEATURES = [
  "semanticReview",
  "consistencyReview",
  "toneReview",
  "earlierReview",
] as const;
export type AiFeature = (typeof AI_CONSENT_FEATURES)[number];

export const AiConsentEntrySchema = z
  .object({
    action: z.enum(["granted", "revoked"]),
    at: z.string().datetime(),
    via: z.enum(["settings", "run-panel"]),
  })
  .strict();
export type AiConsentEntry = z.infer<typeof AiConsentEntrySchema>;

/** Feature keys only; unknown fields fail strict parsing. */
export const AiConsentRecordSchema = z
  .object({
    semanticReview: AiConsentEntrySchema.optional(),
    consistencyReview: AiConsentEntrySchema.optional(),
    toneReview: AiConsentEntrySchema.optional(),
    earlierReview: AiConsentEntrySchema.optional(),
  })
  .strict();
export type AiConsentRecord = z.infer<typeof AiConsentRecordSchema>;

/** Parse a stored record strictly; anything malformed becomes `{}`. */
export function parseAiConsentRecord(raw: unknown): AiConsentRecord {
  if (raw === undefined) return {};
  const parsed = AiConsentRecordSchema.safeParse(raw);
  return parsed.success ? parsed.data : {};
}
