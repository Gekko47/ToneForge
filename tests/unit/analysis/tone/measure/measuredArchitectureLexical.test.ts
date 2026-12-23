import { describe, expect, it } from "vitest";
import { SPELLING_SURFACES } from "../../../../../src/rules/variants/spelling/findSpellingVariants";
import { computeFeatures } from "../../../../../src/analysis/tone/measure/features";
import { MARKER_CLASSES } from "../../../../../src/analysis/tone/measure/markers";
import { measuredDimensions } from "../../../../../src/analysis/tone/measure/measuredDimensions";
import { dimensionsWith, valueOf } from "./measureFixture";

const FILLER =
  "The group kept each item during the stage and the item stayed with the group during each stage.";

function withFiller(text: string, repetitions = 3): string {
  return `${text} ${Array.from({ length: repetitions }, () => FILLER).join(" ")}`;
}

type Overrides = Parameters<typeof dimensionsWith>[0];

function fieldValue(overrides: Overrides, dimension: "T11" | "T12" | "T13" | "T15", field: string) {
  return valueOf(dimensionsWith(overrides), dimension, field as Parameters<typeof valueOf>[2]);
}

function fieldsOfDimension(overrides: Overrides, dimension: "T11" | "T12" | "T13" | "T15") {
  return dimensionsWith(overrides)
    .find((entry) => entry.dimension === dimension)
    ?.values.map((value) => value.field);
}

function measuredFromText(
  text: string,
  maskedRanges: readonly { start: number; end: number }[] = [],
  toneAvoid: readonly string[] = [],
) {
  const features = computeFeatures(text, maskedRanges, { toneAvoid });
  return measuredDimensions({ segmentId: "segment-text", text, features });
}

describe("T11 sentence architecture", () => {
  it("maps complexity at the median-word edges", () => {
    const complexity = (sentenceWordMedian: number) =>
      fieldValue({ sentenceWordMedian }, "T11", "sentenceArchitecture.complexity");
    expect(complexity(14)).toBe("simple");
    expect(complexity(15)).toBe("moderate");
    expect(complexity(24)).toBe("moderate");
    expect(complexity(25)).toBe("complex");
  });

  it("rounds and clamps target words", () => {
    const target = (sentenceWordMedian: number) =>
      fieldValue({ sentenceWordMedian }, "T11", "sentenceArchitecture.targetWords");
    expect(target(2)).toBe(5);
    expect(target(5)).toBe(5);
    expect(target(22.4)).toBe(22);
    expect(target(22.5)).toBe(23);
    expect(target(60)).toBe(60);
    expect(target(80)).toBe(60);
  });

  it("maps sentence variability at population-SD ratio edges", () => {
    const variability = (sentenceLengths: readonly number[]) =>
      fieldValue(
        { sentenceCount: sentenceLengths.length, sentenceLengths },
        "T11",
        "sentenceArchitecture.sentenceVariability",
      );
    expect(variability([14, 14, 26, 26])).toBe("low");
    expect(variability([13, 13, 27, 27])).toBe("medium");
    expect(variability([7, 7, 33, 33])).toBe("medium");
    expect(variability([6, 6, 34, 34])).toBe("high");
    expect(
      fieldsOfDimension({ sentenceCount: 3, sentenceLengths: [10, 20, 30] }, "T11"),
    ).not.toContain("sentenceArchitecture.sentenceVariability");
  });
});

describe("T12 paragraph architecture", () => {
  it("rounds and clamps target words", () => {
    const target = (averageParagraphWords: number) =>
      fieldValue({ averageParagraphWords }, "T12", "paragraphArchitecture.targetWords");
    expect(target(19.4)).toBe(20);
    expect(target(20)).toBe(20);
    expect(target(50.4)).toBe(50);
    expect(target(400)).toBe(400);
    expect(target(500)).toBe(400);
  });
});

