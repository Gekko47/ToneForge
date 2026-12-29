/**
 * Candidate departures from the document and the profile (Batch 39 / W4.7).
 *
 * Contiguous segments with the same departure merge; the same departure in
 * three or more sections becomes one document-level candidate. Only `issue`
 * dimensions raise candidates from one section, `minor` ones need three
 * sections and `descriptive` ones only mark their sections.
 */
import { hashText } from "../../../shared/utils/text";
import type { SectionFunction } from "../../structure/types";
import type { BaselineEntry, ResolvedBaselines } from "../baseline/types";
import {
  INFER_DOMINANCE,
  INFER_MIN_WORDS,
  TONE_MAX_CANDIDATES,
  TONE_MAX_CANDIDATES_PER_DIMENSION,
  TONE_MAX_EVIDENCE_SPANS,
} from "../constants";
import { toneDimensionById, type ToneDimensionId } from "../contracts/dimensions";
import type { ToneComparedWith } from "../contracts/issue";
import type {
  ConfidenceLabel,
  ModelEvidenceSpan,
  ObservedDimension,
} from "../contracts/observation";
import type { ObservedFieldId, ObservedValue } from "../contracts/observedFields";
import { STANCE_TOLERATED_IN, STANCE_TRAITS, type ObservedStance } from "../contracts/stance";
import {
  aggregateObservations,
  isReliable,
  type DocumentAggregate,
  type WeightedObservation,
} from "./aggregate";
import {
  comparisonReference,
  EXPECTED_DEPARTURES,
  isUsualDirection,
  isUsualVoice,
  subcategoryFor,
} from "./comparisonPlan";
import { fieldDimension, fieldSteps, type DepartureSteps } from "./fieldRules";
import { confidenceForDeparture, potentialSeverity, SEVERITY_RANK } from "./severity";

/** UNCALIBRATED: sections sharing a departure before it is document-wide. */
export const DOCUMENT_LEVEL_MIN_SECTIONS = 3;

export interface DepartureCandidate {
  readonly id: string;
  readonly dimension: ToneDimensionId;
  readonly field: ObservedFieldId;
  readonly subcategory: string;
  readonly observed: ObservedValue["value"];
  readonly baseline: BaselineEntry;
  readonly comparedWith: ToneComparedWith;
  /** Plausibly intended by the section's purpose. */
  readonly expected: boolean;
  readonly documentLevel: boolean;
  readonly steps: DepartureSteps;
  readonly sectionId: string;
  readonly sectionFunction: SectionFunction;
  readonly sectionIds: readonly string[];
  readonly segmentIds: readonly string[];
  readonly evidence: readonly ModelEvidenceSpan[];
  readonly confidence: ConfidenceLabel;
  /** The AI had a part in it. False when it was measured throughout. */
  readonly judged: boolean;
}

export interface SectionDifference {
  readonly sectionId: string;
  readonly dimension: ToneDimensionId;
}

export interface DepartureResult {
  readonly candidates: readonly DepartureCandidate[];
  readonly capped: number;
  /** Differences shown on the section strip but never raised as issues. */
  readonly descriptive: readonly SectionDifference[];
}

export interface DepartureInput {
  readonly entries: readonly WeightedObservation[];
  readonly baselines: ResolvedBaselines;
}

interface Hit {
  readonly position: number;
  readonly sectionId: string;
  readonly sectionFunction: SectionFunction;
  readonly segmentId: string;
  readonly dimension: ObservedDimension;
  readonly field: ObservedFieldId;
  readonly observed: ObservedValue["value"];
  readonly baseline: BaselineEntry;
  readonly comparedWith: ToneComparedWith;
  readonly expected: boolean;
  readonly steps: DepartureSteps;
}

function functionBaselines(
  entries: readonly WeightedObservation[],
): (fn: SectionFunction) => DocumentAggregate {
  const cache = new Map<SectionFunction, DocumentAggregate>();
  return (fn) => {
    const known = cache.get(fn);
    if (known !== undefined) return known;
    const built = aggregateObservations(
      entries.filter((entry) => entry.observation.sectionFunction === fn),
    );
    cache.set(fn, built);
    return built;
  };
}

function sameFunctionEntry(
  group: DocumentAggregate,
  field: ObservedFieldId,
): BaselineEntry | undefined {
  const found = group.fields.get(field);
  if (found === undefined || found.words < INFER_MIN_WORDS || found.share < INFER_DOMINANCE) {
    return undefined;
  }
  return { dimension: found.dimension, field, value: found.value, origin: "inferred" };
}

