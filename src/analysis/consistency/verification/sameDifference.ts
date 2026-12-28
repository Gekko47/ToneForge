/**
 * One difference between two paragraphs is listed once.
 *
 * "It was sent on 5 March. Nothing was sent before 5 March." is two statements, and each
 * conflicts with "it was sent on 3 March" elsewhere. The author has one thing to settle.
 * Two checks can also read one difference: "42 days" against "57 days" is a figure and an attribute.
 * A second difference in the same two paragraphs has other values, and stays.
 */
import type { ConsistencyIssue, ConsistencyVerification } from "../contracts";
import { quotedValues } from "./valueReparse";

const STRENGTH: Readonly<Record<ConsistencyVerification["tier"], number>> = {
  direct: 2,
  second_model: 1,
  possible: 0,
};

/** Figures, dates, attributes and units: each may read the same two values its own way. */
const COMPARES_VALUES: ReadonlySet<ConsistencyIssue["checkId"]> = new Set(["C2", "C3", "C4", "C6"]);

/** The better confirmed first, then the more serious. */
const strengthOf = ({ verification, severity }: ConsistencyIssue): number =>
  2 * (verification === undefined ? 0 : STRENGTH[verification.tier]) + Number(severity === "error");

function differenceOf(issue: ConsistencyIssue, document: string): string | null {
  const sides = (["left", "right"] as const).map((side) => {
    const values = quotedValues(issue.evidence[side]).map(({ value, unit }) => `${value}${unit}`);
    const start = issue.ranges?.[side].start ?? document.indexOf(issue.evidence[side]);
    const paragraph = document.lastIndexOf("\n", start);
    return values.length === 0 || start < 0
      ? null
      : `${paragraph}:${[...new Set(values)].sort().join()}`;
  });
  return sides.includes(null)
    ? null
    : [COMPARES_VALUES.has(issue.checkId) ? "value" : issue.checkId, ...sides.sort()].join("|");
}

/** The best confirmed of each difference, in the place the first one had. */
export function eachDifferenceOnce(
  issues: readonly ConsistencyIssue[],
  document: string,
): ConsistencyIssue[] {
  const best = new Map<string, ConsistencyIssue>();
  issues.forEach((issue, index) => {
    const key = differenceOf(issue, document) ?? `own:${index}`;
    const earlier = best.get(key);
    if (earlier === undefined || strengthOf(issue) > strengthOf(earlier)) best.set(key, issue);
  });
  return [...best.values()];
}
