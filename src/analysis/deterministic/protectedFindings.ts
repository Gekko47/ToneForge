/**
 * Which findings survive the governance policy's protected paragraphs.
 *
 * Rules scan the document text and formatting snapshot without knowing which
 * paragraphs the policy protected, so this is the one place findings in a
 * protected paragraph are suppressed.
 */
import type { DocumentNode } from "../../core/domain/DocumentSnapshot";
import type { GovernanceProfile } from "../../core/domain/GovernanceProfile";
import { excludedFromConsistency, quotationsByNode } from "../../rules/protection";
import { isInsideQuotation, keepsQuotations, protectsQuotations } from "../../rules/quotationGuard";
import type { DeterministicFinding } from "./contracts";

/**
 * The variant families mask quoted spans and mark protected paragraphs
 * read-only, so their differences may be reported there. Usage conventions do
 * neither. Numbering, references and sums are never rewritten, so a caption's number may
 * be reported too.
 */
function readsProtectedText(finding: DeterministicFinding): boolean {
  return (
    finding.category.startsWith("integrity.") ||
    finding.category.startsWith("figures.") ||
    (finding.category.startsWith("language.variant.") &&
      finding.category !== "language.variant.usage")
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

/** The paragraphs that hold a quotation, with where its words are. */
function quotingParagraphs(nodes: readonly DocumentNode[], policy: GovernanceProfile) {
  if (!protectsQuotations(policy)) return [];
  return [...quotationsByNode(nodes)].flatMap(([{ text = "", sourceRange }, quotations]) => {
    const start = sourceRange?.startOffset;
    if (start === undefined || quotations.spans.length === 0) return [];
    return [{ text, start, end: start + text.length, quotations }];
  });
}

/** Whether a finding's fix leaves every quotation as it is, as the apply gate will ask. */
export function quotationCheck(
  nodes: readonly DocumentNode[],
  policy: GovernanceProfile,
): (finding: DeterministicFinding) => boolean {
  const quoting = quotingParagraphs(nodes, policy);
  return ({ range, expected }) =>
    (range.unit ?? "character") !== "character" ||
    quoting.every((paragraph) => {
      if (range.start > paragraph.end || range.end < paragraph.start) return true;
      const start = range.start - paragraph.start;
      const end = range.end - paragraph.start;
      // A fix that runs into the next paragraph cannot be judged from one of them.
      if (start < 0 || end > paragraph.text.length) {
        return range.start >= paragraph.end || range.end <= paragraph.start;
      }
      const text = typeof expected === "string" ? expected : "";
      return keepsQuotations(paragraph.quotations, { start, end, text });
    });
}

/** A filter keeping the findings these nodes allow. */
export function keptOutsideProtectedText(
  nodes: readonly DocumentNode[],
  policy: GovernanceProfile,
): (finding: DeterministicFinding) => boolean {
  const quoting = quotingParagraphs(nodes, policy);
  const isQuoted = ({ range }: DeterministicFinding): boolean =>
    (range.unit ?? "character") === "character" &&
    quoting.some(({ start, quotations }) =>
      isInsideQuotation(quotations, range.start - start, range.end - start),
    );
  const protectedNodes = nodes.filter((node) => !node.includedInGovernance);
  const unreadNodes = protectedNodes.filter(excludedFromConsistency);
  return (finding) =>
    readsProtectedText(finding)
      ? !findingTouchesProtectedSpan(finding, unreadNodes)
      : !findingTouchesProtectedSpan(finding, protectedNodes) && !isQuoted(finding);
}

/** How many protected paragraphs were still compared for consistency. */
export function countComparedProtected(nodes: readonly DocumentNode[]): number {
  return nodes.filter((node) => !node.includedInGovernance && !excludedFromConsistency(node))
    .length;
}
