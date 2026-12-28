/** Cases a person found in Word with the disposable test pack, and their nearest opposites. */

import { describe, expect, it } from "vitest";
import {
  LanguageConventionProfileSchema,
  TypographyRulesSchema,
} from "../../../src/core/domain/StyleProfile";
import { findFiguresToSpell } from "../../../src/rules/figuresToSpell";
import {
  findAbbreviationIssues,
  findCapitalisationIssues,
  findCurrencyIssues,
  findUnitIssues,
  findDateIssues,
} from "../../../src/rules/language";
import { findUnfinishedText } from "../../../src/rules/integrity/unfinished";
import { findTypographyIssues } from "../../../src/rules/typography";
import type { DocumentNode } from "../../../src/core/domain/DocumentSnapshot";

const pairs = (findings: readonly { actual?: string | undefined; expected?: unknown }[]) =>
  findings.map(({ actual, expected }) => [actual, expected]);

describe("figures a house writes in words", () => {
  const found = (text: string) => pairs(findFiguresToSpell(text, 9));

  it("finds a count", () => {
    expect(found("There were 3 inspections.")).toEqual([["3", "three"]]);
    expect(found("The 3 inspections and 2 visits took 5 days.")).toEqual([
      ["3", "three"],
      ["2", "two"],
      ["5", "five"],
    ]);
  });

  it.each([
    "The visit was on 4 March and 4 March 2026.",
    "March 4 was wet; 2026-03-04 was dry.",
    "The pour began at 08:00 and at 8 am.",
    "EOT 2 concerns access. Event 3 followed.",
    "Clause 3 applies. Clauses 3, 4 and 5 apply too.",
    "This is revision 0 of drawing 7 for the works.",
    "The gap is 3 mm and it cost £5 million.",
    "It is 5 to 7 days, or 3.5 days, or 1,250 units.",
    "There were 12 inspections.",
  ])("leaves a figure that names or measures: %s", (text) => {
    expect(found(text)).toEqual([]);
  });
});

describe("dates against a house form", () => {
  const rules = LanguageConventionProfileSchema.parse({
    dates: { formats: [{ id: "day-month-year", format: "D MMMM YYYY", preferred: true }] },
  });
  const found = (text: string) => pairs(findDateIssues({ text, rules }));

  it.each([
    ["14th March 2026", "14 March 2026"],
    ["04 March 2026", "4 March 2026"],
    ["March 14, 2026", "14 March 2026"],
    ["1st of June 2026", "1 June 2026"],
    ["2026-03-14", "14 March 2026"],
  ])("writes %s as %s", (written, expected) => {
    expect(found(`The visit was on ${written}.`)).toEqual([[written, expected]]);
  });

  it("leaves the house form and things that are not dates", () => {
    expect(found("On 14 March 2026, Version 12 2026 was issued. Room 10 2000 mm.")).toEqual([]);
  });
});

describe("spacing and grouping", () => {
  const rules = TypographyRulesSchema.parse({
    thousandsSeparator: "comma",
    normaliseWhitespace: true,
  });
  const found = (text: string) =>
    pairs(
      findTypographyIssues({ text, rules }).filter(({ category }) =>
        /whitespace|thousands/.test(category),
      ),
    );

  it("puts commas where they belong", () => {
    expect(found("It was issued , reviewed and filed.")).toEqual([[" ,", ","]]);
    expect(found("It was issued,reviewed and filed.")).toEqual([[",", ", "]]);
    expect(found("At 1,250 units, x,y and 3.14 stay, as does A,B.")).toEqual([]);
  });

  it("groups a long amount and never a reference", () => {
    expect(found("The quantity was 12500 units.")).toEqual([["12500", "12,500"]]);
    expect(found("It cost £1250 and £1250000.50.")).toEqual([
      ["1250", "1,250"],
      ["1250000", "1,250,000"],
    ]);
    expect(
      found("Record DR12500, Invoice 12500 was paid, reference 12500 is open, in 2026 terms."),
    ).toEqual([]);
  });
});

