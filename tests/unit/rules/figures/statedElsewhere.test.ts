/** One thing given two values in the report's own words (SB-13). */
import { describe, expect, it } from "vitest";
import { checkFigures } from "../../../../src/rules/figures/checkFigures";
import { inventedNodes } from "../../../helpers/invented";

const said = (...lines: string[]) =>
  checkFigures(inventedNodes(lines), []).findings.map(({ message }) => message);

/** Each line or lines hold one slip, and both values the message must give. */
const SLIPS: readonly (readonly [readonly string[], readonly string[]])[] = [
  // One sentence, two places.
  [
    ["The lift was out for 9 days in the analysis and 12 days in the summary."],
    ["9 days", "12 days"],
  ],
  [["The roof is priced at £6,100 in Section 3, but £6,700 in Appendix B."], ["£6,100", "£6,700"]],
  [
    ["The ovens failed on 4 May 2022 in the narrative and 14 May 2022 in the table."],
    ["4 May 2022", "14 May 2022"],
  ],
  // The part's figure against the one before it.
  [["The combined cost is £8,400. The closing summary gives £9,400."], ["£8,400", "£9,400"]],
  [
    ["The roof was closed for 15 days. Section 4 states that the total is 18 days."],
    ["15 days", "18 days"],
  ],
  [
    ["Slating costs 40 hours at £30 per hour, or £1,200. The schedule shows £1,500."],
    ["£1,200", "£1,500"],
  ],
  // Two bases.
  [
    ["The closure was 20 calendar days in the analysis and 20 working days in the summary."],
    ["calendar days", "working days"],
  ],
  [
    ["The closure lasted 20 calendar days. The summary gives 14 working days."],
    ["calendar days", "working days"],
  ],
  // One number, two time units.
  [
    ["The bakery oven was idle for 2,600 hours.", "I price the idle oven for 2,600 days."],
    ["2600", "hours", "days"],
  ],
  [
    ["The crew logged 1,500 hours, which the invoice bills as 1,500 days."],
    ["1500", "hours", "days"],
  ],
];

const CORRECT: readonly (readonly string[])[] = [
  [
    "The stairs were shut for 9 days in Table 1 for the lift and 12 days in Table 2 for the stairs.",
  ],
  ["The repair is £1.2 million in the summary and £1,200,000 in Appendix A."],
  ["The lift was out for 9 days in the analysis and 9 days in the summary."],
  ["The amount claimed is £8,400. The summary gives £9,400 as my assessment."],
  ["The Contractor claims £8,400. The closing summary gives £9,400."],
  ["In the first scenario the cost is £8,400. The summary gives £9,400."],
  ["The combined cost is £8,400. The closing summary gives £9,400 for the car park."],
  ["The combined cost is £8,400. The closing summary gives £900 of which the lift is part."],
  ["The combined cost is £8,400. The closing summary gives £9,400, including fees of £1,000."],
  ["The combined cost is £8,400. The closing summary gives £8,400."],
  ["The combined cost is £8,400. The closing summary gives the Employer's figure of £9,400."],
  ["Paint was £300 and timber £400. The summary gives £900."],
  ["The combined cost is £8,400.", "The closing summary gives £9,400."],
  ["The closure lasted 20 calendar days, which is equivalent to 14 working days in the summary."],
  [
    "The closure was 20 calendar days in the analysis and 14 working days in the summary. The conversion removes weekends.",
  ],
  ["The crane was hired for 120 days.", "The generator ran for 120 hours."],
  ["The crane was hired for 80 days.", "The crane ran for 80 hours."],
  ["The summary says “the lift was out for 9 days in the analysis and 12 days in the summary”."],
];

describe("one thing with two values", () => {
  it.each(SLIPS.filter(([lines]) => !lines.join(" ").startsWith("The closure lasted")))(
    "asks about: %j",
    (lines, parts) => {
      const found = said(...lines);
      expect(found).toHaveLength(1);
      parts.forEach((part) => expect(found[0]).toContain(part));
    },
  );

  it("asks about the basis where two sentences give one period two ways", () => {
    const found = said("The closure lasted 20 calendar days. The summary gives 14 working days.");
    expect(found).toHaveLength(1);
    expect(found[0]).toContain("Is the basis explained?");
  });

  it.each(CORRECT)("leaves alone: %s", (...lines) => {
    expect(said(...lines)).toEqual([]);
  });
});