export function stepsAgainst(
  values: readonly ObservedValue[],
  baseline: BaselineEntry,
): DepartureSteps {
  const traits: readonly string[] | undefined = baseline.traits;
  const each = values.map((value) => {
    if (traits === undefined) return fieldSteps(value.field, value.value, baseline.value);
    const observed: readonly string[] = STANCE_TRAITS[value.value as ObservedStance] ?? [];
    return observed.some((trait) => traits.includes(trait)) ? 0 : 1;
  });
  // A list answer is compatible when any of its values is.
  return Math.min(...each) as DepartureSteps;
}

function isExpected(
  dimension: ToneDimensionId,
  observed: ObservedValue,
  fn: SectionFunction,
): boolean {
  if (EXPECTED_DEPARTURES[fn]?.includes(dimension) === true) return true;
  if (observed.field !== "tone.stance") return false;
  const tolerated: Readonly<Partial<Record<string, readonly SectionFunction[]>>> =
    STANCE_TOLERATED_IN;
  return tolerated[String(observed.value)]?.includes(fn) === true;
}

function compareField(
  values: readonly ObservedValue[],
  dimension: ObservedDimension,
  position: number,
  entry: WeightedObservation,
  baselines: ResolvedBaselines,
  group: (fn: SectionFunction) => DocumentAggregate,
): Hit[] {
  const first = values[0];
  // The formality label carries the score, so only the label is compared.
  if (first === undefined || first.field === "formality.score") return [];
  const { observation } = entry;
  const fn = observation.sectionFunction;
  const reference = comparisonReference(first.field, fieldDimension(first.field), fn);
  if (reference === undefined) return [];
  const internal =
    reference === "document" || baselines.document.mode === "preset"
      ? baselines.document.entries.find((candidate) => candidate.field === first.field)
      : sameFunctionEntry(group(fn), first.field);
  const profile = baselines.overlay?.entries.find((candidate) => candidate.field === first.field);
  const targets: { baseline: BaselineEntry; comparedWith: ToneComparedWith }[] = [];
  if (profile !== undefined) targets.push({ baseline: profile, comparedWith: "profile" });
  // The same expectation twice would only repeat the profile card.
  if (internal !== undefined && internal.value !== profile?.value) {
    targets.push({ baseline: internal, comparedWith: "document" });
  }
  return targets.flatMap(({ baseline, comparedWith }) => {
    const steps = stepsAgainst(values, baseline);
    if (steps === 0) return [];
    return [
      {
        position,
        sectionId: observation.sectionId,
        sectionFunction: fn,
        segmentId: observation.segmentId,
        dimension,
        field: first.field,
        observed: first.value,
        baseline,
        comparedWith,
        expected:
          isExpected(dimension.dimension, first, fn) ||
          isUsualDirection(first, baseline.value, fn) ||
          // A voice the author chose still holds here.
          (comparedWith === "document" && isUsualVoice(first, fn)),
        steps,
      },
    ];
  });
}

function collectHits(input: DepartureInput): Hit[] {
  const group = functionBaselines(input.entries);
  return input.entries.flatMap((entry, position) =>
    entry.observation.dimensions.flatMap((raw) => {
      const dimension = raw as ObservedDimension;
      if (!dimension.applicable || !isReliable(dimension.origin, dimension.confidence)) return [];
      const byField = new Map<ObservedFieldId, ObservedValue[]>();
      dimension.values.forEach((value) => {
        byField.set(value.field, [...(byField.get(value.field) ?? []), value]);
      });
      return [...byField.values()].flatMap((values) =>
        compareField(values, dimension, position, entry, input.baselines, group),
      );
    }),
  );
}

/** One example per segment first, so a merged card shows different passages. */
function mergedEvidence(hits: readonly Hit[]): ModelEvidenceSpan[] {
  const firsts = hits.flatMap((hit) => hit.dimension.evidence.slice(0, 1));
  const rest = hits.flatMap((hit) => hit.dimension.evidence.slice(1));
  return [...firsts, ...rest].slice(0, TONE_MAX_EVIDENCE_SPANS);
}

