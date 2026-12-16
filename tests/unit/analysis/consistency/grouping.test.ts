import { describe, expect, it } from "vitest";
import { MockAdapter } from "../../../../src/ai/providers/mockAdapter";
import {
  collapsedCount,
  groupConsistencyIssues,
  isLocatable,
  issueGroupKey,
} from "../../../../src/analysis/consistency/grouping";
import { runConsistencyReview } from "../../../../src/analysis/consistency/indexedEngine";
import type { ConsistencyIssue } from "../../../../src/analysis/consistency/contracts";

/**
 * R0 skeleton tests: repeats collapse by comparison, locatability needs a
 * named side, and the collapsed count is stated.
 */
function issue(overrides: Partial<ConsistencyIssue> = {}): ConsistencyIssue {
  return {
    checkId: "C1",
    fingerprint: "C1:a|b",
    title: "Terminology drift",
    detail: "Same term, two ways.",
    severity: "warning",
    confidence: 0.9,
    actionable: true,
    nodeIds: ["s-0", "s-1"],
    ranges: { left: { start: 0, end: 5 }, right: { start: 20, end: 30 } },
    evidence: { left: "A", right: "B", sectionLeft: "", sectionRight: "" },
    suggestedNodeId: "s-1",
    ...overrides,
  };
}

describe("consistency grouping", () => {
  it("keys a group by the comparison, not the report", () => {
    const left = issue({ fingerprint: "one" });
    const right = issue({ fingerprint: "two" });
    expect(issueGroupKey(left)).toBe(issueGroupKey(right));
    expect(
      issueGroupKey(
        issue({ evidence: { left: "X", right: "Y", sectionLeft: "", sectionRight: "" } }),
      ),
    ).not.toBe(issueGroupKey(left));
  });

  it("keeps identical evidence on different statement ids apart", () => {
    const first = issue({ nodeIds: ["s-0", "s-1"] });
    const second = issue({ nodeIds: ["s-2", "s-3"] });
    expect(issueGroupKey(first)).not.toBe(issueGroupKey(second));
    expect(groupConsistencyIssues([first, second])).toHaveLength(2);
  });

  it("does not let a pipe in evidence merge unrelated comparisons", () => {
    const first = issue({
      nodeIds: ["s-0", "s-1"],
      evidence: { left: "A|B", right: "C", sectionLeft: "", sectionRight: "" },
    });
    const second = issue({
      nodeIds: ["s-0", "s-1"],
      evidence: { left: "A", right: "B|C", sectionLeft: "", sectionRight: "" },
    });
    expect(issueGroupKey(first)).not.toBe(issueGroupKey(second));
  });

  it("collapses repeats and counts what was folded in", () => {
    const groups = groupConsistencyIssues([
      issue({ fingerprint: "a" }),
      issue({ fingerprint: "b" }),
      issue({ fingerprint: "c" }),
    ]);
    expect(groups).toHaveLength(1);
    expect(collapsedCount(groups)).toBe(2);
  });

  it("keeps different comparisons apart", () => {
    const groups = groupConsistencyIssues([
      issue({
        fingerprint: "one",
        evidence: { left: "A", right: "B", sectionLeft: "", sectionRight: "" },
      }),
      issue({
        fingerprint: "two",
        evidence: { left: "A", right: "C", sectionLeft: "", sectionRight: "" },
      }),
    ]);
    expect(groups).toHaveLength(2);
    expect(collapsedCount(groups)).toBe(0);
  });

  it("needs a named faulty side and a non-zero range to locate", () => {
    expect(isLocatable(issue())).toBe(true);
    expect(isLocatable(issue({ suggestedNodeId: undefined }))).toBe(false);
    expect(isLocatable(issue({ ranges: undefined }))).toBe(false);
    expect(isLocatable(issue({ suggestedNodeId: "s-9" }))).toBe(false);
    expect(
      isLocatable(issue({ ranges: { left: { start: 0, end: 5 }, right: { start: 20, end: 20 } } })),
    ).toBe(false);
  });

  it("marks a group locatable when any member is", () => {
    const groups = groupConsistencyIssues([
      issue({ fingerprint: "a", suggestedNodeId: undefined }),
      issue({ fingerprint: "b" }),
    ]);
    expect(groups).toHaveLength(1);
    expect(groups[0]?.locatable).toBe(true);
  });

  it("groups a real engine-produced issue as unlocatable and advisory", async () => {
    const document = {
      revision: "grouping-engine",
      text: "## Quantum\n\nThe delay was ten days.\n\nThe delay was twenty days.",
      sections: ["Quantum"],
    };
    const base = {
      claimClass: "FACT_ASSERTION",
      predicate: "the delay duration",
      adoptionStatus: "author_opinion",
      polarity: "positive",
      subjectIds: ["entity-works"],
      scenario: { type: "primary" },
      scope: { kind: "universal" },
      speaker: { id: "party-contractor", name: "The Contractor" },
    };
    const provider = new MockAdapter({
      responses: {
        Quantum: JSON.stringify({
          claims: [
            {
              ...base,
              values: [{ raw: "10 days" }],
              evidence: { paragraphId: "p-1-0", exactText: "ten days" },
            },
            {
              ...base,
              values: [{ raw: "20 days" }],
              evidence: { paragraphId: "p-1-1", exactText: "twenty days" },
            },
          ],
        }),
      },
    });
    const report = await runConsistencyReview(
      { consistencyConsent: true, document, checks: ["C2"], allowUnredacted: true },
      { provider },
    );
    const groups = groupConsistencyIssues(report.issues);
    expect(groups).toHaveLength(1);
    expect(groups[0]?.locatable).toBe(false);
  });
});
