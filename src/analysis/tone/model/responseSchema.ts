/**
 * Tolerant parsing of a profiling answer (Batch 37 / W4.5).
 *
 * The answer is untrusted. One bad segment, field or quote is dropped on its
 * own; only an answer that is not the expected object loses the whole batch.
 * Quotes must be exact substrings outside quoted ranges.
 */
import { z } from "zod";
import { parseModelJson } from "../../../ai/providers/modelJson";
import type { SectionFunction } from "../../structure/types";
import { TONE_MAX_QUOTE_CHARS, TONE_MAX_QUOTES_PER_SEGMENT } from "../constants";
import type { ToneDimensionId } from "../contracts/dimensions";
import {
  ConfidenceLabelSchema,
  type ConfidenceLabel,
  type ModelEvidenceSpan,
} from "../contracts/observation";
import type { ObservedValue } from "../contracts/observedFields";
import type { ToneSegment } from "../segment/segmenter";
import { MODEL_SECTION_FUNCTIONS, MODEL_VOCABULARY, type ModelField } from "./vocabulary";

/** Bumped whenever the accepted answer shape changes; part of the cache key. */
export const TONE_RESPONSE_SCHEMA_VERSION = 1;

export interface ModelDimension {
  readonly dimension: ToneDimensionId;
  readonly values: readonly ObservedValue[];
  readonly confidence: ConfidenceLabel;
  readonly evidence: readonly ModelEvidenceSpan[];
}

export interface ModelSegment {
  readonly dimensions: readonly ModelDimension[];
  readonly sectionFunction?: SectionFunction;
}

export interface ParsedProfile {
  /** Keyed by segment id; a segment absent here was unparseable. */
  readonly segments: ReadonlyMap<string, ModelSegment>;
  readonly invalidExcerpts: number;
}

const EnvelopeSchema = z.object({ segments: z.array(z.unknown()) });
const SegmentSchema = z.object({
  id: z.string(),
  fn: z.unknown().optional(),
  d: z.record(z.string(), z.unknown()),
});

function fieldValues(entry: ModelField, raw: unknown): ObservedValue[] {
  if (entry.values === "boolean") {
    return typeof raw === "boolean" ? [{ field: entry.field, value: raw }] : [];
  }
  const allowed = entry.values;
  const answers = entry.max === undefined || !Array.isArray(raw) ? [raw] : raw;
  return [...new Set(answers)]
    .filter((value): value is string => typeof value === "string" && allowed.includes(value))
    .slice(0, entry.max ?? 1)
    .map((value) => ({ field: entry.field, value }));
}

function overlapsQuotation(segment: ToneSegment, start: number, end: number): boolean {
  return segment.maskedRanges.some((range) => start < range.end && range.start < end);
}

function evidenceFrom(
  segment: ToneSegment,
  quotes: unknown,
): { evidence: ModelEvidenceSpan[]; invalid: number } {
  const evidence: ModelEvidenceSpan[] = [];
  let invalid = 0;
  (Array.isArray(quotes) ? quotes : []).slice(0, TONE_MAX_QUOTES_PER_SEGMENT).forEach((quote) => {
    const start =
      typeof quote === "string" && quote.length > 0 && quote.length <= TONE_MAX_QUOTE_CHARS
        ? segment.text.indexOf(quote)
        : -1;
    const end = start + (typeof quote === "string" ? quote.length : 0);
    if (start < 0 || overlapsQuotation(segment, start, end)) {
      invalid += 1;
      return;
    }
    evidence.push({ segmentId: segment.segmentId, start, end, excerpt: quote as string });
  });
  return { evidence, invalid };
}

function parseSegment(
  segment: ToneSegment,
  raw: z.infer<typeof SegmentSchema>,
): { parsed: ModelSegment; invalid: number } {
  const dimensions: ModelDimension[] = [];
  let invalid = 0;
  Object.entries(MODEL_VOCABULARY).forEach(([id, fields]) => {
    const answer = raw.d[id];
    if (answer === null || typeof answer !== "object") return;
    const record = answer as Record<string, unknown>;
    const values = (fields ?? []).flatMap((entry) => fieldValues(entry, record[entry.key]));
    if (values.length === 0) return;
    const confidence = ConfidenceLabelSchema.safeParse(record.c);
    const quoted = evidenceFrom(segment, record.q);
    invalid += quoted.invalid;
    dimensions.push({
      dimension: id as ToneDimensionId,
      values,
      confidence: confidence.success ? confidence.data : "low",
      evidence: quoted.evidence,
    });
  });
  const sectionFunction =
    typeof raw.fn === "string" && MODEL_SECTION_FUNCTIONS.includes(raw.fn)
      ? (raw.fn as SectionFunction)
      : undefined;
  const parsed: ModelSegment =
    sectionFunction === undefined ? { dimensions } : { dimensions, sectionFunction };
  return { parsed, invalid };
}

/** Parse the answer for one batch whose segments were sent as `s1`, `s2`, …. */
export function parseProfileResponse(
  text: string,
  segments: readonly ToneSegment[],
): ParsedProfile {
  const parsed = new Map<string, ModelSegment>();
  let invalidExcerpts = 0;
  const envelope = parseModelJson(text, EnvelopeSchema);
  envelope?.segments.forEach((entry) => {
    const raw = SegmentSchema.safeParse(entry);
    if (!raw.success) return;
    const index = Number(/^s(\d+)$/.exec(raw.data.id)?.[1] ?? 0) - 1;
    const segment = segments[index];
    if (segment === undefined || parsed.has(segment.segmentId)) return;
    const result = parseSegment(segment, raw.data);
    invalidExcerpts += result.invalid;
    parsed.set(segment.segmentId, result.parsed);
  });
  return { segments: parsed, invalidExcerpts };
}
