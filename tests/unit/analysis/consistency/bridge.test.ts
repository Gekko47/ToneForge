import { describe, expect, it } from "vitest";
import { MockAdapter } from "../../../../src/ai/providers/mockAdapter";
import {
  consistencyCategory,
  summarizeReport,
  toFinding,
  toFindings,
} from "../../../../src/analysis/consistency/bridge";
import { runConsistencyReview } from "../../../../src/analysis/consistency/indexedEngine";
import type {
  ConsistencyIssue,
  ConsistencyReport,
} from "../../../../src/analysis/consistency/contracts";

/**
 * Bridge tests: kind and confidence survive, every consistency finding is
 * advisory-only, and partial coverage is stated even beside issues.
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

function report(issues: ConsistencyIssue[] = []): ConsistencyReport {
  return {
    revision: "r1",
    issues,
    coverage: {
      complete: true,
      statementsConsidered: 2,
      statementsTotal: 2,
      comparisonsMade: 1,
      blockOverflowSkipped: 0,
      adjudicationsUsed: 0,
      adjudicationsAvailable: 60,
      perCheck: {},
      limitations: [],
      modelAdjudicated: 0,
      quarantinedClaims: 0,
      deterministicResolved: 0,
      decisionAdjudicated: 0,
      unresolved: 0,
      gated: 0,
      reviewBandSuppressed: 0,
      budgetExceeded: 0,
      decisionParseFailed: false,
    },
    usedModel: false,
    startedAt: "2026-10-06T00:00:00.000Z",
    finishedAt: "2026-10-06T00:00:01.000Z",
  };
}

const identity = () => "00000000-0000-4000-8000-000000000000";

describe("consistency bridge", () => {
  it("preserves kind and confidence across the boundary", () => {
    const finding = toFinding(issue(), identity);
    expect(finding.kind).toBe("consistency");
    expect(finding.confidence).toBe(0.9);
    expect(finding.ruleId).toBe("consistency:C1");
  });

  it("marks every finding advisory-only even if a side is named", () => {
    const finding = toFinding(issue(), identity);
    expect(finding.actionable).toBe(false);
    expect(finding.advisoryReason).toMatch(/advisory/i);
    expect(finding.nodeIds).toEqual(["s-0", "s-1"]);
  });

  it("marks a finding advisory when no side was named", () => {
    const finding = toFinding(issue({ suggestedNodeId: undefined }), identity);
    expect(finding.actionable).toBe(false);
    expect(finding.advisoryReason).toMatch(/advisory/i);
  });

  it("rejects a zero-length or reversed named range", () => {
    const zero = toFinding(
      issue({ ranges: { left: { start: 0, end: 5 }, right: { start: 20, end: 20 } } }),
      identity,
    );
    expect(zero.range).toEqual({ start: 0, end: 0, unit: "character" });
    expect(zero.actionable).toBe(false);
    const reversed = toFinding(
      issue({ ranges: { left: { start: 0, end: 5 }, right: { start: 20, end: 19 } } }),
      identity,
    );
    expect(reversed.range).toEqual({ start: 0, end: 0, unit: "character" });
  });

  it("names the check in the category", () => {
    expect(consistencyCategory(issue())).toMatch(/^consistency\./);
  });

  it("converts a whole report and summarizes it", () => {
    expect(toFindings(report([issue()]), identity)).toHaveLength(1);
    expect(summarizeReport(report())).toMatch(/no cross-section conflicts/i);
    expect(summarizeReport(report([issue()]))).toMatch(/1 possible conflict/);
  });

  it("keeps the partial-coverage warning when issues are present", () => {
    const partial = report([issue()]);
    partial.coverage.complete = false;
    partial.coverage.limitations = [{ code: "statement_unusable", count: 1 }];
    expect(summarizeReport(partial)).toMatch(/1 possible conflict/);
    expect(summarizeReport(partial)).toMatch(/did not cover the whole document/i);
  });

  it("bridges a real engine-produced issue as advisory with its confidence", async () => {
    const document = {
      revision: "bridge-engine",
      text: "## Quantum\n\nThe delay was ten days.\n\nThe delay was twenty days.",
      sections: ["Quantum"],
    };
    const baseClaim = {
      claimClass: "FACT_ASSERTION",
      predicate: "the delay duration",
      adoptionStatus: "author_opinion",
      polarity: "positive",
      subjectIds: ["entity-works"],
      scenario: { type: "primary" },
      scope: { kind: "universal" },
      speaker: { id: "party-contractor", name: "The Contractor" },
    };
    const rawClaims = [
      {
        ...baseClaim,
        values: [{ raw: "10 days" }],
        evidence: { paragraphId: "p-1-0", exactText: "ten days" },
      },
      {
        ...baseClaim,
        values: [{ raw: "20 days" }],
        evidence: { paragraphId: "p-1-1", exactText: "twenty days" },
      },
    ];
    const provider = new MockAdapter({
      responses: { Quantum: JSON.stringify({ claims: rawClaims }) },
    });
    const result = await runConsistencyReview(
      { consistencyConsent: true, document, checks: ["C2"], allowUnredacted: true },
      { provider },
    );
    const issue = result.issues.find((candidate) => candidate.checkId === "C2");
    expect(issue).toBeDefined();
    if (issue === undefined) return;
    expect(issue.suggestedNodeId).toBeUndefined();
    expect(issue.suggestedText).toBeUndefined();
    const finding = toFinding(issue, identity);
    expect(finding.actionable).toBe(false);
    expect(finding.confidence).toBe(issue.confidence);
    expect(finding.advisoryReason).toMatch(/advisory/i);
  });
});