function toCandidate(hits: readonly Hit[], documentLevel: boolean): DepartureCandidate | undefined {
  const lead = hits[0];
  if (lead === undefined) return undefined;
  const evidence = mergedEvidence(hits);
  // An issue must be able to show the passage it is about.
  if (evidence.length === 0) return undefined;
  const sectionIds = [...new Set(hits.map((hit) => hit.sectionId))];
  const dimension = lead.dimension.dimension;
  const id = hashText(
    [dimension, lead.field, lead.observed, lead.comparedWith, lead.segmentId].join("|"),
  );
  return {
    id: `tone-${id}`,
    dimension,
    field: lead.field,
    subcategory: subcategoryFor(lead.field, dimension, lead.observed),
    observed: lead.observed,
    baseline: lead.baseline,
    comparedWith: lead.comparedWith,
    expected: lead.expected,
    documentLevel,
    steps: Math.max(...hits.map((hit) => hit.steps)) as DepartureSteps,
    sectionId: lead.sectionId,
    sectionFunction: lead.sectionFunction,
    sectionIds,
    segmentIds: hits.map((hit) => hit.segmentId),
    evidence,
    judged: hits.some((hit) => hit.dimension.origin !== "measured"),
    confidence: confidenceForDeparture({
      origins: hits.map((hit) => hit.dimension.origin),
      confidences: hits.map((hit) => hit.dimension.confidence),
      segments: hits.length,
    }),
  };
}

function contiguousRuns(hits: readonly Hit[]): Hit[][] {
  const runs: Hit[][] = [];
  hits.forEach((hit) => {
    const run = runs[runs.length - 1];
    const last = run?.[run.length - 1];
    if (
      run !== undefined &&
      last?.sectionId === hit.sectionId &&
      last.position + 1 === hit.position
    ) {
      run.push(hit);
      return;
    }
    runs.push([hit]);
  });
  return runs;
}

/**
 * Whether one passage quotes or cites something follows from what it says, not from how it
 * is written. Only a wide difference, or one found across the report, is about its tone.
 */
const isContent = ({ field, steps }: Hit): boolean =>
  field.startsWith("evidenceFraming.") && steps < 2;

function groupHits(hits: readonly Hit[]): DepartureCandidate[] {
  const groups = new Map<string, Hit[]>();
  hits.forEach((hit) => {
    const key = [hit.field, hit.observed, hit.comparedWith, hit.expected].join("|");
    const list = groups.get(key) ?? [];
    list.push(hit);
    groups.set(key, list);
  });
  return [...groups.values()].flatMap((list) => {
    const surface = toneDimensionById(list[0]?.dimension.dimension ?? "T1").surface;
    const sections = new Set(list.map((hit) => hit.sectionId)).size;
    const documentWide = sections >= DOCUMENT_LEVEL_MIN_SECTIONS;
    const raised = list.filter((hit) => documentWide || (surface !== "minor" && !isContent(hit)));
    const parts = documentWide ? [list] : contiguousRuns(raised);
    return parts.flatMap((part) => toCandidate(part, documentWide) ?? []);
  });
}

const CONFIDENCE_ORDER: Readonly<Record<ConfidenceLabel, number>> = {
  low: 0,
  moderate: 1,
  high: 2,
};

function byPriority(left: DepartureCandidate, right: DepartureCandidate): number {
  const severity = (entry: DepartureCandidate): number =>
    entry.expected ? 0 : SEVERITY_RANK[potentialSeverity(entry.dimension)];
  return (
    severity(right) - severity(left) ||
    right.steps - left.steps ||
    CONFIDENCE_ORDER[right.confidence] - CONFIDENCE_ORDER[left.confidence] ||
    right.segmentIds.length - left.segmentIds.length ||
    left.id.localeCompare(right.id)
  );
}

function applyCaps(all: readonly DepartureCandidate[]): DepartureCandidate[] {
  const perDimension = new Map<ToneDimensionId, number>();
  const kept: DepartureCandidate[] = [];
  [...all].sort(byPriority).forEach((candidate) => {
    const used = perDimension.get(candidate.dimension) ?? 0;
    if (used >= TONE_MAX_CANDIDATES_PER_DIMENSION || kept.length >= TONE_MAX_CANDIDATES) return;
    perDimension.set(candidate.dimension, used + 1);
    kept.push(candidate);
  });
  return kept;
}

export function detectDepartures(input: DepartureInput): DepartureResult {
  const hits = collectHits(input);
  const isDescriptive = (hit: Hit): boolean =>
    toneDimensionById(hit.dimension.dimension).surface === "descriptive";
  const descriptive = new Map<string, SectionDifference>();
  hits.filter(isDescriptive).forEach((hit) => {
    if (hit.expected) return;
    descriptive.set(`${hit.sectionId}|${hit.dimension.dimension}`, {
      sectionId: hit.sectionId,
      dimension: hit.dimension.dimension,
    });
  });
  const all = groupHits(hits.filter((hit) => !isDescriptive(hit)));
  const candidates = applyCaps(all);
  return {
    candidates,
    capped: all.length - candidates.length,
    descriptive: [...descriptive.values()],
  };
}
