import { describe, expect, it } from "vitest";
import { TONE_PRESETS } from "../../../../../src/analysis/tone/baseline/presets";
import {
  resolveBaseline,
  type BaselinePolicy,
} from "../../../../../src/analysis/tone/baseline/resolveBaseline";
import { aggregateObservations } from "../../../../../src/analysis/tone/compare/aggregate";
import { fieldSteps } from "../../../../../src/analysis/tone/compare/fieldRules";
import { ObservedValueSchema } from "../../../../../src/analysis/tone/contracts/observedFields";
import { SemanticStyleProfileSchema } from "../../../../../src/core/domain/SemanticStyleProfile";
import { observed, strength, uniform } from "./observationFixture";

function policy(semantic: unknown = {}, explicitFields: string[] = []): BaselinePolicy {
  return { semantic: SemanticStyleProfileSchema.parse(semantic), editorial: { explicitFields } };
}

const fieldsOf = (set: { entries: readonly { field: string }[] } | undefined) =>
  set?.entries.map((entry) => entry.field);

describe("fieldSteps", () => {
  it("counts ordered steps, bands and ratios", () => {
    expect(fieldSteps("assertionStyle.strength", "qualified", "categorical")).toBe(1);
    expect(fieldSteps("assertionStyle.strength", "provisional", "categorical")).toBe(2);
    expect(fieldSteps("formality.score", 60, 70)).toBe(0);
    expect(fieldSteps("sentenceArchitecture.targetWords", 20, 27)).toBe(0);
    expect(fieldSteps("sentenceArchitecture.targetWords", 20, 28)).toBe(1);
    expect(fieldSteps("paragraphArchitecture.targetWords", 50, 99)).toBe(0);
    expect(fieldSteps("paragraphArchitecture.targetWords", 50, 100)).toBe(1);
    expect(fieldSteps("tone.stance", "neutral_objective", "cautious_reserved")).toBe(0);
    expect(fieldSteps("tone.stance", "assertive", "analytical")).toBe(1);
    expect(fieldSteps("tone.stance", "analytical", "forensic")).toBe(0);
  });
});

describe("aggregateObservations", () => {
  it("weights the mode and median by words and needs 150 words per section field", () => {
    const aggregate = aggregateObservations([
      observed({ id: "a", section: "s1", values: [strength("categorical")], words: 100 }),
      observed({ id: "b", section: "s1", values: [strength("qualified")], words: 300 }),
      observed({ id: "c", section: "s2", values: [strength("qualified")], words: 149 }),
    ]);
    expect(aggregate.fields.get("assertionStyle.strength")).toMatchObject({
      value: "qualified",
      words: 549,
      sections: 2,
    });
    expect(aggregate.fields.get("assertionStyle.strength")?.share).toBeCloseTo(449 / 549);
    expect(aggregate.sections[0]?.fields.size).toBe(1);
    expect(aggregate.sections[1]?.fields.size).toBe(0);
  });

  it("ignores low-confidence model answers", () => {
    const aggregate = aggregateObservations([
      observed({ id: "a", section: "s1", values: [strength("qualified")], confidence: "low" }),
    ]);
    expect(aggregate.fields.size).toBe(0);
  });
});

describe("resolveBaseline", () => {
  const document = aggregateObservations(uniform(3, [strength("qualified")]));

  it("infers from the document with no profile", () => {
    const result = resolveBaseline({ aggregate: document });
    expect(result.overlay).toBeUndefined();
    expect(result.document).toEqual({
      mode: "inferred",
      entries: [
        {
          dimension: "T5",
          field: "assertionStyle.strength",
          value: "qualified",
          origin: "inferred",
        },
      ],
    });
  });

  it("needs three sections, 600 words and 60% dominance", () => {
    const two = aggregateObservations(uniform(2, [strength("qualified")]));
    expect(resolveBaseline({ aggregate: two }).noDominantBaseline).toEqual(["T5"]);
    const split = aggregateObservations([
      ...uniform(3, [strength("qualified")]),
      observed({ id: "x", section: "x", values: [strength("categorical")], words: 500 }),
    ]);
    expect(resolveBaseline({ aggregate: split }).noDominantBaseline).toEqual(["T5"]);
  });

  it("adds no overlay for an empty profile", () => {
    expect(
      resolveBaseline({ aggregate: document, resolvedPolicy: policy() }).overlay,
    ).toBeUndefined();
  });

  it("overlays stated leaves and whole pinned dimensions without removing internal ones", () => {
    const result = resolveBaseline({
      aggregate: document,
      resolvedPolicy: policy(
        { voice: { person: "third" }, lexicalPreferences: { toneAvoid: ["robust"] } },
        ["formality"],
      ),
    });
    expect(fieldsOf(result.document)).toEqual(["assertionStyle.strength"]);
    expect(fieldsOf(result.overlay)).toEqual([
      "voice.person",
      "formality.label",
      "lexicalPreferences.toneAvoidHits",
    ]);
    expect(result.overlay?.entries[1]?.origin).toBe("governance_pin");
  });

  it("uses a preset only for a short document with no overlay", () => {
    const short = aggregateObservations(uniform(1, [strength("qualified")]));
    const preset = resolveBaseline({ aggregate: short, presetId: "expert_report" });
    expect(preset.document.mode).toBe("preset");
    expect(resolveBaseline({ aggregate: document, presetId: "expert_report" }).document.mode).toBe(
      "inferred",
    );
    const overlaid = resolveBaseline({
      aggregate: short,
      presetId: "expert_report",
      resolvedPolicy: policy({ voice: { person: "third" } }),
    });
    expect(overlaid.document.mode).toBe("inferred");
  });

  it("keeps every preset value inside the observed vocabulary", () => {
    Object.values(TONE_PRESETS).forEach((preset) => {
      Object.entries(preset.values).forEach(([field, value]) => {
        expect(ObservedValueSchema.safeParse({ field, value }).success, field).toBe(true);
      });
    });
  });
});