describe("T13 transitions", () => {
  it("maps question and opening-connective sentence shares in order", () => {
    const transitions = (questionSentences: number, connectiveOpeningSentences: number) =>
      fieldValue(
        { sentenceCount: 20, questionSentences, connectiveOpeningSentences },
        "T13",
        "transitions",
      );
    expect(transitions(3, 0)).toBe("rhetorical");
    expect(transitions(2, 4)).toBe("explicit");
    expect(transitions(0, 4)).toBe("explicit");
    expect(transitions(2, 3)).toBe("restrained");
    expect(transitions(0, 0)).toBe("restrained");
    expect(transitions(3, 4)).toBe("rhetorical");
  });

  it("labels ordinary and-joined prose restrained", () => {
    const text = withFiller(
      "The review is clear and the record is complete. " +
        "The panel agrees and the schedule is fixed. " +
        "The evidence supports and the findings follow.",
    );
    const transitions = measuredFromText(text)
      .find((entry) => entry.dimension === "T13")
      ?.values.find((value) => value.field === "transitions")?.value;
    expect(transitions).toBe("restrained");
  });
});

describe("T15 lexical preferences", () => {
  it("maps evaluative plus intensifier rates at the edges", () => {
    const evaluative = (wordCount: number, evaluativeCount: number, intensifiers = 0) =>
      fieldValue(
        { wordCount, markers: { evaluative: evaluativeCount, intensifiers } },
        "T15",
        "lexicalPreferences.evaluativeLanguage",
      );
    expect(evaluative(100, 0, 0)).toBe("none");
    expect(evaluative(100, 1, 0)).toBe("restrained");
    expect(evaluative(200, 2, 0)).toBe("restrained");
    expect(evaluative(200, 3, 0)).toBe("restrained");
    expect(evaluative(200, 4, 0)).toBe("explicit");
    expect(evaluative(100, 1, 1)).toBe("explicit");
  });

  it("emits toneAvoidHits only when the count is above zero", () => {
    expect(fieldsOfDimension({ toneAvoidCount: 0 }, "T15")).toEqual([
      "lexicalPreferences.evaluativeLanguage",
    ]);
    expect(fieldsOfDimension({ toneAvoidCount: 3 }, "T15")).toContain(
      "lexicalPreferences.toneAvoidHits",
    );
    expect(fieldValue({ toneAvoidCount: 3 }, "T15", "lexicalPreferences.toneAvoidHits")).toBe(3);
  });

  it("measures toneAvoid spans but ignores terms inside masked quotations", () => {
    const text = withFiller('The panel said "we will utilize it" clearly.');
    const start = text.indexOf('"');
    const end = text.lastIndexOf('"') + 1;
    const masked = measuredFromText(text, [{ start, end }], ["utilize"]);
    const t15 = masked.find((entry) => entry.dimension === "T15");
    expect(t15?.values.map((value) => value.field)).toEqual([
      "lexicalPreferences.evaluativeLanguage",
    ]);
    expect(t15?.evidence).toEqual([]);

    const visibleText = withFiller("The panel will utilize it.");
    const visible = measuredFromText(visibleText, [], ["utilize"]);
    const visibleT15 = visible.find((entry) => entry.dimension === "T15");
    expect(
      visibleT15?.values.find((value) => value.field === "lexicalPreferences.toneAvoidHits")?.value,
    ).toBe(1);
    expect(visibleT15?.evidence).toHaveLength(1);
    expect(visibleT15?.evidence[0]?.excerpt).toBe("The panel will utilize it.");
  });

  it("keeps T15 membership spelling-invariant over SPELLING_SURFACES", () => {
    const t15Words = new Set([
      ...MARKER_CLASSES.evaluative.words,
      ...MARKER_CLASSES.intensifiers.words,
    ]);
    const mismatches: string[] = [];
    SPELLING_SURFACES.forEach((entry, surface) => {
      if (t15Words.has(surface) !== t15Words.has(entry.counterpart)) {
        mismatches.push(`${surface}<->${entry.counterpart}`);
      }
    });
    expect(mismatches).toEqual([]);
  });
});
