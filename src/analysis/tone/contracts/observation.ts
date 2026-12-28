/**
 * Tone observation and evidence DTOs.
 *
 * Model evidence spans stay segment-relative until validated against source
 * text; `EvidenceSpan` carries the mapped absolute review-view coordinates.
 */
import { z } from "zod";
import { SectionFunctionSchema } from "../../structure/types";
import { ToneDimensionIdSchema } from "./dimensions";
import { ObservedValueSchema, type ObservedValue } from "./observedFields";

export const ConfidenceLabelSchema = z.enum(["low", "moderate", "high"]);
export type ConfidenceLabel = z.infer<typeof ConfidenceLabelSchema>;

export const OBSERVATION_ORIGINS = ["measured", "model", "hybrid"] as const;
export const ObservationOriginSchema = z.enum(OBSERVATION_ORIGINS);
export type ObservationOrigin = z.infer<typeof ObservationOriginSchema>;

export const EvidenceSpanSchema = z
  .object({
    segmentId: z.string().trim().min(1),
    documentStart: z.number().int().nonnegative(),
    documentEnd: z.number().int().nonnegative(),
    analysisTextStart: z.number().int().nonnegative(),
    analysisTextEnd: z.number().int().nonnegative(),
    excerpt: z.string().max(160),
  })
  .strict()
  .refine(
    (span) =>
      span.documentStart <= span.documentEnd && span.analysisTextStart <= span.analysisTextEnd,
    {
      message: "EvidenceSpan offsets must be ordered",
      path: ["documentStart"],
    },
  );
export type EvidenceSpan = z.infer<typeof EvidenceSpanSchema>;

export const ModelEvidenceSpanSchema = z
  .object({
    segmentId: z.string().trim().min(1),
    start: z.number().int().nonnegative(),
    end: z.number().int().nonnegative(),
    excerpt: z.string().max(160),
  })
  .strict()
  .refine((span) => span.start <= span.end, {
    message: "ModelEvidenceSpan.start must be <= ModelEvidenceSpan.end",
    path: ["start"],
  });
export type ModelEvidenceSpan = z.infer<typeof ModelEvidenceSpanSchema>;

export interface ObservedDimension<V = ObservedValue> {
  readonly dimension: z.infer<typeof ToneDimensionIdSchema>;
  readonly values: readonly V[];
  readonly applicable: boolean;
  readonly origin: ObservationOrigin;
  readonly confidence: ConfidenceLabel;
  readonly evidence: readonly ModelEvidenceSpan[];
  /** What the model said where it disagreed with a measured value that was kept. */
  readonly disputed?: readonly V[] | undefined;
}

export function createObservedDimensionSchema<V extends z.ZodTypeAny>(valueSchema: V) {
  return z
    .object({
      dimension: ToneDimensionIdSchema,
      values: z.array(valueSchema).default([]),
      applicable: z.boolean(),
      origin: ObservationOriginSchema,
      confidence: ConfidenceLabelSchema,
      evidence: z.array(ModelEvidenceSpanSchema).default([]),
      disputed: z.array(valueSchema).optional(),
    })
    .strict();
}

export const ObservedDimensionSchema = createObservedDimensionSchema(ObservedValueSchema);

export const SegmentObservationSchema = z
  .object({
    segmentId: z.string().trim().min(1),
    sectionId: z.string().trim().min(1),
    sectionFunction: SectionFunctionSchema,
    textHash: z.string().trim().min(1),
    dimensions: z.array(ObservedDimensionSchema).default([]),
    unparseable: z.boolean().optional(),
  })
  .strict();
export type SegmentObservation = z.infer<typeof SegmentObservationSchema>;

export const ProfileDimensionSchema = z
  .object({
    dimension: ToneDimensionIdSchema,
    values: z.array(z.unknown()).default([]),
    origin: ObservationOriginSchema,
    confidence: ConfidenceLabelSchema,
  })
  .strict();
export type ProfileDimension = z.infer<typeof ProfileDimensionSchema>;

export const SectionProfileSchema = z
  .object({
    sectionId: z.string().trim().min(1),
    sectionFunction: SectionFunctionSchema,
    observedWords: z.number().int().nonnegative(),
    sufficientEvidence: z.boolean(),
    dimensions: z.array(ProfileDimensionSchema).default([]),
  })
  .strict();
export type SectionProfile = z.infer<typeof SectionProfileSchema>;

export const DocumentProfileSchema = z
  .object({
    observedWords: z.number().int().nonnegative(),
    dimensions: z.array(ProfileDimensionSchema).default([]),
  })
  .strict();
export type DocumentProfile = z.infer<typeof DocumentProfileSchema>;
