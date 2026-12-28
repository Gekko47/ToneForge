/** Passages whose measured tone differs from the rest, found without a model (TN-1). */
import type { SectionFunction } from "../../structure/types";
import { resolveBaseline, type BaselinePolicy } from "../baseline/resolveBaseline";
import { aggregateObservations } from "../compare/aggregate";
import { detectDepartures } from "../compare/departures";
import type { ToneDimensionId } from "../contracts/dimensions";
import type { SegmentObservation } from "../contracts/observation";
import { buildIssue } from "../engine/issues";
import { computeFeatures } from "../measure/features";
import { measuredDimensions } from "../measure/measuredDimensions";
import type { ToneSegment } from "../segment/segmenter";
import type { LocalToneFinding, TonePlace } from "./types";
import type { SectionPurpose } from "./voice";

/**
 * What code measures well enough to raise with nobody to give a second opinion.
 * Certainty, qualification and doubt (T5, T6, T8) are left out: on real reports they
 * follow the subject of a passage, and almost every shift they gave was not one.
 * Voice (T2) is left out: a factual section is rightly impersonal, and a change from
 * "I" to "we" is found between paragraphs.
 */
const RAISED: ReadonlySet<ToneDimensionId> = new Set(["T3", "T15"]);

/** One word can move a measurement, so one or two sentences are not enough to show a shift. */
const MIN_EXAMPLES = 3;

export interface MeasuredInput {
  readonly segments: readonly ToneSegment[];
  readonly purposes: readonly SectionPurpose[];
  readonly analysisStart: number;
  readonly avoid: readonly string[];
  readonly policy?: BaselinePolicy | undefined;
}

export interface MeasuredShifts {
  readonly findings: readonly LocalToneFinding[];
  /** Qualities with no usual form in this document, so nothing was compared on them. */
  readonly noNorm: number;
}

export function findMeasuredShifts(input: MeasuredInput): MeasuredShifts {
  const purposeOf = new Map<string, SectionFunction>(
    input.purposes.map((section) => [section.id, section.function]),
  );
  const entries = input.segments.map((segment) => {
    const features = computeFeatures(segment.text, segment.maskedRanges, {
      toneAvoid: input.avoid,
    });
    const observation: SegmentObservation = {
      segmentId: segment.segmentId,
      textHash: segment.textHash,
      sectionId: segment.sectionId,
      sectionFunction: purposeOf.get(segment.sectionId) ?? "unknown",
      dimensions: measuredDimensions({
        segmentId: segment.segmentId,
        text: segment.text,
        features,
      }) as SegmentObservation["dimensions"],
    };
    return { observation, words: segment.wordCount };
  });
  const baselines = resolveBaseline({
    aggregate: aggregateObservations(entries),
    resolvedPolicy: input.policy,
  });
  const { candidates } = detectDepartures({ entries, baselines });
  const context = {
    segments: new Map(input.segments.map((segment) => [segment.segmentId, segment])),
    observations: entries.map(({ observation }) => observation),
    headings: new Map(input.purposes.map(({ id, heading }) => [id, heading])),
    analysisStart: input.analysisStart,
  };
  const nodeAt = (segmentId: string, at: number): string =>
    context.segments
      .get(segmentId)
      ?.parts.find(
        (part) =>
          at >= part.documentStart &&
          at <= part.documentStart + (part.segmentEnd - part.segmentStart),
      )?.nodeId ?? "";
  const findings = candidates
    .filter(
      ({ dimension, expected, evidence }) =>
        RAISED.has(dimension) && !expected && evidence.length >= MIN_EXAMPLES,
    )
    .flatMap((candidate) => buildIssue(candidate, undefined, context) ?? [])
    .map((issue): LocalToneFinding => {
      const place =
        (compared: boolean) =>
        (span: (typeof issue.evidence)[number]): TonePlace => ({
          nodeId: nodeAt(span.segmentId, span.documentStart),
          start: span.documentStart,
          end: span.documentEnd,
          text: span.excerpt,
          ...(compared ? { compared } : {}),
        });
      return {
        key: issue.id,
        check: "measured",
        priority: issue.severity === "high" || issue.severity === "medium" ? "medium" : "low",
        confidence: issue.confidence,
        headline: issue.presentation.headline,
        summary: issue.presentation.description,
        whyItMatters: issue.presentation.whyItMatters,
        places: [
          ...issue.evidence.map(place(false)),
          ...issue.comparisonEvidence.slice(0, 1).map(place(true)),
        ],
      };
    });
  return { findings, noNorm: baselines.noDominantBaseline.length };
}
