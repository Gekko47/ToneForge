/**
 * Compatibility references from tone issues to the `Finding` model (Batch 41).
 *
 * For callers that need a finding (ignore records, linking). The references are
 * advisory: they never enter `unifiedFindings` or the change planner. `message`
 * is template wording, so nothing model-written or quoted is ever persisted.
 */
import { FindingSchema, type Finding, type Severity } from "../../core/domain/Finding";
import type { ToneIssue, ToneSeverity } from "./contracts/issue";
import type { ConfidenceLabel } from "./contracts/observation";
import type { ToneReport } from "./contracts/report";

const SEVERITY: Readonly<Record<ToneSeverity, Severity>> = {
  high: "error",
  medium: "warning",
  low: "info",
  informational: "info",
};
const CONFIDENCE: Readonly<Record<ConfidenceLabel, number>> = {
  high: 0.85,
  moderate: 0.65,
  low: 0.4,
};
const FALLBACK_HEADLINE = "This passage reads differently from the rest of the document.";

export const TONE_ADVISORY_REASON =
  "Tone differences are for the author to judge. ToneForge does not rewrite them.";

export interface ToneBridgeBlock {
  readonly nodeId: string;
  readonly documentStart: number;
  readonly documentEnd: number;
}

export interface ToneBridgeOptions {
  /** The accept-all review text the report was produced from. */
  readonly fullText: string;
  readonly blocks: readonly ToneBridgeBlock[];
  readonly identity: () => string;
}

export interface ToneFindingReferences {
  readonly findings: Finding[];
  readonly findingIdByIssueId: ReadonlyMap<string, string>;
}

function toReference(issue: ToneIssue, options: ToneBridgeOptions): Finding | undefined {
  // Only spans that still read exactly as quoted: a wrong location is worse than none.
  const spans = issue.evidence.filter(
    (span) => options.fullText.slice(span.documentStart, span.documentEnd) === span.excerpt,
  );
  const [first] = spans;
  if (first === undefined) return undefined;
  const nodeIds = spans.flatMap((span) => {
    const block = options.blocks.find(
      (entry) => entry.documentStart <= span.documentStart && span.documentEnd <= entry.documentEnd,
    );
    return block === undefined ? [] : [block.nodeId];
  });
  const view = issue.presentation;
  const headline =
    view.templateHeadline ?? (view.source === "template" ? view.headline : FALLBACK_HEADLINE);
  return FindingSchema.parse({
    id: options.identity(),
    kind: "semantic",
    category: `tone.${issue.dimension}.${issue.subcategory}`,
    range: { start: first.documentStart, end: first.documentEnd, unit: "character" },
    message: headline,
    severity: SEVERITY[issue.severity],
    evidence: spans.map((span) => span.excerpt).join("\n\n—\n\n"),
    ruleId: `tone:${issue.dimension}`,
    confidence: CONFIDENCE[issue.confidence],
    actionable: false,
    advisoryReason: TONE_ADVISORY_REASON,
    explanation: [issue.explanation, ...issue.caveats].join(" "),
    nodeIds: [...new Set(nodeIds)],
    source: "ai",
    reversible: true,
    risk: "low",
    status: "new",
    actual: first.excerpt,
  });
}

export function toToneFindings(
  report: ToneReport,
  options: ToneBridgeOptions,
): ToneFindingReferences {
  const findings: Finding[] = [];
  const findingIdByIssueId = new Map<string, string>();
  report.issues.forEach((issue) => {
    const finding = toReference(issue, options);
    if (finding === undefined) return;
    findings.push(finding);
    findingIdByIssueId.set(issue.id, finding.id);
  });
  return { findings, findingIdByIssueId };
}
