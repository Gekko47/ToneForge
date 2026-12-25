import { describe, expect, it } from "vitest";
import type { DeterministicReviewReport } from "../../../src/analysis/deterministic/contracts";
import { checkedFacts } from "../../../src/taskpane/workspace/checkedFacts";

function styleNotes(comparedProtectedParagraphs: number): readonly string[] {
  const style = {
    comparedProtectedParagraphs,
    coverage: {
      examinedScopes: ["body"],
      requestedScopes: ["body"],
      unsupportedScopes: [],
      excludedScopes: [],
      skippedRuleGroups: [],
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
      "3 captions or paragraphs with quotations are protected: compared for consistency only, and never changed.",
    ]);
    expect(styleNotes(1)[0]).toMatch(/^1 caption or paragraph with a quotation is protected/);
  });

  it("says nothing when none were protected", () => {
    expect(styleNotes(0)).toEqual([]);
  });
});