describe("a base date", () => {
  it("is asked about once where one sentence gives two", () => {
    const line = "The base date is 1 June 2021 in Section 2 and 1 July 2021 in the summary.";
    expect(said(line)).toHaveLength(1);
    expect(said("The base date is March 2021.", line)).toHaveLength(1);
  });

  it("is still compared between paragraphs", () => {
    expect(said("The base date is March 2021.", "The base date was June 2021.")).toHaveLength(1);
  });
});

describe("one period in calendar and in working days", () => {
  it("asks where one paragraph gives the same number both ways", () => {
    const found = said(
      "The hall was shut for 12 calendar days. The school moved out. In all, the hall was closed to the school for 12 working days.",
    );
    expect(found).toHaveLength(1);
    expect(found[0]).toContain("Is the basis explained?");
  });

  it("asks where the part restating it gives no basis", () => {
    expect(said("The closure lasted 12 days. The summary gives 12 working days.")).toHaveLength(1);
  });

  it.each([
    "The tenant had 5 calendar days’ notice, and the landlord 5 working days to reply.",
    "The notice allows 5 calendar days. The notice allows the landlord 5 working days to reply.",
    "The work must start within 5 calendar days of the notice. The notice must be answered within 5 working days.",
    "The hall was shut for 12 calendar days, that is 8 working days.",
    "The hall was shut for 12 calendar days. The hall was closed for 12 working days, which is equivalent.",
    "The roof was wet for 12 calendar days. The kitchen was fitted in 12 working days.",
    "The closure lasted 12 days. The summary gives 12 days.",
  ])("leaves alone: %s", (line) => {
    expect(said(line)).toEqual([]);
  });

  it("does not join two sections", () => {
    expect(
      said(
        "# Roof",
        "The hall was shut for 12 calendar days.",
        "# Kitchen",
        "The hall was shut for 12 working days.",
      ),
    ).toEqual([]);
  });
});

describe("a restated value behind one word", () => {
  it.each([
    "The total is £8,100 excluding VAT. The final conclusion states £8,900.",
    "I allow 40 hours at £20 per hour. A separate table states 45 hours.",
    "I allow 40 hours. Another schedule gives 45 hours.",
  ])("asks about: %s", (line) => {
    expect(said(line)).toHaveLength(1);
  });

  it.each([
    "The total is £8,100 excluding VAT. The summary gives £9,720 including VAT.",
    "I allow 40 hours. An alternative schedule gives 45 hours.",
    "The total is £8,100 excluding the roof. The summary gives £8,900.",
  ])("leaves alone: %s", (line) => {
    expect(said(line)).toEqual([]);
  });
});

describe("a word between the number and its unit", () => {
  it.each([
    ["I allow 340 extra hours. A separate table states 360 hours.", "340 extra hours"],
    ["I allow 12 additional days. A separate table states 15 days.", "12 additional days"],
    ["The crew logged 30 lost weeks. The summary gives 34 weeks.", "30 lost weeks"],
    ["I allow 340 extra hours. A separate table states 360 extra hours.", "360 extra hours"],
  ])("reads the unit in: %s", (line, part) => {
    const found = said(line);
    expect(found).toHaveLength(1);
    expect(found[0]).toContain(part);
  });

  it.each([
    "I allow 340 overtime hours. A separate table states 360 lost hours.",
    "I allow 340 hours. A separate table states a further 20 hours.",
    "I allow 340 or so hours. A separate table states 360 hours.",
    "I allow 340 extra hours and 20 hours. A separate table states 360 hours.",
    "I allow 340 extra hours. A separate table states 360 hours and 20 hours.",
    "I allow 340 spare hours. A separate table states 360 hours.",
  ])("leaves alone: %s", (line) => {
    expect(said(line)).toEqual([]);
  });
});

describe("a period with its basis named on one side only", () => {
  it("asks which kind of day is meant", () => {
    expect(said("The closure lasted 12 days. The summary gives 12 working days.")).toEqual([
      "This period is given as 12 working days and as 12 days. Which kind of day is meant?",
    ]);
  });
});
