/**
 * Which findings survive the governance policy's protected paragraphs.
 *
 * Rules scan the document text and formatting snapshot without knowing which
 * paragraphs the policy protected, so this is the one place findings in a
 * protected paragraph are suppressed.
 */
import type { DocumentNode } from "../../core/domain/DocumentSnapshot";
import { excludedFromConsistency } from "../../rules/protection";
import type { DeterministicFinding } from "./contracts";

/**
 * The variant families mask quoted spans and mark protected paragraphs
 * read-only, so their differences may be reported there. Usage conventions do
 * neither.
 */
function readsProtectedText(finding: DeterministicFinding): boolean {
  return (
    finding.category.startsWith("language.variant.") &&
    finding.category !== "language.variant.usage"
  );
}

/** Matched by node id for structural findings and by source range for text findings. */
function findingTouchesProtectedSpan(
  finding: DeterministicFinding,
  protectedNodes: readonly DocumentNode[],
): boolean {
  if (protectedNodes.length === 0) return false;
  const protectedIds = new Set(protectedNodes.map((node) => node.nodeId));
  if (finding.nodeIds.some((nodeId) => protectedIds.has(nodeId))) return true;

  const target = finding.target;
  if (target !== undefined) {
    if ("nodeId" in target && target.nodeId !== undefined && protectedIds.has(target.nodeId)) {
      return true;
    }
    if (target.kind === "paragraph" || target.kind === "list") {
      const paragraphIndex = target.kind === "paragraph" ? target.index : target.paragraphIndex;
      if (protectedNodes.some((node) => node.sourceRange?.paragraphIndex === paragraphIndex)) {
        return true;
      }
    }
  }

  if (finding.range.unit === "paragraph") {
    return protectedNodes.some((node) => {
      const index = node.sourceRange?.paragraphIndex;
      if (index === undefined) return false;
      const end = Math.max(finding.range.end, finding.range.start + 1);
      return index >= finding.range.start && index < end;
    });
  }

  if (finding.range.unit === "character") {
    return protectedNodes.some((node) => {
      const range = node.sourceRange;
      if (range === undefined) return false;
      const { startOffset, endOffset } = range;
      if (startOffset === undefined || endOffset === undefined) return false;
      if (finding.range.start === finding.range.end) {
        return finding.range.start >= startOffset && finding.range.start < endOffset;
      }
      return finding.range.start < endOffset && finding.range.end > startOffset;
    });
  }

  return false;
}

/** A filter keeping the findings these nodes allow. */
export function keptOutsideProtectedText(
  nodes: readonly DocumentNode[],
): (finding: DeterministicFinding) => boolean {
  const protectedNodes = nodes.filter((node) => !node.includedInGovernance);
  const unreadNodes = protectedNodes.filter(excludedFromConsistency);
  return (finding) =>
    !findingTouchesProtectedSpan(
      finding,
      readsProtectedText(finding) ? unreadNodes : protectedNodes,
    );
}

/** How many protected paragraphs were still compared for consistency. */
export function countComparedProtected(nodes: readonly DocumentNode[]): number {
  return nodes.filter((node) => !node.includedInGovernance && !excludedFromConsistency(node))
    .length;
}
