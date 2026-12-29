/**
 * Turn an adjudicated candidate into a report issue (Batch 40 / W4.8).
 *
 * Segment-relative evidence is mapped through the segment's parts to absolute
 * review-view offsets and analysis-window offsets.
 */
import { scanSentences } from "../../structure/sentences";
import type { DepartureCandidate } from "../compare/departures";
import { fieldSteps } from "../compare/fieldRules";
import { severityFor, type AdjudicationOutcome } from "../compare/severity";
import { TONE_MAX_COMPARED_WITH_SPANS } from "../constants";
import type { ToneIssue } from "../contracts/issue";
import type { EvidenceSpan, ModelEvidenceSpan, SegmentObservation } from "../contracts/observation";
import type { Adjudication } from "../model/adjudicate";
import { DIMENSION_NAMES, valueWords } from "../presentation/labels";
import { templatePresentation, type TemplateDirection } from "../presentation/templates";
import { applyModelWording } from "../presentation/validate";
import type { ToneSegment } from "../segment/segmenter";

export interface IssueContext {
  readonly segments: ReadonlyMap<string, ToneSegment>;
  readonly observations: readonly SegmentObservation[];
  readonly headings: ReadonlyMap<string, string>;
  readonly analysisStart: number;
}

export function mapEvidence(
  span: ModelEvidenceSpan,
  context: IssueContext,
): EvidenceSpan | undefined {
  const segment = context.segments.get(span.segmentId);
  const part = segment?.parts.find(
    (entry) => span.start >= entry.segmentStart && span.start < entry.segmentEnd,
  );
  if (segment === undefined || part === undefined) return undefined;
  const end = Math.min(span.end, part.segmentEnd);
  const documentStart = part.documentStart + (span.start - part.segmentStart);
  const documentEnd = documentStart + (end - span.start);
  if (documentStart < context.analysisStart) return undefined;
  return {
    segmentId: span.segmentId,
    documentStart,
    documentEnd,
    analysisTextStart: documentStart - context.analysisStart,
    analysisTextEnd: documentEnd - context.analysisStart,
    excerpt: segment.text.slice(span.start, end),
  };
}

