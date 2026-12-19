/**
 * Observed stance vocabulary and its profile-trait compatibility table.
 *
 * A stance is Tone's own qualitative observation vocabulary; it never adds an
 * enum to `SemanticStyleProfile`. Traits map to the canonical profile traits,
 * and section-function tolerance keeps an unmapped stance expected where its
 * function calls for it.
 */
import { z } from "zod";
import type { ToneTrait } from "../../../core/domain/SemanticStyleProfile";
import type { SectionFunction } from "../../structure/types";

export const OBSERVED_STANCES = [
  "neutral_objective",
  "analytical",
  "assertive",
  "cautious_reserved",
  "persuasive_advocacy",
  "advisory_recommendatory",
  "conversational_informal",
  "critical_evaluative",
  "empathetic_supportive",
] as const;

export const ObservedStanceSchema = z.enum(OBSERVED_STANCES);
export type ObservedStance = z.infer<typeof ObservedStanceSchema>;

export const STANCE_TRAITS = Object.freeze({
  neutral_objective: ["neutral", "restrained"],
  analytical: ["analytical", "explanatory", "forensic"],
  assertive: ["assertive"],
  cautious_reserved: ["cautious", "restrained"],
  persuasive_advocacy: ["persuasive"],
  advisory_recommendatory: [],
  conversational_informal: [],
  critical_evaluative: ["forensic", "analytical"],
  empathetic_supportive: [],
} satisfies Readonly<Record<ObservedStance, readonly ToneTrait[]>>);

export const STANCE_TOLERATED_IN = Object.freeze({
  advisory_recommendatory: ["recommendations", "conclusions", "executive_summary"],
  critical_evaluative: ["analysis", "findings", "discussion", "opinion"],
} satisfies Readonly<Partial<Record<ObservedStance, readonly SectionFunction[]>>>);
