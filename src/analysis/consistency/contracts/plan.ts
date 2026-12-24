import { z } from "zod";

/**
 * The DecisionPlan: what the decision model is asked, and nothing else.
 *
 * The plan compiler projects each unresolved pair down to the facets the
 * deterministic resolver could not settle, so the model sees only the
 * questions it is needed for and only the state relevant to them. A
 * general-model fallback never consumes a DecisionPlan (D4): the plan is
 * typed for the decision role, and feeding it to a general model would be a
 * different review wearing this one's provenance.
 */

/**
 * The context a question may ask for (original §23).
 *
 * A question requests context by name; the engine retrieves only what was
 * requested, index-first, and never appends the whole report. The vocabulary
 * lives here so the plan contract owns it and the decision layer maps to it.
 */
export const ContextRequestSchema = z.enum([
  "CTX-SURROUNDING-PARAGRAPHS",
  "CTX-EVENT-HISTORY",
  "CTX-PROGRAMME-HISTORY",
  "CTX-TERM-DEFINITION",
  "CTX-RELATED-CLAIMS",
  "CTX-VALUATION-BASIS",
  "CTX-MEASUREMENT-BASIS",
  "CTX-REFERENCE-CONTENT",
  "CTX-SECTION-SUMMARY",
]);

/**
 * The context-request kind.
 *
 * Named `ContextRequestKind`, not `ContextRequest`, because
 * `decision/contextExpansion.ts` already owns a `ContextRequest` — the
 * retrieval request that pairs a kind with a candidate and parameters. This is
 * the vocabulary; that is the retrieval instruction.
 */
export type ContextRequestKind = z.infer<typeof ContextRequestSchema>;

/** One typed question: binary, choice, or score. */
export const DecisionQuestionSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("binary"),
    id: z.string().trim().min(1),
    prompt: z.string().trim().min(1),
    subjectId: z.string().trim().min(1),
    requestedContext: z.array(ContextRequestSchema).default([]),
  }),
  z.object({
    kind: z.literal("choice"),
    id: z.string().trim().min(1),
    prompt: z.string().trim().min(1),
    subjectId: z.string().trim().min(1),
    options: z.array(z.string().trim().min(1)).min(2),
    requestedContext: z.array(ContextRequestSchema).default([]),
  }),
  z.object({
    kind: z.literal("score"),
    id: z.string().trim().min(1),
    prompt: z.string().trim().min(1),
    subjectId: z.string().trim().min(1),
    min: z.number(),
    max: z.number(),
    requestedContext: z.array(ContextRequestSchema).default([]),
  }),
]);

export type DecisionQuestion = z.infer<typeof DecisionQuestionSchema>;

const ProjectedDateSchema = z.object({
  iso: z.string(),
  raw: z.string(),
  coarse: z.boolean(),
  year: z.number().int().optional(),
  month: z.number().int().optional(),
  day: z.number().int().optional(),
});

const ProjectedDateRangeSchema = z.object({
  start: ProjectedDateSchema.optional(),
  end: ProjectedDateSchema.optional(),
});

const ProjectedPartySchema = z.object({
  id: z.string(),
  name: z.string(),
  role: z.string().optional(),
});

