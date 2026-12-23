/**
 * Measured dimension values (Batch 35 / W4.3).
 *
 * Maps the Batch 34 feature vector to the closed observed field vocabulary.
 * Rates are per 100 words and shares divide by the sentence count; the
 * thresholds live in `bands.ts`. No Word, provider or UI code runs here.
 */
import { mean, stdDev } from "../../../shared/utils/text";
import { formalityLabel } from "../../../core/domain/SemanticStyleProfile";
import type { ObservedValue } from "../contracts/observedFields";
import { RATE_PER_100_WORDS } from "../constants";
import {
  SENTENCE_VARIABILITY_MIN_SENTENCES,
  classifyAssertionStrength,
  classifyAuthorialPresence,
  classifyEvaluativeLanguage,
  classifyModality,
  classifyQualificationFrequency,
  classifySentenceComplexity,
  classifySentenceVariability,
  classifyTechnicalityDensity,
  classifyTransitions,
  classifyVoiceConstruction,
  classifyVoicePerson,
  formalityScore,
  paragraphTargetWords,
  sentenceTargetWords,
} from "./bands";
import type { FeatureVector } from "./features";

export const MEASURED_DIMENSION_IDS = [
  "T2",
  "T3",
  "T5",
  "T6",
  "T8",
  "T10",
  "T11",
  "T12",
  "T13",
  "T15",
] as const;

export type MeasuredDimensionId = (typeof MEASURED_DIMENSION_IDS)[number];

function per100(count: number, wordCount: number): number {
  return wordCount === 0 ? 0 : (count / wordCount) * RATE_PER_100_WORDS;
}

function share(count: number, sentences: number): number {
  return sentences === 0 ? 0 : count / sentences;
}

function voiceValues(features: FeatureVector): readonly ObservedValue[] {
  const firstHits = features.markers.firstPersonSingular + features.markers.firstPersonPlural;
  const firstRate = per100(firstHits, features.wordCount);
  const thirdRate = per100(features.markers.thirdPersonAuthor, features.wordCount);
  return [
    { field: "voice.person", value: classifyVoicePerson(firstRate, thirdRate) },
    {
      field: "voice.construction",
      value: classifyVoiceConstruction(share(features.passiveSentences, features.sentenceCount)),
    },
    {
      field: "voice.authorialPresence",
      value: classifyAuthorialPresence(firstRate, thirdRate),
    },
  ];
}

function formalityValues(features: FeatureVector): readonly ObservedValue[] {
  const score = formalityScore({
    contractions: per100(features.markers.contractions, features.wordCount),
    secondPerson: per100(features.markers.secondPerson, features.wordCount),
    colloquialisms: per100(features.markers.colloquialisms, features.wordCount),
    legalistic: per100(features.markers.legalistic, features.wordCount),
  });
  return [
    { field: "formality.score", value: score },
    { field: "formality.label", value: formalityLabel(score) },
  ];
}

function assertionValues(features: FeatureVector): readonly ObservedValue[] {
  const strength = classifyAssertionStrength({
    conditionalShare: share(features.conditionalSentences, features.sentenceCount),
    hedgeSentenceShare: share(features.hedgeSentences, features.sentenceCount),
    hedgeCount: features.hedgeSignalCount,
    conditionalSentenceCount: features.conditionalSentences,
    boosterCount: features.markers.boosters,
  });
  return [{ field: "assertionStyle.strength", value: strength }];
}

function qualificationValues(features: FeatureVector): readonly ObservedValue[] {
  return [
    {
      field: "qualificationStyle.frequency",
      value: classifyQualificationFrequency(
        share(features.qualifiedSentences, features.sentenceCount),
      ),
    },
    {
      field: "qualificationStyle.conditionals",
      value: features.conditionalSentences >= 1,
    },
  ];
}

function uncertaintyValues(features: FeatureVector): readonly ObservedValue[] {
  // hedgeSignalCount counts unique hedge spans; the closed hedge and
  // probability lexicons share no spans, so their sum is the unique union.
  const modalityRate = per100(
    features.hedgeSignalCount + features.markers.probabilityPhrases,
    features.wordCount,
  );
  const values: ObservedValue[] = [
    { field: "uncertaintyStyle.modality", value: classifyModality(modalityRate) },
  ];
  if (features.markers.confidencePhrases > 0 || features.markers.probabilityPhrases > 0) {
    values.push({ field: "uncertaintyStyle.confidenceLanguage", value: "explicit" });
  }
  return values;
}

function technicalityValues(features: FeatureVector): readonly ObservedValue[] {
  const rate = per100(features.acronymCount, features.wordCount);
  return [{ field: "technicality.density", value: classifyTechnicalityDensity(rate) }];
}

function sentenceValues(features: FeatureVector): readonly ObservedValue[] {
  const median = features.sentenceWordMedian;
  const values: ObservedValue[] = [
    { field: "sentenceArchitecture.complexity", value: classifySentenceComplexity(median) },
    { field: "sentenceArchitecture.targetWords", value: sentenceTargetWords(median) },
  ];
  if (features.sentenceCount >= SENTENCE_VARIABILITY_MIN_SENTENCES) {
    const meanWords = mean(features.sentenceLengths);
    const deviation = stdDev(features.sentenceLengths);
    if (meanWords !== null && deviation !== null && meanWords > 0) {
      values.push({
        field: "sentenceArchitecture.sentenceVariability",
        value: classifySentenceVariability(deviation / meanWords),
      });
    }
  }
  return values;
}

function paragraphValues(features: FeatureVector): readonly ObservedValue[] {
  return [
    {
      field: "paragraphArchitecture.targetWords",
      value: paragraphTargetWords(features.averageParagraphWords),
    },
  ];
}

function transitionValues(features: FeatureVector): readonly ObservedValue[] {
  const value = classifyTransitions(
    share(features.questionSentences, features.sentenceCount),
    share(features.connectiveOpeningSentences, features.sentenceCount),
  );
  return [{ field: "transitions", value }];
}

function lexicalValues(features: FeatureVector): readonly ObservedValue[] {
  const evaluativeRate = per100(
    features.markers.evaluative + features.markers.intensifiers,
    features.wordCount,
  );
  const values: ObservedValue[] = [
    {
      field: "lexicalPreferences.evaluativeLanguage",
      value: classifyEvaluativeLanguage(evaluativeRate),
    },
  ];
  if (features.toneAvoidCount > 0) {
    values.push({ field: "lexicalPreferences.toneAvoidHits", value: features.toneAvoidCount });
  }
  return values;
}

/** Build the measured values for every measured tone dimension. */
export function buildMeasuredValues(
  features: FeatureVector,
): Readonly<Record<MeasuredDimensionId, readonly ObservedValue[]>> {
  return {
    T2: voiceValues(features),
    T3: formalityValues(features),
    T5: assertionValues(features),
    T6: qualificationValues(features),
    T8: uncertaintyValues(features),
    T10: technicalityValues(features),
    T11: sentenceValues(features),
    T12: paragraphValues(features),
    T13: transitionValues(features),
    T15: lexicalValues(features),
  };
}
