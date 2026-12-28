/** Sums, dates, tables and the figures of a claim, worked out again (SB-13, SB-20). */
import { describe, expect, it } from "vitest";
import { checkFigures } from "../../../../src/rules/figures/checkFigures";
import { FINISHED_REPORTS } from "../../../fixtures/finishedReports";
import { inventedNodes, tablesIn } from "../../../helpers/invented";

const review = (lines: readonly string[]) =>
  checkFigures(
    inventedNodes(lines),
    tablesIn(lines).map((rows) => ({ rows, headerRows: 1 })),
  );
const said = (...lines: string[]) => review(lines).findings.map(({ message }) => message);

/** Each line holds one planted slip, and part of what must be said about it. */
const IN_TEXT: readonly (readonly [string, string])[] = [
  // Dates that cannot be.
  ["The notice was served on 31 June 2020.", "June has 30 days"],
  ["The notice was served on 30 February 2021.", "February 2021 has 28 days"],
  ["The notice was served on 29 February 2021.", "February 2021 has 28 days"],
  ["The notice was served on 31st of September 2019.", "September has 30 days"],
  ["The notice was served on 31/11/2020.", "no date 31/11/2020"],
  ["The notice was served on April 31, 2021.", "April has 30 days"],
  // Weekdays that do not fit.
  ["We met on Friday 8 October 2020.", "was a Thursday"],
  ["We met on Monday, 4 March 2020.", "was a Wednesday"],
  ["We met on Sunday the 1st January 2021.", "was a Friday"],
  ["We met on Tuesday 19 December 2018.", "was a Wednesday"],
  // Days between two stated dates.
  [
    "It was due on 2 September 2019 and was issued on 30 September 2019, 26 days later.",
    "is 28 days",
  ],
  ["I inspected on 8 June 2022 and again on 21 June 2022, 14 days later.", "is 13 days"],
  ["The period from 1 March 2021 to 31 March 2021 is 35 days.", "30 days, or 31"],
  ["Work stopped between 3 May 2021 and 31 May 2021 (a period of 6 weeks).", "is 28 days"],
  [
    "It began on 20 January 2020. It should have begun on 6 January 2020, so it was 3 weeks late.",
    "is 14 days",
  ],
  [
    "Work ran from 1 January 2020 to 1 July 2020, a period of nine months.",
    "the text gives nine months",
  ],
  ["The delay ran from 5 April 2021 to 19 April 2021, or 24 days.", "14 days, or 15"],
  // A share of a whole, and a total whose parts follow.
  ["In all, 60 of 240 piles had been driven, representing 30% completion.", "is 25%"],
  [
    "The total is £31,000, consisting only of the same labour £14,000, cranes £9,000 and cabins £6,000.",
    "is £29,000",
  ],
  // Quantity × rate.
  ["It excavated 4,200 m³ at £18.50 per m³, which is £77,000.", "£77,700"],
  ["It laid 1,150 m of pipe at £212 per m, giving £234,800.", "£243,800"],
  ["A further 60 hours of labour at £42.50 per hour comes to £2,250.", "£2,550"],
  ["Site costs were £21,350 per week. I allow 26 weeks, which gives £551,100.", "£555,100"],
  [
    "The rate is £450 per day and I allow 12 days, making £5,600. I allow 12 days × £450 = £5,600.",
    "£5,400",
  ],
  // Percentages.
  ["Overheads are 7.5% of £555,100, which is £46,133.", "£41,632.50"],
  ["Turnover fell by 35%, from £8.2 million to £6.15 million.", "is 25%"],
  ["The loss of £90,000 is 25% of £450,000.", "is 20%"],
  ["Critical delay was 36 of the 45 days (75%).", "is 80%"],
  ["Costs rose by £250,000, from £1,200,000 to £1,400,000.", "is £200,000"],
  // Totals in a sentence.
  ["The frame took 14 weeks and the envelope 9 weeks, a total of 24 weeks.", "is 23 weeks"],
  [
    "I allow an EOT of 34 days, being 20 days for the frame and 12 days for the envelope.",
    "is 32 days",
  ],
  ["The cost was £30,000 + £15,000 = £46,000.", "£45,000"],
  ["The sum of £60,000, comprising £30,000 and £25,000, is due.", "£55,000"],
  [
    "I allow £10,000 for plant, £12,000 for labour and £8,000 for materials, a total of £31,000.",
    "is £30,000",
  ],
];

