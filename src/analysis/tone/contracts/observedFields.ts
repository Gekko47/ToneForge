/**
 * Closed observed-value vocabulary for Tone observations (Batch 35 / W4.3).
 *
 * Profile fields validate against the matching semantic-profile sub-schema;
 * synthetic fields exist only for measured comparison and validate against
 * their own schema. Batch 37 extends this list additively with the Part B
 * Table C model fields.
 */
import { z } from "zod";
import {
  AssertionStyleProfileSchema,
  FormalityProfileSchema,
  LexicalSemanticProfileSchema,
  ParagraphArchitectureProfileSchema,
  QualificationProfileSchema,
  SentenceArchitectureProfileSchema,
  TechnicalityProfileSchema,
  TransitionProfileSchema,
  UncertaintyProfileSchema,
  VoiceProfileSchema,
} from "../../../core/domain/SemanticStyleProfile";

export const OBSERVED_FIELD_IDS = [
  "voice.person",
  "voice.construction",
  "voice.authorialPresence",
  "formality.score",
  "formality.label",
  "assertionStyle.strength",
  "qualificationStyle.frequency",
  "qualificationStyle.conditionals",
  "uncertaintyStyle.modality",
  "uncertaintyStyle.confidenceLanguage",
  "technicality.density",
  "sentenceArchitecture.complexity",
  "sentenceArchitecture.targetWords",
  "sentenceArchitecture.sentenceVariability",
  "paragraphArchitecture.targetWords",
  "transitions",
  "lexicalPreferences.evaluativeLanguage",
  "lexicalPreferences.toneAvoidHits",
] as const;

export type ObservedFieldId = (typeof OBSERVED_FIELD_IDS)[number];

export const ObservedFieldIdSchema = z.enum(OBSERVED_FIELD_IDS);

export type ObservedFieldKind = "profile" | "synthetic";

export const OBSERVED_FIELD_KINDS: Readonly<Record<ObservedFieldId, ObservedFieldKind>> = {
  "voice.person": "profile",
  "voice.construction": "profile",
  "voice.authorialPresence": "profile",
  "formality.score": "profile",
  "formality.label": "profile",
  "assertionStyle.strength": "profile",
  "qualificationStyle.frequency": "profile",
  "qualificationStyle.conditionals": "profile",
  "uncertaintyStyle.modality": "profile",
  "uncertaintyStyle.confidenceLanguage": "profile",
  "technicality.density": "profile",
  "sentenceArchitecture.complexity": "profile",
  "sentenceArchitecture.targetWords": "profile",
  "sentenceArchitecture.sentenceVariability": "profile",
  "paragraphArchitecture.targetWords": "profile",
  transitions: "profile",
  "lexicalPreferences.evaluativeLanguage": "profile",
  "lexicalPreferences.toneAvoidHits": "synthetic",
};

/** The four values returned by `formalityLabel`. */
export const FORMALITY_LABEL_VALUES = ["informal", "neutral", "formal", "highly formal"] as const;

export interface ObservedValue {
  readonly field: ObservedFieldId;
  readonly value: string | number | boolean;
}

function fieldOption<S extends z.ZodTypeAny>(field: ObservedFieldId, value: S) {
  // Semantic-profile fields default in the persisted profile shape; an observed
  // value is required, so strip the default before validating the branch.
  const required = value instanceof z.ZodDefault ? value.removeDefault() : value;
  return z.object({ field: z.literal(field), value: required }).strict();
}

export const ObservedValueSchema = z.union([
  fieldOption("voice.person", VoiceProfileSchema.shape.person),
  fieldOption("voice.construction", VoiceProfileSchema.shape.construction),
  fieldOption("voice.authorialPresence", VoiceProfileSchema.shape.authorialPresence),
  fieldOption("formality.score", FormalityProfileSchema.shape.score),
  fieldOption("formality.label", z.enum(FORMALITY_LABEL_VALUES)),
  fieldOption("assertionStyle.strength", AssertionStyleProfileSchema.shape.strength),
  fieldOption("qualificationStyle.frequency", QualificationProfileSchema.shape.frequency),
  fieldOption("qualificationStyle.conditionals", QualificationProfileSchema.shape.conditionals),
  fieldOption("uncertaintyStyle.modality", UncertaintyProfileSchema.shape.modality),
  fieldOption(
    "uncertaintyStyle.confidenceLanguage",
    UncertaintyProfileSchema.shape.confidenceLanguage,
  ),
  fieldOption("technicality.density", TechnicalityProfileSchema.shape.density),
  fieldOption(
    "sentenceArchitecture.complexity",
    SentenceArchitectureProfileSchema.shape.complexity,
  ),
  fieldOption(
    "sentenceArchitecture.targetWords",
    SentenceArchitectureProfileSchema.shape.targetWords,
  ),
  fieldOption(
    "sentenceArchitecture.sentenceVariability",
    SentenceArchitectureProfileSchema.shape.sentenceVariability,
  ),
  fieldOption(
    "paragraphArchitecture.targetWords",
    ParagraphArchitectureProfileSchema.shape.targetWords,
  ),
  fieldOption("transitions", TransitionProfileSchema),
  fieldOption(
    "lexicalPreferences.evaluativeLanguage",
    LexicalSemanticProfileSchema.shape.evaluativeLanguage,
  ),
  fieldOption("lexicalPreferences.toneAvoidHits", z.number().int().min(1)),
]);
