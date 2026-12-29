/** What a gate may keep from the model, and what it must not. */
import { describe, expect, it } from "vitest";
import { relatedIn } from "../../../../../src/analysis/consistency/argument/related";
import { reportSentences } from "../../../../../src/analysis/consistency/argument/sentences";
import { pairable } from "../../../../../src/analysis/consistency/argument/settled";
import { planStatedValues } from "../../../../../src/analysis/consistency/argument/statedValues";
import { givesPeriod } from "../../../../../src/analysis/consistency/normalisation/periods";
import { buildExtractionBatches } from "../../../../../src/analysis/consistency/extraction";
import { claim } from "../../../../fixtures/consistencyClaims";

const sentencesOf = (lines: readonly string[]) => {
  const batches = buildExtractionBatches({
    revision: "r1",
    text: lines.join("\n\n"),
    sections: [],
  });
  const claims = reportSentences(batches, []).map(
    ({ paragraphId, text: exactText, start: startOffset, end: endOffset }) =>
      claim({
        evidence: { ...claim().evidence, paragraphId, exactText, startOffset, endOffset },
      }),
  );
  return reportSentences(batches, claims);
};
const mayPair = (first: string, second: string): boolean => {
  const sentences = sentencesOf([first, second]);
  return pairable(sentences)(sentences[0]!, sentences[1]!);
};
const asked = (first: string, second: string): number => {
  const sentences = sentencesOf([first, second]);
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
  ).tasks.length;
};

describe("a limited time", () => {
  it.each([
    ["At that time the yard was shut.", "The yard was open in June 2024."],
    ["By that date the floor had been laid.", "The floor had not been laid by 7 June 2024."],
    ["During that week the yard was shut.", "The yard was never shut."],
  ])("does not hide: %s / %s", (first, second) => {
    expect(mayPair(first, second)).toBe(true);
  });

  it("still keeps a part's figure from the whole", () => {
    expect(mayPair("At that time the yard held 3 vans.", "The yard held 9 vans.")).toBe(false);
  });
});

describe("documents named by code", () => {
  it("asks where a second code only confirms", () => {
    expect(
      asked(
        "The crane order QT-1 was placed on 7 June 2024.",
        "The crane order, confirmed by QT-2, was placed on 9 June 2024.",
      ),
    ).toBeGreaterThan(0);
  });

  it("does not ask where each code is its sentence's subject", () => {
    expect(
      asked("Crane order QT-1 is dated 7 June 2024.", "Crane order QT-2 is dated 9 June 2024."),
    ).toBe(0);
  });
});

describe("a period against the day the thing finished", () => {
  const period = "The yard paving ran from 3 June 2024 to 7 June 2024.";

  it("asks where the end differs", () => {
    expect(asked(period, "The yard paving finished on 21 June 2024.")).toBeGreaterThan(0);
  });

  it("does not ask where the end agrees", () => {
    expect(asked(period, "The yard paving finished on 7 June 2024.")).toBe(0);
  });

  it("does not ask of a start date", () => {
    expect(asked(period, "The yard paving began on 21 June 2024.")).toBe(0);
  });
});

describe("the one period pattern", () => {
  it.each([
    "from 4th May to 9th May",
    "from 4 Sept to completion",
    "between 3 and 20 June",
    "from May 4, 2024 until handover",
  ])("reads %s", (words) => {
    expect(givesPeriod(`The works ran ${words}.`)).toBe(true);
  });

  it("does not take a moved date as a period", () => {
    expect(givesPeriod("The handover moved from 3 May to 9 May.")).toBe(false);
  });
});
