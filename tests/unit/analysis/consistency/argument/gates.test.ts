/** What may be put to the model, firmness, disputed accounts, lists of assumptions, sentences. */
import { describe, expect, it } from "vitest";
import {
  reportSentences,
  isPartyAccount,
} from "../../../../../src/analysis/consistency/argument/sentences";
import { pairable } from "../../../../../src/analysis/consistency/argument/settled";
import { relatedIn } from "../../../../../src/analysis/consistency/argument/related";
import { firmness, planStrength } from "../../../../../src/analysis/consistency/argument/strength";
import type { ExpertReportClaim } from "../../../../../src/analysis/consistency/contracts";
import { buildExtractionBatches } from "../../../../../src/analysis/consistency/extraction";
import { claim } from "../../../../fixtures/consistencyClaims";
import { argumentOf, judge, sentTasks, type TruePair } from "../../../../helpers/judgedArgument";

const sentencesOf = (lines: readonly string[]) =>
  reportSentences(
    buildExtractionBatches({ revision: "r1", text: lines.join("\n\n"), sections: [] }),
    [],
  );

const tasksOf = async (lines: readonly string[], relations: readonly string[]) => {
  const { provider, prompts } = judge([]);
  await argumentOf(lines, [], { provider });
  return prompts.flatMap(sentTasks).filter(({ relation }) => relations.includes(relation));
};

const mayPair = (lines: readonly string[], first = 0, second = 1): boolean => {
  const sentences = sentencesOf(lines);
  return pairable(sentences)(sentences[first]!, sentences[second]!);
};

describe("a table cell", () => {
  const cell = "Roof hatch not locked";
  const full = "The roof hatch was locked.";

  it("is never a side of a denial", async () => {
    expect(await tasksOf([full, cell], ["denies"])).toEqual([]);
    expect(await tasksOf([full, "The roof hatch was not locked."], ["denies"])).not.toEqual([]);
  });

  it("is never a side of a firmness pair", async () => {
    const lines = [
      "# 1. Summary",
      "Hatch probably left unlocked",
      "# 2. Cause",
      "~I consider the hatch was left unlocked.",
    ];
    expect(await tasksOf(lines, ["same", "lessSure"])).toEqual([]);
  });
});

describe("a part and its total", () => {
  it.each([
    ["7 calendar days", "3 days"],
    ["7 days", "3 critical days"],
  ])("are read past the kind of day: %s, %s", (seven, three) => {
    const sum = `The roof took ${seven} and the wall ${three}, 10 days in all.`;
    expect(mayPair([`The wall took ${three}.`, "The job took 10 days.", sum])).toBe(false);
  });

  it("keeps working days apart", () => {
    const sum = "The roof took 7 days and the wall 3 working days, 10 days in all.";
    expect(mayPair(["The wall took 3 days.", "The job took 10 days.", sum])).toBe(true);
  });

  it("passes over a number that labels a section", () => {
    const sum = "Section 8 shows 7 days for the roof and 3 days for the wall, 10 days in all.";
    expect(mayPair(["The wall took 3 days.", "The job took 10 days.", sum])).toBe(false);
  });
});

describe("pairs that compare other things", () => {
  it("does not pair two differences", () => {
    expect(
      mayPair([
        "There is a difference of £40 on the roof.",
        "There is a difference of £90 on the wall.",
      ]),
    ).toBe(false);
  });

  it("does not pair a limited time with the whole", () => {
    expect(mayPair(["At that time the door was shut.", "The door was open."])).toBe(false);
    expect(mayPair(["At that time the door was shut.", "At that time the door was open."])).toBe(
      true,
    );
  });
});

describe("a scenario's premise", () => {
  const premise = "Scenario A assumes that the crane was on site in May.";

  it("is not listed as an assumption, nor put against the record", async () => {
    const { report } = await argumentOf([`~${premise}`, "The crane was not on site in May."]);
    expect(report.assumptions).toEqual([]);
    const lines = [premise, "The crane was not on site in May."];
    expect(await tasksOf(lines, ["denies", "changes", "relies"])).toEqual([]);
  });
});

