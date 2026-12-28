import { describe, expect, it } from "vitest";
import type { ConsistencyIssue } from "../../../../../src/analysis/consistency/contracts";
import { eachDifferenceOnce } from "../../../../../src/analysis/consistency/verification/sameDifference";

const SENT = "The key was sent on 3 May 2020.";
const LATER = "The key was sent on 9 May 2020.";
const NEVER = "Nothing was sent before 9 May 2020.";
const LOCK = "The lock was fitted on 4 May 2020.";
const LOCK_LATER = "The lock was fitted on 8 May 2020.";
const DOCUMENT = `${SENT} ${LOCK}\n${LATER} ${NEVER} ${LOCK_LATER}`;

const issue = (
  left: string,
  right: string,
  tier: "direct" | "second_model" | "possible" = "direct",
): ConsistencyIssue => ({
  checkId: "C3",
  fingerprint: `${left}|${right}`,
  title: "t",
  detail: "d",
  severity: "warning",
  confidence: 0.9,
  actionable: true,
  nodeIds: ["a", "b"],
  evidence: { left, right, sectionLeft: "A", sectionRight: "B" },
  verification: { tier, confidence: "high", label: tier },
});

describe("one difference between two paragraphs", () => {
  it("is listed once, as the better confirmed of the two", () => {
    const kept = eachDifferenceOnce([issue(SENT, LATER, "possible"), issue(NEVER, SENT)], DOCUMENT);
    expect(kept.map(({ evidence }) => evidence.left)).toEqual([NEVER]);
  });

  it("is listed once when two checks read it, as the more serious of the two", () => {
    const attribute = { ...issue(SENT, LATER), checkId: "C4" as const };
    const date = { ...issue(SENT, LATER), severity: "error" as const };
    expect(eachDifferenceOnce([attribute, date], DOCUMENT)).toEqual([date]);
    // Opposite states are another matter, though the same dates are in the quotes.
    const state = { ...issue(SENT, LATER), checkId: "C7" as const };
    expect(eachDifferenceOnce([date, state], DOCUMENT)).toHaveLength(2);
  });

  it("does not hide a second difference, or one with no value to compare", () => {
    const two = [issue(SENT, LATER), issue(LOCK, LOCK_LATER)];
    expect(eachDifferenceOnce(two, DOCUMENT)).toEqual(two);
    const words = [issue("The key", "Nothing was sent"), issue("The key", "The lock")];
    expect(eachDifferenceOnce(words, DOCUMENT)).toEqual(words);
  });
});