/** A full sentence: it ends as one and is more than a label. */
const SENTENCE = /^(?:\S+\s+){3}.*[.!?]["'”’)\]]*$/u;
/** What an evidence excerpt may hold; a longer sentence is not cut to fit. */
const EXCERPT_LIMIT = 160;

/** The sentence the words came from. A cover, title or heading line is none. */
function sentenceAround(
  span: ModelEvidenceSpan,
  context: IssueContext,
): ModelEvidenceSpan | undefined {
  const text = context.segments.get(span.segmentId)?.text ?? "";
  const found = scanSentences(text).find(
    (each) => span.start >= each.start && span.start < each.end,
  );
  if (found === undefined) return undefined;
  const excerpt = text.slice(found.start, found.end).trim();
  if (!SENTENCE.test(excerpt) || excerpt.length > EXCERPT_LIMIT) return undefined;
  const start = text.indexOf(excerpt, found.start);
  return { segmentId: span.segmentId, start, end: start + excerpt.length, excerpt };
}

/** Passages elsewhere that show the expected behaviour. */
function comparisonEvidence(candidate: DepartureCandidate, context: IssueContext): EvidenceSpan[] {
  if (candidate.comparedWith !== "document") return [];
  const found: EvidenceSpan[] = [];
  context.observations.forEach((observation) => {
    if (found.length >= TONE_MAX_COMPARED_WITH_SPANS) return;
    if (candidate.segmentIds.includes(observation.segmentId)) return;
    const dimension = observation.dimensions.find(
      (entry) => entry.dimension === candidate.dimension,
    );
    const matches = dimension?.values.some(
      (value) =>
        value.field === candidate.field &&
        fieldSteps(candidate.field, value.value as string, candidate.baseline.value) === 0,
    );
    if (matches !== true) return;
    const [sentence] = dimension?.evidence.flatMap((s) => sentenceAround(s, context) ?? []) ?? [];
    if (sentence === undefined) return;
    const mapped = mapEvidence(sentence, context);
    if (mapped !== undefined) found.push(mapped);
  });
  return found;
}

function directionOf(candidate: DepartureCandidate): TemplateDirection {
  const { field, observed, baseline } = candidate;
  if (typeof observed === "number" && typeof baseline.value === "number") {
    return observed > baseline.value ? "more" : "less";
  }
  const ladders: Readonly<Partial<Record<string, readonly string[]>>> = {
    "assertionStyle.strength": ["provisional", "conditional", "qualified", "categorical"],
    "voice.construction": ["active", "balanced", "passive"],
    "voice.authorialPresence": ["absent", "restrained", "explicit"],
    "formality.label": ["informal", "neutral", "formal", "highly formal"],
    "qualificationStyle.frequency": ["rare", "occasional", "frequent"],
    "qualificationStyle.strength": ["light", "moderate", "heavy"],
    // "More" here means more uncertain wording.
    "uncertaintyStyle.modality": ["rare", "occasional", "frequent"],
    "evidenceFraming.attribution": ["none", "occasional", "systematic"],
    "technicality.density": ["low", "medium", "high"],
    "sentenceArchitecture.complexity": ["simple", "moderate", "complex"],
    "sentenceArchitecture.sentenceVariability": ["low", "medium", "high"],
    "lexicalPreferences.evaluativeLanguage": ["none", "restrained", "explicit"],
  };
  const ladder = ladders[field];
  if (ladder === undefined) return "differs";
  return ladder.indexOf(String(observed)) > ladder.indexOf(String(baseline.value))
    ? "more"
    : "less";
}

const OUTCOMES: Readonly<Record<string, AdjudicationOutcome>> = {
  confirmed: "confirmed",
  downgrade: "downgraded",
};

export function buildIssue(
  candidate: DepartureCandidate,
  adjudication: Adjudication | undefined,
  context: IssueContext,
): ToneIssue | undefined {
  const shown = adjudication?.evidence === undefined ? candidate.evidence : [adjudication.evidence];
  const evidence = shown.flatMap((span) => mapEvidence(span, context) ?? []);
  if (evidence.length === 0) return undefined;
  const outcome = OUTCOMES[adjudication?.verdict ?? ""] ?? "not_run";
  const section = context.headings.get(candidate.sectionId) ?? "";
  const template = templatePresentation({
    dimension: candidate.dimension,
    field: candidate.field,
    direction: directionOf(candidate),
    observed: candidate.observed,
    expected: candidate.baseline.value,
    comparedWith: candidate.comparedWith,
    section,
    documentLevel: candidate.documentLevel,
  });
  const presentation = applyModelWording(template, {
    headline: adjudication?.headline,
    reviewPrompts: adjudication?.reviewPrompts,
  });
  const caveats: string[] = [];
  if (candidate.expected) caveats.push("This difference is usual for a section of this kind.");
  else if (outcome === "not_run") caveats.push("This difference was not checked a second time.");
  return {
    id: candidate.id,
    dimension: candidate.dimension,
    subcategory: candidate.subcategory,
    classification: candidate.expected
      ? "intentional_or_expected"
      : candidate.comparedWith === "profile"
        ? "profile_departure"
        : candidate.confidence === "low"
          ? "possible_departure"
          : "internal_departure",
    severity: severityFor(candidate.dimension, candidate.expected, outcome),
    confidence: candidate.confidence,
    baseline: {
      origin: candidate.baseline.origin,
      label: valueWords(candidate.baseline.value),
    },
    observed: {
      label: valueWords(candidate.observed),
      sectionId: candidate.sectionId,
      sectionFunction: candidate.sectionFunction,
    },
    evidence,
    comparisonEvidence: comparisonEvidence(candidate, context),
    comparedWith: candidate.comparedWith,
    // Template wording only, so nothing model-written reaches stored findings.
    explanation:
      `${DIMENSION_NAMES[candidate.dimension]}: ${template.description} ${template.whyItMatters}`.slice(
        0,
        400,
      ),
    caveats,
    adjudication:
      adjudication?.reason === undefined
        ? { status: outcome }
        : { status: outcome, reason: adjudication.reason },
    presentation: { ...presentation, templateHeadline: template.headline },
    relatedIssueIds: [],
  };
}
