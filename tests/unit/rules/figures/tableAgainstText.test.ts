/** A figure in the text against the row of the table it is about (SB-9). */
import { describe, expect, it } from "vitest";
import { checkFigures } from "../../../../src/rules/figures/checkFigures";
import { inventedNodes, tablesIn } from "../../../helpers/invented";

const TABLE = [
  "| Item | Cost (£) | Delay (days) |",
  "| Roof repairs | 4,500 | 12 |",
  "| Window frames | £2,250 | 7 |",
  "| Drainage | 1,100 | 3 |",
];
const said = (text: string, table: readonly string[] = TABLE): string[] => {
  const lines = ["# 4. Costs", ...table, text];
  return checkFigures(
    inventedNodes(lines),
    tablesIn(lines).map((rows) => ({ rows, headerRows: 1 })),
  ).findings.map(({ message }) => message);
};

describe("a table figure that differs from the text", () => {
  it.each([
    ["The roof repairs cost £4,700.", "£4,700 for “Roof repairs”; the table gives £4,500."],
    ["The window frames came to £2,520.", "the table gives £2,250."],
    ["The delay to the drainage was 5 days.", "the table gives 3 days."],
  ])("%s", (text, message) => {
    expect(said(text)).toEqual([expect.stringContaining(message)]);
  });

  it.each([
    "The roof repairs cost £4,500.",
    "The roof repairs cost about £4.5k.",
    "The roof repairs were estimated at £4,700.",
    "The claimant says that the roof repairs cost £4,700, as claimed.",
    "The roof repairs would have cost £4,700.",
    "The roof repairs cost £4,700 more than the gutters.",
    "The roof repairs and the drainage cost £5,600.",
    "The roof repairs cost £90 per hour.",
    "The scaffold for the roof repairs cost £800.",
    "The roof repairs were 80% complete.",
  ])("stays quiet: %s", (text) => {
    expect(said(text)).toEqual([]);
  });

  it("stays quiet where two rows have the same name", () => {
    expect(said("The roof repairs cost £4,700.", [...TABLE, "| Roof repairs | 900 | 1 |"])).toEqual(
      [],
    );
  });
});
