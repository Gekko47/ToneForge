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

describe("a column total against the same quantity in the text", () => {
  const HOURS = [
    "| Month | Overtime hours |",
    "| June | 100 |",
    "| July | 225 |",
    "| Total | 325 |",
  ];

  it("asks where the text gives another total", () => {
    expect(said("I allow 310 overtime hours.", HOURS)).toEqual([expect.stringContaining("325")]);
  });

  it.each([
    "I allow 325 overtime hours.",
    "I allow 225 overtime hours.",
    "I allow 310 overtime hours, of which 100 fell early.",
    "I allow 310 of which overtime hours are some.",
    "The tenant claims 310 overtime hours.",
    "That is about 6% of the 2,000 overtime hours.",
    "I allow about 330 overtime hours.",
    "In June, 90 overtime hours were booked.",
    "The crew worked 90 overtime hours on 3 May 2022.",
    "I allow 310 standby hours.",
  ])("stays quiet: %s", (text) => {
    expect(said(text, HOURS)).toEqual([]);
  });

  it("stays quiet where two tables have the header", () => {
    expect(said("I allow 310 overtime hours.", [...HOURS, "", ...HOURS])).toEqual([]);
  });

  it("does not take a basis of days for the name of a quantity", () => {
    const table = HOURS.map((row) => row.replace("Overtime hours", "Working days"));
    expect(said("The contract period was 400 working days.", table)).toEqual([]);
  });
});

describe("a row's figure against the cause named in the text", () => {
  const DAYS = [
    "| Cause | Working days |",
    "| Late delivery of the boiler | 6 |",
    "| Frozen pipe | 4 |",
  ];

  it.each([
    "accounts for",
    "accounted for",
    "caused",
    "added",
    "is responsible for",
    "contributed",
    "resulted in",
    "has led to",
  ])("asks: %s", (verb) => {
    expect(said(`The late delivery of the boiler ${verb} 8 working days.`, DAYS)).toHaveLength(1);
  });

  it.each([
    "The late delivery of the boiler accounts for 6 working days.",
    "The late delivery of the boiler accounts for a further 2 working days.",
    "The late delivery of the boiler accounts for 8 working days of the claim.",
  ])("stays quiet: %s", (text) => {
    expect(said(text, DAYS)).toEqual([]);
  });

  it("stays quiet where two rows have one label", () => {
    expect(
      said("The frozen pipe caused 8 working days.", [...DAYS, "| Frozen pipe | 2 |"]),
    ).toEqual([]);
  });
});
