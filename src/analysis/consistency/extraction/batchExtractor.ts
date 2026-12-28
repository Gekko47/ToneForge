/**
 * Pass A: local extraction (original §7).
 *
 * One provider call per batch, so the model sees one section at a time.
 * Batches run through the bounded pool with `CONSISTENCY_EXTRACTION_CONCURRENCY`
 * (initial 2) and the scheduled provider; every call goes through `withRetry`
 * for transient failures, carries the run's AbortSignal, and its output is
 * parsed against the strict extraction schema: malformed output is rejected
 * and counted, never trusted. Results merge in batch order, so concurrency
 * never changes provisional ids or quarantine order.
 *
 * The model quotes evidence; ToneForge proves it. Each quoted span is located
 * in the paragraph the model named, and the anchor carries the
 * document-absolute offsets and the content hash. A quote that cannot be
 * located is an unsupported fact: the claim is quarantined with the reason,
 * and the quarantine is counted so a refused claim is never silent.
 */

import { runPool } from "../../../shared/utils/boundedPool";
import {
  createProviderCallScheduler,
  isScheduledProvider,
  withScheduledProvider,
} from "../../../shared/utils/providerCallScheduler";
import { hashText } from "../../../shared/utils/text";
import { attachBatchLinks, type LabelledClaim } from "./batchLinks";
import type { LlmProvider } from "../../../ai/providers/LlmProvider";
import { CONSISTENCY_EXTRACTION_CONCURRENCY, type ExtractionCache } from "../constants";
import {
  ExpertReportClaimSchema,
  type EvidenceAnchor,
  type ExpertReportClaim,
  type QuarantinedClaim,
} from "../contracts";
import { batchHalves, type ExtractionBatch } from "./batch";
import {
  extractOneBatch,
  extractionCancellationError,
  type BatchExtractionSettings,
  type BatchOutcome,
} from "./batchRunner";
import { isTransient } from "../callProvider";
import type { RawEvidence } from "./prompt";

/** What the extractor needs beyond the batches. */
export interface ExtractionDocument {
  documentId: string;
  text: string;
  reviewSessionId: string;
}

/** Caller-supplied controls for the extraction calls. */
export interface ExtractionCallOptions {
  signal?: AbortSignal;
  now?: () => string;
  maxRetries?: number;
  baseDelayMs?: number;
  maxDelayMs?: number;
  /** Maximum wait per provider call before it is abandoned. Grows with the prompt by default. */
  timeoutMs?: number;
  /** In-memory session cache for validated batch responses; never persisted. */
  cache?: ExtractionCache;
  /** General role model id, part of the batch cache key. */
  model?: string;
  /** Maximum concurrent batch calls. Defaults to CONSISTENCY_EXTRACTION_CONCURRENCY. */
  concurrency?: number;
}

/** What Pass A produces: resolved claims and the refusals. */
export interface ExtractionResult {
  claims: ExpertReportClaim[];
  quarantined: QuarantinedClaim[];
  /** Links dropped for an unknown type or a target that does not exist. */
  droppedLinks?: number;
  /** What each section said it would do, by section title. */
  sectionPromises?: Readonly<Record<string, string>>;
  /** Where the report says what the expert was asked. */
  questions?: readonly { readonly start: number; readonly end: number }[];
  /** Text the model never usably answered for; nothing in it was checked. */
  unread: UnreadBatch[];
}

export interface UnreadBatch {
  readonly batch: ExtractionBatch;
  readonly reason: string;
}

interface ReadBatch {
  readonly batch: ExtractionBatch;
  readonly outcome: BatchOutcome;
}

/** After this many failed calls in a row the provider is taken to be down. */
const MAX_CONSECUTIVE_FAILURES = 3;
/** With fewer than this, one bad claim would be most of the reply. */
const FEW_CLAIMS = 6;

/** "4.12 The slab …", "[C4] The slab …": a model may put one paragraph's number on another's words. */
const PARAGRAPH_LABEL = /^(?:\[[^\]]{1,12}\]|\(?\d{1,3}(?:\.\d{1,3})*[.)]?)\s+(?=\p{Lu})/u;

type EvidenceLocation = { anchor: EvidenceAnchor } | { failure: string };

/** One character for one, so a place in the result is the same place in the text. */
const plainMarks = (text: string): string =>
  text
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/[\u2010-\u2015\u2212]/g, "-")
    .replace(/[\u00a0\u2007\u2009\u202f\n\t\v]/g, " ");

/**
 * Locate a quoted span in the paragraph the model named, or in the only one that holds it.
 *
 * A model copies words well and counts paragraphs badly, so in a long section it may name
 * the one next door. Words that one paragraph alone holds are proven all the same.
 *
 * The words must be there. A model often types plain quotation marks, hyphens and spaces
 * for the document's own, so those are read as the same. What is kept is always the
 * document's text. The first occurrence wins, so resolution is deterministic. The anchor
 * carries the document-absolute offsets and the content hash of the quoted text, which is
 * what the evidence validator proves afterwards.
 */
