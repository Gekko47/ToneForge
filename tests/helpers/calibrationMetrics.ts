/** Precision, recall and false-alarm rates over annotated documents (Batch 59). */
import type { AnnotatedDocument, ExpectedFinding, PredictedFinding } from "./annotationSchema";

export interface Score {
  tp: number;
  fp: number;
  fn: number;
}
export interface Share {
  hit: number;
  of: number;
}

export interface CalibrationMetrics {
  /** Of the findings presented as a conflict, those annotators agree are one. */
  conflictPrecision: Share;
  conflictRecall: Share;
  byEngine: Map<string, Score>;
  byCategory: Map<string, Score>;
  bySeverity: Map<string, Score>;
  byContext: Map<string, Score>;
  /** Precision of each tier, keyed `engine tier`. */
  byTier: Map<string, Share>;
  benignWithFindings: Share;
  intentionalVariationFlagged: Share;
  severityAgreement: Share;
}

const keyOf = (finding: ExpectedFinding | PredictedFinding): string =>
  JSON.stringify([finding.engine, finding.category, finding.location]);

function count(scores: Map<string, Score>, key: string, field: keyof Score): void {
  const score = scores.get(key) ?? { tp: 0, fp: 0, fn: 0 };
  score[field] += 1;
  scores.set(key, score);
}

function tally(share: Share, hit: boolean): void {
  share.of += 1;
  if (hit) share.hit += 1;
}

function empty(): CalibrationMetrics {
  const share = (): Share => ({ hit: 0, of: 0 });
  return {
    conflictPrecision: share(),
    conflictRecall: share(),
    byEngine: new Map(),
    byCategory: new Map(),
    bySeverity: new Map(),
    byContext: new Map(),
    byTier: new Map(),
    benignWithFindings: share(),
    intentionalVariationFlagged: share(),
    severityAgreement: share(),
  };
}

function record(
  metrics: CalibrationMetrics,
  context: string,
  finding: ExpectedFinding | PredictedFinding,
  field: keyof Score,
): void {
  count(metrics.byEngine, finding.engine, field);
  count(metrics.byCategory, `${finding.engine} ${finding.category}`, field);
  count(metrics.bySeverity, `${finding.engine} ${finding.severity}`, field);
  count(metrics.byContext, context, field);
}

function measureDocument(metrics: CalibrationMetrics, document: AnnotatedDocument): void {
  /* Each expected finding can be claimed once, so a duplicate is a false alarm. */
  const unclaimed = new Map(document.expected.map((entry) => [keyOf(entry), entry]));
  const conflicts = new Set<string>();

  document.run.findings.forEach((found) => {
    const key = keyOf(found);
    const match = unclaimed.get(key);
    unclaimed.delete(key);
    record(metrics, document.context, found, match === undefined ? "fp" : "tp");
    if (match !== undefined) tally(metrics.severityAgreement, match.severity === found.severity);
    if (found.tier !== undefined) {
      const name = `${found.engine} ${found.tier}`;
      const tier = metrics.byTier.get(name) ?? { hit: 0, of: 0 };
      tally(tier, match !== undefined);
      metrics.byTier.set(name, tier);
    }
    if (found.presentedAsConflict === true) {
      tally(metrics.conflictPrecision, match !== undefined);
      if (match !== undefined) conflicts.add(key);
    }
  });

  unclaimed.forEach((missed) => record(metrics, document.context, missed, "fn"));
  document.expected
    .filter((entry) => entry.engine === "substance")
    .forEach((entry) => tally(metrics.conflictRecall, conflicts.has(keyOf(entry))));
  if (document.benign) tally(metrics.benignWithFindings, document.run.findings.length > 0);
  const flagged = new Set(document.run.findings.map((found) => found.location));
  document.intentionalVariation.forEach((entry) =>
    tally(metrics.intentionalVariationFlagged, flagged.has(entry.location)),
  );
}

export function measure(documents: readonly AnnotatedDocument[]): CalibrationMetrics {
  const metrics = empty();
  documents.forEach((document) => measureDocument(metrics, document));
  return metrics;
}

const percent = ({ hit, of }: Share): string =>
  of === 0 ? "n/a (0)" : `${Math.round((hit / of) * 100)}% (${hit}/${of})`;

function table(title: string, scores: Map<string, Score>): string[] {
  const rows = [...scores.entries()]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([name, { tp, fp, fn }]) => {
      const precision = percent({ hit: tp, of: tp + fp });
      const recall = percent({ hit: tp, of: tp + fn });
      return `| ${name} | ${tp} | ${fp} | ${fn} | ${precision} | ${recall} |`;
    });
  return [
    `## By ${title}`,
    "",
    `| ${title} | TP | FP | FN | Precision | Recall |`,
    "| --- | --- | --- | --- | --- | --- |",
    ...rows,
    "",
  ];
}

export function renderResults(documents: readonly AnnotatedDocument[]): string {
  const metrics = measure(documents);
  const runs = new Set(documents.map(({ run }) => `${run.provider} · ${run.model} · ${run.date}`));
  const synthetic = documents.filter((document) => document.synthetic).length;
  const warning =
    synthetic === 0
      ? []
      : [
          `**${synthetic} of ${documents.length} documents are synthetic.** Their figures test the harness and are not accuracy evidence.`,
          "",
        ];
  const tiers = [...metrics.byTier.entries()]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([name, share]) => `| ${name} | ${percent(share)} |`);

  return [
    "# Calibration results",
    "",
    ...warning,
    `Documents: ${documents.length}. Runs: ${[...runs].sort().join("; ")}.`,
    "",
    `- **Conflict precision: ${percent(metrics.conflictPrecision)}**, recall ${percent(metrics.conflictRecall)}`,
    `- Benign documents with any finding: ${percent(metrics.benignWithFindings)}`,
    `- Intentionally varied passages flagged: ${percent(metrics.intentionalVariationFlagged)}`,
    `- Severity agreement on true positives: ${percent(metrics.severityAgreement)}`,
    "",
    "## Precision by tier",
    "",
    "| Tier | Precision |",
    "| --- | --- |",
    ...tiers,
    "",
    ...table("engine", metrics.byEngine),
    ...table("category", metrics.byCategory),
    ...table("severity", metrics.bySeverity),
    ...table("context", metrics.byContext),
  ].join("\n");
}
