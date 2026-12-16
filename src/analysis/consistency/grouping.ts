/**
 * Grouping for the results surface (R0 skeleton).
 *
 * Repeats are collapsed so one real disagreement does not read as many
 * problems. Two issues share a group when they are the same comparison
 * reported repeatedly: same check, same two statements. The fingerprint
 * distinguishes runs, not groups — one drift between two sections arrives
 * once per matching pair, and a list of nine rows about one disagreement
 * reads as nine problems.
 */

import type { ConsistencyIssue } from "./contracts";

export interface ConsistencyIssueGroup {
  /** Stable key for React identity. */
  readonly key: string;
  readonly title: string;
  readonly issues: readonly ConsistencyIssue[];
  /** True when the group as a whole can be located in the document. */
  readonly locatable: boolean;
}

/**
 * Whether one issue can be placed in the document text.
 *
 * Placement needs a named faulty side, not just ranges. Ranges without a named
 * side locate nothing — emitting them would put the finding at a position the
 * engine never chose. A zero-length or reversed range is not locatable.
 */
export function isLocatable(issue: ConsistencyIssue): boolean {
  if (issue.suggestedNodeId === undefined || issue.ranges === undefined) return false;
  const index = issue.nodeIds.indexOf(issue.suggestedNodeId);
  if (index !== 0 && index !== 1) return false;
  const range = index === 0 ? issue.ranges.left : issue.ranges.right;
  return range.start >= 0 && range.end > range.start;
}

/**
 * The group key for one issue: the comparison, not the report.
 *
 * Same check, same two statements, and same evidence is the same disagreement
 * however many times the pipeline reported it. Statement identity is the sorted
 * nodeIds, and evidence is JSON-encoded so a `|` in the text cannot merge two
 * unrelated comparisons.
 */
export function issueGroupKey(issue: ConsistencyIssue): string {
  const nodeIds = [...issue.nodeIds].sort().join(",");
  return `${issue.checkId}:${nodeIds}:${JSON.stringify([issue.evidence.left, issue.evidence.right])}`;
}

/** Collapse issues into groups by comparison, in first-seen order. */
export function groupConsistencyIssues(
  issues: readonly ConsistencyIssue[],
): ConsistencyIssueGroup[] {
  const byKey = new Map<string, ConsistencyIssue[]>();
  issues.forEach((issue) => {
    const key = issueGroupKey(issue);
    const existing = byKey.get(key);
    if (existing === undefined) {
      byKey.set(key, [issue]);
    } else {
      existing.push(issue);
    }
  });
  return [...byKey.entries()].map(([key, members]) => {
    const lead = members[0];
    if (lead === undefined) {
      throw new Error(`Empty consistency group for ${key}`);
    }
    return {
      key,
      title: lead.title,
      issues: members,
      locatable: members.some(isLocatable),
    };
  });
}

/** How many rows the grouping collapsed away. Stated, not hidden. */
export function collapsedCount(groups: readonly ConsistencyIssueGroup[]): number {
  return groups.reduce((total, group) => total + group.issues.length - 1, 0);
}