function locateEvidence(
  documentId: string,
  batch: ExtractionBatch,
  evidence: RawEvidence,
): EvidenceLocation {
  if (!batch.paragraphs.some(({ paragraphId }) => paragraphId === evidence.paragraphId)) {
    return {
      failure: `paragraph ${evidence.paragraphId} is not in batch ${batch.batchId}`,
    };
  }
  const { exactText: given } = evidence;
  const holding = (words: string) =>
    batch.paragraphs.filter(({ text }) => plainMarks(text).includes(plainMarks(words)));
  const quoted = holding(given).length > 0 ? given : given.replace(PARAGRAPH_LABEL, "");
  const places = holding(quoted);
  const named = places.find(({ paragraphId }) => paragraphId === evidence.paragraphId);
  const paragraph = named ?? (places.length === 1 ? places[0] : undefined);
  if (paragraph === undefined) {
    return {
      failure: `the quoted evidence was not found in paragraph ${evidence.paragraphId}, or in any one other`,
    };
  }
  const relative = plainMarks(paragraph.text).indexOf(plainMarks(quoted));
  const startOffset = paragraph.startOffset + relative;
  const exactText = paragraph.text.slice(relative, relative + quoted.length);
  return {
    anchor: {
      documentId,
      sectionId: batch.sectionId,
      sectionPath: [...batch.sectionPath],
      paragraphId: paragraph.paragraphId,
      startOffset,
      endOffset: startOffset + exactText.length,
      exactText,
      evidenceHash: hashText(exactText),
    },
  };
}

/**
 * Extract claims from every batch, in document order.
 *
 * Each batch is one provider call with a zero temperature, retried on
 * transient failures only, run concurrently under the bounded pool and the
 * scheduled provider. Claims receive provisional ids in extraction order —
 * which is document order, because outcomes merge in batch order — and their
 * evidence is resolved to proven anchors. A batch whose output is rejected, or
 * one whose calls keep failing, is
 * named as unread; a claim whose evidence cannot be located is quarantined with
 * the reason. The run continues either way, because one bad section must not
 * hide the rest of the document. It fails only when no batch was answered. A validated batch response may be served from the in-memory
 * session cache without a provider call.
 */
