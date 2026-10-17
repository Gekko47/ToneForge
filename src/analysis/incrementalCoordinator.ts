/**
 * Incremental coordinator v1 — pure functions for dirty-node tracking,
 * finding merge, full-rescan decisions, and stale-run cancellation.
 *
 * Boundary rule: analysis/ may import only core/domain and shared/utils.
 * No Office, AI, or UI imports.
 */

import { v4 as uuidv4 } from "uuid";
import type { Finding, Range } from "../core/domain/Finding";
import type { DocumentNode } from "../core/domain/DocumentSnapshot";
import { logger } from "../shared/utils/logger";

/** Map a changed character range onto the document nodes and return
 *  the nodeIds of nodes whose text overlaps the changed range. */
export function markDirtyNodes(changedRange: Range, nodes: DocumentNode[]): string[] {
  const dirtyIds: string[] = [];

  /*
   * Anything that is not a character range is treated as a whole-document
   * change.
   *
   * The original three-branch form fell through silently for any other unit,
   * and `Range.unit` now also admits `table`, `header` and `footer`. Silently
   * marking nothing means a document edited through a structural change keeps
   * every stale finding on screen and reports the document as clean — the
   * opposite failure from a conservative rescan, and the more expensive one.
   * Over-marking costs a rescan; under-marking costs a false clean.
   */
  const characterOnly = changedRange.unit === "character";

  // Compute cumulative character offsets to map changedRange onto nodes.
  let cumulativeOffset = 0;

  for (const node of nodes) {
    const nodeText = node.text ?? "";
    const nodeStart = cumulativeOffset;
    const nodeEnd = cumulativeOffset + nodeText.length;
    cumulativeOffset = nodeEnd;

    if (characterOnly) {
      if (changedRange.start < nodeEnd && changedRange.end > nodeStart) {
        dirtyIds.push(node.nodeId);
      }
    } else {
      // Paragraph, section, table, header, footer: this pass cannot map any of
      // them onto a node, so every node is a candidate for re-examination.
      dirtyIds.push(node.nodeId);
    }
  }

  return dirtyIds;
}

/** Replace findings whose nodeIds intersect with dirtyNodeIds,
 *  preserving all other findings unchanged. */
export function mergeFindings(
  findings: Finding[],
  dirtyNodeIds: string[],
  replacementFinder: (dirtyId: string) => Finding[],
): Finding[] {
  const dirtySet = new Set(dirtyNodeIds);
  const preserved: Finding[] = [];
  const replaced: Finding[] = [];

  for (const finding of findings) {
    const hasDirtyNode = finding.nodeIds.some((id) => dirtySet.has(id));
    if (hasDirtyNode) {
      const dirtyId = finding.nodeIds.find((id) => dirtySet.has(id)) ?? dirtyNodeIds[0] ?? "";
      replaced.push(...replacementFinder(dirtyId));
    } else {
      preserved.push(finding);
    }
  }

  return [...preserved, ...replaced];
}

/** Determine whether a full-document rescan is required.
 *  Returns true when any finding is document-wide (e.g., heading
 *  hierarchy or list-level rules that depend on the full structure). */
export function shouldFullRescan(findings: Finding[]): boolean {
  /*
   * `houseStyle.capitalization` was in this list until E7 (ADR-0129) deleted the
   * legacy title-case rule. Its findings were span-local — a word to capitalise —
   * so they never needed a full rescan even when the rule existed; the clause is
   * removed with the category rather than left matching a string no finding can
   * carry.
   */
  return findings.some((finding) => {
    const category = finding.category;
    return (
      category.startsWith("structure.headingHierarchy") ||
      category.startsWith("formatting.listLevel")
    );
  });
}

/** Cancel a stale run when the runId or documentVersion has changed
 *  since the run started. Returns true if the run should be cancelled. */
export function cancelStaleRun(
  runId: string,
  documentVersion: string,
  currentRunId: string,
  currentDocumentVersion: string,
): boolean {
  if (runId !== currentRunId) {
    logger.warn("Stale run cancelled: runId mismatch", { runId, currentRunId });
    return true;
  }
  if (documentVersion !== currentDocumentVersion) {
    logger.warn("Stale run cancelled: documentVersion mismatch", {
      documentVersion,
      currentDocumentVersion,
    });
    return true;
  }
  return false;
}

/** Create a fresh run identifier with an associated document version. */
export function createRunId(documentVersion: string): { runId: string; documentVersion: string } {
  return { runId: uuidv4(), documentVersion };
}
