/**
 * Tone issue DTOs.
 *
 * Classification values are the occurrence-level vocabulary from the Style
 * contract; `comparedWith` records whether the baseline is the document or the
 * profile. A model suggestion is never a replacement command: the explanation
 * rejects the planner's replacement-quote phrasing.
 */
import { z } from "zod";
import { SectionFunctionSchema } from "../../structure/types";
import { BaselineOriginSchema } from "./baseline";
import { ToneDimensionIdSchema } from "./dimensions";
import { ConfidenceLabelSchema, EvidenceSpanSchema } from "./observation";

const QUOTED_REPLACEMENT_PATTERNS: readonly RegExp[] = [
  /Use\s+[“"']([^”"']+)[”"']\s+instead/i,
  /Replace\s+.*?\s+with\s+[“"']([^”"']+)[”"']/i,
  /Change\s+.*?\s+to\s+[“"']([^”"']+)[”"']/i,
];

export const ToneSeveritySchema = z.enum(["high", "medium", "low", "informational"]);
export type ToneSeverity = z.infer<typeof ToneSeveritySchema>;

export const ToneClassificationSchema = z.enum([
  "profile_departure",
  "internal_departure",
  "possible_departure",
  "intentional_or_expected",
]);
export type ToneClassification = z.infer<typeof ToneClassificationSchema>;

export const ToneComparedWithSchema = z.enum(["document", "profile"]);
export type ToneComparedWith = z.infer<typeof ToneComparedWithSchema>;

export const ToneAdjudicationStatusSchema = z.enum([
  "confirmed",
  "downgraded",
  "dismissed",
  "not_run",
]);

export const ToneIssueAdjudicationSchema = z
  .object({
    status: ToneAdjudicationStatusSchema,
    reason: z.string().trim().min(1).optional(),
  })
  .strict();
export type ToneIssueAdjudication = z.infer<typeof ToneIssueAdjudicationSchema>;

export const ToneIssueBaselineSchema = z
  .object({
    origin: BaselineOriginSchema,
    label: z.string().trim().min(1),
    sectionId: z.string().trim().min(1).optional(),
  })
  .strict();

export const ToneIssueObservedSchema = z
  .object({
    label: z.string().trim().min(1),
    sectionId: z.string().trim().min(1),
    sectionFunction: SectionFunctionSchema,
  })
  .strict();

export const ToneIssuePresentationSchema = z
  .object({
    headline: z.string().trim().min(1).max(120),
    description: z.string().trim().min(1).max(300),
    whyItMatters: z.string().trim().min(1).max(200),
    reviewPrompts: z.array(z.string().trim().min(1).max(160)).min(2).max(3),
    source: z.enum(["template", "model"]),
    /** Template wording, safe to persist when `headline` is model-written. */
    templateHeadline: z.string().trim().min(1).max(120).optional(),
  })
  .strict();
export type ToneIssuePresentation = z.infer<typeof ToneIssuePresentationSchema>;

export const ToneIssueSchema = z
  .object({
    id: z.string().trim().min(1),
    dimension: ToneDimensionIdSchema,
    subcategory: z.string().trim().min(1),
    classification: ToneClassificationSchema,
    severity: ToneSeveritySchema,
    confidence: ConfidenceLabelSchema,
    baseline: ToneIssueBaselineSchema,
    observed: ToneIssueObservedSchema,
    evidence: z.array(EvidenceSpanSchema).min(1).max(4),
    comparisonEvidence: z.array(EvidenceSpanSchema).max(2).default([]),
    comparedWith: ToneComparedWithSchema,
    explanation: z.string().trim().min(1).max(400),
    caveats: z.array(z.string().trim().min(1)).default([]),
    adjudication: ToneIssueAdjudicationSchema,
    presentation: ToneIssuePresentationSchema,
    relatedIssueIds: z.array(z.string().trim().min(1)).default([]),
  })
  .strict()
  .refine(
    (issue) => !QUOTED_REPLACEMENT_PATTERNS.some((pattern) => pattern.test(issue.explanation)),
    {
      message: "ToneIssue.explanation must not use replacement-quote phrasing",
      path: ["explanation"],
    },
  );
export type ToneIssue = z.infer<typeof ToneIssueSchema>;

/** Findings about single sentences. Each quote is part of the finding, not an example of it. */
export type StatementKind = "opinionAsFact" | "certaintySwap";
