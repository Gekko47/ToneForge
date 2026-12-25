/**
 * Re-check a tone report after edits (Batch 43).
 *
 * The answer cache means only changed passages are sent. An issue keeps its id,
 * and so its status, while the same difference still shows in the same section;
 * it counts as fixed only when it no longer reproduces.
 */
import { buildStructure } from "../structure/buildStructure";
import type { ToneIssue } from "./contracts/issue";
import type { ToneReport } from "./contracts/report";
import { segmentStructure } from "./segment/segmenter";
import { runToneReview, type ToneReviewOptions } from "./toneEngine";

export const TONE_RECHECK_MAX_ADJUDICATIONS = 6;

export interface ToneRecheckOptions extends Omit<ToneReviewOptions, "reuse"> {
  readonly previous: ToneReport;
  readonly changedNodeIds: ReadonlySet<string>;
}

export interface ToneRecheckResult {
  readonly report: ToneReport;
  readonly fixedIssueIds: readonly string[];
}

function sameDifference(left: ToneIssue, right: ToneIssue): boolean {
  return (
    left.dimension === right.dimension &&
    left.subcategory === right.subcategory &&
    left.comparedWith === right.comparedWith &&
    left.observed.sectionId === right.observed.sectionId
  );
}

export async function recheckTone(
  request: unknown,
  options: ToneRecheckOptions,
): Promise<ToneRecheckResult> {
  const { previous, changedNodeIds, ...engine } = options;
  const { segments } = segmentStructure(buildStructure(engine.document));
  const changedSegmentIds = new Set(
    segments
      .filter((segment) => segment.parts.some((part) => changedNodeIds.has(part.nodeId)))
      .map((segment) => segment.segmentId),
  );
  const next = await runToneReview(request, {
    ...engine,
    maxAdjudications: TONE_RECHECK_MAX_ADJUDICATIONS,
    reuse: { previousReport: previous, changedSegmentIds },
  });
  const unmatched = [...previous.issues];
  const take = (matches: (entry: ToneIssue) => boolean): ToneIssue | undefined => {
    const index = unmatched.findIndex(matches);
    return index < 0 ? undefined : unmatched.splice(index, 1)[0];
  };
  // Exact ids first, so a new issue cannot take the id of one still showing.
  const exact = next.issues.map((issue) => take((entry) => entry.id === issue.id));
  const issues = next.issues.map((issue, position) => {
    if (exact[position] !== undefined) return issue;
    const old = take((entry) => sameDifference(entry, issue));
    return old === undefined ? issue : { ...issue, id: old.id };
  });
  // A run that did not finish cannot prove that anything is gone.
  const fixedIssueIds = next.coverage.complete ? unmatched.map((issue) => issue.id) : [];
  return { report: { ...next, issues }, fixedIssueIds };
}
