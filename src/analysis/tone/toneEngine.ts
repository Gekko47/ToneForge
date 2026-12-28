/**
 * The tone review engine (Batch 40 / W4.8).
 *
 * Structure, section purpose, segments, profiling, baseline, comparison,
 * adjudication, report. Both consent gates are checked before any prompt is
 * built; the only I/O is the injected, already scheduled provider.
 */
import type { LlmProvider } from "../../ai/providers/LlmProvider";
import { buildStructure, type BuildStructureInput } from "../structure/buildStructure";
import type { SectionFunction } from "../structure/types";
import { resolveBaseline, type BaselinePolicy } from "./baseline/resolveBaseline";
import { aggregateObservations, type DocumentAggregate } from "./compare/aggregate";
import { detectDepartures } from "./compare/departures";
import { ToneReviewRequestSchema } from "./contracts/request";
import { ToneReportSchema, type ToneReport } from "./contracts/report";
import type { ToneIssue } from "./contracts/issue";
import type { SegmentObservation } from "./contracts/observation";
import { buildCoverage, summarise, TONE_LIMITS } from "./engine/coverage";
import { buildIssue, type IssueContext } from "./engine/issues";
import { markedIssues } from "./engine/markedParagraphs";
import { NO_STATEMENTS, readStatements } from "./engine/statementChecks";
import { NOT_READ_AGAIN, readAgain } from "./engine/secondReading";
import { classifyStructure, describeTone, type SectionPurposes } from "./engine/sections";
import { adjudicateCandidates, type Adjudication } from "./model/adjudicate";
import type { ToneModelCache } from "./model/cache";
import { toneAbortError } from "./model/callModel";
import { profileSegments } from "./model/profileSegments";
import { planToneRun } from "./preflight";
import { segmentStructure, type ToneSegment } from "./segment/segmenter";

export type ToneConsentGate = "toneReviewConsent" | "allowUnredacted";

export class ToneConsentError extends Error {
  constructor(readonly gate: ToneConsentGate) {
    super(`Tone review was not run: ${gate} has not been granted`);
    this.name = "ToneConsentError";
  }
}

export class ToneStaleError extends Error {
  constructor() {
    super("The document changed during the tone review");
    this.name = "ToneStaleError";
  }
}

export type ToneStage = "structure" | "profile" | "compare" | "adjudicate";

export interface ToneProgress {
  readonly stage: ToneStage;
  readonly done: number;
  readonly total: number;
}

export interface ToneReuse {
  readonly previousReport: ToneReport;
  readonly changedSegmentIds: ReadonlySet<string>;
}

export interface ToneReviewOptions {
  readonly document: BuildStructureInput;
  readonly revision: string;
  readonly provider: LlmProvider;
  readonly model: string;
  readonly stageTimeoutMs: number;
  readonly maxTokensCeiling?: number | undefined;
  readonly concurrency?: number | undefined;
  readonly signal?: AbortSignal | undefined;
  readonly currentRevision?: (() => string | Promise<string>) | undefined;
  readonly onProgress?: ((progress: ToneProgress) => void) | undefined;
  readonly now?: (() => number) | undefined;
  readonly cache?: ToneModelCache | undefined;
  readonly resolvedPolicy?: BaselinePolicy | undefined;
  readonly toneAvoid?: readonly string[] | undefined;
  readonly reuse?: ToneReuse | undefined;
  readonly maxAdjudications?: number | undefined;
  /** What the author says a section is for, where its heading was read wrongly. */
  readonly purposes?: SectionPurposes | undefined;
}

function assertConsent(request: unknown): void {
  const record = (request ?? {}) as Record<string, unknown>;
  if (record["toneReviewConsent"] !== true) throw new ToneConsentError("toneReviewConsent");
  if (record["allowUnredacted"] !== true) throw new ToneConsentError("allowUnredacted");
}

