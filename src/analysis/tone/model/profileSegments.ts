/**
 * Model stage 1: profile segments with bounded concurrent calls (Batch 37).
 *
 * Measured observations are computed locally; only uncached segments are sent.
 * A truncated answer splits its batch once. Failures are counted, never hidden,
 * and nothing here logs or reports document text.
 */
import type { LlmProvider } from "../../../ai/providers/LlmProvider";
import { looksTruncated } from "../../../ai/providers/truncation";
import { runPool } from "../../../shared/utils/boundedPool";
import type { SectionFunction } from "../../structure/types";
import {
  TONE_MAX_CONCURRENCY,
  TONE_BASE_TOKENS,
  TONE_MAX_OUTPUT_TOKENS,
  TONE_PROFILE_TOKENS_PER_SEGMENT,
} from "../constants";
import type { SegmentObservation } from "../contracts/observation";
import { computeFeatures } from "../measure/features";
import { measuredDimensions } from "../measure/measuredDimensions";
import { batchSegments, type ToneBatch } from "../segment/batcher";
import type { ToneSegment } from "../segment/segmenter";
import { rebindSegment, toneCacheKey, type ToneModelCache } from "./cache";
import { callToneModel, type ModelCallOptions } from "./callModel";
import { ownWords, profileQuestions, readProfileAnswers } from "./decisionReading";
import { mergeObservations } from "./mergeObservations";
import { markQuestions, paragraphsOf, readMarks, type ParagraphMarks } from "./paragraphMarks";
import { buildProfilePrompt, type SegmentContext } from "./prompts";
import { parseProfileResponse, type ModelSegment } from "./responseSchema";
import { CONCLUSION_SECTION_FUNCTIONS, MODEL_VOCABULARY } from "./vocabulary";

export interface ProfileSegmentsOptions extends ModelCallOptions {
  readonly provider: LlmProvider;
  readonly model: string;
  readonly includeRawText: boolean;
  readonly context: (segment: ToneSegment) => SegmentContext;
  readonly cache?: ToneModelCache | undefined;
  readonly concurrency?: number | undefined;
  readonly maxTokensCeiling?: number | undefined;
  readonly toneAvoid?: readonly string[] | undefined;
  readonly now?: (() => number) | undefined;
  readonly onProgress?: ((done: number, total: number) => void) | undefined;
}

export interface ProfileCoverage {
  readonly segmentsProfiled: number;
  readonly segmentsCached: number;
  readonly segmentsFailed: number;
  /** Segments left unsent or unanswered because the run was cancelled. */
  readonly segmentsNotRun: number;
  readonly cancelled: boolean;
  readonly segmentsUnparseable: number;
  readonly invalidExcerpts: number;
  readonly truncatedBatches: number;
  readonly batchMs: readonly number[];
}

export interface ProfileResult {
  readonly observations: readonly SegmentObservation[];
  /** Section purpose the model named, keyed by segment id. */
  readonly sectionFunctions: ReadonlyMap<string, SectionFunction>;
  /** What was said of each paragraph alone, keyed by segment id. */
  readonly marks: ReadonlyMap<string, readonly ParagraphMarks[]>;
  /** Segments with no usable answer. */
  readonly unanswered: ReadonlySet<string>;
  readonly coverage: ProfileCoverage;
}

interface Tally {
  readonly answers: Map<string, ModelSegment>;
  readonly failed: Set<string>;
  readonly batchMs: number[];
  invalidExcerpts: number;
  truncatedBatches: number;
  firstError: unknown;
}

function contextKey(context: SegmentContext): string {
  return `${context.sectionFunction}:${context.classifySection}`;
}