const TABLES: readonly (readonly [readonly string[], string])[] = [
  [["| Event | Days", "| Drawings | 20", "| Glazing | 12", "| Total | 33"], "“Days” adds up to 32"],
  [
    [
      "| Item | Claimed (£) | Assessed (£)",
      "| A | 98,000 | 77,700",
      "| B | 301,000 | 243,800",
      "| Total | 399,000 | 312,500",
    ],
    "“Assessed (£)” adds up to 321,500",
  ],
  [
    [
      "| Item | Qty | Rate | Amount",
      "| Pipe | 1,150 | £212.00 | £234,800.00",
      "| Labour | 60 | £42.50 | £2,550.00",
    ],
    "1,150 × £212.00 is £243,800.00",
  ],
  [
    [
      "| Head | Claimed | Assessed | Difference",
      "| A | 98,000 | 77,700 | 30,300",
      "| B | 50,000 | 40,000 | 10,000",
    ],
    "98,000 and 77,700 is 20,300",
  ],
  [
    [
      "| Item | 2019 | 2020 | Total",
      "| Plant | 1,200 | 1,300 | 2,600",
      "| Labour | 2,000 | 2,500 | 4,500",
    ],
    "This row adds up to 2,500",
  ],
  [
    [
      "| Item | £",
      "| Works | 50,000",
      "| Extras | 7,500",
      "| Subtotal | 56,500",
      "| VAT | 11,500",
      "| Total | 69,000",
    ],
    "adds up to 57,500; the subtotal given is 56,500",
  ],
  [
    [
      "| Item | £",
      "| Works | 50,000",
      "| Extras | 7,500",
      "| Less payments | 10,000",
      "| Total | 57,500",
    ],
    "adds up to 47,500",
  ],
  [
    ["| Window | Critical delay (days)", "| 1 | 15", "| 2 | 9", "| 3 | 21", "| Total | 54"],
    "adds up to 45",
  ],
];

describe("planted slips (SB-13)", () => {
  it("has 42 of them", () => {
    expect(IN_TEXT.length + TABLES.length).toBe(42);
  });
  it.each(IN_TEXT)("%s", (text, message) => {
    const found = said(text);
    expect(found).toHaveLength(1);
    expect(found[0]).toContain(message);
  });
  it.each(TABLES)("%j", (rows, message) => {
    const found = said(...rows);
    expect(found).toHaveLength(1);
    expect(found[0]).toContain(message);
  });
});

