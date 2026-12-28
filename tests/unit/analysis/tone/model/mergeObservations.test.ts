import { describe, expect, it } from "vitest";
import {
  ObservedDimensionSchema,
  type ConfidenceLabel,
  type ObservedDimension,
} from "../../../../../src/analysis/tone/contracts/observation";
import { mergeObservations } from "../../../../../src/analysis/tone/model/mergeObservations";
import type { ModelDimension } from "../../../../../src/analysis/tone/model/responseSchema";

const measured = (
  strength: string,
  confidence: ConfidenceLabel = "high",
  applicable = true,
): ObservedDimension =>
  ({
    dimension: "T5",
    values: applicable ? [{ field: "assertionStyle.strength", value: strength }] : [],
    applicable,
    origin: "hybrid",
    confidence,
    evidence: [],
  }) as unknown as ObservedDimension;

const model = (confidence: ConfidenceLabel, ...values: [string, string][]): ModelDimension =>
  ({
    dimension: "T5",
    values: values.map(([field, value]) => ({ field: `assertionStyle.${field}`, value })),
    confidence,
    evidence: [],
  }) as unknown as ModelDimension;

const merge = (left: ObservedDimension, right: ModelDimension) =>
  mergeObservations([left], [right]).find((entry) => entry.dimension === "T5");

describe("merging a measurement with the model's answer", () => {
  it.each<[ConfidenceLabel, ConfidenceLabel]>([
    ["high", "moderate"],
    ["moderate", "low"],
    ["low", "low"],
  ])("keeps a %s measurement the model disputes, at %s confidence", (before, after) => {
    const result = merge(measured("qualified", before), model("high", ["strength", "categorical"]));
    expect(result).toMatchObject({
      values: [{ field: "assertionStyle.strength", value: "qualified" }],
      confidence: after,
      disputed: [{ field: "assertionStyle.strength", value: "categorical" }],
    });
    expect(ObservedDimensionSchema.safeParse(result).success).toBe(true);
  });

  it("is sure when both agree", () => {
    const result = merge(measured("qualified", "low"), model("low", ["strength", "qualified"]));
    expect(result?.confidence).toBe("high");
    expect(result).not.toHaveProperty("disputed");
  });

  it("takes from the model what code did not measure", () => {
    const result = merge(measured("qualified"), model("moderate", ["ordering", "evidence-first"]));
    expect(result).toMatchObject({
      values: [
        { field: "assertionStyle.strength", value: "qualified" },
        { field: "assertionStyle.ordering", value: "evidence-first" },
      ],
      confidence: "moderate",
      origin: "hybrid",
    });
  });

  it("uses the model alone where the passage was too short to measure", () => {
    const result = merge(measured("", "low", false), model("moderate", ["strength", "qualified"]));
    expect(result).toMatchObject({ origin: "model", confidence: "moderate" });
  });
});
