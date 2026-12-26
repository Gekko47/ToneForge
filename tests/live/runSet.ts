/** Plan and run a live measurement: the real engines against a chosen model. */
import type { LlmProvider } from "../../src/ai/providers/LlmProvider";
import { CONSISTENCY_EXTRACTION_PROMPT_VERSION } from "../../src/analysis/consistency/constants";
import { CONSISTENCY_DEFAULT_MAX_ADJUDICATIONS } from "../../src/analysis/consistency/contracts";
import { QUESTION_SET_VERSION } from "../../src/analysis/consistency/decision/questionRegistry";
import { QUESTIONS_PER_REQUEST } from "../../src/analysis/consistency/decision/systemOne/planParts";
import { RELATIONS_VERSION } from "../../src/analysis/consistency/argument/relations";
import { buildExtractionBatches } from "../../src/analysis/consistency/extraction/batch";
import { runConsistencyReview } from "../../src/analysis/consistency/indexedEngine";
import { buildStructure } from "../../src/analysis/structure/buildStructure";
import { ADJUDICATION_BATCH_SIZE } from "../../src/analysis/tone/model/adjudicate";
import { TONE_PROMPT_VERSION } from "../../src/analysis/tone/model/prompts";
import { buildTonePreflight } from "../../src/analysis/tone/preflight";
import { segmentStructure } from "../../src/analysis/tone/segment/segmenter";
import { runToneReview } from "../../src/analysis/tone/toneEngine";
import type { PredictedFinding } from "../helpers/annotationSchema";
import type { PreparedDocument } from "./markedDocument";

export type MeasuredEngine = "substance" | "tone";

export interface RunSettings {
  readonly engines: readonly MeasuredEngine[];
  readonly runs: number;
  readonly model: string;
  /** Settles unclear comparisons, so the first model can then confirm them. */
  readonly secondModel?: string | undefined;
}

export interface SetPlan {
  readonly documents: number;
  readonly characters: number;
  /** Requests to expect, from the engines' own planning. */
  readonly calls: number;
}

/** Questions, reasons and assumptions: 49 requests on 50,000 words, where every limit is reached. */
const RELATING = 50;

function callsFor(document: PreparedDocument, engine: MeasuredEngine, second: boolean): number {
  if (engine === "tone") {
    const { full } = buildTonePreflight(segmentStructure(buildStructure(document.tone)));
    return full.batches + Math.ceil(full.adjudicationCap / ADJUDICATION_BATCH_SIZE);
  }
  const deciding = Math.ceil(CONSISTENCY_DEFAULT_MAX_ADJUDICATIONS / QUESTIONS_PER_REQUEST);
  return (
    buildExtractionBatches(document.substance).length + deciding + RELATING + (second ? 10 : 0)
  );
}

export function planSet(documents: readonly PreparedDocument[], settings: RunSettings): SetPlan {
  const { engines, runs, secondModel } = settings;
  const once = documents.flatMap((document) =>
    engines.map((engine) => callsFor(document, engine, secondModel !== undefined)),
  );
  return {
    documents: documents.length,
    characters:
      documents.reduce((sum, { characters }) => sum + characters, 0) * engines.length * runs,
    calls: once.reduce((sum, calls) => sum + calls, 0) * runs,
  };
}

/** The prompt versions a result belongs to: a change to any one makes it out of date. */
export const PROMPT_VERSIONS = Object.freeze({
  substanceReading: CONSISTENCY_EXTRACTION_PROMPT_VERSION,
  substanceQuestions: QUESTION_SET_VERSION,
  substanceRelations: RELATIONS_VERSION,
  tone: String(TONE_PROMPT_VERSION),
});

export interface EngineRun {
  readonly document: PreparedDocument;
  readonly engine: MeasuredEngine;
  readonly run: number;
  /** `failed` has no findings to judge, and `partial` left something unread. */
  readonly state: "complete" | "partial" | "failed";
  readonly findings: readonly PredictedFinding[];
}

