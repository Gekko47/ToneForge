/** Reading back a change to a whole paragraph, after Apply. Pure: no Word here. */

import type { Change } from "../core/domain/Change";
import type { DocumentNode } from "../core/domain/DocumentSnapshot";
import { stripParagraphMark } from "../shared/utils/text";

export function payloadTextOf(change: Change): string {
  if (change.type === "deleteRange") return "";
  return String((change.payload as { text?: unknown }).text ?? "");
}

function resolveReadbackParagraph(
  change: Change,
  nodesAfter: readonly DocumentNode[],
): DocumentNode | undefined {
  const target = change.range.target;
  const preconditionNodeId =
    change.precondition?.kind === "node" ? change.precondition.nodeId : undefined;
  const declaredNodeId =
    preconditionNodeId ??
    (target !== undefined && target.kind === "paragraph" ? target.nodeId : undefined);
  const declaredPath =
    target !== undefined && target.kind === "paragraph" ? target.structuralPath : undefined;
  let matches: DocumentNode[];
  if (declaredNodeId !== undefined) {
    matches = nodesAfter.filter((node) => node.nodeId === declaredNodeId);
  } else if (declaredPath !== undefined) {
    matches = nodesAfter.filter((node) => node.sourcePath === declaredPath);
  } else {
    const index =
      target !== undefined && target.kind === "paragraph"
        ? target.index
        : target === undefined
          ? change.range.start
          : undefined;
    if (index === undefined) return undefined;
    matches = nodesAfter.filter((node) => node.sourceRange?.paragraphIndex === index);
  }
  return matches.length === 1 ? matches[0] : undefined;
}

/**
 * `Paragraph.text` still holds what this change has just marked as deleted, so the
 * node's accept-all text is compared instead. A paragraph the reader cannot place in
 * that view keeps its raw text, which does not match, so it stays unverified (ADR-0175).
 */
export function verifyParagraphTextChange(
  change: Change,
  nodesAfter: readonly DocumentNode[] | undefined,
): { verified: boolean; error: string } {
  if (nodesAfter === undefined) {
    return { verified: false, error: "Post-apply paragraph text readback was unavailable." };
  }
  const paragraph = resolveReadbackParagraph(change, nodesAfter);
  if (paragraph === undefined) {
    return {
      verified: false,
      error: "Paragraph readback could not resolve exactly one target paragraph.",
    };
  }
  const actual = stripParagraphMark(paragraph.text ?? "");
  if (change.type === "deleteRange") {
    return actual.length === 0
      ? { verified: true, error: "" }
      : { verified: false, error: "Readback did not show the planned paragraph deletion." };
  }
  const expected = stripParagraphMark(payloadTextOf(change));
  return actual === expected
    ? { verified: true, error: "" }
    : { verified: false, error: "Readback did not match the planned paragraph text change." };
}
