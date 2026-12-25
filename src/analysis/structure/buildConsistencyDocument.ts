/**
 * Pure adapter to the consistency engine's `{ revision, text, sections }`
 * document contract.
 *
 * This preserves the existing inline builder's exact bytes (including its
 * treatment of empty headings and non-heading nodes) so the page can switch to
 * this adapter without changing what SubStance reviews. Parity is pinned by
 * `tests/unit/analysis/structure/buildConsistencyDocument.test.ts` before the
 * page switch in Batch 15.
 */

import type { DocumentSnapshot } from "../../core/domain/DocumentSnapshot";

export interface ConsistencyDocumentProjection {
  revision: string;
  text: string;
  sections: string[];
}

/** How one node reads in the projected text. */
function projectedNode(node: DocumentSnapshot["nodes"][number]): string {
  const body = node.text ?? "";
  if (node.type !== "heading") return body;
  const title = body.trim();
  return title.length === 0 ? "" : `## ${title}`;
}

const SEPARATOR = "\n\n";

/**
 * Find the node a quote came from, given its offset in the projected text. An
 * offset from before an edit is trusted only while that node still holds the
 * quote; otherwise the quote must appear in exactly one node.
 */
export function consistencyNodeLocator(
  snapshot: DocumentSnapshot,
): (offset: number | undefined, quote: string) => string | undefined {
  let next = 0;
  const spans = snapshot.nodes.map((node) => {
    const text = projectedNode(node);
    const start = next;
    next = start + text.length + SEPARATOR.length;
    return { nodeId: node.nodeId, text, start, end: start + text.length };
  });
  return (offset, quote) => {
    const at = spans.find(
      (span) => offset !== undefined && offset >= span.start && offset < span.end,
    );
    if (at?.text.includes(quote) === true) return at.nodeId;
    const holding = spans.filter((span) => span.text.includes(quote));
    return holding.length === 1 ? holding[0]?.nodeId : undefined;
  };
}

export function buildConsistencyDocument(
  snapshot: DocumentSnapshot,
): ConsistencyDocumentProjection {
  const sections: string[] = [];
  const blocks = snapshot.nodes.map((node) => {
    const title = node.type === "heading" ? (node.text ?? "").trim() : "";
    if (title.length > 0) sections.push(title);
    return projectedNode(node);
  });
  return {
    revision: snapshot.contentHash,
    text: blocks.join(SEPARATOR),
    sections,
  };
}
