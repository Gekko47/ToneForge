import { describe, expect, it } from "vitest";
import { findUnfinishedText } from "../../../../src/rules/integrity/unfinished";
import { FINISHED_REPORTS } from "../../../fixtures/finishedReports";
import { inventedNodes } from "../../../helpers/invented";

/** Each planted leftover, and the words that must be marked. */
const PLANTED: readonly (readonly [string, string])[] = [
  ["The claim is valued at [TBC].", "[TBC]"],
  ["Completion was achieved on TBC.", "TBC"],
  ["The rate is TBA by the parties.", "TBA"],
  ["The cost was £XX.", "£XX"],
  ["The cost was £xx,xxx.", "£xx,xxx"],
  ["The meeting was on XX March 2021.", "XX"],
  ["The invoice was dated XX/XX/2021.", "XX/XX/2021"],
  ["The works took X days.", "X days"],
  ["I refer to paragraph xx below.", "xx"],
  ["I rely on [insert document reference].", "[insert document reference]"],
  ["I was appointed on (insert date).", "(insert date)"],
  ["I visited the site on <insert date>.", "<insert date>"],
  ["I was appointed by [name].", "[name]"],
  ["The letter is dated [date].", "[date]"],
  ["The sum claimed is £[amount].", "[amount]"],
  ["The sum claimed is £[●].", "[●]"],
  ["I refer to Exhibit [ ].", "[ ]"],
  ["[Drafting note: check with counsel]", "[Drafting note: check with counsel]"],
  ["[Note to self: find the diary]", "[Note to self: find the diary]"],
  ["[Check this figure] The total was £500.", "[Check this figure]"],
  ["The cause is (to be confirmed).", "(to be confirmed)"],
  ["TODO explain the float.", "TODO"],
  ["The delay was 14 days??", "??"],
  ["The rate was ______ per week.", "______"],
  ["Insert chart here", "Insert chart here"],
  ["Lorem ipsum dolor sit amet.", "Lorem ipsum"],
  ["Click or tap here to enter text.", "Click or tap here to enter text"],
  ["The the works were late.", "The the"],
  ["The works were completed in in June.", "in in"],
  ["The notice was dated dd/mm/yyyy.", "dd/mm/yyyy"],
];

describe("findUnfinishedText", () => {
  it.each(PLANTED)("finds the leftover in: %s", (text, words) => {
    const found = findUnfinishedText(inventedNodes([text]));
    expect(found.map(({ evidence }) => evidence.toLowerCase())).toEqual([words.toLowerCase()]);
  });

  it.each(Object.entries(FINISHED_REPORTS))(
    "reports nothing in the finished %s report",
    (_n, r) => {
      expect(findUnfinishedText(inventedNodes(r)).map(({ message }) => message)).toEqual([]);
    },
  );

  it.each([
    "He had had enough, and said that that was the end of it.",
    "What the cause is is disputed.",
    "Article XX and Part XXX of the Treaty apply.",
    "The letter said “the cost is TBC”.",
    "The witness wrote “the the drawings were late”.",
    "He omitted a sentence [...] and changed “the” to “[a]”.",
    "[2021] EWHC 123 (TCC) is the leading case.",
    "The Contractor [sic] was paid.",
  ])("leaves alone: %s", (text) => {
    expect(findUnfinishedText(inventedNodes([text])).map(({ message }) => message)).toEqual([]);
  });
});
