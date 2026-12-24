import { describe, expect, it } from "vitest";
import { formalityLabel } from "../../../../../src/core/domain/SemanticStyleProfile";
import {
  FORMALITY_LABEL_VALUES,
  OBSERVED_FIELD_IDS,
  OBSERVED_FIELD_KINDS,
  ObservedValueSchema,
  type ObservedFieldId,
} from "../../../../../src/analysis/tone/contracts/observedFields";
import { ObservedDimensionSchema } from "../../../../../src/analysis/tone/contracts/observation";

const VALID_VALUES: Readonly<Record<ObservedFieldId, string | number | boolean>> = {
  "voice.person": "mixed",
  "voice.construction": "passive",
  "voice.authorialPresence": "restrained",
  "formality.score": 72,
  "formality.label": "formal",
  "assertionStyle.strength": "qualified",
  "qualificationStyle.frequency": "occasional",
  "qualificationStyle.conditionals": true,
  "uncertaintyStyle.modality": "frequent",
  "uncertaintyStyle.confidenceLanguage": "explicit",
  "technicality.density": "medium",
  "sentenceArchitecture.complexity": "complex",
  "sentenceArchitecture.targetWords": 24,
  "sentenceArchitecture.sentenceVariability": "high",
  "paragraphArchitecture.targetWords": 90,
  transitions: "restrained",
  "lexicalPreferences.evaluativeLanguage": "explicit",
  "lexicalPreferences.toneAvoidHits": 2,
  "tone.stance": "analytical",
  "register.primary": "expert",
  "assertionStyle.ordering": "interleaved",
  "assertionStyle.directness": "direct",
  "qualificationStyle.strength": "heavy",
  "qualificationStyle.exceptions": "inline",
  "evidenceFraming.recordFirst": true,
  "evidenceFraming.attribution": "systematic",
  "evidenceFraming.quotation": "rare",
  "evidenceFraming.explicitReferences": false,
  "evidenceFraming.progression": "narrative",
  "uncertaintyStyle.incompleteEvidence": "implied",
  "uncertaintyStyle.avoidsUnsupportedCertainty": true,
  "agency.actorNaming": "role",
  "agency.attributionPrecision": "exact",
  "technicality.explainsTerms": true,
  "technicality.abbreviationTendency": "first-use",
  "paragraphArchitecture.function": "analysis",
  "paragraphArchitecture.ordering": "chronological",
  "paragraphArchitecture.propositions": "single",
  rhetoricalStyle: "forensic",
  "conclusionStyle.form": "recap",
  "conclusionStyle.avoidsRepetition": false,
};

describe("ObservedValue vocabulary", () => {
  it("lists a closed field vocabulary with two synthetic fields", () => {
    expect(OBSERVED_FIELD_IDS).toHaveLength(Object.keys(VALID_VALUES).length);
    expect(new Set(OBSERVED_FIELD_IDS).size).toBe(OBSERVED_FIELD_IDS.length);
    expect(OBSERVED_FIELD_KINDS["lexicalPreferences.toneAvoidHits"]).toBe("synthetic");
    OBSERVED_FIELD_IDS.forEach((field) => {
      expect(["profile", "synthetic"]).toContain(OBSERVED_FIELD_KINDS[field]);
    });
    expect(
      OBSERVED_FIELD_IDS.filter((field) => OBSERVED_FIELD_KINDS[field] === "synthetic"),
    ).toEqual(["lexicalPreferences.toneAvoidHits", "tone.stance"]);
  });

  it("rejects a missing or undefined value for every field id", () => {
    OBSERVED_FIELD_IDS.forEach((field) => {
      expect(ObservedValueSchema.safeParse({ field }).success, `${field} absent`).toBe(false);
      expect(
        ObservedValueSchema.safeParse({ field, value: undefined }).success,
        `${field} undefined`,
      ).toBe(false);
      expect(
        ObservedValueSchema.safeParse({ field, value: VALID_VALUES[field] }).success,
        `${field} valid`,
      ).toBe(true);
    });
  });

  it("validates every profile field against its semantic-profile values", () => {
    OBSERVED_FIELD_IDS.filter((field) => OBSERVED_FIELD_KINDS[field] === "profile").forEach(
      (field) => {
        const parsed = ObservedValueSchema.safeParse({ field, value: VALID_VALUES[field] });
        expect(parsed.success, field).toBe(true);
      },
    );
    expect(ObservedValueSchema.safeParse({ field: "voice.person", value: "second" }).success).toBe(
      false,
    );
    expect(ObservedValueSchema.safeParse({ field: "formality.score", value: 101 }).success).toBe(
      false,
    );
    expect(ObservedValueSchema.safeParse({ field: "formality.score", value: 50.5 }).success).toBe(
      false,
    );
    expect(ObservedValueSchema.safeParse({ field: "transitions", value: "abrupt" }).success).toBe(
      false,
    );
  });

  it("validates formality.label against the four formalityLabel results", () => {
    const produced = new Set<string>();
    Array.from({ length: 101 }, (_, score) => formalityLabel(score)).forEach((label) =>
      produced.add(label),
    );
    expect([...produced].sort()).toEqual([...FORMALITY_LABEL_VALUES].sort());
    FORMALITY_LABEL_VALUES.forEach((label) => {
      expect(
        ObservedValueSchema.safeParse({ field: "formality.label", value: label }).success,
      ).toBe(true);
    });
    expect(
      ObservedValueSchema.safeParse({ field: "formality.label", value: "highly-formal" }).success,
    ).toBe(false);
  });

  it("validates the synthetic field against its own integer >= 1 schema", () => {
    expect(
      ObservedValueSchema.safeParse({ field: "lexicalPreferences.toneAvoidHits", value: 1 })
        .success,
    ).toBe(true);
    expect(
      ObservedValueSchema.safeParse({ field: "lexicalPreferences.toneAvoidHits", value: 0 })
        .success,
    ).toBe(false);
    expect(
      ObservedValueSchema.safeParse({ field: "lexicalPreferences.toneAvoidHits", value: 1.5 })
        .success,
    ).toBe(false);
  });

  it("rejects unknown fields, extra keys and legacy string values", () => {
    expect(ObservedValueSchema.safeParse({ field: "voice.tempo", value: "fast" }).success).toBe(
      false,
    );
    expect(
      ObservedValueSchema.safeParse({
        field: "voice.person",
        value: "mixed",
        extra: true,
      }).success,
    ).toBe(false);
    expect(
      ObservedDimensionSchema.safeParse({
        dimension: "T6",
        values: ["cautious qualification"],
        applicable: true,
        origin: "hybrid",
        confidence: "moderate",
        evidence: [],
      }).success,
    ).toBe(false);
    expect(
      ObservedDimensionSchema.safeParse({
        dimension: "T6",
        values: [{ field: "qualificationStyle.frequency", value: "occasional" }],
        applicable: true,
        origin: "hybrid",
        confidence: "moderate",
        evidence: [],
      }).success,
    ).toBe(true);
  });
});
