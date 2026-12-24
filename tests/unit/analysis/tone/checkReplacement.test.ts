import { describe, expect, it } from "vitest";
import { checkReplacement } from "../../../../src/analysis/tone/checkReplacement";

const issue = {
  dimension: "T3" as const,
  observed: { label: "informal", sectionId: "s", sectionFunction: "analysis" as const },
  baseline: { origin: "inferred" as const, label: "formal" },
};
const CASUAL = "You can't just guess, we've got loads of stuff and it's kind of a mess.";
const FORMAL = "The evidence does not permit an estimate, and the records are incomplete.";

describe("checkReplacement", () => {
  it("says whether the new wording moved towards what is expected", () => {
    expect(checkReplacement({ original: CASUAL, replacement: FORMAL, issue })).toBe("closer");
    expect(checkReplacement({ original: CASUAL, replacement: CASUAL, issue })).toBe(
      "about_the_same",
    );
  });

  it("admits what cannot be measured here", () => {
    expect(
      checkReplacement({
        original: CASUAL,
        replacement: FORMAL,
        issue: { ...issue, dimension: "T9" },
      }),
    ).toBe("not_measurable");
  });
});