/** A decision model reads one text for all its questions, so each passage goes alone. */
async function askPassage(
  { segments: [segment] }: ToneBatch,
  options: ProfileSegmentsOptions,
  contexts: ReadonlyMap<string, SegmentContext>,
  keys: ReadonlyMap<string, string>,
  tally: Tally,
  signal: AbortSignal,
): Promise<void> {
  if (segment === undefined) return;
  const id = segment.segmentId;
  const context = contexts.get(id) ?? { sectionFunction: "unknown", classifySection: false };
  const now = options.now ?? (() => Date.now());
  const startedAt = now();
  try {
    const call = { ...options, signal };
    const { text } = await callToneModel(call, {
      prompt: ownWords(segment),
      questions: profileQuestions(context),
    });
    const profile = readProfileAnswers(text, segment);
    if (profile === undefined) return;
    const marks: ParagraphMarks[] = [];
    for (const paragraph of paragraphsOf(segment, (range) => ownWords(segment, range))) {
      const reply = await callToneModel(call, {
        prompt: paragraph.text,
        questions: markQuestions(),
      });
      const read = readMarks(reply.text);
      if (read === undefined) return;
      marks.push({ start: paragraph.start, end: paragraph.end, ...read });
    }
    const answer = { ...profile, marks };
    tally.answers.set(id, answer);
    const key = keys.get(id);
    if (key !== undefined) options.cache?.set(key, answer);
  } catch (error) {
    if (signal.aborted) throw error;
    tally.firstError ??= error;
    tally.failed.add(id);
  } finally {
    tally.batchMs.push(now() - startedAt);
  }
}

async function runBatch(
  batch: ToneBatch,
  options: ProfileSegmentsOptions,
  contexts: ReadonlyMap<string, SegmentContext>,
  keys: ReadonlyMap<string, string>,
  tally: Tally,
  signal: AbortSignal,
  mayRetry: boolean,
): Promise<void> {
  if (options.provider.answersQuestions === true) {
    return askPassage(batch, options, contexts, keys, tally, signal);
  }
  const context = (id: string): SegmentContext =>
    contexts.get(id) ?? { sectionFunction: "unknown", classifySection: false };
  const { prompt, systemPrompt } = buildProfilePrompt({
    batch,
    context,
    vocabulary: MODEL_VOCABULARY,
    includeRawText: options.includeRawText,
  });
  const ceiling = options.maxTokensCeiling ?? TONE_MAX_OUTPUT_TOKENS;
  // A second try gets all the room there is.
  const maxTokens = !mayRetry
    ? ceiling
    : Math.min(ceiling, TONE_BASE_TOKENS + TONE_PROFILE_TOKENS_PER_SEGMENT * batch.segments.length);
  const now = options.now ?? (() => Date.now());
  const startedAt = now();
  let response;
  try {
    response = await callToneModel({ ...options, signal }, { prompt, systemPrompt, maxTokens });
  } catch (error) {
    if (signal.aborted) throw error;
    tally.firstError ??= error;
    batch.segments.forEach((segment) => tally.failed.add(segment.segmentId));
    return;
  } finally {
    tally.batchMs.push(now() - startedAt);
  }
  if (looksTruncated(response, maxTokens)) {
    tally.truncatedBatches += 1;
    if (batch.segments.length > 1) {
      const middle = Math.ceil(batch.segments.length / 2);
      for (const segments of [batch.segments.slice(0, middle), batch.segments.slice(middle)]) {
        const half = { segments, characters: 0 };
        await runBatch(half, options, contexts, keys, tally, signal, false);
      }
      return;
    }
  }
  const parsed = parseProfileResponse(response.text, batch.segments);
  tally.invalidExcerpts += parsed.invalidExcerpts;
  parsed.segments.forEach((entry, segmentId) => {
    tally.answers.set(segmentId, entry);
    // Cached as answered, so a cancelled run keeps what it has already paid for.
    const key = keys.get(segmentId);
    if (key !== undefined) options.cache?.set(key, entry);
  });
  // A passage the reply left out, or gave no judgement on, is asked about once more.
  const missed = batch.segments.filter(({ segmentId }) => !parsed.segments.has(segmentId));
  if (mayRetry && missed.length > 0) {
    await runBatch(
      { segments: missed, characters: 0 },
      options,
      contexts,
      keys,
      tally,
      signal,
      false,
    );
  }
}

function observe(
  segment: ToneSegment,
  context: SegmentContext,
  answer: ModelSegment | undefined,
  options: ProfileSegmentsOptions,
  failed: boolean,
): SegmentObservation {
  const features = computeFeatures(segment.text, segment.maskedRanges, {
    toneAvoid: options.toneAvoid ?? [],
  });
  const measured = measuredDimensions({
    segmentId: segment.segmentId,
    text: segment.text,
    features,
  });
  const fn = answer?.sectionFunction ?? (context.sectionFunction as SectionFunction);
  const model = (answer?.dimensions ?? []).filter(
    (entry) => entry.dimension !== "T16" || CONCLUSION_SECTION_FUNCTIONS.has(fn),
  );
  return {
    segmentId: segment.segmentId,
    sectionId: segment.sectionId,
    sectionFunction: fn,
    textHash: segment.textHash,
    dimensions: mergeObservations(measured, model) as SegmentObservation["dimensions"],
    ...(answer === undefined && !failed ? { unparseable: true } : {}),
  };
}

