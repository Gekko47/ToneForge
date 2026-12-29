/** Settled points, values not to be put together, unneeded reasons and compared certainty. */
import { describe, expect, it } from "vitest";
import { pairable } from "../../../../../src/analysis/consistency/argument/settled";
import { relatedIn } from "../../../../../src/analysis/consistency/argument/related";
import { reportSentences } from "../../../../../src/analysis/consistency/argument/sentences";
import { reviewArgument } from "../../../../../src/analysis/consistency/argument/reviewArgument";
import { planStatedValues } from "../../../../../src/analysis/consistency/argument/statedValues";
import { buildExtractionBatches } from "../../../../../src/analysis/consistency/extraction";
import type { ExpertReportClaim } from "../../../../../src/analysis/consistency/contracts";
import { claim } from "../../../../fixtures/consistencyClaims";
import { argumentOf, judge, sentTasks, type TruePair } from "../../../../helpers/judgedArgument";

const sentencesOf = (lines: readonly string[], claims: readonly ExpertReportClaim[] = []) =>
  reportSentences(
    buildExtractionBatches({ revision: "r1", text: lines.join("\n\n"), sections: [] }),
    claims,
  );

const mayPair = (lines: readonly string[]): boolean => {
  const sentences = sentencesOf(lines);
  return pairable(sentences)(sentences[0]!, sentences[1]!);
};

/** The options put forward as a second value, each sentence read as a plain fact. */
function optionsOf(lines: readonly string[]): string[] {
  const claims = sentencesOf(lines).map(
    ({ paragraphId, text: exactText, start: startOffset, end: endOffset }) =>
      claim({
        evidence: { ...claim().evidence, paragraphId, exactText, startOffset, endOffset },
      }),
  );
  const sentences = sentencesOf(lines, claims);
  return planStatedValues(
    {
      sentences,
      related: relatedIn(sentences),
      questions: [],
      notes: [],
      complete: true,
      asksFreely: true,
    },
    [],
  ).tasks.flatMap(({ options }) => options);
}

describe("settled points", () => {
  it("does not pair two differences, however each is introduced", () => {
    expect(
      mayPair([
        "The difference of £300 is between the two drafts.",
        "There is a difference of £9,000 from the claim.",
      ]),
    ).toBe(false);
  });

  it.each([
    "At that stage",
    "By that date",
    "At this point",
    "In that period",
    "Within that phase",
    "During the same month",
    "In this week",
  ])("does not pair what holds %s with the whole", (when) => {
    expect(mayPair([`${when} the door was shut.`, "The door was open."])).toBe(false);
  });

  it("still pairs what is timed by a named event", () => {
    expect(mayPair(["At the time of the fire the door was shut.", "The door was open."])).toBe(
      true,
    );
  });

  it("still pairs two values with neither wording", () => {
    expect(mayPair(["The cost of the gate was £300.", "The cost of the gate was £450."])).toBe(
      true,
    );
    expect(mayPair(["At the gate a man was stood.", "The gate was unmanned."])).toBe(true);
  });
});

describe("values that are not to be put together", () => {
  const survey = "The survey was on 4 May 2023.";
  const again = "The survey took place on 9 May 2023.";

  it("asks about two single dates for one thing", () => {
    expect(optionsOf([survey, again])).toEqual([survey]);
  });

  it.each([
    [
      "a period against one date",
      "Phase 2 of the roof works runs from 4 May 2023 to completion.",
      "Completion of the roof works phase was on 9 June 2023.",
    ],
    [
      "a period between two words",
      "The roof works ran between 4 and 9 May 2023.",
      "The roof works finished on 9 June 2023.",
    ],
    [
      "two documents",
      "AB-1 Letter about the roof leak, 3 May 2023",
      "AB-2 Letter about the roof leak, 9 May 2023",
    ],
    ["two containers", "The summary says 12 working days.", "The narrative says 30 working days."],
  ])("is quiet for %s", (_name, first, second) => {
    expect(optionsOf([first, second])).toEqual([]);
  });

  it("still asks where both sentences give one document", () => {
    const one = "The roof leak is dated 3 May 2023 in letter AB-1.";
    const two = "The roof leak is dated 9 May 2023 in letter AB-1.";
    expect(optionsOf([one, two])).toEqual([one]);
  });

  it("still asks where a date was moved from one to another", () => {
    const one = "The roof works start moved from 3 May 2023 to completion of the piling.";
    const two = "The roof works start was 9 June 2023.";
    expect(optionsOf([one, two])).toEqual([one]);
  });

  it("still asks where the two share more than the container words", () => {
    const one = "The summary says the roof repair took 12 days.";
    const two = "The narrative says the roof repair took 30 days.";
    expect(optionsOf([one, two])).toEqual([one]);
  });
});

