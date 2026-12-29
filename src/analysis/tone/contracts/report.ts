/**
 * Tone report and coverage contracts.
 *
 * Coverage is explicit: what was read, sampled, skipped, failed, unparseable
 * or capped. There is no overall score or confidence aggregate.
 */
import { z } from "zod";
import { SectionFunctionOriginSchema, SectionFunctionSchema } from "../../structure/types";
import { ToneBaselineSchema } from "./baseline";
import { ToneDimensionIdSchema } from "./dimensions";
import { ToneIssueSchema } from "./issue";

export const ToneReportSectionSchema = z
  .object({
    id: z.string().trim().min(1),
    heading: z.string(),
    level: z.number().int().nonnegative(),
    path: z.array(z.string()).default([]),
    function: SectionFunctionSchema,
    functionOrigin: SectionFunctionOriginSchema,
    /** Descriptive-only differences: shown on the section strip, never as issues. */
    differsIn: z.array(ToneDimensionIdSchema).default([]),
    /** False when the section held too little text to say how it reads. */
    assessed: z.boolean().default(false),
    observedTone: z.array(z.string().trim().min(1)).default([]),
  })
  .strict();
export type ToneReportSection = z.infer<typeof ToneReportSectionSchema>;

const countMap = z.record(z.string(), z.number().int().nonnegative()).default({});

/** Why part of the document was not judged. The page holds the wording. */
export const TONE_LIMITATION_CODES = [
  "cancelled",
  "sampled",
  "too_short",
  "send_failed",
  "answer_unreadable",
  "quote_not_found",
  "answer_cut_short",
  "minor_not_listed",
  "not_checked_again",
  "measurement_kept",
  "statements_not_read",
] as const;

export const ToneLimitationSchema = z
  .object({
    code: z.enum(TONE_LIMITATION_CODES),
    /** How many passages, answers, quotes or differences it affected. */
    count: z.number().int().positive(),
  })
  .strict();
export type ToneLimitation = z.infer<typeof ToneLimitationSchema>;

export const ToneCoverageSchema = z
  .object({
    complete: z.boolean().default(false),
    eligibleCharacters: z.number().int().nonnegative().default(0),
    excludedCharacters: z.number().int().nonnegative().default(0),
    excludedByReason: countMap,
    eligibleSegments: z.number().int().nonnegative().default(0),
    segmentsProfiled: z.number().int().nonnegative().default(0),
    segmentsCached: z.number().int().nonnegative().default(0),
    segmentsFailed: z.number().int().nonnegative().default(0),
    segmentsUnparseable: z.number().int().nonnegative().default(0),
    segmentsSampled: z.number().int().nonnegative().default(0),
    adjudicationsRun: z.number().int().nonnegative().default(0),
    adjudicationsSkipped: z.number().int().nonnegative().default(0),
    adjudicationsCapped: z.number().int().nonnegative().default(0),
    adjudicationsDismissed: z.number().int().nonnegative().default(0),
    sectionsWithUnknownFunction: z.number().int().nonnegative().default(0),
    sectionsOmitted: z.number().int().nonnegative().default(0),
    edgePairCoverageLimited: z.boolean().default(false),
    noDominantBaseline: z.array(ToneDimensionIdSchema).default([]),
    limitations: z.array(ToneLimitationSchema).default([]),
  })
  .strict();
export type ToneCoverage = z.infer<typeof ToneCoverageSchema>;

export const ToneReportSummarySchema = z
  .object({
    total: z.number().int().nonnegative().default(0),
    byDimension: countMap,
    bySeverity: z
      .object({
        high: z.number().int().nonnegative().default(0),
        medium: z.number().int().nonnegative().default(0),
        low: z.number().int().nonnegative().default(0),
        informational: z.number().int().nonnegative().default(0),
      })
      .default({ high: 0, medium: 0, low: 0, informational: 0 }),
    byClassification: z
      .object({
        profile_departure: z.number().int().nonnegative().default(0),
        internal_departure: z.number().int().nonnegative().default(0),
        possible_departure: z.number().int().nonnegative().default(0),
        intentional_or_expected: z.number().int().nonnegative().default(0),
      })
      .default({
        profile_departure: 0,
        internal_departure: 0,
        possible_departure: 0,
        intentional_or_expected: 0,
      }),
  })
  .strict();
export type ToneReportSummary = z.infer<typeof ToneReportSummarySchema>;

export const ToneReportLimitsSchema = z.record(
  z.string().trim().min(1),
  z.union([z.number(), z.string(), z.boolean()]),
);
export type ToneReportLimits = z.infer<typeof ToneReportLimitsSchema>;

export const ToneReportSchema = z
  .object({
    revision: z.string().trim().min(1),
    baseline: ToneBaselineSchema,
    /** Plain words for the overview: what is expected and how the document reads. */
    expectedTone: z.array(z.string().trim().min(1)).default([]),
    observedTone: z.array(z.string().trim().min(1)).default([]),
    sections: z.array(ToneReportSectionSchema).default([]),
    coverage: ToneCoverageSchema.prefault({}),
    issues: z.array(ToneIssueSchema).default([]),
    summary: ToneReportSummarySchema.prefault({}),
    limits: ToneReportLimitsSchema.default({}),
    timingsMs: z.record(z.string(), z.number().nonnegative()).default({}),
  })
  .strict();
export type ToneReport = z.infer<typeof ToneReportSchema>;
