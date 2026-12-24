/** What a finding carries to the reader (Batch 49 / W5.4). */
import { z } from "zod";

export const VerdictClassSchema = z.enum(["conflict", "differs", "possible", "explained"]);
export type VerdictClass = z.infer<typeof VerdictClassSchema>;

const RangeSchema = z.object({ start: z.number().int().min(0), end: z.number().int().min(0) });

export const ComparisonLocationSchema = z.object({
  section: z.string(),
  excerpt: z.string().max(240),
  nodeIds: z.array(z.string()),
  range: RangeSchema,
  evidenceBasis: z.string().optional(),
});
export type ComparisonLocation = z.infer<typeof ComparisonLocationSchema>;

export const ComparisonPositionSchema = z.object({
  value: z.string(),
  count: z.number().int().min(1),
  outlier: z.boolean(),
  locations: z.array(ComparisonLocationSchema).max(5),
});
export type ComparisonPosition = z.infer<typeof ComparisonPositionSchema>;

export const ComparisonCheckSchema = z.object({
  label: z.string(),
  result: z.enum(["passed", "failed", "not_applicable"]),
});

export const ComparisonViewSchema = z.object({
  verdictClass: VerdictClassSchema,
  confidence: z.object({ level: z.enum(["high", "low"]), sentence: z.string() }),
  headline: z.string(),
  subject: z.string(),
  predicate: z.string(),
  positions: z.array(ComparisonPositionSchema),
  clusterSize: z.number().int().min(0),
  majorityCount: z.number().int().min(1).optional(),
  checks: z.array(ComparisonCheckSchema),
  decision: z.object({ needed: z.boolean(), question: z.string().optional() }),
  nextStep: z.string(),
});
export type ComparisonView = z.infer<typeof ComparisonViewSchema>;

/** A difference that was considered and not raised. Not a finding. */
export const ExplainedDifferenceSchema = z.object({
  reason: z.string(),
  left: ComparisonLocationSchema,
  right: ComparisonLocationSchema,
});
export type ExplainedDifference = z.infer<typeof ExplainedDifferenceSchema>;
