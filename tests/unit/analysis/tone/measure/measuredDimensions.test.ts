import { describe, expect, it } from "vitest";
import { TONE_DIMENSIONS } from "../../../../../src/analysis/tone/contracts/dimensions";
import { ObservedValueSchema } from "../../../../../src/analysis/tone/contracts/observedFields";
import { computeFeatures } from "../../../../../src/analysis/tone/measure/features";
import {
  MEASURED_DIMENSION_IDS,
  type MeasuredDimensionId,
} from "../../../../../src/analysis/tone/measure/measuredFields";
import {
  measuredDimensions,
  type MeasuredDimensionsInput,
} from "../../../../../src/analysis/tone/measure/measuredDimensions";
import { dimensionOf, dimensionsWith, valueOf, valuesOf } from "./measureFixture";

const EXPECTED_ORIGINS: Readonly<Record<string, string>> = {
  T2: "measured",
  T3: "measured",
  T5: "hybrid",
  T6: "hybrid",
  T8: "hybrid",
  T10: "hybrid",
  T11: "measured",
  T12: "hybrid",
  T13: "measured",
  T15: "measured",
};

function fieldsOf(
  dimensions: Readonly<ReturnType<typeof dimensionsWith>>,
  id: MeasuredDimensionId,
) {
  return valuesOf(dimensions, id).map((value) => value.field);
}