/** An earlier verdict stands when none of the candidate's passages changed. */
function reusedVerdicts(
  ids: readonly { id: string; segmentIds: readonly string[] }[],
  reuse: ToneReuse | undefined,
): Map<string, Adjudication> {
  const verdicts = new Map<string, Adjudication>();
  if (reuse === undefined) return verdicts;
  const previous = new Map(reuse.previousReport.issues.map((issue) => [issue.id, issue]));
  ids.forEach((candidate) => {
    const issue: ToneIssue | undefined = previous.get(candidate.id);
    const status = issue?.adjudication.status;
    if (issue === undefined || (status !== "confirmed" && status !== "downgraded")) return;
    if (candidate.segmentIds.some((id) => reuse.changedSegmentIds.has(id))) return;
    const model = issue.presentation.source === "model" ? issue.presentation : undefined;
    verdicts.set(candidate.id, {
      verdict: status === "confirmed" ? "confirmed" : "downgrade",
      reason: issue.adjudication.reason,
      headline: model?.headline,
      reviewPrompts: model?.reviewPrompts,
    });
  });
  return verdicts;
}

function sectionTone(
  aggregate: DocumentAggregate,
  sectionId: string,
): { assessed: boolean; observedTone: string[] } {
  const section = aggregate.sections.find((entry) => entry.sectionId === sectionId);
  return {
    assessed: section !== undefined && section.fields.size > 0,
    observedTone: describeTone(section?.fields.values() ?? []),
  };
}

