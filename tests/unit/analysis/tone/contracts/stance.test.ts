import { describe, expect, it } from "vitest";

import {
  OBSERVED_STANCES,
  ObservedStanceSchema,
  STANCE_TOLERATED_IN,
  STANCE_TRAITS,
  SectionFunctionSchema,
} from "../../../../../src/analysis/tone/contracts";
import { ToneTraitSchema } from "../../../../../src/core/domain/SemanticStyleProfile";

describe("ObservedStance compatibility tables", () => {
  it("declares nine closed stances", () => {
    expect(OBSERVED_STANCES).toHaveLength(9);
    expect(new Set(OBSERVED_STANCES).size).toBe(9);
    OBSERVED_STANCES.forEach((stance) => {
      expect(ObservedStanceSchema.parse(stance)).toBe(stance);
    });
  });

  it("gives every observed stance a trait key", () => {
    expect(Object.keys(STANCE_TRAITS).sort()).toEqual([...OBSERVED_STANCES].sort());
    OBSERVED_STANCES.forEach((stance) => {
      expect(Array.isArray(STANCE_TRAITS[stance])).toBe(true);
      STANCE_TRAITS[stance].forEach((trait) => {
        expect(ToneTraitSchema.options).toContain(trait);
      });
    });
  });

  it("maps stances to the canonical profile traits", () => {
    expect(STANCE_TRAITS.neutral_objective).toEqual(["neutral", "restrained"]);
    expect(STANCE_TRAITS.analytical).toEqual(["analytical", "explanatory", "forensic"]);
    expect(STANCE_TRAITS.assertive).toEqual(["assertive"]);
    expect(STANCE_TRAITS.cautious_reserved).toEqual(["cautious", "restrained"]);
    expect(STANCE_TRAITS.persuasive_advocacy).toEqual(["persuasive"]);
    expect(STANCE_TRAITS.advisory_recommendatory).toEqual([]);
    expect(STANCE_TRAITS.conversational_informal).toEqual([]);
    expect(STANCE_TRAITS.critical_evaluative).toEqual(["forensic", "analytical"]);
    expect(STANCE_TRAITS.empathetic_supportive).toEqual([]);
  });

  it("tolerates advisory and critical stances only in their section functions", () => {
    expect(STANCE_TOLERATED_IN).toEqual({
      advisory_recommendatory: ["recommendations", "conclusions", "executive_summary"],
      critical_evaluative: ["analysis", "findings", "discussion", "opinion"],
    });

    Object.entries(STANCE_TOLERATED_IN).forEach(([stance, functions]) => {
      expect(ObservedStanceSchema.safeParse(stance).success).toBe(true);
      functions?.forEach((fn) => {
        expect(SectionFunctionSchema.safeParse(fn).success).toBe(true);
      });
    });
  });
});
