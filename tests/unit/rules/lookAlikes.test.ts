/**
 * Text that looks like a slip and is not.
 *
 * Every case is a kind of false alarm that real reports gave, in invented words. Beside
 * each group stands the nearest true slip, so a check cannot pass by going quiet.
 */
import { describe, expect, it } from "vitest";
import {
  LanguageConventionProfileSchema,
  TypographyRulesSchema,
} from "../../../src/core/domain/StyleProfile";
import { checkIntervals } from "../../../src/rules/figures/dates";
import { scanInternalReferences } from "../../../src/rules/integrity/internalReferences";
import { checkSources } from "../../../src/rules/integrity/sourceList";
import { findUnfinishedText } from "../../../src/rules/integrity/unfinished";
import {
  findCurrencyIssues,
  findDateIssues,
  findDelimiterPairingIssues,
} from "../../../src/rules/language";
import { findTypographyIssues } from "../../../src/rules/typography";
import { inventedNodes } from "../../helpers/invented";

const language = (over: unknown) => LanguageConventionProfileSchema.parse(over);

describe("references into other documents", () => {
  const HEADINGS = ["# 1. Scope", "# 2. Method", "# 3. Findings", "# 4. Opinion"];
  const messages = (...lines: string[]) =>
    scanInternalReferences(inventedNodes([...HEADINGS, ...lines])).findings.map(
      ({ message }) => message,
    );

  it.each([
    "The duty is in section 7 of the Harbour Safety Act 2011.",
    "The Harbour Safety Act 2011, section 7, sets the duty.",
    "In accordance with Procedural Order No. 1, paragraph 17, I state that I wrote this report.",
    "I refer to her second report, section 6.",
    "The price is in the schedule (R-0042, section 7).",
    "See section 6 of my first report.",
    "See sections 6, 7 and 8 of that plan.",
    "Dr Vance’s section 6 deals with cost.",
    "The rule is section 7 HSC.",
    "Chapter 3, section 6 covers cranes.",
    "Clause 7 fixes the price.",
    "I rely on the Expert Report of Ada Vance at paragraph 7.",
    "In this section I set out the facts.",
    "Section 61 covers drainage.",
    "Section V.A covers drainage.",
  ])("%s", (line) => {
    expect(messages(line)).toEqual([]);
  });

  it("still finds a number this report does not have", () => {
    expect(messages("I explain this in section 6 below.")).toEqual([
      "Section 6 is mentioned but no heading numbered 6 was found",
    ]);
  });

  it("counts the numbers typed at the start of paragraphs", () => {
    const lines = ["5. The wall was old.", "6. The roof was new."];
    expect(messages(...lines, "As paragraph 6 says, it was new.")).toEqual([]);
    expect(messages(...lines, "As paragraph 8 says, it was new.")).toHaveLength(1);
  });

  it("does not take unread numbering for wrong references", () => {
    const many = [3.1, 3.2, 3.3, 4.1, 4.2, 4.3].map((n) => `I return to this in section ${n}.`);
    expect(messages(...many)).toEqual([]);
  });

  it("does not take a year or another scheme for a gap", () => {
    expect(messages("# 2019 season", "# 2021 season", "# 40. Annexed notes")).toEqual([]);
    expect(messages("# 6. Costs")).toEqual(["Heading numbering skips 5 after 4."]);
  });
});

describe("figures, dates and marks", () => {
  const house = TypographyRulesSchema.parse({
    decimalSeparator: "dot",
    thousandsSeparator: "comma",
    enDashSpacing: "spaced",
  });
  const typography = (text: string) =>
    findTypographyIssues({ text, rules: house }).map(({ category }) => category);

  it.each([
    "The yard shut in Q4 2018 and in Q1 2019.",
    "See notes 62,63 on that point.",
    "It was a first–of–a–kind crane.",
    "I rely on C–0390 and QE–07.",
    "See articles 244 and 245 222 Harbour plan.",
    "The wall fell.” 318 195. The roof held.",
    "It ran in 1996-97,29 and to November 20,2009.",
    "The file is at https://example.org/plans--final/2019.",
  ])("typography: %s", (text) => {
    expect(typography(text)).toEqual([]);
  });

  it("typography: still finds a space between thousands", () => {
    expect(typography("It took 12 500 bricks.")).toEqual(["typography.thousandsSeparator"]);
  });

  it("dates: a section number and an address are not dates", () => {
    const rules = language({
      dates: { formats: [{ id: "day-month-year", format: "D MMMM YYYY", preferred: true }] },
    });
    const found = (text: string) => findDateIssues({ text, rules }).length;
    expect(found("See 3.3.94, 4.2.131 and https://example.org/3/4/2021/a.")).toBe(0);
    expect(found("It opened on 25/12/2021.")).toBeGreaterThan(0);
  });

  it("currency: a year before a sum is not the sum", () => {
    const rules = language({ currency: { representation: "symbol", symbolSpacing: "tight" } });
    const found = (text: string) => findCurrencyIssues({ text, rules }).map(({ actual }) => actual);
    expect(found("The refit (Ostend, 2007, EUR 1.7 billion) and 40 DKK.")).toEqual(["EUR 1.7"]);
    expect(found("Totals 1,200 $ 1,087 $ 90%")).toEqual([]);
    expect(found("Sums: 204 USD 39.5m less USD 15.9m.")).not.toContain("204 USD");
    expect(found("It cost 150 EUR in all.")).toEqual(["150 EUR"]);
  });

  it("pairs: list letters and a quotation of several paragraphs", () => {
    const found = (text: string) =>
      findDelimiterPairingIssues({ text, rules: language({}), doubleQuoteStyle: "curly" }).length;
    expect(found("He saw a) the roof; b) the walls; c) the doors.")).toBe(0);
    expect(found("“The roof fell.\n“The wall fell.”")).toBe(0);
    expect(found("He saw (the roof.")).toBe(1);
  });
});

describe("unfinished text, sources and intervals", () => {
  it.each([
    "For every $x spent, two come back.",
    "The panel sat on 4 May 2021. ______________________",
    "______________________ Dr. Ada Vance",
    "'000 tonnes oz oz",
    "xviii. xix. xx. xxi.",
    "Follow us @harbour harbour.example",
  ])("unfinished: %s", (line) => {
    expect(findUnfinishedText(inventedNodes([line]))).toEqual([]);
  });

  it("unfinished: a blank in a sentence is still found", () => {
    expect(findUnfinishedText(inventedNodes(["It was a gap of ______ metres."]))).toHaveLength(1);
  });

  it("sources: a year is not a reference", () => {
    const said = (...lines: string[]) => checkSources(inventedNodes(lines)).findings.length;
    expect(
      said(
        "The Annual Report 2009, 30 March 2010, says so.",
        "The Harbour Report 2009, 17 March 2010, does not.",
      ),
    ).toBe(0);
  });

  it("intervals: a period named earlier is not the time between the dates", () => {
    const found = (text: string) => checkIntervals(text).differences.length;
    expect(
      found("From 4 May 2010 to 22 November 2010, the 5-year period in the lease should be cut."),
    ).toBe(0);
    expect(found("From 4 May 2010 to 22 November 2010, a period of 5 years, it was shut.")).toBe(1);
  });
});