describe("planted slips in a claim (SB-20)", () => {
  const heads = (total: string) => [
    "| Head of claim | Amount",
    "| Measured work | £324,050",
    "| Prolongation | £555,100",
    "| Overheads | £41,633",
    `| Total | ${total}`,
  ];
  const planted: readonly (readonly [readonly string[], string])[] = [
    [heads("£902,783"), "£920,783"],
    [heads("£1,020,783"), "£920,783"],
    [heads("£865,683"), "£920,783"],
    [
      ["| Head | Amount (£)", "| Loss | 10,000.50", "| Expense | 2,000.25", "| Total | 12,010.75"],
      "12,000.75",
    ],
    [
      ["My valuation of the claim is £90,000.", "I now value the claim at £80,000."],
      "£80,000 here",
    ],
    [["The base date is March 2020.", "All prices are at 2Q 2020."], "2Q 2020 here"],
    [
      ["I value the claim at £1,284,500.", "I value the claim at £1,248,500."],
      "£1,248,500 here and £1,284,500 elsewhere",
    ],
    [
      [
        "My valuation of the claim is £1.2 million.",
        "I therefore assess the claim at £1.4 million.",
      ],
      "£1.4 million here",
    ],
    [
      ["The Claimant puts it at £1,910,000.", "The Claimant values the claim at £1,190,000."],
      "amount claimed",
    ],
    [["The Contractor claims £90,000.", "The Contractor claims £95,000."], "amount claimed"],
    [
      [
        "All rates are at October 2020 prices.",
        "The remedial work is valued at March 2021 prices.",
      ],
      "at March 2021 here and at October 2020",
    ],
    [["The base date is 1 October 2020.", "I price the work at 3Q 2021 prices."], "3Q 2021"],
    [["My prices are at January 2020.", "The base date was January 2021."], "January 2021"],
    [
      ["All sums are in pounds sterling.", "The crane cost $45,000."],
      "$45,000 is in another currency",
    ],
    [["The figures are stated in US dollars.", "Plant came to €12,000."], "in US dollars"],
    [["All amounts in this report are in euros.", "The bond was £50,000."], "in euros"],
    [["I assess the loss at £90,000.", "I assess the loss at £95,000."], "Your valuation"],
    [["My assessment is £90,000.", "My overall assessment is £99,000."], "Your valuation"],
    [
      ["The Employer assesses the claim at £640,000.", "The Employer puts the claim at £460,000."],
      "amount claimed",
    ],
    [
      [
        "| Head | Claimed (£) | Assessed (£)",
        "| A | 90,000 | 70,000",
        "| B | 20,000 | 10,000",
        "| Total | 110,000 | 90,000",
      ],
      "“Assessed (£)” adds up to 80,000",
    ],
    [
      [
        "| Head | Claimed (£) | Assessed (£)",
        "| A | 90,000 | 70,000",
        "| B | 20,000 | 10,000",
        "| Total | 101,000 | 80,000",
      ],
      "“Claimed (£)” adds up to 110,000",
    ],
  ];
  it.each(planted)("%j", (lines, message) => {
    const found = said(...lines);
    expect(found).toHaveLength(1);
    expect(found[0]).toContain(message);
  });

  it("counts a total it cannot read, and says nothing about it", () => {
    const check = review(["| Head | Amount (£)", "| A | 1.25m", "| B | TBC", "| Total | 2"]);
    expect(check).toMatchObject({ findings: [], unread: 1 });
  });

  it.each([
    [["I value the claim at £1,284,500. The Claimant puts it at £1,910,000."]],
    [
      [
        "I value the claim at £1,284,500.",
        "If the ground differs, I value the claim at £1,190,000.",
      ],
    ],
    [["I value the claim at £1,284,500.", "I value the claim at £1.28 million."]],
    [
      [
        "All rates are at October 2020 prices.",
        "I adjusted them from March 2019 to October 2020 prices.",
      ],
    ],
    [["All rates are at October 2020 prices.", "The Claimant's sums are at March 2021 prices."]],
    [
      [
        "All sums are in pounds sterling.",
        "The crane cost $45,000, which I convert at 1.25 to £36,000.",
      ],
    ],
    [["The invoice was for $45,000. I value the claim at £90,000."]],
  ])("stays quiet for %j", (lines) => {
    expect(said(...lines)).toEqual([]);
  });
});

describe("a rate named as one", () => {
  it.each([
    "The work took 30 days at a rate of £1,500 per day, giving £54,000.",
    "I allow 30 days at the agreed rate of £1,500 per day, which is £54,000.",
  ])("works out: %s", (text) => {
    expect(said(text).join()).toContain("£45,000");
  });

  it.each([
    "The work took 30 days at a rate of £1,500 per day, giving £45,000.",
    "The work took 30 days at a rate of £1,500 per day, and a deposit of £54,000 was paid.",
    "Interest ran for 30 days at a rate of 8% per year, giving £54.",
  ])("stays quiet for: %s", (text) => {
    expect(said(text)).toEqual([]);
  });
});

