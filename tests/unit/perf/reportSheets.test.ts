/** The checklist and the comparison on a long report. Neither runs while the author types. */
import { describe, expect, it } from "vitest";
import { compareReports } from "../../../src/analysis/earlier/compareReports";
import { checkRequirements } from "../../../src/analysis/requirements/checkRequirements";
import { REPORT_RULE_SETS } from "../../../src/core/domain/reportRules";
import { inventedStructure } from "../../helpers/inventedTone";

const THINGS = "roof wall floor drain beam window stair cable pump valve door gutter".split(" ");
const lines = (days: number): string[] =>
  Array.from({ length: 2_900 }, (_, index) => {
    const pick = (at: number): string => THINGS[at % THINGS.length] ?? "";
    return `In my opinion the ${pick(index)} beside the ${pick(index * 7)} in bay ${index} was late by ${(index % 50) + (index % 3 === 0 ? days : 0)} days because of the rain.`;
  });

describe("a 50,000-word report", () => {
  it("is checked and compared", () => {
    const structure = inventedStructure(lines(1));
    const earlier = lines(0).map((text) => ({ text, heading: false }));
    const time = (run: () => unknown): number => {
      const started = performance.now();
      run();
      return performance.now() - started;
    };
    const checked = time(() => checkRequirements(structure, REPORT_RULE_SETS));
    let found = 0;
    const compared = time(() => (found = compareReports(earlier, structure).changes.length));
    console.warn(
      `[sheets-perf] checklist ${checked.toFixed(0)} ms, compare ${compared.toFixed(0)} ms, ${found} changes`,
    );
    expect(found).toBeGreaterThan(0);
  }, 120_000);
});
