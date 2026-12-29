/**
 * A second opinion on statements a decision model says cannot both be true.
 *
 * It compares far more pairs than a general model could, so a few wrong ones get through.
 * The other maker's model reads each pair, and one it does not agree with is left out.
 * A pair code read from the words is kept, lowered and marked instead.
 */
import { runPool } from "../../../shared/utils/boundedPool";
import { CONSISTENCY_DECISION_CONCURRENCY } from "../constants";
import type { ArgumentFinding } from "../contracts/argument";
import { confirmationPass, type ConfirmationContext } from "../verification/confirmationPass";

/** The most pairs the general model is asked about in one review. */
export const MOST_CONFIRMED = 60;

export interface ConfirmedFindings {
  readonly findings: readonly ArgumentFinding[];
  /** Left out because the limit was reached before they could be checked. */
  readonly skipped: number;
}

export async function confirmFindings(
  findings: readonly ArgumentFinding[],
  context: ConfirmationContext,
): Promise<ConfirmedFindings> {
  const pairs = findings.filter(({ check, places }) => check === "denial" && places.length === 2);
  const asked = pairs.slice(0, MOST_CONFIRMED);
  // What code read from the words stands without a model, so no limit leaves it out.
  const unread = pairs.slice(MOST_CONFIRMED).filter(({ readFrom }) => readFrom === undefined);
  const refused = new Set<ArgumentFinding>(unread);
  const doubted = new Set<ArgumentFinding>();
  await runPool(
    asked.map((finding) => async () => {
      const [left, right] = finding.places;
      if (left === undefined || right === undefined) return;
      const { outcome } = await confirmationPass(
        {
          evidence: {
            left: left.inContext ?? left.text,
            right: right.inContext ?? right.text,
            sectionLeft: left.section,
            sectionRight: right.section,
          },
        },
        context,
      );
      // With nobody to ask, the finding stands on the one answer, as it does elsewhere.
      if (outcome !== "disagreed" && outcome !== "unclear") return;
      (finding.readFrom === undefined ? refused : doubted).add(finding);
    }),
    {
      concurrency: CONSISTENCY_DECISION_CONCURRENCY,
      ...(context.signal === undefined ? {} : { signal: context.signal }),
    },
  );
  return {
    findings: findings.flatMap((finding): ArgumentFinding[] => {
      if (refused.has(finding)) return [];
      return doubted.has(finding)
        ? [{ ...finding, priority: "medium", unconfirmed: true }]
        : [finding];
    }),
    skipped: unread.length,
  };
}
