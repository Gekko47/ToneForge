import { describe, expect, it } from "vitest";
import type { ConsistencyReport } from "../../../src/analysis/consistency/contracts/report";
import type { DeterministicReviewReport } from "../../../src/analysis/deterministic/contracts";
import {
  checkedFacts,
  coverageWarning,
  substanceReadNothing,
} from "../../../src/taskpane/workspace/checkedFacts";

function styleNotes(comparedProtectedParagraphs: number): readonly string[] {
  const style = {
    comparedProtectedParagraphs,
    coverage: {
      examinedScopes: ["body"],
      requestedScopes: ["body"],
      unsupportedScopes: [],
      excludedScopes: [],
      protectedScopes: [],
      blockers: [],
      skippedRuleGroups: [],
      uncheckedReads: [],
    },
  } as unknown as DeterministicReviewReport;
  const facts = checkedFacts({
    style,
    substance: null,
    tone: null,
    toneView: null,
    finishedAt: null,
  });
  return facts.coverage[0]?.notes ?? [];
}

describe("what was checked: protected paragraphs", () => {
  it("says they are protected and were only compared", () => {
    expect(styleNotes(3)).toEqual([
      "3 captions are protected: compared for consistency only, and never changed.",
    ]);
    expect(styleNotes(1)[0]).toMatch(/^1 caption is protected/);
  });

  it("says nothing when none were protected", () => {
    expect(styleNotes(0)).toEqual([]);
  });
});

describe("what was checked: a document Substance could not read (FE-4)", () => {
  const input = (considered: number, total: number) => ({
    style: null,
    tone: null,
    toneView: null,
    finishedAt: null,
    substance: {
      coverage: {
        complete: false,
        statementsConsidered: considered,
        statementsTotal: total,
        blockOverflowSkipped: 0,
        unresolved: 0,
        budgetExceeded: 0,
        decisionParseFailed: false,
        limitations: [],
      },
    } as unknown as ConsistencyReport,
  });

  it("says so, with 0 of the total and the next step", () => {
    const nothing = input(0, 12);
    expect(coverageWarning(nothing)).toBe(
      "Substance could not read this document. Check the AI provider in Settings, then run it again.",
    );
    expect(checkedFacts(nothing).coverage[0]).toMatchObject({ examined: 0, total: 12 });
    expect(substanceReadNothing(nothing.substance)).toBe(true);
  });

  it("does not say so when part was read, or there was nothing to read", () => {
    expect(coverageWarning(input(7, 12))).toBe("Substance did not check everything.");
    expect(substanceReadNothing(input(0, 0).substance)).toBe(false);
  });

  it("names what was missed, and the next step (FE-3)", () => {
    const partial = (limitation: object) => {
      const report = input(7, 12);
      Object.assign(report.substance.coverage, { limitations: [limitation] });
      return coverageWarning(report);
    };
    const sections = ["Delay", "Cost", "Quality", "Safety"];
    expect(partial({ code: "section_unread", count: 4, sections })).toBe(
      "Substance did not read Delay, Cost and 2 more. Run Substance again to retry.",
    );
    expect(partial({ code: "undecided", count: 3 })).toBe(
      "Substance: 3 comparisons could not be settled either way.",
    );
  });

  it("counts a comparison over the limit once", () => {
    const report = input(7, 12);
    Object.assign(report.substance.coverage, { unresolved: 5, budgetExceeded: 3 });
    expect(checkedFacts(report).coverage[0]?.counts?.skipped).toBe(5);
  });
});
