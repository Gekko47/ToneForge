/** The verdict class table (R §5.7). */
import type { ConsistencyIssue } from "../contracts";
import type { VerdictClass } from "../contracts/comparison";
import { EXPLAINED_REASONS } from "./explanations";

/** The statements about one subject, grouped by what they say. */
export interface ClusterShape {
  readonly size: number;
  /** Count of the strictly greatest group, or null when none is greatest. */
  readonly majority: number | null;
  /** Whether the issue involves a statement outside that group. */
  readonly involvesMinority: boolean;
}

export function verdictClassFor(
  issue: Pick<ConsistencyIssue, "verdict" | "outcome" | "verification">,
  cluster: ClusterShape,
): VerdictClass {
  if (issue.verdict === "notAConflict" && EXPLAINED_REASONS[issue.outcome ?? ""] !== undefined) {
    return "explained";
  }
  const proven =
    issue.verdict === "contradiction" &&
    issue.outcome === "D-CONFLICT" &&
    issue.verification !== undefined &&
    issue.verification.tier !== "possible";
  if (!proven) return "possible";
  return cluster.size >= 3 && cluster.majority !== null && cluster.involvesMinority
    ? "differs"
    : "conflict";
}
