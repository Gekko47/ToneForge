/**
 * What the text rules are allowed to see: only the examined span, with a table's
 * cell boundaries read as line breaks.
 */

import type { DocumentNode } from "../../core/domain/DocumentSnapshot";
import type { AnalysisContext } from "../analysisContext";
import type { DeterministicFinding } from "./contracts";

/**
 * A context whose text and nodes are limited to the examined span.
 *
 * When the examined nodes carry document offsets, unexamined characters are
 * replaced with spaces so offsets stay document-absolute and no rule can match
 * text outside the run's scope.
 */
export function restrictedRuleContext(
  context: AnalysisContext,
  examinedNodes: readonly DocumentNode[],
): AnalysisContext {
  const ranges = examinedNodes.flatMap((node) => {
    const source = node.sourceRange;
    if (
      source?.startOffset === undefined ||
      source.endOffset === undefined ||
      source.endOffset <= source.startOffset
    ) {
      return [];
    }
    return [
      {
        start: Math.max(0, Math.min(context.text.length, source.startOffset)),
        end: Math.max(0, Math.min(context.text.length, source.endOffset)),
      },
    ];
  });
  const restrictedText =
    ranges.length > 0
      ? context.text
          .split("")
          .map((character, index) =>
            ranges.some((range) => index >= range.start && index < range.end) ? character : " ",
          )
          .join("")
      : examinedNodes
          .map((node) => node.text ?? "")
          .filter((text) => text.length > 0)
          .join("\n");
  const examinedIds = new Set(examinedNodes.map((node) => node.nodeId));
  const examinedSourcePaths = new Set(examinedNodes.map((node) => node.sourcePath));
  const inScope = (item: {
    nodeId?: string | undefined;
    sourcePath?: string | undefined;
  }): boolean =>
    (item.nodeId !== undefined && examinedIds.has(item.nodeId)) ||
    (item.sourcePath !== undefined && examinedSourcePaths.has(item.sourcePath));
  const restrictedFormatting = {
    ...context.formatting,
    text: restrictedText,
    fullText: restrictedText,
    paragraphs: context.formatting.paragraphs.filter((paragraph) => inScope(paragraph)),
    tables: (context.formatting.tables ?? []).filter((table) => inScope(table)),
    sections: (context.formatting.sections ?? []).filter((section) => inScope(section)),
    headersFooters: (context.formatting.headersFooters ?? []).filter((item) => inScope(item)),
  };
  return {
    ...context,
    text: restrictedText,
    nodes: examinedNodes,
    formatting: restrictedFormatting,
  };
}

/**
 * Where Word's body text holds a tab that no paragraph holds: a cell boundary.
 *
 * Without paragraph offsets there is nothing to tell a boundary from a typed
 * tab, so none is claimed.
 */
export function cellBoundaries(text: string, nodes: readonly DocumentNode[]): ReadonlySet<number> {
  const paragraphs = nodes.filter(
    (node) => node.text !== undefined && node.sourceRange?.startOffset !== undefined,
  );
  if (paragraphs.length === 0) return new Set();
  const typed = new Set(
    paragraphs.flatMap((node) =>
      [...(node.text ?? "").matchAll(/\t/g)].map(
        (tab) => (node.sourceRange?.startOffset ?? 0) + tab.index,
      ),
    ),
  );
  return new Set(
    [...text.matchAll(/\t/g)].map((tab) => tab.index).filter((index) => !typed.has(index)),
  );
}

/** The same context with each boundary a line break, so offsets do not move. */
export function breakAtCells(
  context: AnalysisContext,
  boundaries: ReadonlySet<number>,
): AnalysisContext {
  if (boundaries.size === 0) return context;
  const text = context.text
    .split("")
    .map((character, index) => (boundaries.has(index) ? "\n" : character))
    .join("");
  return { ...context, text };
}

/** Drop a match that reaches across a boundary: writing it would change the table. */
export const clearOfCells =
  (boundaries: ReadonlySet<number>) =>
  ({ range }: DeterministicFinding): boolean =>
    range.unit !== "character" ||
    ![...boundaries].some((at) => at >= range.start && at < range.end);