describe("who is speaking", () => {
  const party = (text: string): boolean => isPartyAccount(sentencesOf([text])[0]!);

  it.each([
    "The letter records the company's position in these words:",
    "The builder's response is equally firm:",
  ])("is a party: %s", (text) => {
    expect(party(text)).toBe(true);
  });

  it.each([
    "The date stated in the deed is 4 May.",
    "The completion date stated that way is 4 May.",
    "My response is as follows:",
    "The survey's account of the roof is short.",
  ])("is not a party: %s", (text) => {
    expect(party(text)).toBe(false);
  });
});

describe("firmness", () => {
  it.each([
    "I recorded the figures from which they could be calculated.",
    "The log shows how the sum could be checked.",
  ])("reads no doubt in: %s", (text) => {
    expect(firmness(text).level).toBe(2);
  });

  it("still reads doubt in could be", () => {
    expect(firmness("The cause could be frost.").level).toBe(0);
  });

  const askedOf = (body: Partial<ExpertReportClaim>) => {
    const sentences = sentencesOf([
      "# 1. Summary",
      "In my opinion the frost split the pipe.",
      "# 5. Cause",
      "The frost split the pipe.",
    ]).map((entry, index) => (index === 1 ? { ...entry, claims: [claim(body)] } : entry));
    const input = {
      sentences,
      related: relatedIn(sentences),
      questions: [],
      notes: [],
      complete: true,
      asksFreely: true,
    };
    return planStrength(input, []).tasks;
  };

  it("is not compared with a sentence the reading calls a plain fact", () => {
    expect(askedOf({ claimClass: "FACT_ASSERTION", adoptionStatus: "author_opinion" })).toEqual([]);
    expect(askedOf({ claimClass: "EXPERT_OPINION", adoptionStatus: "author_opinion" })).not.toEqual(
      [],
    );
  });
});

describe("two accounts the author was not asked to choose between", () => {
  const lines = [
    "# 4. Facts",
    "The tenant says that the boiler failed in January.",
    "The landlord says that the boiler was working until April.",
  ];
  const pairs: readonly TruePair[] = [["version", "failed in January", "working until April"]];
  const versions = async (extra: readonly string[]) =>
    (await argumentOf([...lines, ...extra], pairs)).report.findings.filter(
      ({ check }) => check === "versions",
    );

  it("is asked where nothing is said of the choice", async () => {
    expect(await versions([])).toHaveLength(1);
  });

  it.each([
    "I have not been asked to decide which account is right.",
    "My opinion does not depend on that choice.",
  ])("is not asked where the section says: %s", async (line) => {
    expect(await versions([line])).toEqual([]);
  });
});

describe("assumptions given as a list", () => {
  const listed = async (lines: readonly string[]) =>
    (await argumentOf(lines)).report.assumptions.map(({ place }) => place.text);

  it("marks each item up to the author's own words", async () => {
    const lines = [
      "# 2. Basis",
      "I have made the following assumptions.",
      "The drains were clear.",
      "The meter was read each week.",
      "My opinion follows.",
      "The wall is brick.",
    ];
    expect(await listed(lines)).toEqual([
      "The drains were clear.",
      "The meter was read each week.",
    ]);
  });

  it("stops at the end of the section", async () => {
    const lines = [
      "# 2. Basis",
      "I have made the following assumptions:",
      "# 3. Site",
      "The wall is brick.",
    ];
    expect(await listed(lines)).toEqual([]);
  });

  it("is quiet where the line sends the reader elsewhere", async () => {
    const lines = [
      "I have made the following assumptions, set out in Appendix 2.",
      "The wall is brick.",
    ];
    expect(await listed(lines)).toEqual([]);
  });
});

describe("the end of a sentence after a single capital", () => {
  const texts = (line: string) => sentencesOf([line]).map(({ text }) => text);

  it.each(["Appendix", "Block", "Scenario"])("is read after %s", (word) => {
    expect(texts(`The test is in ${word} C. The rest is here.`)).toEqual([
      `The test is in ${word} C.`,
      "The rest is here.",
    ]);
  });

  it("is not read in a name", () => {
    expect(texts("I met Mr A. Smith on site.")).toEqual(["I met Mr A. Smith on site."]);
  });
});