export async function profileSegments(
  segments: readonly ToneSegment[],
  options: ProfileSegmentsOptions,
): Promise<ProfileResult> {
  if (options.includeRawText !== true) {
    throw new Error("Tone profiling requires explicit consent to send document text");
  }
  const contexts = new Map(
    segments.map((segment) => [segment.segmentId, options.context(segment)] as const),
  );
  const keys = new Map<string, string>();
  const tally: Tally = {
    answers: new Map(),
    failed: new Set(),
    batchMs: [],
    invalidExcerpts: 0,
    truncatedBatches: 0,
    firstError: undefined,
  };
  const pending = segments.filter((segment) => {
    const key = toneCacheKey(segment, {
      provider: options.provider.name,
      model: options.model,
      sectionContext: contextKey(contexts.get(segment.segmentId) as SegmentContext),
    });
    keys.set(segment.segmentId, key);
    const cached = options.cache?.get(key);
    if (cached === undefined) return true;
    tally.answers.set(segment.segmentId, rebindSegment(cached, segment.segmentId));
    return false;
  });
  const cachedCount = segments.length - pending.length;
  const batches =
    options.provider.answersQuestions === true
      ? pending.map((segment) => ({ segments: [segment], characters: segment.text.length }))
      : batchSegments(pending);
  let done = 0;
  let cancelled = false;
  try {
    await runPool(
      batches.map((batch) => async (signal: AbortSignal) => {
        await runBatch(batch, options, contexts, keys, tally, signal, true);
        done += 1;
        options.onProgress?.(done, batches.length);
      }),
      {
        concurrency: options.concurrency ?? TONE_MAX_CONCURRENCY,
        ...(options.signal === undefined ? {} : { signal: options.signal }),
      },
    );
  } catch (error) {
    // Cancelling keeps the answered segments; the rest are reported as not run.
    if (options.signal?.aborted !== true) throw error;
    cancelled = true;
  }
  // Every call failing is a provider problem, not an empty result.
  if (!cancelled && pending.length > 0 && tally.failed.size === pending.length) {
    throw tally.firstError;
  }
  const notRun = cancelled
    ? pending.filter(
        (segment) => !tally.answers.has(segment.segmentId) && !tally.failed.has(segment.segmentId),
      )
    : [];
  notRun.forEach((segment) => tally.failed.add(segment.segmentId));

  const sectionFunctions = new Map<string, SectionFunction>();
  const observations = segments.map((segment) => {
    const answer = tally.answers.get(segment.segmentId);
    if (answer?.sectionFunction !== undefined) {
      sectionFunctions.set(segment.segmentId, answer.sectionFunction);
    }
    return observe(
      segment,
      contexts.get(segment.segmentId) as SegmentContext,
      answer,
      options,
      tally.failed.has(segment.segmentId),
    );
  });
  const unparseable = observations.filter((entry) => entry.unparseable === true).length;
  return {
    observations,
    sectionFunctions,
    marks: new Map(
      segments.flatMap(({ segmentId }) => {
        const marks = tally.answers.get(segmentId)?.marks;
        return marks === undefined ? [] : [[segmentId, marks] as const];
      }),
    ),
    unanswered: new Set(
      segments.map(({ segmentId }) => segmentId).filter((id) => !tally.answers.has(id)),
    ),
    coverage: {
      segmentsProfiled: segments.length - unparseable - tally.failed.size,
      segmentsCached: cachedCount,
      segmentsFailed: tally.failed.size - notRun.length,
      segmentsNotRun: notRun.length,
      cancelled,
      segmentsUnparseable: unparseable,
      invalidExcerpts: tally.invalidExcerpts,
      truncatedBatches: tally.truncatedBatches,
      batchMs: tally.batchMs,
    },
  };
}
