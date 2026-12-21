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

export function buildConsistencyDocument(
  snapshot: DocumentSnapshot,
): ConsistencyDocumentProjection {
  const sections: string[] = [];
  const blocks = snapshot.nodes.map((node) => {
    const body = node.text ?? "";
    if (node.type !== "heading") return body;
    const title = body.trim();
    if (title.length === 0) return "";
    sections.push(title);
    return `## ${title}`;
  });
  return {
    revision: snapshot.contentHash,
    text: blocks.join("\n\n"),
    sections,
  };
}