describe("measuredDimensions assembly", () => {
  it("agrees with the registry measured entries in order", () => {
    const emitted = dimensionsWith().map((entry) => entry.dimension);
    const registryMeasured = TONE_DIMENSIONS.filter((entry) => entry.measured).map(
      (entry) => entry.id,
    );
    expect(emitted).toEqual([...MEASURED_DIMENSION_IDS]);
    expect(emitted).toEqual(registryMeasured);
    ["T1", "T4", "T7", "T9", "T14", "T16"].forEach((id) => {
      expect(emitted).not.toContain(id);
    });
  });

  it("assigns the expected origins and value fields", () => {
    const dimensions = dimensionsWith();
    dimensions.forEach((entry) => {
      expect(entry.origin).toBe(EXPECTED_ORIGINS[entry.dimension]);
      entry.values.forEach((observed) => {
        expect(ObservedValueSchema.safeParse(observed).success, observed.field).toBe(true);
      });
    });
    expect(fieldsOf(dimensions, "T2")).toEqual([
      "voice.person",
      "voice.construction",
      "voice.authorialPresence",
    ]);
    expect(fieldsOf(dimensions, "T3")).toEqual(["formality.score", "formality.label"]);
    expect(fieldsOf(dimensions, "T5")).toEqual(["assertionStyle.strength"]);
    expect(fieldsOf(dimensions, "T6")).toEqual([
      "qualificationStyle.frequency",
      "qualificationStyle.conditionals",
    ]);
    expect(fieldsOf(dimensions, "T8")).toEqual(["uncertaintyStyle.modality"]);
    expect(fieldsOf(dimensions, "T10")).toEqual(["technicality.density"]);
    expect(fieldsOf(dimensions, "T11")).toEqual([
      "sentenceArchitecture.complexity",
      "sentenceArchitecture.targetWords",
      "sentenceArchitecture.sentenceVariability",
    ]);
    expect(fieldsOf(dimensions, "T12")).toEqual(["paragraphArchitecture.targetWords"]);
    expect(fieldsOf(dimensions, "T13")).toEqual(["transitions"]);
    expect(fieldsOf(dimensions, "T15")).toEqual(["lexicalPreferences.evaluativeLanguage"]);
  });

  it("omits confidenceLanguage, sentenceVariability and toneAvoidHits when not warranted", () => {
    const omitted = dimensionsWith({ sentenceCount: 3 });
    expect(fieldsOf(omitted, "T8")).toEqual(["uncertaintyStyle.modality"]);
    expect(fieldsOf(omitted, "T11")).toEqual([
      "sentenceArchitecture.complexity",
      "sentenceArchitecture.targetWords",
    ]);
    expect(fieldsOf(omitted, "T15")).toEqual(["lexicalPreferences.evaluativeLanguage"]);

    const present = dimensionsWith({
      markers: { confidencePhrases: 1, probabilityPhrases: 1 },
      toneAvoidCount: 2,
    });
    expect(fieldsOf(present, "T8")).toContain("uncertaintyStyle.confidenceLanguage");
    expect(valueOf(present, "T8", "uncertaintyStyle.confidenceLanguage")).toBe("explicit");
    expect(fieldsOf(present, "T15")).toContain("lexicalPreferences.toneAvoidHits");
    expect(valueOf(present, "T15", "lexicalPreferences.toneAvoidHits")).toBe(2);
  });

  it("marks short, empty and sentence-less segments inapplicable", () => {
    const empty = measuredDimensions({
      segmentId: "empty",
      text: "",
      features: computeFeatures("", []),
    });
    const noSentences = dimensionsWith({ wordCount: 100, sentenceCount: 0 });
    const short = dimensionsWith({ wordCount: 39, sentenceCount: 4 });
    [empty, noSentences, short].forEach((dimensions) => {
      expect(dimensions).toHaveLength(10);
      dimensions.forEach((entry) => {
        expect(entry.applicable).toBe(false);
        expect(entry.values).toEqual([]);
        expect(entry.evidence).toEqual([]);
        expect(entry.confidence).toBe("low");
        expect(entry.origin).toBe(EXPECTED_ORIGINS[entry.dimension]);
      });
    });
  });

  it("applies the 40-word observation floor", () => {
    const short = dimensionsWith({ wordCount: 39, sentenceCount: 4 });
    const atBoundary = dimensionsWith({ wordCount: 40, sentenceCount: 4 });
    expect(short.every((entry) => !entry.applicable)).toBe(true);
    expect(atBoundary.every((entry) => entry.applicable)).toBe(true);
    expect(atBoundary.every((entry) => entry.values.length > 0)).toBe(true);
    expect(atBoundary.every((entry) => entry.confidence === "low")).toBe(true);
  });

  it("handles a one-sentence segment at the 40-word floor", () => {
    const oneSentence = dimensionsWith({
      wordCount: 40,
      sentenceCount: 1,
      sentenceLengths: [40],
    });
    expect(oneSentence.every((entry) => entry.applicable)).toBe(true);
    expect(
      oneSentence.find((entry) => entry.dimension === "T11")?.values.map((value) => value.field),
    ).toEqual(["sentenceArchitecture.complexity", "sentenceArchitecture.targetWords"]);
  });

  it("applies the 80 and 180 word confidence bands", () => {
    const confidenceAt = (wordCount: number) =>
      dimensionsWith({ wordCount }).map((entry) => entry.confidence);
    expect(confidenceAt(79).every((label) => label === "low")).toBe(true);
    const moderate = confidenceAt(80);
    expect(moderate).toHaveLength(10);
    expect(dimensionOf(dimensionsWith({ wordCount: 80 }), "T2").confidence).toBe("moderate");
    expect(dimensionOf(dimensionsWith({ wordCount: 179 }), "T2").confidence).toBe("moderate");
    expect(dimensionOf(dimensionsWith({ wordCount: 180 }), "T3").confidence).toBe("high");
  });

  it("keeps T5 and T10 confidence low under their rules", () => {
    const t5Low = dimensionsWith({
      wordCount: 180,
      markers: { boosters: 1 },
      hedgeSignalCount: 0,
      conditionalSentences: 0,
    });
    expect(dimensionOf(t5Low, "T5").confidence).toBe("low");
    const t5Raised = dimensionsWith({
      wordCount: 180,
      markers: { boosters: 1 },
      hedgeSignalCount: 1,
    });
    expect(dimensionOf(t5Raised, "T5").confidence).toBe("high");
    const t5ThresholdMet = dimensionsWith({
      wordCount: 180,
      conditionalSentences: 2,
    });
    expect(dimensionOf(t5ThresholdMet, "T5").confidence).toBe("high");
    expect(dimensionOf(dimensionsWith({ wordCount: 180 }), "T10").confidence).toBe("low");
  });

  it("is deterministic and pure on a real feature vector", () => {
    const text =
      "The panel reviewed the report and the record clearly confirms the position. " +
      "However, the review may revisit the schedule if the evidence changes.";
    const features = computeFeatures(text, []);
    const input: MeasuredDimensionsInput = { segmentId: "segment-determinism", text, features };
    const first = measuredDimensions(input);
    const second = measuredDimensions(input);
    expect(second).toEqual(first);
    expect(first).toHaveLength(10);
    expect(first.map((entry) => entry.dimension)).toEqual([...MEASURED_DIMENSION_IDS]);
  });
});
