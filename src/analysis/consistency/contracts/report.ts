import { z } from "zod";
import { ArgumentReportSchema } from "./argument";
import { ComparisonViewSchema, ExplainedDifferenceSchema } from "./comparison";
import { XCoverageCategorySchema } from "./coverageCategories";
import { ConsistencyCheckIdSchema } from "./checkIds";
import { ConsistencyVerdictSchema } from "./verdict";
import { DOutcomeSchema } from "./evaluation";

export const ConsistencyVerificationSchema = z.object({
  tier: z.enum(["direct", "second_model", "possible"]),
  confidence: z.enum(["high", "low"]),
  label: z.string().trim().min(1),
});

/**
 * One issue in the finished report.
 *
 * The shape is stable across the replacement: the UI and the findings pipeline
 * read `checkId`, `confidence`, `actionable`, `evidence`, `nodeIds`, `ranges`,
 * `suggestedText` and `suggestedNodeId`, and the bridge maps this to a
 * `Finding` preserving `kind: "consistency"`.
 *
 * Consistency issues are advisory-only. The engine never names a faulty side
 * and never sets `suggestedNodeId` or `suggestedText`; the bridge always maps a
 * finding to `actionable: false` with an advisory reason, so no consistency
 * finding enters `ChangePlan` or the apply path. `actionable` on this shape only
 * records whether confidence cleared `CONSISTENCY_ACTIONABLE_CONFIDENCE` for
 * presentation; it is not permission to rewrite prose. The confidence scale is
 * unvalidated.
 */
export const ConsistencyIssueSchema = z.object({
  checkId: ConsistencyCheckIdSchema,
  fingerprint: z.string().trim().min(1),
  title: z.string().trim().min(1),
  detail: z.string().trim().min(1),
  severity: z.enum(["info", "warning", "error"]),
  confidence: z.number().min(0).max(1),
  actionable: z.boolean(),
  nodeIds: z.array(z.string()),
  ranges: z
    .object({
      left: z.object({ start: z.number().int(), end: z.number().int() }),
      right: z.object({ start: z.number().int(), end: z.number().int() }),
    })
    .optional(),
  evidence: z.object({
    left: z.string(),
    right: z.string(),
    sectionLeft: z.string(),
    sectionRight: z.string(),
  }),
  /** The name each statement gives the same thing, left then right (C1). */
  names: z.tuple([z.string().trim().min(1), z.string().trim().min(1)]).optional(),
  suggestedText: z.string().optional(),
  suggestedNodeId: z.string().optional(),
  verdict: ConsistencyVerdictSchema.optional(),
  /** The D-outcome the engine derived, when one applies (D8). */
  outcome: DOutcomeSchema.optional(),
  /** Free-text reason the adjudicator or the resolver gave. */
  reason: z.string().optional(),
  /**
   * Why-confidence provenance (original §33): the human-readable E-results
   * behind the score, each with its source. The UI renders this under
   * "Why N%?" so a reader can see which facets were proven deterministically
   * and which a model judged. Absent when the engine has nothing to show.
   */
  /** How the gates graded this issue (Batch 48); absent in older reports. */
  verification: ConsistencyVerificationSchema.optional(),
  /** The reader's comparison (Batch 49). */
  comparison: ComparisonViewSchema.optional(),
  coverageCategories: z.array(XCoverageCategorySchema).optional(),
  whyConfidence: z
    .array(
      z.object({
        /** The E-question, in the user's terms. */
        label: z.string().trim().min(1),
        /** How strongly the facet holds, in the user's terms. */
        strength: z.string().trim().min(1),
        /** Who answered it: a proven fact or a model judgement. */
        provenance: z.enum(["deterministic", "system_one", "mixed"]),
      }),
    )
    .optional(),
});

export type ConsistencyIssue = z.infer<typeof ConsistencyIssueSchema>;

export type ConsistencyVerification = z.infer<typeof ConsistencyVerificationSchema>;

/** Why part of the document was not checked. The page holds the wording. */
export const CONSISTENCY_LIMITATION_CODES = [
  "no_provider",
  "sending_not_allowed",
  "section_unread",
  "statement_unusable",
  "comparison_cap",
  "decision_cap",
  "undecided",
  "no_decision_model",
  "decision_failed",
  "decision_unreadable",
  "argument_unanswered",
  "argument_cap",
] as const;

export const ConsistencyLimitationSchema = z.object({
  code: z.enum(CONSISTENCY_LIMITATION_CODES),
  /** How many statements, comparisons or sections it affected. */
  count: z.number().int().min(1),
  /** The headings of the sections it affected, where it names any. */
  sections: z.array(z.string().trim().min(1)).optional(),
});

export type ConsistencyLimitation = z.infer<typeof ConsistencyLimitationSchema>;