describe("the order of events, and one date less another", () => {
  const PILES = "[P4] Test pile TP-02 was carried out on 4 May 2021.";
  const SURVEY = "The dilapidation survey DS-1 took place on 2 May 2021.";

  it("finds an order the stated dates do not allow", () => {
    expect(
      said(PILES, SURVEY, "Test pile TP-02 took place before the dilapidation survey DS-1."),
    ).toEqual([
      "“Test pile TP-02” is dated 4 May 2021 and “the dilapidation survey DS-1” 2 May 2021, which is the other way round.",
    ]);
    expect(
      said(PILES, SURVEY, "Test pile TP-02 took place after the dilapidation survey DS-1."),
    ).toEqual([]);
  });

  it.each([
    "Test pile TP-03 took place before the dilapidation survey DS-1.",
    "Test pile TP-02 was planned and took place before the dilapidation survey DS-1.",
    "The Claimant alleges that test pile TP-02 took place before the dilapidation survey DS-1.",
    "Test pile TP-02 took place before the dilapidation survey DS-1 was approved.",
  ])("leaves what it cannot settle: %s", (line) => {
    expect(said(PILES, SURVEY, line)).toEqual([]);
  });

  it("settles nothing where an event is dated twice", () => {
    const again = "Test pile TP-02 was carried out on 1 May 2021.";
    const order = "Test pile TP-02 took place before the dilapidation survey DS-1.";
    expect(said(PILES, again, SURVEY, order)).toEqual([]);
  });

  it("works out one date less another", () => {
    expect(said("The delay, measured as 19 May minus 4 May 2021, was 12 days.")).toEqual([
      "19 May minus 4 May 2021 is 15 days; the text gives 12 days.",
    ]);
    expect(
      said("The delay was exactly 15 calendar days, measured as 19 May minus 4 May 2021."),
    ).toEqual([]);
    expect(said("The delay was 11 working days, measured as 19 May minus 4 May 2021.")).toEqual([]);
  });
});

describe("look-alikes", () => {
  it.each([
    "The notice was served on 29 February 2020 and on 3/4/2021.",
    "We met on Thursday 8 October 2020 and Friday, 9 October 2020.",
    "It was issued on 1 March 2021 and accepted on 9 April 2021, 14 days after the reminder.",
    "It was issued on 1 March 2021 and accepted on 9 April 2021, 28 working days later.",
    "The period from 1 March 2021 to 31 March 2021 is 31 days.",
    "The period from 1 March 2021 to 31 March 2021 is 30 days.",
    "Work ran from 5 January 2021 to 28 June 2021, about 25 weeks.",
    "The slab took 14 weeks instead of 9 weeks, a total of 5 weeks too long.",
    "One third is 33.3% of the total. Costs were £10.33 × 3 = £31.",
    "Overheads are 7.5% of £555,100, which is about £42,000.",
    "Turnover was £8.2 million in 2017 and £6.15 million in 2018, 25% below plan.",
    "He said that “the sum of £30,000 + £15,000 = £46,000 was agreed”.",
    "Section 3.2.2020 refers to clause 31.6 and to drawing 30/2/A.",
    "I allow 12 days for the frame and 8 of the 16 days for the glazing, a total of 20 days.",
    "Labour cost £20 per hour for 8 hours and £30 per hour for 2 hours.",
  ])("stays quiet for: %s", (text) => {
    expect(said(text)).toEqual([]);
  });

  it.each([
    [["| Item | Share", "| A | 33.3%", "| B | 33.3%", "| C | 33.3%", "| Total | 100%"]],
    [["| Item | £m", "| A | 1.2", "| B | 1.3", "| C | 1.4", "| Total | 4.0"]],
    [["| Item | £", "| A | 10,001", "| B | 20,001", "| Total | 30,003"]],
    [["| Rate | Price per m", "| A | 10", "| B | 20", "| Total | 50"]],
    [["| Item | £", "| Works | 50,000", "| Less retention | (2,500)", "| Total | 47,500"]],
    [
      [
        "| Item | £",
        "| A | 1,500",
        "| B | 2,000",
        "| Subtotal | 3,500",
        "| C | 500",
        "| D | 700",
        "| Subtotal | 1,200",
        "| Total | 4,700",
      ],
    ],
  ])("stays quiet for the table %j", (rows) => {
    expect(said(...rows)).toEqual([]);
  });
});

it.each(Object.entries(FINISHED_REPORTS))(
  "finds nothing in the finished %s report",
  (_n, lines) => {
    expect(said(...lines)).toEqual([]);
  },
);

it("never says which figure is right", () => {
  const all = [...IN_TEXT.map(([text]) => [text]), ...TABLES.map(([rows]) => rows)].flatMap((l) =>
    said(...l),
  );
  expect(
    all.filter((message) => /\b(?:error|wrong|incorrect|should be|mistake)\b/iu.test(message)),
  ).toEqual([]);
});
