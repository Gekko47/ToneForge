/**
 * Resolution options and re-check contracts for one review item (v2 §3.2).
 *
 * A resolution is offered only when its action can run. A disabled option must
 * state why in visible text (`disabledReason`) so no control is a silent dead
 * end; apply/replace/suggest carry the preview they promise; a suggest option
 * lives only inside the replacement panel (`parent: "replace"`).
 */
import { z } from "zod";
import { ItemStatusSchema } from "./statuses";

export const RESOLUTION_KINDS = [
  "apply",
  "replace",
  "suggest",
  "edit",
  "decide",
  "acknowledge",
  "notIssue",
  "updateStandard",
] as const;
export const ResolutionKindSchema = z.enum(RESOLUTION_KINDS);
export type ResolutionKind = z.infer<typeof ResolutionKindSchema>;

export const RESOLUTION_NEEDS = ["aiConsent", "semanticConsent", "hostSelection"] as const;
export const ResolutionNeedSchema = z.enum(RESOLUTION_NEEDS);
export type ResolutionNeed = z.infer<typeof ResolutionNeedSchema>;

export const ChangePreviewSchema = z
  .object({
    before: z.string(),
    after: z.string(),
    note: z.string().trim().min(1).optional(),
  })
  .strict();
export type ChangePreview = z.infer<typeof ChangePreviewSchema>;

/** One occurrence a style resolution can only describe, not change automatically. */
export const ManualEditSchema = z
  .object({
    before: z.string(),
    location: z.string().trim().min(1),
    reason: z.string().trim().min(1),
  })
  .strict();
export type ManualEdit = z.infer<typeof ManualEditSchema>;

export interface RecheckOutcome {
  status: z.infer<typeof ItemStatusSchema>;
  note?: string;
}
export const RecheckOutcomeSchema = z
  .object({
    status: ItemStatusSchema,
    note: z.string().trim().min(1).optional(),
  })
  .strict();

function isFunction(value: unknown): boolean {
  return typeof value === "function";
}

const PreviewSchema = z.custom<() => Promise<ChangePreview>>(isFunction, {
  message: "Resolution preview must be a function returning ChangePreview",
});

const RecheckRunSchema = z.custom<() => Promise<RecheckOutcome>>(isFunction, {
  message: "Local re-check must be a function returning RecheckOutcome",
});

export const ResolutionOptionSchema = z
  .object({
    /** Offered from the More menu, not as a button. */
    overflow: z.boolean().optional(),
    id: z.string().trim().min(1),
    kind: ResolutionKindSchema,
    parent: z.literal("replace").optional(),
    label: z.string().trim().min(1),
    description: z.string().trim().min(1),
    enabled: z.boolean(),
    disabledReason: z.string().trim().min(1).optional(),
    preview: PreviewSchema.optional(),
    needs: z.array(ResolutionNeedSchema).optional(),
    /** True for a Style group choice that selects before Apply. */
    choice: z.boolean().optional(),
    /** True when this option is the group's preselected primary action. */
    preselected: z.boolean().optional(),
    /** True when pressing this preselected option applies in one press. */
    oneClick: z.boolean().optional(),
    /** Occurrences this option can only describe for manual editing. */
    manual: z.array(ManualEditSchema).optional(),
  })
  .strict()
  .superRefine((resolution, context) => {
    if (!resolution.enabled && resolution.disabledReason === undefined) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["disabledReason"],
        message: "A disabled resolution must state why",
      });
    }
    if (
      (resolution.kind === "apply" ||
        resolution.kind === "replace" ||
        resolution.kind === "suggest") &&
      resolution.preview === undefined
    ) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["preview"],
        message: `A ${resolution.kind} resolution must carry a preview`,
      });
    }
    if (resolution.kind === "suggest" && resolution.parent !== "replace") {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["parent"],
        message: "A suggest resolution must declare parent: replace",
      });
    }
  });
export type ResolutionOption = z.infer<typeof ResolutionOptionSchema>;

export const RecheckSpecSchema = z.discriminatedUnion("mode", [
  z.object({ mode: z.literal("live") }).strict(),
  z
    .object({
      mode: z.literal("local"),
      run: RecheckRunSchema,
    })
    .strict(),
  z
    .object({
      mode: z.literal("model"),
      segmentIds: z.array(z.string().trim().min(1)).min(1),
    })
    .strict(),
]);
export type RecheckSpec = z.infer<typeof RecheckSpecSchema>;