const place = (numbers: readonly string[]): string =>
  [...new Set(numbers)].sort((a, b) => Number(a.slice(1)) - Number(b.slice(1))).join("+");

/** Where a marked difference is, in the same form as a finding's location. */
export const expectedPlace = (document: PreparedDocument, passages: readonly string[]): string =>
  place(passages.map(document.locate.words));

/** A model that could not be read at all has failed, whatever the engine returned. */
const stateOf = (complete: boolean, read: number): EngineRun["state"] =>
  read === 0 ? "failed" : complete ? "complete" : "partial";

/** Which of its checks found a conflict is the engine's business, not the reader's. */
export const SUBSTANCE_CATEGORY = "conflict";

const SEVERITY = { info: "low", warning: "medium", error: "high" } as const;

export interface Providers {
  readonly general: LlmProvider;
  readonly second?: LlmProvider | undefined;
}

async function substance(
  document: PreparedDocument,
  settings: RunSettings,
  providers: Providers,
): Promise<Pick<EngineRun, "state" | "findings">> {
  const report = await runConsistencyReview(
    { consistencyConsent: true, allowUnredacted: true, document: document.substance },
    {
      provider: providers.general,
      generalModel: settings.model,
      decisionModel: settings.secondModel ?? settings.model,
      ...(providers.second === undefined
        ? { decisionFallbackPolicy: "general_model" as const }
        : { decisionProvider: providers.second }),
    },
  );
  return {
    state: stateOf(report.coverage.complete, report.coverage.statementsConsidered),
    findings: [
      ...(report.argument?.findings ?? []).map(({ check, priority, places }) => ({
        engine: "substance" as const,
        category: check,
        severity: priority,
        location: place(
          places.flatMap(({ compared, note, start }) =>
            compared === true || note !== undefined ? [] : [document.locate.substance(start)],
          ),
        ),
      })),
      ...report.issues.map((issue) => ({
        engine: "substance" as const,
        category: SUBSTANCE_CATEGORY,
        severity: SEVERITY[issue.severity],
        location: place(
          [issue.ranges?.left, issue.ranges?.right].flatMap((range) =>
            range === undefined ? [] : [document.locate.substance(range.start)],
          ),
        ),
        tier: issue.verification?.tier ?? "possible",
        presentedAsConflict: issue.comparison?.verdictClass === "conflict",
      })),
    ],
  };
}

async function tone(
  document: PreparedDocument,
  settings: RunSettings,
  providers: Providers,
): Promise<Pick<EngineRun, "state" | "findings">> {
  const report = await runToneReview(
    { toneReviewConsent: true, allowUnredacted: true, scope: "full", overlay: { profile: false } },
    {
      document: document.tone,
      revision: document.hash,
      provider: providers.general,
      model: settings.model,
      stageTimeoutMs: 120_000,
    },
  );
  return {
    state: stateOf(report.coverage.complete, report.coverage.segmentsProfiled),
    findings: report.issues.map((issue) => ({
      engine: "tone",
      category: issue.dimension,
      severity: issue.severity,
      location: place(issue.evidence.map((span) => document.locate.tone(span.documentStart))),
      tier: issue.classification,
    })),
  };
}

/** Run every document through every engine, one at a time and without a cache. */
export async function runSet(
  documents: readonly PreparedDocument[],
  settings: RunSettings,
  providers: Providers,
  onDone: (done: number, total: number) => void = () => undefined,
): Promise<EngineRun[]> {
  const jobs = Array.from({ length: settings.runs }, (_unused, run) => run + 1).flatMap((run) =>
    documents.flatMap((document) => settings.engines.map((engine) => ({ run, document, engine }))),
  );
  const results: EngineRun[] = [];
  for (const job of jobs) {
    try {
      const review = job.engine === "tone" ? tone : substance;
      results.push({ ...job, ...(await review(job.document, settings, providers)) });
    } catch {
      // The reason may quote a provider, so only the fact is kept.
      results.push({ ...job, state: "failed", findings: [] });
    }
    onDone(results.length, jobs.length);
  }
  return results;
}
