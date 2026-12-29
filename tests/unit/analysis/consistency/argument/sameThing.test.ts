/** A figure for every case, and one document called both settled and open. */
import { describe, expect, it } from "vitest";
import { argumentOf } from "../../../../helpers/judgedArgument";

const denialsOf = async (lines: readonly string[]) =>
  (await argumentOf(lines)).report.findings
    .filter(({ check }) => check === "denial")
    .map(({ places }) => places.map(({ text }) => text));

describe("a figure for every case", () => {
  it.each([
    [
      "On either view the fitting would have lasted 8 weeks.",
      "In Scenario B, the fitting lasted 6 weeks.",
    ],
    [
      "In both cases the fitting lasted 8 weeks.",
      "In the weekend case, the fitting lasted 6 weeks.",
    ],
    [
      "Whichever approach is used, the fitting lasted 8 weeks.",
      "On the shorter approach the fitting lasted 6 weeks.",
    ],
    [
      "Under all assumptions, the fitting fee is £700.",
      "Under Scenario 2 the fitting fee is £500.",
    ],
    [
      "The fitting lasted 8 weeks in any event.",
      "In the weekend case, the fitting lasted 6 weeks.",
    ],
  ])("is set against a named case: %s / %s", async (first, second) => {
    expect(await denialsOf([first, second])).toEqual([[first, second]]);
  });

  it.each([
    [
      "In any event, the fitting lasted 8 weeks.",
      "In the weekend case, the fitting lasted 6 weeks.",
    ],
    [
      "On any view the fitting lasted at least 8 weeks.",
      "In the weekend case, the fitting lasted 9 weeks.",
    ],
    [
      "In both cases the stair fitting lasted 8 weeks.",
      "In Scenario B, the door fitting lasted 6 weeks.",
    ],
    [
      "In both cases the fitting lasted 8 weeks.",
      "In Scenario B, the fitting resumed 6 weeks later.",
    ],
    ["In both cases the fitting lasted 8 weeks.", "In Scenario B, the fitting slipped by 6 weeks."],
  ])("is quiet: %s / %s", async (first, second) => {
    expect(await denialsOf([first, second])).toEqual([]);
  });
});

describe("the status of one document", () => {
  it.each([
    [
      "The minutes of the progress meeting of 7th June 2024 were approved by everyone.",
      "The draft minutes of the progress meeting of 7 June 2024 are in Appendix D.",
    ],
    [
      "The signed statement of 2 May 2024 fixed the sequence.",
      "The statement of 2 May 2024 was not signed.",
    ],
    [
      "The specification dated 2 May 2024 had been approved.",
      "The specification dated 2 May 2024 was awaiting approval.",
    ],
    ["Revision F of the drawing was accepted.", "Revision F of the drawing was rejected."],
    ["The final letter of 2 May 2024 sets the price.", "The letter of 2 May 2024 is only a draft."],
  ])("is reported: %s / %s", async (first, second) => {
    expect(await denialsOf([first, second])).toEqual([[first, second]]);
  });

  it.each([
    [
      "The draft minutes of 7 June 2024 list nine actions.",
      "The agreed minutes of 7 June 2024 list ten actions.",
    ],
    [
      "The minutes of 7 June 2024 were agreed on 18 June 2024.",
      "The minutes of 7 June 2024 were still in draft.",
    ],
    [
      "The agreed minutes of 7 June 2024 record it.",
      "On 9 June 2024 the minutes of 7 June 2024 were still a draft.",
    ],
  ])("is quiet: %s / %s", async (first, second) => {
    expect(await denialsOf([first, second])).toEqual([]);
  });

  it("reads a code in brackets", async () => {
    const listed = "QT-2 Minutes of the progress meeting, 7 June 2024";
    const agreed = "The agreed minutes (QT-2) record the change.";
    const draft = "The minutes of 7th June 2024 were still a draft.";
    expect(await denialsOf([listed, agreed, draft])).toEqual([[agreed, draft]]);
  });

  it("does not give a code a date from elsewhere in its sentence", async () => {
    const agreed = "The agreed minutes QT-2 record that work began on 9 June 2024.";
    const draft = "The minutes of 9 June 2024 were still a draft.";
    expect(await denialsOf([agreed, draft])).toEqual([]);
  });

  it("shows one document once", async () => {
    const agreed = "The agreed minutes of 7 June 2024 record the change.";
    const draft = "The minutes of 7 June 2024 were still a draft.";
    const again = "The minutes of 7 June 2024 had not been approved.";
    expect(await denialsOf([agreed, draft, again])).toEqual([[agreed, draft]]);
  });
});

describe("a document nobody calls open", () => {
  it.each([
    "No draft minutes of 7 June 2024 survive.",
    "Neither party says the minutes of 7 June 2024 were not agreed.",
  ])("is quiet: %s", async (line) => {
    expect(await denialsOf(["The minutes of 7 June 2024 were approved.", line])).toEqual([]);
  });
});
