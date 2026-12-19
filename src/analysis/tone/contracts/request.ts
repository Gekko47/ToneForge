/**
 * Tone review request contract.
 *
 * Both consent gates are literal-true: the persisted `toneReviewConsent` and
 * the transient per-run `allowUnredacted` confirmation minted only by Send.
 * `allowUnredacted` is never persisted. There is no `baselineMode`: the
 * document-first baseline is always computed and the profile is an overlay.
 */
import { z } from "zod";
import { TonePresetIdSchema } from "./baseline";

export const ToneReviewScopeSchema = z.enum(["quick", "full"]);
export type ToneReviewScope = z.infer<typeof ToneReviewScopeSchema>;

export const ToneReviewOverlaySchema = z
  .object({
    profile: z.boolean(),
  })
  .strict();
export type ToneReviewOverlay = z.infer<typeof ToneReviewOverlaySchema>;

export const ToneReviewRequestSchema = z
  .object({
    toneReviewConsent: z.literal(true),
    allowUnredacted: z.literal(true),
    scope: ToneReviewScopeSchema,
    presetId: TonePresetIdSchema.optional(),
    overlay: ToneReviewOverlaySchema,
  })
  .strict();
export type ToneReviewRequest = z.infer<typeof ToneReviewRequestSchema>;