/** Projected state for one claim in a DecisionPlan. */
export const ProjectedClaimStateSchema = z.object({
  claimId: z.string().trim().min(1),
  predicate: z.string().trim().min(1),
  subjectIds: z.array(z.string()),
  eventIds: z.array(z.string()),
  programmeIds: z.array(z.string()),
  objectIds: z.array(z.string()).default([]),
  workItemIds: z.array(z.string()).default([]),
  documentRefIds: z.array(z.string()).default([]),
  programme: z
    .object({
      type: z.string(),
      identifier: z.string().optional(),
      title: z.string().optional(),
      revision: z.string().optional(),
      statusDate: ProjectedDateSchema.optional(),
      dataDate: ProjectedDateSchema.optional(),
      source: z.string().optional(),
    })
    .optional(),
  values: z.array(
    z.object({
      raw: z.string(),
      normalized: z.number().optional(),
      unit: z.string().optional(),
      currency: z.string().optional(),
    }),
  ),
  dates: z.array(
    z.object({
      role: z.string(),
      date: ProjectedDateSchema,
    }),
  ),
  scope: z.object({ kind: z.string(), description: z.string().optional() }),
  scenario: z
    .object({
      type: z.string(),
      description: z.string().optional(),
      owner: ProjectedPartySchema.optional(),
    })
    .optional(),
  attribution: z.string().optional(),
  qualifiers: z.array(z.string()),
  contractualBasis: z
    .array(
      z.object({
        reference: z.string(),
        clause: z.string().optional(),
        text: z.string().optional(),
      }),
    )
    .default([]),
  evidence: z
    .object({
      exactText: z.string(),
      paragraphId: z.string(),
      sectionId: z.string().optional(),
      sectionPath: z.array(z.string()).default([]),
    })
    .optional(),
  evidenceBasis: z.array(z.object({ anchorId: z.string(), role: z.string() })),
  delay: z
    .object({
      criticality: z.string().optional(),
      excusability: z.string().optional(),
      compensability: z.string().optional(),
      concurrency: z.string().optional(),
      prolongation: z.string().optional(),
      disruption: z.string().optional(),
      durationText: z.string().optional(),
      durationDays: z.number().optional(),
      durationBasis: z.string().optional(),
      analysisMethod: z.string().optional(),
      criticalPath: z.string().optional(),
      affectedActivities: z.array(z.string()).optional(),
      cause: z.string().optional(),
      effect: z.string().optional(),
      programmeBasis: z.string().optional(),
      analysisWindow: ProjectedDateRangeSchema.optional(),
      floatDays: z.number().optional(),
      completionImpact: z.string().optional(),
    })
    .optional(),
  quantum: z
    .object({
      headType: z.string().optional(),
      costType: z.string().optional(),
      amount: z.number().optional(),
      currency: z.string().optional(),
      baseDate: ProjectedDateSchema.optional(),
      basis: z.string().optional(),
      escalation: z.string().optional(),
      valuationPeriod: ProjectedDateRangeSchema.optional(),
      quantity: z.number().optional(),
      unit: z.string().optional(),
      rate: z.number().optional(),
      valuationMethod: z.string().optional(),
      gross: z.number().optional(),
      net: z.number().optional(),
      tax: z.number().optional(),
      overhead: z.number().optional(),
      profit: z.number().optional(),
      calculationSources: z.array(z.string()).optional(),
    })
    .optional(),
  causation: z
    .object({
      assertedCause: z.string().optional(),
      assertedEffect: z.string().optional(),
      basis: z.string().optional(),
    })
    .optional(),
  responsibility: z
    .object({
      party: ProjectedPartySchema.optional(),
      allocation: z.string().optional(),
      basis: z.string().optional(),
    })
    .optional(),
});

export type ProjectedClaimState = z.infer<typeof ProjectedClaimStateSchema>;

/** Projected state for a candidate pair. */
export const ProjectedCandidateStateSchema = z.object({
  candidateId: z.string().trim().min(1),
  checkId: z.string().trim().min(1),
  /** For a section subject: its heading, with its promise when stated. */
  promise: z.string().optional(),
  left: ProjectedClaimStateSchema,
  right: ProjectedClaimStateSchema,
  diff: z.object({
    matches: z.array(z.object({ field: z.string(), value: z.string() })),
    differences: z.array(z.object({ field: z.string(), left: z.string(), right: z.string() })),
    unknowns: z.array(z.object({ field: z.string(), reason: z.string() })),
  }),
  deterministicAnswers: z.array(
    z.object({ question: z.string(), holds: z.boolean(), reason: z.string() }),
  ),
  unresolvedQuestions: z.array(z.object({ question: z.string(), reason: z.string() })),
});

export type ProjectedCandidateState = z.infer<typeof ProjectedCandidateStateSchema>;

/**
 * Context retrieved for one candidate during the single expansion pass.
 *
 * Populated only on the second pass, and only with what the unanswered
 * questions asked for — never the whole report (original §23 rule 3).
 */
export const ExpandedContextSchema = z.object({
  candidateId: z.string().trim().min(1),
  kind: ContextRequestSchema,
  content: z.string(),
});

export type ExpandedContext = z.infer<typeof ExpandedContextSchema>;

/** The compiled plan for one run. */
export const DecisionPlanSchema = z.object({
  revision: z.string().trim().min(1),
  questions: z.array(DecisionQuestionSchema),
  /** Projected state for each unresolved candidate. */
  projectedStates: z.array(ProjectedCandidateStateSchema),
  /** Budgets the run must not exceed. */
  budget: z.object({
    maxQuestions: z.number().int().min(1),
    maxExpansions: z.number().int().min(0),
  }),
  /** Whether exact statement text may be sent (D13 opt-out, per-run). */
  allowUnredacted: z.boolean().default(false),
  /** Context retrieved for the single expansion pass. Empty on the first pass. */
  expandedContext: z.array(ExpandedContextSchema).default([]),
});

export type DecisionPlan = z.infer<typeof DecisionPlanSchema>;
