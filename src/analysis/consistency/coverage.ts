/** Turn what a Substance run did into the coverage it may claim. */
import { ConsistencyCoverageSchema, type ConsistencyCoverage } from "./contracts";
import type { ConsistencyLimitation } from "./contracts/report";
import type { UnreadBatch } from "./extraction";
import { countStatements } from "./statements";

/** Name the sections the model never usably answered for. */
export function unreadSections(unread: readonly UnreadBatch[]): ConsistencyLimitation {
  const names = new Set(unread.map(({ batch }) => batch.sectionTitle || "the opening text"));
  return { code: "section_unread", count: names.size, sections: [...names] };
}

/** How many statements were in the sections the model did answer for. */
export function statementsRead(total: number, unread: readonly UnreadBatch[]): number {
  const missed = unread.reduce((sum, { batch }) => sum + countStatements(batch.paragraphs), 0);
  return Math.max(0, total - missed);
}

/**
 * What a run covered, and what it did not.
 *
 * `complete` is a discovery claim, not a type requirement (ADR-0066): it is
 * true only when nothing was skipped and nothing was left unreviewed. A run
 * that hit a budget cap reports `complete: false` with the skipped counts in
 * `limitations`, and the UI renders the limitation rather than a clean bill
 * of health.
 */
export function coverage(
  statements: { readonly read: number; readonly total: number },
  maxAdjudications: number,
  blockers: readonly ConsistencyLimitation[],
  quarantinedClaims: number,
  retrieval: {
    comparisonsMade: number;
    blockOverflowSkipped: number;
    perCheck: Readonly<Record<string, number>>;
  } = { comparisonsMade: 0, blockOverflowSkipped: 0, perCheck: {} },
  work: {
    deterministicResolved: number;
    decisionAdjudicated: number;
    unresolved: number;
    gated: number;
    reviewBandSuppressed: number;
    budgetExceeded: number;
    adjudicationsUsed: number;
    modelAdjudicated: number;
    decisionParseFailed: boolean;
  } = {
    deterministicResolved: 0,
    decisionAdjudicated: 0,
    unresolved: 0,
    gated: 0,
    reviewBandSuppressed: 0,
    budgetExceeded: 0,
    adjudicationsUsed: 0,
    modelAdjudicated: 0,
    decisionParseFailed: false,
  },
): ConsistencyCoverage {
  const limitations = [...blockers];
  const note = (code: ConsistencyLimitation["code"], count: number): void => {
    if (count > 0) limitations.push({ code, count });
  };
  note("statement_unusable", quarantinedClaims);
  note("comparison_cap", retrieval.blockOverflowSkipped);
  note("decision_cap", work.budgetExceeded);
  note("undecided", work.unresolved - work.budgetExceeded);
  note("decision_unreadable", work.decisionParseFailed ? 1 : 0);
  return ConsistencyCoverageSchema.parse({
    // `complete` is a discovery claim (ADR-0066): true only when nothing was
    // skipped and nothing was left unreviewed. Informational summaries are
    // notes, not limitations, so they must not force `complete` false — only a
    // genuine blocker, unresolved work, a hit budget, a skipped comparison, a
    // quarantined claim, or a decision parse failure does.
    complete:
      blockers.length === 0 &&
      work.unresolved === 0 &&
      work.budgetExceeded === 0 &&
      retrieval.blockOverflowSkipped === 0 &&
      quarantinedClaims === 0 &&
      !work.decisionParseFailed,
    statementsConsidered: statements.read,
    statementsTotal: statements.total,
    comparisonsMade: retrieval.comparisonsMade,
    blockOverflowSkipped: retrieval.blockOverflowSkipped,
    adjudicationsUsed: work.adjudicationsUsed,
    adjudicationsAvailable: maxAdjudications,
    perCheck: { ...retrieval.perCheck },
    limitations,
    modelAdjudicated: work.modelAdjudicated,
    quarantinedClaims,
    deterministicResolved: work.deterministicResolved,
    decisionAdjudicated: work.decisionAdjudicated,
    unresolved: work.unresolved,
    gated: work.gated,
    reviewBandSuppressed: work.reviewBandSuppressed,
    budgetExceeded: work.budgetExceeded,
    decisionParseFailed: work.decisionParseFailed,
  });
}
