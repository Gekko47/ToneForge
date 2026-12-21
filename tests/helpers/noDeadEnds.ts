/**
 * No-dead-ends harness for every presenter's output (v2 §3.3, §5.4 item 2).
 *
 * A presenter batch builds `ReviewItem`s from its report fixtures and calls
 * `assertNoDeadEnds(items)`. The harness fails when an item breaks the schema
 * invariants (no resolution, a disabled option without a reason, apply/replace/
 * suggest without a preview, suggest outside the replacement panel, a missing
 * re-check, an over-long excerpt) or offers no enabled resolution at all, or
 * orders the standard decisions differently from the one vocabulary.
 */
import { ReviewItemSchema, type ReviewItem } from "../../src/taskpane/workspace/reviewItem";
import { STANDARD_DECISIONS } from "../../src/taskpane/workspace/statuses";

export interface DeadEndReport {
  readonly key: string;
  readonly problems: readonly string[];
}

function standardDecisionOrderProblem(labels: readonly string[]): string | null {
  const standard = labels.filter((label) =>
    (STANDARD_DECISIONS as readonly string[]).includes(label),
  );
  const sorted = [...standard].sort(
    (left, right) =>
      (STANDARD_DECISIONS as readonly string[]).indexOf(left) -
      (STANDARD_DECISIONS as readonly string[]).indexOf(right),
  );
  if (standard.join(" | ") === sorted.join(" | ")) return null;
  return `standard decisions out of order: expected ${STANDARD_DECISIONS.join(" · ")}, saw ${standard.join(" · ")}`;
}

/** Every problem that makes one item a dead end; empty when the item is sound. */
export function deadEndsIn(items: readonly ReviewItem[]): DeadEndReport[] {
  return items.flatMap((item) => {
    const key = typeof item?.key === "string" ? item.key : "(missing key)";
    const parsed = ReviewItemSchema.safeParse(item);
    if (!parsed.success) {
      return [
        {
          key,
          problems: parsed.error.issues.map(
            (issue) => `${issue.path.join(".") || "item"}: ${issue.message}`,
          ),
        },
      ];
    }
    const problems: string[] = [];
    if (!parsed.data.resolutions.some((resolution) => resolution.enabled)) {
      problems.push("no enabled resolution: every option is disabled");
    }
    const orderProblem = standardDecisionOrderProblem(
      parsed.data.resolutions.map((resolution) => resolution.label),
    );
    if (orderProblem !== null) problems.push(orderProblem);
    return problems.length === 0 ? [] : [{ key, problems }];
  });
}

/** Throw when any item is a dead end, naming every failure by item key. */
export function assertNoDeadEnds(items: readonly ReviewItem[], source = "review items"): void {
  const reports = deadEndsIn(items);
  if (reports.length === 0) return;
  const detail = reports
    .map((report) => `- ${report.key}: ${report.problems.join("; ")}`)
    .join("\n");
  throw new Error(`Dead ends found in ${source}:\n${detail}`);
}
