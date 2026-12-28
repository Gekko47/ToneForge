/**
 * Shared structural DTOs for Style, Tone and Substance.
 *
 * Types only in this batch: the builder arrives in Batch 14. Section functions
 * live here because they are a shared structural vocabulary, not owned by one
 * engine.
 */
import { z } from "zod";
import { DocumentNodeSchema } from "../../core/domain/DocumentSnapshot";

export const SECTION_FUNCTIONS = [
  "title_cover",
  "executive_summary",
  "introduction",
  "instructions",
  "background",
  "chronology",
  "methodology",
  "evidence_considered",
  "analysis",
  "findings",
  "discussion",
  "opinion",
  "limitations_assumptions",
  "conclusions",
  "recommendations",
  "responses_to_questions",
  "appendices",
  "references",
  "tables_data",
  "unknown",
  "mixed",
] as const;

export const SectionFunctionSchema = z.enum(SECTION_FUNCTIONS);
export type SectionFunction = z.infer<typeof SectionFunctionSchema>;

export const SectionFunctionOriginSchema = z.enum([
  "heading",
  "inherited",
  "position",
  "unknown",
  "author",
]);
export type SectionFunctionOrigin = z.infer<typeof SectionFunctionOriginSchema>;

export const FIXED_EXCLUSION_REASONS = [
  "header",
  "footer",
  "footnote",
  "endnote",
  "comment",
  "textBox",
  "shape",
  "smartArt",
  "image",
  "table",
  "tableCell",
  "caption",
  "heading",
  "empty",
] as const;

export const ExclusionReasonSchema = z.union([
  z.enum(FIXED_EXCLUSION_REASONS),
  z
    .string()
    .trim()
    .regex(/^style:.+$/, "style exclusions use the style:<name> form"),
]);
export type ExclusionReason = z.infer<typeof ExclusionReasonSchema>;

export const OffsetRangeSchema = z
  .object({
    start: z.number().int().nonnegative(),
    end: z.number().int().nonnegative(),
  })
  .strict()
  .refine((range) => range.start <= range.end, {
    message: "OffsetRange.start must be <= OffsetRange.end",
    path: ["start"],
  });
export type OffsetRange = z.infer<typeof OffsetRangeSchema>;

export const SectionNodeSchema = z
  .object({
    id: z.string().trim().min(1),
    title: z.string(),
    level: z.number().int().nonnegative(),
    path: z.array(z.string()).default([]),
    parentId: z.string().trim().min(1).nullable(),
    blockIds: z.array(z.string().trim().min(1)).default([]),
  })
  .strict();
export type SectionNode = z.infer<typeof SectionNodeSchema>;

export const StructuralBlockEligibilitySchema = z
  .object({
    eligible: z.boolean(),
    reasons: z.array(ExclusionReasonSchema).default([]),
  })
  .strict();

export const StructuralBlockSchema = z
  .object({
    nodeId: z.string().trim().min(1),
    kind: DocumentNodeSchema.shape.type,
    text: z.string(),
    textHash: z.string().trim().min(1),
    documentStart: z.number().int().nonnegative(),
    documentEnd: z.number().int().nonnegative(),
    analysisWindowOverlap: OffsetRangeSchema.nullable().default(null),
    eligibility: StructuralBlockEligibilitySchema,
    maskedRanges: z.array(OffsetRangeSchema).default([]),
  })
  .strict();
export type StructuralBlock = z.infer<typeof StructuralBlockSchema>;

export const DocumentStructureSchema = z
  .object({
    sections: z.array(SectionNodeSchema).default([]),
    blocks: z.array(StructuralBlockSchema).default([]),
    unmappableNodeIds: z.array(z.string().trim().min(1)).default([]),
  })
  .strict();
export type DocumentStructure = z.infer<typeof DocumentStructureSchema>;
