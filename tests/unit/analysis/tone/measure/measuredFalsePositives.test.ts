import { describe, expect, it } from "vitest";
import { computeFeatures } from "../../../../../src/analysis/tone/measure/features";
import { measuredDimensions } from "../../../../../src/analysis/tone/measure/measuredDimensions";
import { dimensionOf, valueOf } from "./measureFixture";

/** Neutral filler that carries no marker of any class. */
const FILLER = "The panel reviewed the report and the drawings for the site. ".repeat(6);

function measure(text: string, toneAvoid: readonly string[] = []) {
  const features = computeFeatures(text, [], { toneAvoid });
  return {
    features,
    dimensions: measuredDimensions({ segmentId: "segment-1", text, features }),
  };
}

describe("contextual marker exclusions", () => {
  it("does not read the month of May as a hedge", () => {
    const { features } = measure(
      "The contract was signed on 3 May 2023. Work began in May. May 2024 saw handover. " + FILLER,
    );
    expect(features.hedgeSignalCount).toBe(0);
    expect(features.markers.modalWeak).toBe(0);
  });

  it("still counts the modal may", () => {
    const { features } = measure("It may rain. May the panel adjourn? " + FILLER);
    expect(features.hedgeSignalCount).toBe(2);
  });

  it("does not read the country US as a pronoun", () => {
    const { features, dimensions } = measure(
      "The US market grew. The US client signed the order. " + FILLER,
    );
    expect(features.markers.firstPersonPlural).toBe(0);
    expect(valueOf(dimensions, "T2", "voice.person")).toBe("impersonal");
  });

  it("does not score reported speech as legalistic", () => {
    const { features } = measure("He said the pump failed. " + FILLER);
    expect(features.markers.legalistic).toBe(0);
  });

  it("does not count so or too as intensifiers", () => {
    const { dimensions } = measure(
      "The valve was closed so that the line could be drained. The seal was changed too. " + FILLER,
    );
    expect(valueOf(dimensions, "T15", "lexicalPreferences.evaluativeLanguage")).toBe("none");
  });

  it("does not count critical paths as evaluative", () => {
    const { features } = measure("The critical paths were reviewed. " + FILLER);
    expect(features.markers.evaluative).toBe(0);
  });
});

describe("toneAvoid and acronym surfaces", () => {
  it("finds a hyphenated avoided term", () => {
    const text = "The team used cutting-edge tools on the site. " + FILLER;
    const { features } = measure(text, ["cutting-edge"]);
    expect(features.toneAvoidHits.map((hit) => text.slice(hit.start, hit.end))).toEqual([
      "cutting-edge",
    ]);
  });

  it("ignores capitalised heading lines but keeps inline acronyms", () => {
    const text = "SCOPE OF THE WORKS\nThe NHS approved the design.\n" + FILLER;
    const { features } = measure(text);
    expect(features.acronymCount).toBe(1);
  });
});

describe("person evidence follows voice.person", () => {
  it("cites no first-person sentence when the voice is impersonal", () => {
    const { dimensions } = measure("I attended the site. " + FILLER.repeat(4));
    expect(valueOf(dimensions, "T2", "voice.person")).toBe("impersonal");
    expect(dimensionOf(dimensions, "T2").evidence).toEqual([]);
  });

  it("cites first-person sentences when the voice is first person", () => {
    const { dimensions } = measure("We attended the site. " + FILLER);
    expect(valueOf(dimensions, "T2", "voice.person")).toBe("first");
    expect(dimensionOf(dimensions, "T2").evidence[0]?.excerpt).toBe("We attended the site.");
  });
});
