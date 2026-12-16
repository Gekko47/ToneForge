/**
 * Bridge from a consistency report to the unified `Finding` model.
 *
 * This is the only place the consistency engine touches the rest of ToneForge.
 * Everything downstream — the unified findings merge, the planner, the review
 * surface, the protection and conflict gates, the single mutation path — is
 * unchanged. That is the point: a consistency finding is an ordinary finding
 * with an ordinary provenance, so it cannot bypass a gate simply because it came
 * from a different engine.
 *
 * Two properties are deliberately preserved when crossing the boundary:
 *
 * 1. **`kind: "consistency"`.** A user reviewing a plan must be able to tell
 *    that a finding came from a comparison that could be wrong.
 * 2. **Confidence survives.** `Finding.confidence` carries the adjudicator's
 *    confidence. Consistency findings are advisory-only: the engine never names
 *    a faulty side or proposes replacement text, so every bridged finding is
 *    `actionable: false` with an advisory reason and the planner produces
 *    nothing from it. A non-deterministic engine that quietly rewrites prose is
 *    worse than one that asks.
 */

import { FindingSchema, type Finding, type Range } from "../../core/domain/index";
import { consistencyCheck, type ConsistencyIssue, type ConsistencyReport } from "./contracts";

/** Category prefix, so a finding's origin is readable in the UI. */
export function consistencyCategory(issue: ConsistencyIssue): string {
  const descriptor = consistencyCheck(issue.checkId);
  return `consistency.${descriptor.title.replace(/\s+/g, "")}`;
}

/**
 * The statement a finding points at, if the engine named one.
 *
 * `suggestedNodeId` is the only statement-level identification the engine
 * produces, and it is deliberately set only when the adjudicator said which side
 * is wrong. Everything the engine can say about fault comes from that field.
 */
function targetedStatement(issue: ConsistencyIssue): { text: string; range: Range } | null {
  if (issue.suggestedNodeId === undefined || issue.ranges === undefined) return null;
  const index = issue.nodeIds.indexOf(issue.suggestedNodeId);
  if (index !== 0 && index !== 1) return null;
  const range = index === 0 ? issue.ranges.left : issue.ranges.right;
  const text = index === 0 ? issue.evidence.left : issue.evidence.right;
  // A statement the engine never located cannot be pointed at, and a zero-length
  // or reversed range is not a location. A wrong location is worse than none.
  if (range.start < 0 || range.end <= range.start) return null;
  return { text, range: { start: range.start, end: range.end, unit: "character" } };
}

/**
 * Convert one issue into a Finding.
 *
 * `nodeIds` carries both statements so navigation can reach either, and the
 * evidence quotes both because a user cannot judge a contradiction without seeing
 * what it was compared against. Consistency findings are advisory-only: the
 * engine never names a faulty side or proposes replacement text, so the finding
 * is always `actionable: false` with an advisory reason and never becomes a
 * change. A defensive named-side target is validated if a caller supplies one,
 * but the fallback range is a non-locatable placeholder because `Finding` requires
 * a range.
 */
export function toFinding(issue: ConsistencyIssue, identity: () => string): Finding {
  const target = targetedStatement(issue);
  return FindingSchema.parse({
    id: identity(),
    kind: "consistency",
    category: consistencyCategory(issue),
    // `Finding` requires a range; when the engine names no faulty side a
    // zero-length placeholder keeps the finding advisory and unlocatable.
    range: target?.range ?? { start: 0, end: 0, unit: "character" },
    message: issue.detail,
    severity: issue.severity,
    evidence: `${issue.evidence.left}\n\n—\n\n${issue.evidence.right}`,
    ruleId: `consistency:${issue.checkId}`,
    confidence: issue.confidence,
    actionable: false,
    advisoryReason:
      "Consistency findings are advisory: the engine identifies no faulty side and proposes no replacement text, so this cannot be applied.",
    nodeIds: issue.nodeIds,
    source: "ai",
    // Consistency findings are advisory-only; the flag records that they are
    // not a proposed rewrite. The orchestrator still verifies any reviewed plan.
    reversible: true,
    risk: issue.severity === "error" ? "medium" : "low",
    status: "new",
    actual: target?.text ?? issue.evidence.right,
    ...(issue.suggestedText === undefined
      ? {}
      : { expected: issue.suggestedText, explanation: issue.detail }),
  });
}

/**
 * Convert a whole report.
 *
 * The report is tied to the revision it was produced against; `Finding` has no
 * revision provenance field, so callers that need the revision read
 * `report.revision` from the report they passed here. No revision is fabricated
 * into finding evidence.
 */
export function toFindings(report: ConsistencyReport, identity: () => string): Finding[] {
  return report.issues.map((issue) => toFinding(issue, identity));
}

/** A one-line plain-language summary, for the results header. */
export function summarizeReport(report: ConsistencyReport): string {
  const partial = !report.coverage.complete || report.coverage.limitations.length > 0;
  if (report.issues.length === 0) {
    return partial
      ? "No conflicts found, but the review did not cover the whole document."
      : "No cross-section conflicts found.";
  }
  const count = report.issues.length;
  const summary = `${count} possible conflict${count === 1 ? "" : "s"} found across the document.`;
  return partial ? `${summary} The review did not cover the whole document.` : summary;
}
