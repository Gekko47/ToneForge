/** Points a report itself says are still open. */
import { describe, expect, it } from "vitest";
import { findUnfinishedText } from "../../../../src/rules/integrity/unfinished";
import { FINISHED_REPORTS } from "../../../fixtures/finishedReports";
import { inventedNodes } from "../../../helpers/invented";

const said = (...lines: string[]) =>
  findUnfinishedText(inventedNodes(lines)).map(({ message }) => message);
const OPEN = "The report says this is still open. Settle it, or say why it stays open.";

describe("points left open", () => {
  it.each([
    "Letter K-7 is cited in Section 2 but is missing from the list of documents.",
    "The survey of the roof is referred to in Appendix A but is not listed in the schedule.",
    "Photograph P4 is cited in the narrative, yet it is absent from the appendix.",
    "Drawing D-12 is listed in Appendix C but is not cited in the report.",
    "Exhibit RB-3 is cited in Section 2 as “Lift log”, whereas Appendix A describes it as “Service record”.",
    "Exhibit RB-3 is cited in Section 2 as “Lift log”, whereas Appendix A describes RB-3 as “Service record”.",
    "The date of the second visit requires confirmation.",
    "The attribution of the photograph is unresolved.",
    "The amount of the retention is still to be confirmed.",
  ])("asks about: %s", (line) => {
    expect(said(line)).toEqual([OPEN]);
  });

  it("keeps two open points apart", () => {
    const found = findUnfinishedText(
      inventedNodes(["The date requires confirmation.", "The area requires confirmation."]),
    );
    expect(new Set(found.map((f) => f.deterministic?.occurrenceGroupKey)).size).toBe(2);
  });

  it.each([
    "The Claimant's schedule does not list Letter K-7, which is cited in its pleading.",
    "Letter K-7 is cited in the Defendant's statement but is missing from their bundle.",
    "I have not been able to confirm the date of the second visit.",
    "A source that is missing from a list should be queried.",
    "Any change to the programme requires confirmation in writing.",
    "A variation requires confirmation by the architect.",
    "The dispute between the parties is unresolved.",
    "The leak in the lift shaft is unresolved.",
    "The tenant says the date requires confirmation.",
    "The note reads “the date requires confirmation”.",
    "Letter K-7 is cited in Section 2 and appears in the list of documents.",
    "Exhibit RB-3 is cited in Section 2 as “Lift log”, whereas Appendix A describes it as “Lift log”.",
    "Exhibit RB-3 is cited in Section 2 as “Lift log”, whereas Appendix A describes RB-4 as “Service record”.",
  ])("leaves alone: %s", (line) => {
    expect(said(line)).toEqual([]);
  });

  it.each(Object.entries(FINISHED_REPORTS))("is quiet on the finished %s report", (_n, lines) => {
    expect(said(...lines)).toEqual([]);
  });
});
