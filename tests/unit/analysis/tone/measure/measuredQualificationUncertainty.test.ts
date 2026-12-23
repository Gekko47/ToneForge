import { describe, expect, it } from "vitest";
import { dimensionsWith, valueOf } from "./measureFixture";
import { computeFeatures } from "../../../../../src/analysis/tone/measure/features";
import { measuredDimensions } from "../../../../../src/analysis/tone/measure/measuredDimensions";

type Overrides = Parameters<typeof dimensionsWith>[0];

function fieldValue(overrides: Overrides, dimension: "T6" | "T8" | "T10", field: string) {
  return valueOf(dimensionsWith(overrides), dimension, field as Parameters<typeof valueOf>[2]);
}

function fields(overrides: Overrides, dimension: "T6" | "T8" | "T10") {
  return dimensionsWith(overrides)
    .find((entry) => entry.dimension === dimension)
    ?.values.map((value) => value.field);
}

describe("T6 qualification dimensions", () => {
  it("maps qualification frequency at the qualified-sentence share edges", () => {
    const frequency = (qualifiedSentences: number) =>
      fieldValue({ sentenceCount: 20, qualifiedSentences }, "T6", "qualificationStyle.frequency");
    expect(frequency(0)).toBe("rare");
    expect(frequency(1)).toBe("rare");
    expect(frequency(2)).toBe("occasional");
    expect(frequency(7)).toBe("occasional");
    expect(frequency(8)).toBe("frequent");
  });

  it("maps qualification conditionals to a boolean", () => {
    expect(fieldValue({ conditionalSentences: 0 }, "T6", "qualificationStyle.conditionals")).toBe(
      false,
    );
    expect(fieldValue({ conditionalSentences: 1 }, "T6", "qualificationStyle.conditionals")).toBe(
      true,
    );
  });
});

describe("T8 uncertainty dimensions", () => {
  it("maps modality at the hedge/probability rate edges", () => {
    const modality = (wordCount: number, hedgeSignalCount: number, probability = 0) =>
      fieldValue(
        { wordCount, hedgeSignalCount, markers: { probabilityPhrases: probability } },
        "T8",
        "uncertaintyStyle.modality",
      );
    expect(modality(100, 0, 0)).toBe("rare");
    expect(modality(201, 1, 0)).toBe("rare");
    expect(modality(200, 1, 0)).toBe("occasional");
    expect(modality(200, 0, 5)).toBe("occasional");
    expect(modality(100, 1, 1)).toBe("occasional");
    expect(modality(200, 6, 0)).toBe("frequent");
    expect(modality(200, 3, 3)).toBe("frequent");
  });

  it("emits confidenceLanguage only for an explicit confidence or probability phrase", () => {
    expect(fields({}, "T8")).toEqual(["uncertaintyStyle.modality"]);
    expect(fields({ markers: { confidencePhrases: 1 } }, "T8")).toContain(
      "uncertaintyStyle.confidenceLanguage",
    );
    expect(fields({ markers: { probabilityPhrases: 1 } }, "T8")).toContain(
      "uncertaintyStyle.confidenceLanguage",
    );
    expect(
      fieldValue(
        { markers: { confidencePhrases: 1 } },
        "T8",
        "uncertaintyStyle.confidenceLanguage",
      ),
    ).toBe("explicit");
  });

  it("treats may/might/could as hedge signal and never can from measured features", () => {
    const filler =
      "The group kept each item during the stage and the item stayed with the group during each stage.";
    const text = `The panel may decide, might revise, could wait and can proceed. ${filler} ${filler} ${filler}`;
    const features = computeFeatures(text, []);
    expect(features.hedgeSignalCount).toBe(3);
    const dimensions = measuredDimensions({ segmentId: "s", text, features });
    const modality = dimensions
      .find((entry) => entry.dimension === "T8")
      ?.values.find((value) => value.field === "uncertaintyStyle.modality")?.value;
    expect(modality).toBe("frequent");
  });
});

describe("T10 technicality dimensions", () => {
  it("maps acronym density at the rate edges", () => {
    const density = (acronymCount: number, wordCount = 100) =>
      fieldValue({ wordCount, acronymCount }, "T10", "technicality.density");
    expect(density(0)).toBe("low");
    expect(density(1)).toBe("low");
    expect(density(2)).toBe("medium");
    expect(density(4)).toBe("medium");
    expect(density(5)).toBe("high");
    expect(density(8, 200)).toBe("medium");
  });

  it("keeps measured T10 confidence low even on long segments", () => {
    const entry = dimensionsWith({ wordCount: 400 }).find((item) => item.dimension === "T10");
    expect(entry?.confidence).toBe("low");
  });
});
