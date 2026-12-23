/**
 * Tone measurement bands and closed modifiers (Batch 35 / W4.3).
 *
 * Initial threshold values are UNCALIBRATED engineering choices. This module
 * owns the mapping thresholds, the modal hedge set and the hedge-excluded
 * words; it deliberately has no runtime import from `features.ts` or
 * `markers.ts` so those modules can import it without a cycle.
 */
import type { SemanticStyleProfile } from "../../../core/domain/SemanticStyleProfile";

/** UNCALIBRATED: modalWeak words that also act as a hedge signal. */
export const HEDGE_MODALS: ReadonlySet<string> = new Set(["may", "might", "could"]);

/** UNCALIBRATED: hedges lexicon words excluded from the hedge signal. */
export const HEDGE_EXCLUDED: ReadonlySet<string> = new Set(["about", "above"]);

/** UNCALIBRATED: per-100-word rate at which a voice is first/third person. */
export const VOICE_PERSON_MIN_RATE = 0.5;

/** UNCALIBRATED: passive-sentence share bands for voice construction. */
export const VOICE_CONSTRUCTION_ACTIVE_BELOW = 0.25;
export const VOICE_CONSTRUCTION_BALANCED_MAX = 0.5;

/** UNCALIBRATED: first-person rate for explicit authorial presence. */
export const AUTHORIAL_PRESENCE_EXPLICIT_RATE = 2;

/** UNCALIBRATED: formality score base, weights and bounds. */
export const FORMALITY_SCORE_BASE = 60;
export const FORMALITY_CONTRACTION_WEIGHT = 8;
export const FORMALITY_SECOND_PERSON_WEIGHT = 6;
export const FORMALITY_COLLOQUIALISM_WEIGHT = 10;
export const FORMALITY_LEGALISTIC_WEIGHT = 5;
export const FORMALITY_SCORE_MIN = 0;
export const FORMALITY_SCORE_MAX = 100;

/** UNCALIBRATED: assertion-strength shares and thresholds. */
export const ASSERTION_CONDITIONAL_MIN_SHARE = 0.3;
export const ASSERTION_PROVISIONAL_MIN_HEDGE_SHARE = 0.6;

/** UNCALIBRATED: qualified-sentence share bands for qualification frequency. */
export const QUALIFICATION_RARE_BELOW_SHARE = 0.1;
export const QUALIFICATION_OCCASIONAL_MAX_SHARE = 0.35;

/** UNCALIBRATED: hedge/probability per-100-word bands for modality. */
export const MODALITY_RARE_BELOW_RATE = 0.5;
export const MODALITY_OCCASIONAL_MAX_RATE = 2.5;

/** UNCALIBRATED: acronym per-100-word bands for technicality density. */
export const TECHNICALITY_LOW_MAX_RATE = 1;
export const TECHNICALITY_MEDIUM_MAX_RATE = 4;

/** UNCALIBRATED: median sentence word bands for sentence complexity. */
export const SENTENCE_SIMPLE_MAX_WORDS = 14;
export const SENTENCE_MODERATE_MAX_WORDS = 24;

/** UNCALIBRATED: target sentence word bounds. */
export const SENTENCE_TARGET_MIN_WORDS = 5;
export const SENTENCE_TARGET_MAX_WORDS = 60;

/** UNCALIBRATED: sentence variability ratio bands and minimum sample. */
export const SENTENCE_VARIABILITY_MIN_SENTENCES = 4;
export const SENTENCE_VARIABILITY_LOW_BELOW_RATIO = 0.35;
export const SENTENCE_VARIABILITY_MEDIUM_MAX_RATIO = 0.65;

/** UNCALIBRATED: target paragraph word bounds. */
export const PARAGRAPH_TARGET_MIN_WORDS = 20;
export const PARAGRAPH_TARGET_MAX_WORDS = 400;

/** UNCALIBRATED: transition-style sentence shares. */
export const TRANSITIONS_RHETORICAL_MIN_QUESTION_SHARE = 0.15;
export const TRANSITIONS_EXPLICIT_MIN_OPENING_SHARE = 0.2;

/** UNCALIBRATED: evaluative+intensifier per-100-word bands. */
export const EVALUATIVE_RESTRAINED_MAX_RATE = 1.5;

export type VoicePerson = SemanticStyleProfile["voice"]["person"];
export type VoiceConstruction = SemanticStyleProfile["voice"]["construction"];
export type AuthorialPresence = SemanticStyleProfile["voice"]["authorialPresence"];
export type AssertionStrength = SemanticStyleProfile["assertionStyle"]["strength"];
export type QualificationFrequency = SemanticStyleProfile["qualificationStyle"]["frequency"];
export type UncertaintyModality = SemanticStyleProfile["uncertaintyStyle"]["modality"];
export type TechnicalityDensity = SemanticStyleProfile["technicality"]["density"];
export type SentenceComplexity = SemanticStyleProfile["sentenceArchitecture"]["complexity"];
export type SentenceVariability =
  SemanticStyleProfile["sentenceArchitecture"]["sentenceVariability"];