const noBasis = async (lines: readonly string[]) =>
  (await argumentOf(lines)).report.findings.filter(({ check }) => check === "noBasis").length;

describe("opinions that need no reason", () => {
  it.each([
    "These sums must be kept separate from the claimed total.",
    "The provisional sums should not be added to the measured work.",
    "In my view “storey” is a spelling variant of “story”.",
    "The deposit must be kept separate from the rent.",
  ])("says nothing of: %s", async (text) => {
    expect(await noBasis([`~${text}`, "The site is in Leeds."])).toBe(0);
  });

  const asFact = async (text: string) => {
    const lines = [text, "The site is in Leeds."];
    const [sentence] = sentencesOf(lines);
    const fact = claim({
      claimClass: "FACT_ASSERTION",
      adoptionStatus: "author_opinion",
      evidence: {
        ...claim().evidence,
        paragraphId: sentence!.paragraphId,
        exactText: text,
        startOffset: sentence!.start,
        endOffset: sentence!.end,
      },
    });
    const { report } = await reviewArgument(
      {
        batches: buildExtractionBatches({ revision: "r1", text: lines.join("\n\n"), sections: [] }),
        claims: [fact],
        questions: [],
        notes: [],
        complete: true,
      },
      { provider: judge([]).provider, includeRawText: true, model: "judge-1" },
    );
    return report.findings.filter(({ check }) => check === "noBasis").length;
  };

  it("passes over a fact that only judges by its words", async () => {
    expect(await asFact("The builder ought not to have left the hatch open.")).toBe(0);
  });

  it("still asks where the words say it is the author's opinion", async () => {
    expect(await asFact("In my opinion the hatch was left open.")).toBe(1);
  });
});

describe("firmness", () => {
  const closing = "The boiler caused the kitchen fire.";
  const asked = async (body: string) => {
    const { provider, prompts } = judge([]);
    await argumentOf(["# 1. Summary", closing, "# 5. Cause", body], [], { provider });
    return prompts
      .flatMap(sentTasks)
      .filter(({ relation }) => relation === "same" || relation === "lessSure");
  };

  it.each([
    "My view on the boiler and kitchen fire is firmer for the first than for the second.",
    "I am more confident about the boiler than the kitchen fire.",
    "My analysis of the boiler and the kitchen fire supports this conclusion.",
    "The windows analysis of the boiler and the kitchen fire supports that finding.",
  ])("is not asked about: %s", async (body) => {
    expect(await asked(body)).toEqual([]);
  });

  it.each([
    "I consider the boiler may have caused the kitchen fire.",
    "My analysis supports the view that the boiler probably caused the kitchen fire.",
    "The floor of the kitchen was firmer than the boiler base after the fire.",
  ])("is still asked about: %s", async (body) => {
    expect(await asked(body)).not.toEqual([]);
  });

  it("sets low priority where the doubt is only in the model's answer", async () => {
    const plain = "The boiler was found to have started the kitchen fire.";
    const pairs: readonly TruePair[] = [["lessSure", "The boiler caused", "was found to have"]];
    const { report } = await argumentOf(["# 1. Summary", closing, "# 5. Cause", plain], pairs);
    expect(report.findings.filter(({ check }) => check === "strength")).toMatchObject([
      { priority: "low" },
    ]);
  });
});
