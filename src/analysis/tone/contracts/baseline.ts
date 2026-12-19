/**
 * Tone baseline DTOs.
 *
 * The document's own behaviour is inferred first; profile, governance pins and
 * presets are origins recorded per dimension. The request no longer asks the
 * user to choose a mode (v2 §3.5, ADR-0166).
 */
import { z } from "zod";
import { TONE_DIMENSION_IDS, type ToneDimensionId } from "./dimensions";

export const BASELINE_MODES = ["profile", "preset", "inferred"] as const;
export const BaselineModeSchema = z.enum(BASELINE_MODES);
export type BaselineMode = z.infer<typeof BaselineModeSchema>;

export const BASELINE_ORIGINS = ["inferred", "profile", "governance_pin", "preset"] as const;
export const BaselineOriginSchema = z.enum(BASELINE_ORIGINS);
export type BaselineOrigin = z.infer<typeof BaselineOriginSchema>;

export const TONE_PRESET_IDS = ["expert_report", "technical_report", "legal_submission"] as const;
export const TonePresetIdSchema = z.enum(TONE_PRESET_IDS);
export type TonePresetId = z.infer<typeof TonePresetIdSchema>;

export const ToneBaselineSchema = z
  .object({
    mode: BaselineModeSchema,
    origin: BaselineOriginSchema,
    perDimension: z.record(z.string(), BaselineOriginSchema).default({}),
  })
  .strict()
  .refine(
    (baseline) =>
      Object.keys(baseline.perDimension).every((id) =>
        TONE_DIMENSION_IDS.includes(id as ToneDimensionId),
      ),
    {
      message: "perDimension keys must be ToneDimensionId values",
      path: ["perDimension"],
    },
  );
export type ToneBaseline = z.infer<typeof ToneBaselineSchema>;