export type TransitionStyle = SemanticStyleProfile["transitions"];
export type EvaluativeLanguage = SemanticStyleProfile["lexicalPreferences"]["evaluativeLanguage"];

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function classifyVoicePerson(firstRate: number, thirdRate: number): VoicePerson {
  if (firstRate >= VOICE_PERSON_MIN_RATE && thirdRate >= VOICE_PERSON_MIN_RATE) return "mixed";
  if (firstRate >= VOICE_PERSON_MIN_RATE) return "first";
  if (thirdRate >= VOICE_PERSON_MIN_RATE) return "third";
  return "impersonal";
}

export function classifyVoiceConstruction(passiveShare: number): VoiceConstruction {
  if (passiveShare < VOICE_CONSTRUCTION_ACTIVE_BELOW) return "active";
  if (passiveShare <= VOICE_CONSTRUCTION_BALANCED_MAX) return "balanced";
  return "passive";
}

export function classifyAuthorialPresence(firstRate: number, thirdRate: number): AuthorialPresence {
  if (firstRate >= AUTHORIAL_PRESENCE_EXPLICIT_RATE) return "explicit";
  if (firstRate + thirdRate > 0) return "restrained";
  return "absent";
}

export function formalityScore(rates: {
  readonly contractions: number;
  readonly secondPerson: number;
  readonly colloquialisms: number;
  readonly legalistic: number;
}): number {
  const raw =
    FORMALITY_SCORE_BASE -
    FORMALITY_CONTRACTION_WEIGHT * rates.contractions -
    FORMALITY_SECOND_PERSON_WEIGHT * rates.secondPerson -
    FORMALITY_COLLOQUIALISM_WEIGHT * rates.colloquialisms +
    FORMALITY_LEGALISTIC_WEIGHT * rates.legalistic;
  return Math.round(clamp(raw, FORMALITY_SCORE_MIN, FORMALITY_SCORE_MAX));
}

export function classifyAssertionStrength(input: {
  readonly conditionalShare: number;
  readonly hedgeSentenceShare: number;
  readonly hedgeCount: number;
  readonly conditionalSentenceCount: number;
  readonly boosterCount: number;
}): AssertionStrength {
  if (input.conditionalShare >= ASSERTION_CONDITIONAL_MIN_SHARE) return "conditional";
  if (input.hedgeSentenceShare >= ASSERTION_PROVISIONAL_MIN_HEDGE_SHARE) return "provisional";
  if (input.hedgeCount === 0 && input.conditionalSentenceCount === 0 && input.boosterCount >= 1) {
    return "categorical";
  }
  return "qualified";
}

export function classifyQualificationFrequency(qualifiedShare: number): QualificationFrequency {
  if (qualifiedShare < QUALIFICATION_RARE_BELOW_SHARE) return "rare";
  if (qualifiedShare <= QUALIFICATION_OCCASIONAL_MAX_SHARE) return "occasional";
  return "frequent";
}

export function classifyModality(hedgeProbabilityRate: number): UncertaintyModality {
  if (hedgeProbabilityRate < MODALITY_RARE_BELOW_RATE) return "rare";
  if (hedgeProbabilityRate <= MODALITY_OCCASIONAL_MAX_RATE) return "occasional";
  return "frequent";
}

export function classifyTechnicalityDensity(acronymRate: number): TechnicalityDensity {
  if (acronymRate <= TECHNICALITY_LOW_MAX_RATE) return "low";
  if (acronymRate <= TECHNICALITY_MEDIUM_MAX_RATE) return "medium";
  return "high";
}

export function classifySentenceComplexity(medianWords: number): SentenceComplexity {
  if (medianWords <= SENTENCE_SIMPLE_MAX_WORDS) return "simple";
  if (medianWords <= SENTENCE_MODERATE_MAX_WORDS) return "moderate";
  return "complex";
}

export function sentenceTargetWords(medianWords: number): number {
  return clamp(Math.round(medianWords), SENTENCE_TARGET_MIN_WORDS, SENTENCE_TARGET_MAX_WORDS);
}

export function classifySentenceVariability(ratio: number): SentenceVariability {
  if (ratio < SENTENCE_VARIABILITY_LOW_BELOW_RATIO) return "low";
  if (ratio <= SENTENCE_VARIABILITY_MEDIUM_MAX_RATIO) return "medium";
  return "high";
}

export function paragraphTargetWords(meanParagraphWords: number): number {
  return clamp(
    Math.round(meanParagraphWords),
    PARAGRAPH_TARGET_MIN_WORDS,
    PARAGRAPH_TARGET_MAX_WORDS,
  );
}

export function classifyTransitions(questionShare: number, openingShare: number): TransitionStyle {
  if (questionShare >= TRANSITIONS_RHETORICAL_MIN_QUESTION_SHARE) return "rhetorical";
  if (openingShare >= TRANSITIONS_EXPLICIT_MIN_OPENING_SHARE) return "explicit";
  return "restrained";
}

export function classifyEvaluativeLanguage(evaluativeRate: number): EvaluativeLanguage {
  if (evaluativeRate === 0) return "none";
  if (evaluativeRate <= EVALUATIVE_RESTRAINED_MAX_RATE) return "restrained";
  return "explicit";
}
