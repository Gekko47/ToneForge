/**
 * The one review item view-model every lens presents (v2 §3.2).
 *
 * It is a pure view-model, never persisted. The schema is the runtime home of
 * the invariants that prevent dead ends: at least one resolution, every
 * disabled resolution explained, a preview on every apply/replace/suggest
 * resolution, suggests only inside the replacement panel, a re-check spec
 * present, and passages trimmed to a 240-character excerpt.
 */
import { z } from "zod";
import { EngineIdSchema } from "./statuses";
import { RecheckSpecSchema, ResolutionOptionSchema } from "./resolutions";

export { EngineIdSchema, STANDARD_DECISIONS, ITEM_STATUSES } from "./statuses";
export {
  ChangePreviewSchema,
  ManualEditSchema,
  RecheckSpecSchema,
  ResolutionOptionSchema,
  type ChangePreview,
  type ManualEdit,
  type RecheckOutcome,
  type RecheckSpec,
  type ResolutionKind,
  type ResolutionNeed,
  type ResolutionOption,
} from "./resolutions";

export const PASSAGE_ROLES = ["this", "compared", "other"] as const;
export const PassageRoleSchema = z.enum(PASSAGE_ROLES);
export type PassageRole = z.infer<typeof PassageRoleSchema>;

export const REVIEW_PRIORITIES = ["high", "medium", "low", "info"] as const;
export const ReviewPrioritySchema = z.enum(REVIEW_PRIORITIES);
export type ReviewPriority = z.infer<typeof ReviewPrioritySchema>;

export const CONFIDENCE_LEVELS = ["low", "moderate", "high"] as const;
export const ConfidenceSchema = z.enum(CONFIDENCE_LEVELS);
export type Confidence = z.infer<typeof ConfidenceSchema>;

export const LocatorRefSchema = z
  .object({
    section: z.string().trim().min(1).optional(),
    sectionPath: z.array(z.string().trim().min(1)).optional(),
    nodeId: z.string().trim().min(1).optional(),
    paragraphIndex: z.number().int().nonnegative().optional(),
    startOffset: z.number().int().nonnegative().optional(),
    endOffset: z.number().int().nonnegative().optional(),
    label: z.string().trim().min(1).optional(),
  })
  .passthrough();
export type LocatorRef = z.infer<typeof LocatorRefSchema>;

export const MAX_PASSAGE_EXCERPT = 240;

export const ReviewPassageSchema = z
  .object({
    role: PassageRoleSchema,
    label: z.string().trim().min(1),
    excerpt: z
      .string()
      .max(
        MAX_PASSAGE_EXCERPT,
        `Passage excerpt must be at most ${MAX_PASSAGE_EXCERPT} characters`,
      ),
    locator: LocatorRefSchema,
  })
  .strict();
export type ReviewPassage = z.infer<typeof ReviewPassageSchema>;

export const ItemRefSchema = z
  .object({
    engine: EngineIdSchema,
    itemId: z.string().trim().min(1),
    headline: z.string().trim().min(1).optional(),
    label: z.string().trim().min(1).optional(),
  })
  .passthrough();
export type ItemRef = z.infer<typeof ItemRefSchema>;

export const DetailRowSchema = z
  .object({
    label: z.string().trim().min(1),
    value: z.string().trim().min(1),
  })
  .strict();
export const DetailBlockSchema = z
  .object({
    title: z.string().trim().min(1).optional(),
    text: z.string().trim().min(1).optional(),
    rows: z.array(DetailRowSchema).optional(),
  })
  .passthrough();
export type DetailBlock = z.infer<typeof DetailBlockSchema>;

/** Where the tray lists an item, when a lens groups its queue. */
export const ItemSectionSchema = z
  .object({ title: z.string().trim().min(1), collapsed: z.boolean() })
  .strict();

/** A lens's comparison of the positions taken, already in plain words. */
export const ItemComparisonSchema = z
  .object({
    banner: z.string().trim().min(1),
    confidence: z.string().trim().min(1),
    positions: z.array(
      z
        .object({
          value: z.string().trim().min(1),
          count: z.string().trim().min(1),
          basis: z.string().trim().min(1).optional(),
        })
        .strict(),
    ),
    alsoStated: z.string().trim().min(1).optional(),
    checks: z.array(
      z
        .object({
          label: z.string().trim().min(1),
          result: z.enum(["passed", "failed", "not_applicable"]),
        })
        .strict(),
    ),
  })
  .strict();
export type ItemComparison = z.infer<typeof ItemComparisonSchema>;

export const ReviewItemSchema = z
  .object({
    key: z.string().trim().min(1),
    engine: EngineIdSchema,
    itemClass: z.string().trim().min(1),
    priority: ReviewPrioritySchema,
    confidence: ConfidenceSchema.optional(),
    headline: z.string().trim().min(1),
    summary: z.string().trim().min(1),
    whyItMatters: z.string().trim().min(1).optional(),
    passages: z.array(ReviewPassageSchema).default([]),
    resolutions: z
      .array(ResolutionOptionSchema)
      .min(1, "A review item must offer at least one resolution"),
    recheck: RecheckSpecSchema,
    related: z.array(ItemRefSchema).default([]),
    details: DetailBlockSchema.optional(),
    section: ItemSectionSchema.optional(),
    comparison: ItemComparisonSchema.optional(),
  })
  .strict();
export type ReviewItem = z.infer<typeof ReviewItemSchema>;