describe("text left unfinished", () => {
  const found = (text: string) =>
    findUnfinishedText([
      {
        nodeId: "p",
        type: "paragraph",
        text,
        sourcePath: "body/paragraph/0",
        sourceRange: { nodeId: "p", paragraphIndex: 0, startOffset: 0, endOffset: text.length },
        editable: true,
        includedInGovernance: true,
        includedInAIReview: true,
      } as DocumentNode,
    ]).map(({ message }) => message);

  it("finds money with one decimal and a hidden character in a word", () => {
    expect(found("It was £125,000.5.")).toEqual([
      '"£125,000.5" has one decimal place, so a figure may be missing.',
    ]);
    expect(found("The Con\u200btractor came.")).toEqual([
      '"Contractor" has a hidden character inside it.',
    ]);
    expect(found("It was £125,000.50, or £1.5 million, or £1,250.5m.")).toEqual([]);
  });
});

describe("names and short forms", () => {
  const rules = LanguageConventionProfileSchema.parse({
    capitalisation: { properNouns: ["Employer", "Contractor"] },
    abbreviations: { approved: { EOT: "extension of time" }, requireFirstUseExpansion: true },
  });

  it("holds a named party to the house's form", () => {
    const found = (text: string) => pairs(findCapitalisationIssues({ text, rules }));
    expect(found("The EMPLOYER told the contractor.")).toEqual([
      ["EMPLOYER", "Employer"],
      ["contractor", "Contractor"],
    ]);
    expect(found("A contractor from another employer left.")).toEqual([]);
    expect(found("THE EMPLOYER'S CASE")).toEqual([]);
    expect(found("Employment rules apply to any contractor.")).toEqual([]);
  });

  it("offers the full words, except where a number follows the short form", () => {
    const found = (text: string) => pairs(findAbbreviationIssues({ text, rules }));
    expect(found("The EOT was assessed.")).toEqual([["EOT", "extension of time (EOT)"]]);
    expect(found("EOT2 was late.")).toEqual([["EOT", ""]]);
    expect(found("EOT 3 was late.")).toEqual([["EOT", ""]]);
  });
});

describe("units and currency", () => {
  const profile = (value: object) => LanguageConventionProfileSchema.parse(value);

  it("spaces a symbol that can be nothing else, and leaves one that could be", () => {
    const found = (text: string) =>
      findUnitIssues({ text, rules: profile({ units: { valueSpacing: "space" } }) }).length;
    expect(found("The duct is 25mm wide and weighs 10kg.")).toBe(2);
    expect(found("It cost 25m, over 5G, in a 10t lorry with 3 items.")).toBe(0);
  });

  it("drops the s from a symbol", () => {
    const findings = findUnitIssues({
      text: "The duct is 25 mms wide.",
      rules: profile({ units: { valueSpacing: "space" } }),
    });
    expect(findings).toHaveLength(1);
    expect(findings[0]).toMatchObject({ actual: "mms", expected: "mm" });
  });

  it("writes the code for a symbol that names one currency, and asks about the rest", () => {
    const findings = findCurrencyIssues({
      text: "The cost was £100. The other was $200.",
      rules: profile({ currency: { representation: "code" } }),
    }).filter(({ category }) => category === "language.currency.representation");

    expect(findings.map(({ actual, expected }) => [actual, expected])).toEqual([
      ["£100", "GBP 100"],
      ["$200", ""],
    ]);
    expect(findings.map(({ deterministic }) => deterministic?.correctionAvailable)).toEqual([
      true,
      false,
    ]);
  });

  it("reports a marker and its spacing once", () => {
    const rules = profile({ currency: { representation: "symbol", symbolSpacing: "tight" } });
    const found = pairs(findCurrencyIssues({ text: "It cost GBP125,000.", rules }));
    expect(found).toEqual([["GBP125,000", "£125,000"]]);
  });
});