export async function extractClaims(
  provider: LlmProvider,
  batches: readonly ExtractionBatch[],
  document: ExtractionDocument,
  opts: ExtractionCallOptions = {},
): Promise<ExtractionResult> {
  const now = opts.now ?? (() => new Date().toISOString());
  const claims: ExpertReportClaim[] = [];
  const quarantined: QuarantinedClaim[] = [];
  const unread: UnreadBatch[] = [];
  let provisional = 0;

  const concurrency = opts.concurrency ?? CONSISTENCY_EXTRACTION_CONCURRENCY;
  const model = opts.model ?? "";
  const signalAborted = (): boolean => opts.signal?.aborted === true;
  if (signalAborted()) throw extractionCancellationError(provider);

  // A caller that shares a scheduler across engines has already wrapped it.
  const scheduledProvider = isScheduledProvider(provider)
    ? provider
    : withScheduledProvider(provider, createProviderCallScheduler(concurrency));
  const settings: BatchExtractionSettings = {
    cache: opts.cache,
    model,
    timeoutMs: opts.timeoutMs,
    maxRetries: opts.maxRetries,
    baseDelayMs: opts.baseDelayMs,
    maxDelayMs: opts.maxDelayMs,
  };

  let firstFailure: unknown;
  let failuresInARow = 0;
  const readBatch = async (
    batch: ExtractionBatch,
    signal: AbortSignal,
    how = settings,
  ): Promise<BatchOutcome> => {
    if (failuresInARow >= MAX_CONSECUTIVE_FAILURES) {
      return { kind: "unanswered", reason: "the provider had stopped answering" };
    }
    try {
      const outcome = await extractOneBatch(scheduledProvider, batch, how, signal);
      failuresInARow = 0;
      return outcome;
    } catch (error: unknown) {
      if (signal.aborted || !isTransient(error)) throw error;
      firstFailure ??= error;
      failuresInARow += 1;
      return { kind: "unanswered", reason: "the provider did not answer" };
    }
  };

  const usableIn = (batch: ExtractionBatch, outcome: BatchOutcome): number =>
    outcome.kind === "parsed"
      ? outcome.response.claims.filter(
          ({ evidence }) => "anchor" in locateEvidence(document.documentId, batch, evidence),
        ).length
      : 0;

  /** Now and then most of a reply is unusable, and the next one is good. Ask once more. */
  const readUsably = async (batch: ExtractionBatch, signal: AbortSignal): Promise<BatchOutcome> => {
    const outcome = await readBatch(batch, signal);
    if (outcome.kind !== "parsed") return outcome;
    const usable = usableIn(batch, outcome);
    const given = outcome.response.claims.length + outcome.refusedClaims.length;
    if (given < FEW_CLAIMS || usable * 2 >= given) return outcome;
    const again = await readBatch(batch, signal, { ...settings, cache: undefined });
    return usableIn(batch, again) > usable ? again : outcome;
  };

  /** Read a batch; when its reply was cut off, read each half once instead. */
  const readInHalvesIfCut = async (
    batch: ExtractionBatch,
    signal: AbortSignal,
  ): Promise<ReadBatch[]> => {
    const outcome = await readUsably(batch, signal);
    const halves = outcome.kind === "cut-off" ? batchHalves(batch) : [];
    if (halves.length === 0) return [{ batch, outcome }];
    const read: ReadBatch[] = [];
    await halves.reduce(async (previous, half) => {
      await previous;
      read.push({ batch: half, outcome: await readUsably(half, signal) });
    }, Promise.resolve());
    return read;
  };

  let outcomes: ReadBatch[][];
  try {
    outcomes = await runPool(
      batches.map((batch) => (signal: AbortSignal) => readInHalvesIfCut(batch, signal)),
      { concurrency, ...(opts.signal === undefined ? {} : { signal: opts.signal }) },
    );
  } catch (error: unknown) {
    if (signalAborted()) throw extractionCancellationError(provider);
    if (error instanceof DOMException && error.name === "AbortError") {
      throw extractionCancellationError(provider);
    }
    throw error;
  }

  // No answer at all is a provider problem, not an empty result.
  const read = outcomes.flat();
  if (firstFailure !== undefined && read.every(({ outcome }) => outcome.kind === "unanswered")) {
    throw firstFailure;
  }

  let droppedLinks = 0;
  const sectionPromises: Record<string, string> = {};
  const questions: { start: number; end: number }[] = [];
  read.forEach(({ batch, outcome }) => {
    if (outcome.kind !== "parsed") {
      unread.push({ batch, reason: outcome.reason });
      return;
    }
    // A section states its aims where it opens, so a later part is not asked.
    const promise = batch.continued === true ? undefined : outcome.response.sectionPromise;
    if (promise !== undefined) sectionPromises[batch.sectionPath.join(" > ")] = promise;
    (outcome.response.questions ?? []).forEach((quote) => {
      const located = locateEvidence(document.documentId, batch, quote);
      if ("failure" in located) return;
      const { startOffset: start, endOffset: end } = located.anchor;
      questions.push({ start, end });
    });
    outcome.refusedClaims.forEach((reason, refused) => {
      quarantined.push({
        claimId: `${batch.batchId}-refused-${refused + 1}`,
        reason: `a claim in batch ${batch.batchId} did not match the extraction schema: ${reason}`,
      });
    });
    const batchClaims: LabelledClaim[] = [];
    outcome.response.claims.forEach((raw) => {
      provisional += 1;
      const provisionalId = `provisional-${provisional}`;
      const located = locateEvidence(document.documentId, batch, raw.evidence);
      if ("failure" in located) {
        quarantined.push({
          claimId: provisionalId,
          reason: `${located.failure}, so the claim was refused: no unsupported facts`,
        });
        return;
      }
      const parsedClaim = ExpertReportClaimSchema.safeParse({
        id: provisionalId,
        reviewSessionId: document.reviewSessionId,
        claimClass: raw.claimClass,
        predicate: { text: raw.predicate },
        speaker: raw.speaker,
        attributedTo: raw.attributedTo,
        adoptionStatus: raw.adoptionStatus,
        polarity: raw.polarity,
        subjectIds: raw.subjectIds,
        objectIds: raw.objectIds,
        workItemIds: raw.workItemIds,
        eventIds: raw.eventIds,
        programmeIds: raw.programmeIds,
        programme: raw.programme,
        documentRefIds: raw.documentRefIds,
        temporal: raw.temporal,
        values: raw.values,
        scope: raw.scope,
        delay: raw.delay,
        quantum: raw.quantum,
        causation: raw.causation,
        responsibility: raw.responsibility,
        contractualBasis: raw.contractualBasis,
        modality: raw.modality,
        qualifiers: raw.qualifiers,
        assertionStrength: raw.assertionStrength,
        scenario: raw.scenario,
        evidence: located.anchor,
        extraction: {
          modelId: outcome.modelId,
          pass: "local",
          batchId: batch.batchId,
          extractedAt: now(),
        },
      });
      if (!parsedClaim.success) {
        quarantined.push({
          claimId: provisionalId,
          reason: `a claim in batch ${batch.batchId} did not match the claim schema: ${parsedClaim.error.message}`,
        });
        return;
      }
      batchClaims.push({ claim: parsedClaim.data, ref: raw.ref, links: raw.links });
    });
    const linked = attachBatchLinks(batchClaims);
    claims.push(...linked.claims);
    droppedLinks += linked.droppedLinks;
  });

  return {
    claims,
    quarantined,
    unread,
    sectionPromises,
    questions,
    ...(droppedLinks > 0 ? { droppedLinks } : {}),
  };
}