export async function runToneReview(
  request: unknown,
  options: ToneReviewOptions,
): Promise<ToneReport> {
  assertConsent(request);
  const parsed = ToneReviewRequestSchema.parse(request);
  const now = options.now ?? (() => Date.now());
  const timingsMs: Record<string, number> = {};
  let mark = now();
  const finish = (stage: ToneStage): void => {
    timingsMs[stage] = Math.max(0, now() - mark);
    mark = now();
  };
  const assertFresh = async (): Promise<void> => {
    const current = await options.currentRevision?.();
    if (current !== undefined && current !== options.revision) {
      throw new ToneStaleError();
    }
  };
  const progress = (stage: ToneStage, done: number, total: number): void => {
    options.onProgress?.({ stage, done, total });
  };
  if (options.signal?.aborted === true) throw toneAbortError();
  await assertFresh();

  progress("structure", 0, 1);
  const structure = buildStructure(options.document);
  const classified = classifyStructure(structure, options.purposes);
  const segmentation = segmentStructure(structure);
  const { sampling } = planToneRun(segmentation, parsed.scope);
  const sectionById = new Map(classified.sections.map((section) => [section.id, section]));
  const classifying = new Set<string>();
  const needsAsk = new Set(
    sampling.segments.flatMap((segment) => {
      // The first segment of an unnamed section carries the question.
      if (!classified.needsModel.has(segment.sectionId) || classifying.has(segment.sectionId)) {
        return [];
      }
      classifying.add(segment.sectionId);
      return [segment.segmentId];
    }),
  );
  finish("structure");
  progress("structure", 1, 1);

  const provider = {
    provider: options.provider,
    stageTimeoutMs: options.stageTimeoutMs,
    signal: options.signal,
  };
  const reading = {
    ...provider,
    model: options.model,
    includeRawText: parsed.allowUnredacted,
    context: (segment: ToneSegment) => ({
      sectionFunction: sectionById.get(segment.sectionId)?.function ?? "unknown",
      classifySection: needsAsk.has(segment.segmentId),
    }),
    cache: options.cache,
    concurrency: options.concurrency,
    maxTokensCeiling: options.maxTokensCeiling,
    toneAvoid: options.toneAvoid,
    now: options.now,
  };
  const profile = await profileSegments(sampling.segments, {
    ...reading,
    onProgress: (done, total) => progress("profile", done, total),
  });
  finish("profile");
  await assertFresh();

  // A purpose the model named applies to every segment of that section.
  const named = new Map<string, SectionFunction>();
  sampling.segments.forEach((segment) => {
    const fn = profile.sectionFunctions.get(segment.segmentId);
    if (fn !== undefined && classified.needsModel.has(segment.sectionId)) {
      named.set(segment.sectionId, fn);
    }
  });
  const purposes = classified.sections.map((section) => ({
    ...section,
    function: named.get(section.id) ?? section.function,
  }));
  const observations: SegmentObservation[] = profile.observations.map((observation) => ({
    ...observation,
    sectionFunction: named.get(observation.sectionId) ?? observation.sectionFunction,
  }));
  const segments = new Map(sampling.segments.map((segment) => [segment.segmentId, segment]));
  const entries = observations.map((observation) => ({
    observation,
    words: segments.get(observation.segmentId)?.wordCount ?? 0,
  }));
  const aggregate = aggregateObservations(entries);
  const baselines = resolveBaseline({
    aggregate,
    resolvedPolicy: options.resolvedPolicy,
    presetId: parsed.presetId,
  });
  const departures = detectDepartures({
    entries,
    baselines: parsed.overlay.profile
      ? baselines
      : { document: baselines.document, noDominantBaseline: baselines.noDominantBaseline },
  });
  finish("compare");

  const cancelled = profile.coverage.cancelled || Boolean(options.signal?.aborted);
  const verdicts = reusedVerdicts(departures.candidates, options.reuse);
  const pending = departures.candidates.filter((candidate) => !verdicts.has(candidate.id));
  const again = cancelled ? NOT_READ_AGAIN : await readAgain(pending, segments, reading);
  const standing = pending.filter(({ id }) => !again.dropped.has(id) && !again.unread.has(id));
  const adjudicated = cancelled
    ? { verdicts: new Map<string, Adjudication>(), run: 0, skipped: 0, capped: 0 }
    : await adjudicateCandidates(standing, {
        ...provider,
        includeRawText: parsed.allowUnredacted,
        segments: sampling.segments,
        concurrency: options.concurrency,
        maxTokensCeiling: options.maxTokensCeiling,
        limit: options.maxAdjudications,
      });
  const statements = cancelled
    ? NO_STATEMENTS
    : await readStatements(structure, purposes, sampling.segments, reading);
  adjudicated.verdicts.forEach((verdict, id) => verdicts.set(id, verdict));
  finish("adjudicate");
  await assertFresh();

  const context: IssueContext = {
    segments,
    observations,
    headings: new Map(classified.sections.map((section) => [section.id, section.heading])),
    analysisStart: options.document.analysisStart,
  };
  let dismissed = again.dropped.size;
  const marked = markedIssues(profile.marks, context);
  const alreadyMarked = new Set(
    marked.map((issue) => `${issue.dimension}|${issue.evidence[0]?.segmentId ?? ""}`),
  );
  const compared = departures.candidates.flatMap((candidate) => {
    if (again.dropped.has(candidate.id)) return [];
    // The paragraph itself is already shown for this, with a plainer reason.
    if (candidate.segmentIds.some((id) => alreadyMarked.has(`${candidate.dimension}|${id}`)))
      return [];
    const verdict = verdicts.get(candidate.id);
    if (verdict?.verdict === "dismiss") {
      dismissed += 1;
      return [];
    }
    return buildIssue(candidate, verdict, context) ?? [];
  });
  const issues = [...marked, ...statements.issues(context, marked), ...compared];
  const sections = classified.sections.map((section) => {
    const fn = named.get(section.id);
    return {
      ...section,
      ...(fn === undefined ? {} : { function: fn }),
      ...sectionTone(aggregate, section.id),
      differsIn: departures.descriptive
        .filter((entry) => entry.sectionId === section.id)
        .map((entry) => entry.dimension),
    };
  });
  const pinned = (baselines.overlay?.entries ?? []).map(
    (entry) => [entry.dimension, entry.origin] as const,
  );
  const expected = new Map(
    [...baselines.document.entries, ...(baselines.overlay?.entries ?? [])].map((entry) => [
      entry.field,
      entry,
    ]),
  );
  return ToneReportSchema.parse({
    revision: options.revision,
    baseline: {
      mode: baselines.document.mode,
      origin: baselines.document.mode === "preset" ? "preset" : "inferred",
      perDimension: parsed.overlay.profile ? Object.fromEntries(pinned) : {},
    },
    sections,
    expectedTone: describeTone(
      parsed.overlay.profile ? expected.values() : baselines.document.entries,
    ),
    observedTone: describeTone(aggregate.fields.values()),
    coverage: buildCoverage({
      segmentation,
      sampling,
      profile: profile.coverage,
      adjudication: {
        run: adjudicated.run,
        skipped: adjudicated.skipped + again.unread.size - again.capped,
        capped: adjudicated.capped + again.capped,
        dismissed,
      },
      candidatesCapped: departures.capped,
      sectionsWithUnknownFunction: sections.filter((section) => section.function === "unknown")
        .length,
      noDominantBaseline: baselines.noDominantBaseline,
      statementsNotRead: statements.notRead,
      cancelled,
      disputedPassages: observations.filter(({ dimensions }) =>
        dimensions.some(({ disputed }) => (disputed?.length ?? 0) > 0),
      ).length,
    }),
    issues,
    summary: summarise(issues),
    limits: TONE_LIMITS,
    timingsMs,
  });
}