/**
 * What the run covered, and what it did not.
 *
 * `complete` is a discovery claim, not a type requirement (ADR-0066): it is
 * true only when nothing was skipped and nothing was left unreviewed. A run
 * that hit a budget cap reports `complete: false` with the skipped counts in
 * `limitations`, and the UI renders the limitation rather than a clean bill of
 * health.
 */
export const ConsistencyCoverageSchema = z.object({
  complete: z.boolean(),
  statementsConsidered: z.number().int().min(0),
  statementsTotal: z.number().int().min(0),
  comparisonsMade: z.number().int().min(0),
  blockOverflowSkipped: z.number().int().min(0),
  adjudicationsUsed: z.number().int().min(0),
  adjudicationsAvailable: z.number().int().min(0),
  perCheck: z.record(z.string(), z.number().int().min(0)),
  limitations: z.array(ConsistencyLimitationSchema),
  modelAdjudicated: z.number().int().min(0),
  /**
   * Claims the evidence validator quarantined because their
   * evidence could not be resolved (corrupt offsets, a hash
   * mismatch, text that is not there). Counted, never silent:
   * a quarantined claim is a claim the report refused to
   * compare, and the coverage says so.
   */
  quarantinedClaims: z.number().int().min(0).default(0),
  /**
   * Coverage V3 (original §34): the work is separated by how it was
   * settled, so a reader can tell a deterministic proof from a model
   * judgement from work that was never finished. Every field defaults
   * to 0 so a report written before V3 still parses.
   *
   * - `deterministicResolved`: candidates a gate or the resolver settled
   *   with no model call.
   * - `decisionAdjudicated`: candidates the decision model answered.
   * - `unresolved`: candidates left unresolved (no model, or a model
   *   failure) — the honest residue.
   * - `gated`: candidates a hard gate terminated before the model.
   * - `reviewBandSuppressed`: candidates above the presentation threshold
   *   but below the review threshold, shown as advisory only.
   * - `budgetExceeded`: candidates dropped because a cap was hit.
   */
  deterministicResolved: z.number().int().min(0).default(0),
  decisionAdjudicated: z.number().int().min(0).default(0),
  unresolved: z.number().int().min(0).default(0),
  gated: z.number().int().min(0).default(0),
  reviewBandSuppressed: z.number().int().min(0).default(0),
  budgetExceeded: z.number().int().min(0).default(0),
  /**
   * True when the decision model's output could not be read as JSON at all.
   *
   * Distinct from `unresolved`: a partial answer leaves some questions
   * unresolved, while an unreadable response means the model ignored the output
   * contract. Both are honest residue, but only the second is a parse failure
   * the user can act on (a different model, or a retry).
   */
  decisionParseFailed: z.boolean().default(false),
  /** Batch 48 gates: issues withheld or demoted, and confirmations. */
  unverifiedEvidence: z.number().int().min(0).optional(),
  valueReparseOverrides: z.number().int().min(0).optional(),
  confirmationUnavailable: z.number().int().min(0).optional(),
  confirmationDisagreed: z.number().int().min(0).optional(),
  disagreedNotShown: z.number().int().min(0).optional(),
  confirmationUnclear: z.number().int().min(0).optional(),
  confirmationCapped: z.number().int().min(0).optional(),
  confirmationCorroborated: z.number().int().min(0).optional(),
});

export type ConsistencyCoverage = z.infer<typeof ConsistencyCoverageSchema>;

/**
 * The finished report.
 *
 * Tied to the revision it was produced against. A consumer that still holds a
 * report for a revision the document has since left can tell, from `revision`,
 * that the findings belong to text that has changed.
 */
export const ConsistencyReportSchema = z.object({
  revision: z.string().trim().min(1),
  issues: z.array(ConsistencyIssueSchema),
  coverage: ConsistencyCoverageSchema,
  usedModel: z.boolean(),
  /** Differences considered and not raised (Batch 49). */
  explained: z.array(ExplainedDifferenceSchema).optional(),
  /** Questions, opinions, reasons and assumptions (ADR-0189). */
  argument: ArgumentReportSchema.optional(),
  startedAt: z.string(),
  finishedAt: z.string(),
});

export type ConsistencyReport = z.infer<typeof ConsistencyReportSchema>;

/**
 * Live progress for one run.
 *
 * A phase and a fraction, not a batch count: the engine has no batches, so
 * naming the phases lets a user tell a long comparison from a stuck one.
 */
export const ConsistencyProgressSchema = z.object({
  phase: z.enum([
    "segmenting",
    "extracting",
    "normalising",
    "indexing",
    "comparing",
    "adjudicating",
    "consolidating",
    "done",
  ]),
  fraction: z.number().min(0).max(1),
  message: z.string(),
});

export type ConsistencyProgress = z.infer<typeof ConsistencyProgressSchema>;
