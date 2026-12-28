import { describe, expect, it } from "vitest";
import { findNumberIssues } from "../../../src/rules/language";
import { LanguageConventionProfileSchema } from "../../../src/core/domain/StyleProfile";

const enDashProfile = LanguageConventionProfileSchema.parse({
  numbers: { rangeStyle: "enDash" },
});

function rangeFindings(text: string) {
  return findNumberIssues({ text, rules: enDashProfile }).filter(
    (finding) => finding.category === "language.number.range",
  );
}

describe("findNumberIssues range context", () => {
  it.each(["BS 5628-1", "0161 496-0000", "2024-117"])("does not report %s as a range", (text) => {
    expect(rangeFindings(text)).toEqual([]);
  });

  it("leaves an ISO date to the date rule, which reports it once", () => {
    expect(rangeFindings("The date is 2024-08-09.")).toEqual([]);
  });

  it("still corrects an ordinary range alongside guarded identifiers", () => {
    const ranges = rangeFindings("Pages 10-20 of BS 5628-1 and 2024-117.");
    expect(ranges).toHaveLength(1);
    expect(ranges[0]?.deterministic?.correctionAvailable).toBe(true);
    expect(ranges[0]?.deterministic?.safeBatchKey).toBeDefined();
  });

  it("leaves the words of a sentence alone, and still marks a range", () => {
    // "from 2009–2010" would be a mistake, so there is nothing to correct.
    expect(rangeFindings("It ran from 2009 to 2010 and between 10 to 20 m.")).toEqual([]);
    expect(rangeFindings("Every 10 to 20 years.")).toHaveLength(1);
  });
});
