/** Score a live run against the marked-up set: correct, found and repeatable. */
import type { AnnotatedDocument } from "../helpers/annotationSchema";
import { measure, type Score } from "../helpers/calibrationMetrics";
import {
  expectedPlace,
  PROMPT_VERSIONS,
  SUBSTANCE_CATEGORY,
  type EngineRun,
  type MeasuredEngine,
  type RunSettings,
} from "./runSet";

/** The proposed targets in `docs/completion-outcomes.md`. */
export const TARGETS: Readonly<Record<MeasuredEngine, { correct: number; found: number }>> = {
  substance: { correct: 0.9, found: 0.8 },
  tone: { correct: 0.8, found: 0.7 },
};
export const REPEATABLE_TARGET = 0.9;
export const ENOUGH_FINDINGS = 100;
/** The most findings allowed on a document with nothing to find. */
export const BENIGN_ALLOWED = 1;

export type Verdict = "met" | "not met" | "not enough evidence" | "not finished";

export interface EngineResult {
  readonly engine: MeasuredEngine;
  /** A report type, or `all`. */
  readonly context: string;
  /** Null when nothing was reported, or nothing was marked. */
  readonly correct: number | null;
  readonly found: number | null;
  readonly repeatable: number | null;
  /** Findings judged in one run, on documents that are not invented. */
  readonly judged: number;
  readonly mostOnBenign: number;
  readonly partial: number;
  readonly failed: number;
  readonly verdict: Verdict;
}

function annotated(run: EngineRun, provider: string, model: string): AnnotatedDocument {
  const { document, engine } = run;
  const { marked } = document;
  return {
    textHash: document.hash,
    context: marked.context,
    annotator: `${marked.annotators.length} people`,
    date: marked.date,
    synthetic: marked.synthetic,
    benign: marked.benign,
    sectionFunctions: {},
    intentionalVariation: marked.intentionalVariation.map(({ passage, label }) => ({
      location: document.locate.words(passage),
      label,
    })),
    expected: marked.expected
      .filter((entry) => entry.engine === engine)
      .map(({ category, severity, passages }) => ({
        engine,
        category: category ?? (engine === "substance" ? SUBSTANCE_CATEGORY : ""),
        severity,
        location: expectedPlace(document, passages),
      })),
    run: { provider, model, date: marked.date, findings: [...run.findings] },
  };
}

const share = (part: number, whole: number): number | null => (whole === 0 ? null : part / whole);

/** Of all the findings seen on a document, the share that every run reported. */
function repeatability(runs: readonly EngineRun[]): number | null {
  const byDocument = new Map<string, Set<string>[]>();
  runs.forEach(({ document, findings }) => {
    const keys = new Set(findings.map(({ category, location }) => `${category} ${location}`));
    byDocument.set(document.hash, [...(byDocument.get(document.hash) ?? []), keys]);
  });
  let seen = 0;
  let always = 0;
  byDocument.forEach((sets) => {
    const all = new Set(sets.flatMap((set) => [...set]));
    seen += all.size;
    always += [...all].filter((key) => sets.every((set) => set.has(key))).length;
  });
  return share(always, seen);
}

function result(
  engine: MeasuredEngine,
  context: string,
  runs: readonly EngineRun[],
  settings: RunSettings,
): EngineResult {
  const finished = runs.filter((run) => run.state !== "failed");
  const totals: Score = measure(
    finished.map((run) => annotated(run, "live", settings.model)),
  ).byEngine.get(engine) ?? { tp: 0, fp: 0, fn: 0 };
  const correct = share(totals.tp, totals.tp + totals.fp);
  const found = share(totals.tp, totals.tp + totals.fn);
  const repeatable = settings.runs < 2 ? null : repeatability(finished);
  const judged = finished
    .filter((run) => run.run === 1 && !run.document.marked.synthetic)
    .reduce((sum, run) => sum + run.findings.length, 0);
  const mostOnBenign = Math.max(
    0,
    ...finished.filter((run) => run.document.marked.benign).map((run) => run.findings.length),
  );
  const failed = runs.length - finished.length;
  const partial = finished.filter((run) => run.state === "partial").length;
  const target = TARGETS[engine];
  const meets =
    (correct ?? 0) >= target.correct &&
    (found ?? 0) >= target.found &&
    (repeatable ?? 0) >= REPEATABLE_TARGET &&
    mostOnBenign <= BENIGN_ALLOWED;
  const verdict: Verdict =
    failed > 0
      ? "not finished"
      : judged < ENOUGH_FINDINGS
        ? "not enough evidence"
        : meets
          ? "met"
          : "not met";
  return {
    engine,
    context,
    correct,
    found,
    repeatable,
    judged,
    mostOnBenign,
    partial,
    failed,
    verdict,
  };
}

export function scoreRuns(runs: readonly EngineRun[], settings: RunSettings): EngineResult[] {
  return settings.engines.flatMap((engine) => {
    const mine = runs.filter((run) => run.engine === engine);
    const contexts = [...new Set(mine.map((run) => run.document.marked.context))].sort();
    return [
      result(engine, "all", mine, settings),
      ...contexts.map((context) =>
        result(
          engine,
          context,
          mine.filter((run) => run.document.marked.context === context),
          settings,
        ),
      ),
    ];
  });
}

const percent = (value: number | null): string =>
  value === null ? "n/a" : `${Math.floor(value * 100)}%`;

export interface RunFacts {
  readonly provider: string;
  readonly date: string;
  readonly commit: string;
  readonly requests: number;
  /** True when the run used up its request limit, so the rest was not sent. */
  readonly stoppedAtLimit: boolean;
}

/** The record to keep. It holds no document text, file name or person's name. */
export function renderScores(
  results: readonly EngineResult[],
  runs: readonly EngineRun[],
  settings: RunSettings,
  facts: RunFacts,
): string {
  const documents = new Map(runs.map(({ document }) => [document.hash, document.marked]));
  const synthetic = [...documents.values()].filter((marked) => marked.synthetic).length;
  return [
    "# Live model measurement",
    "",
    ...(synthetic === 0
      ? []
      : [
          `**${synthetic} of ${documents.size} documents are invented.** Findings on them are not counted as evidence.`,
          "",
        ]),
    ...(facts.stoppedAtLimit
      ? ["**The run stopped at its request limit.** The scores below are not complete.", ""]
      : []),
    `- Date: ${facts.date}`,
    `- Commit: ${facts.commit}`,
    `- Provider and model: ${facts.provider}, ${settings.model}`,
    `- Second model: ${settings.secondModel ?? "none"}`,
    `- Prompt versions: Substance ${PROMPT_VERSIONS.substanceReading}, questions ${PROMPT_VERSIONS.substanceQuestions} and ${PROMPT_VERSIONS.substanceRelations}, Tone ${PROMPT_VERSIONS.tone}`,
    `- Runs of each document: ${settings.runs}. Requests sent: ${facts.requests}`,
    `- Documents: ${[...documents.keys()].sort().join(", ")}`,
    "",
    "| Engine | Reports | Correct | Found | Repeatable | Findings judged | Most on a clean document | Partly read | Failed | Target |",
    "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |",
    ...results.map(
      (row) =>
        `| ${row.engine} | ${row.context} | ${percent(row.correct)} | ${percent(row.found)} | ${percent(row.repeatable)} | ${row.judged} | ${row.mostOnBenign} | ${row.partial} | ${row.failed} | ${row.verdict} |`,
    ),
    "",
    `A target is judged only on at least ${ENOUGH_FINDINGS} findings from real documents, and never after a failed run.`,
    "Selection and profile learning are not measured here.",
    "",
  ].join("\n");
}
