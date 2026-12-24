/**
 * Measured evidence windows for tone dimensions (Batch 35 / W4.3).
 *
 * Evidence is the ordered union of a dimension's hit classes, de-duplicated by
 * excerpt and capped at `TONE_MAX_MEASURED_EVIDENCE`. Each excerpt is an exact
 * slice of the segment text: the trimmed sentence when it fits, otherwise a
 * centred window clamped to the sentence, with the long-hit override.
 */
import type { SentenceSpan } from "../../structure/sentences";
import { TONE_MAX_EXCERPT_CHARS, TONE_MAX_MEASURED_EVIDENCE } from "../constants";
import type { ModelEvidenceSpan } from "../contracts/observation";
import type { VoicePerson } from "./bands";
import type { HitClass, HitSpan, HitSpans } from "./features";
import type { MeasuredDimensionId } from "./measuredFields";

type EvidenceClass =
  | "first"
  | "third"
  | "passive"
  | "formalityTerms"
  | "boosters"
  | "hedge"
  | "conditionals"
  | "limitationMarkers"
  | "probabilityPhrases"
  | "confidencePhrases"
  | "acronym"
  | "openingConnectives"
  | "evaluative"
  | "toneAvoid";

const EVIDENCE_HIT_CLASSES: Readonly<Record<EvidenceClass, readonly HitClass[]>> = {
  first: ["firstPersonSingular", "firstPersonPlural"],
  third: ["thirdPersonAuthor"],
  passive: ["passive"],
  formalityTerms: ["contractions", "secondPerson", "colloquialisms", "legalistic"],
  boosters: ["boosters"],
  hedge: ["hedgeSignal"],
  conditionals: ["conditionals"],
  limitationMarkers: ["limitationMarkers"],
  probabilityPhrases: ["probabilityPhrases"],
  confidencePhrases: ["confidencePhrases"],
  acronym: ["acronym"],
  openingConnectives: ["connectiveOpening"],
  evaluative: ["evaluative", "intensifiers"],
  toneAvoid: ["toneAvoid"],
};

const DIMENSION_EVIDENCE_CLASSES: Readonly<Record<MeasuredDimensionId, readonly EvidenceClass[]>> =
  {
    T2: ["first", "third", "passive"],
    T3: ["formalityTerms"],
    T5: ["boosters", "hedge", "conditionals"],
    T6: ["hedge", "conditionals", "limitationMarkers"],
    T8: ["hedge", "probabilityPhrases", "confidencePhrases"],
    T10: ["acronym"],
    T11: [],
    T12: [],
    T13: ["openingConnectives"],
    T15: ["evaluative", "toneAvoid"],
  };

/** Person evidence follows the resolved `voice.person`; other classes always apply. */
function supportsPerson(evidenceClass: EvidenceClass, person: VoicePerson | undefined): boolean {
  if (evidenceClass !== "first" && evidenceClass !== "third") return true;
  return person === "mixed" || person === evidenceClass;
}

interface ExcerptWindow {
  readonly start: number;
  readonly end: number;
  readonly excerpt: string;
}

function sentenceForHit(sentences: readonly SentenceSpan[], hit: HitSpan): SentenceSpan {
  const found = sentences.find((span) => span.start <= hit.start && hit.start < span.end);
  if (found !== undefined) return found;
  const lastEnd = sentences[sentences.length - 1]?.end ?? 0;
  return { index: -1, start: 0, end: Math.max(lastEnd, hit.end) };
}

function excerptWindow(
  text: string,
  sentences: readonly SentenceSpan[],
  hit: HitSpan,
): ExcerptWindow {
  const sentence = sentenceForHit(sentences, hit);
  if (sentence.end - sentence.start <= TONE_MAX_EXCERPT_CHARS) {
    const excerpt = text.slice(sentence.start, sentence.end);
    return { start: sentence.start, end: sentence.end, excerpt };
  }
  const hitLength = hit.end - hit.start;
  if (hitLength > TONE_MAX_EXCERPT_CHARS) {
    const start = hit.start;
    const end = Math.min(start + TONE_MAX_EXCERPT_CHARS, text.length);
    return { start, end, excerpt: text.slice(start, end) };
  }
  const centred = hit.start - Math.floor((TONE_MAX_EXCERPT_CHARS - hitLength) / 2);
  const lastStart = sentence.end - TONE_MAX_EXCERPT_CHARS;
  const start = Math.min(Math.max(centred, sentence.start), lastStart);
  const end = start + TONE_MAX_EXCERPT_CHARS;
  return { start, end, excerpt: text.slice(start, end) };
}

/** Build the ordered, de-duplicated evidence spans for one dimension. */
export function buildMeasuredEvidence(
  segmentId: string,
  text: string,
  sentences: readonly SentenceSpan[],
  hits: HitSpans,
  dimension: MeasuredDimensionId,
  person?: VoicePerson,
): ModelEvidenceSpan[] {
  const spans: HitSpan[] = [];
  DIMENSION_EVIDENCE_CLASSES[dimension].forEach((evidenceClass) => {
    if (!supportsPerson(evidenceClass, person)) return;
    EVIDENCE_HIT_CLASSES[evidenceClass].forEach((hitClass) => {
      (hits[hitClass] ?? []).forEach((span) => spans.push(span));
    });
  });
  spans.sort((left, right) => left.start - right.start || left.end - right.end);
  const evidence: ModelEvidenceSpan[] = [];
  const seenExcerpts = new Set<string>();
  spans.forEach((hit) => {
    if (evidence.length >= TONE_MAX_MEASURED_EVIDENCE) return;
    const window = excerptWindow(text, sentences, hit);
    if (seenExcerpts.has(window.excerpt)) return;
    seenExcerpts.add(window.excerpt);
    evidence.push({
      segmentId,
      start: window.start,
      end: window.end,
      excerpt: window.excerpt,
    });
  });
  return evidence;
}
