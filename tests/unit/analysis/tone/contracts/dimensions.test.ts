import { describe, expect, it } from "vitest";

import {
  TONE_COMPARISON_SCOPE_CLASSES,
  TONE_DIMENSION_IDS,
  TONE_DIMENSIONS,
  ToneComparisonScopeSchema,
  ToneDimensionIdSchema,
  ToneSurfaceSchema,
  toneDimensionById,
  type ToneDimensionId,
  type ToneSurface,
} from "../../../../../src/analysis/tone/contracts";
import { SEMANTIC_DIMENSIONS } from "../../../../../src/core/domain/SemanticStyleProfile";

describe("TONE_DIMENSIONS registry", () => {
  it("has sixteen unique, valid dimension entries", () => {
    expect(TONE_DIMENSIONS).toHaveLength(16);
    expect(TONE_DIMENSIONS.map((entry) => entry.id)).toEqual([...TONE_DIMENSION_IDS]);
    expect(new Set(TONE_DIMENSION_IDS).size).toBe(16);

    TONE_DIMENSIONS.forEach((entry) => {
      expect(ToneDimensionIdSchema.parse(entry.id)).toBe(entry.id);
      expect(SEMANTIC_DIMENSIONS).toContain(entry.profileKey);
      expect(entry.label.length).toBeGreaterThan(0);
      expect(typeof entry.measured).toBe("boolean");
      expect(typeof entry.model).toBe("boolean");
      expect(entry.measured || entry.model).toBe(true);
      expect(ToneComparisonScopeSchema.safeParse(entry.scopeClass).success).toBe(true);
      expect(ToneSurfaceSchema.safeParse(entry.surface).success).toBe(true);
      expect(entry.subcategories.length).toBeGreaterThan(0);
      expect(new Set(entry.subcategories).size).toBe(entry.subcategories.length);
    });
  });

  it("maps every dimension to its semantic profile dimension", () => {
    const expected: Record<ToneDimensionId, string> = {
      T1: "tone",
      T2: "voice",
      T3: "formality",
      T4: "register",
      T5: "assertionStyle",
      T6: "qualificationStyle",
      T7: "evidenceFraming",
      T8: "uncertaintyStyle",
      T9: "agency",
      T10: "technicality",
      T11: "sentenceArchitecture",
      T12: "paragraphArchitecture",
      T13: "transitions",
      T14: "rhetoricalStyle",
      T15: "lexicalPreferences",
      T16: "conclusionStyle",
    };

    const actual = Object.fromEntries(TONE_DIMENSIONS.map((entry) => [entry.id, entry.profileKey]));
    expect(actual).toEqual(expected);
  });

  it("assigns the measured and model flags from the registry table", () => {
    const expected: Record<ToneDimensionId, readonly [boolean, boolean]> = {
      T1: [false, true],
      T2: [true, false],
      T3: [true, false],
      T4: [false, true],
      T5: [true, true],
      T6: [true, true],
      T7: [false, true],
      T8: [true, true],
      T9: [false, true],
      T10: [true, true],
      T11: [true, false],
      T12: [true, true],
      T13: [true, false],
      T14: [false, true],
      T15: [true, false],
      T16: [false, true],
    };

    const actual = Object.fromEntries(
      TONE_DIMENSIONS.map((entry) => [entry.id, [entry.measured, entry.model]]),
    );
    expect(actual).toEqual(expected);
  });

  it("asserts the exact v2 §3.5 surface tier table", () => {
    const expected: Record<ToneDimensionId, ToneSurface> = {
      T1: "issue",
      T2: "issue",
      T3: "issue",
      T4: "minor",
      T5: "issue",
      T6: "issue",
      T7: "issue",
      T8: "issue",
      T9: "issue",
      T10: "minor",
      T11: "descriptive",
      T12: "minor",
      T13: "descriptive",
      T14: "minor",
      T15: "issue",
      T16: "issue",
    };

    expect(Object.fromEntries(TONE_DIMENSIONS.map((entry) => [entry.id, entry.surface]))).toEqual(
      expected,
    );
  });

  it("gives every dimension one of the closed comparison scope classes", () => {
    const scopes = new Set(TONE_DIMENSIONS.map((entry) => entry.scopeClass));
    scopes.forEach((scope) => {
      expect(TONE_COMPARISON_SCOPE_CLASSES).toContain(scope);
    });
    expect(scopes.size).toBeGreaterThan(0);
  });

  it("resolves a dimension by its ID", () => {
    const first = toneDimensionById("T1");
    expect(first.id).toBe("T1");
    expect(first.label).toBe("Overall professional tone");
    expect(first.subcategories).toContain("neutral/objective");
  });
});
