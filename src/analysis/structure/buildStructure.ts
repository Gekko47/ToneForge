/**
 * Build the shared document structure from one captured snapshot.
 *
 * Pure: it reads a host-neutral snapshot, formatting DTO and the captured
 * accept-all `fullText` plus window bounds; it never reaches Word, the task
 * pane, the orchestrator or a model. Every block carries absolute
 * accept-all review-view offsets validated against `fullText` — a node whose
 * range cannot be proven is listed in `unmappableNodeIds`, never guessed.
 */

import type { DocumentSnapshot, DocumentNode } from "../../core/domain/DocumentSnapshot";
import type { FormattingParagraph, FormattingSnapshot } from "../../formatting/formattingSnapshot";
import { hashText } from "../../shared/utils/text";
import { quotationsByNode } from "../../rules/protection";
import { blockExclusionReasons } from "./exclusions";
import {
  DocumentStructureSchema,
  type DocumentStructure,
  type OffsetRange,
  type SectionNode,
  type StructuralBlock,
} from "./types";

export interface BuildStructureInput {
  snapshot: DocumentSnapshot;
  formatting: FormattingSnapshot;
  fullText: string;
  analysisStart: number;
  analysisEnd: number;
}

export interface StructureDiff {
  changed: StructuralBlock[];
  added: StructuralBlock[];
  removed: StructuralBlock[];
}

const CONTAINER_NODE_TYPES: ReadonlySet<string> = new Set(["body", "section"]);
const HEADING_LEVEL_PATTERN = /^heading\s*([1-9])$/i;
const PARAGRAPH_MARK = /^(?:\r\n?|\n|\r?\u0007)?$/;
const PREAMBLE_TITLE = "Preamble";

function assertAnalysisWindow(fullText: string, start: number, end: number): void {
  if (
    !Number.isInteger(start) ||
    !Number.isInteger(end) ||
    start < 0 ||
    end < start ||
    end > fullText.length
  ) {
    throw new RangeError(
      `Analysis window ${start}..${end} is outside fullText (0..${fullText.length})`,
    );
  }
}

function mappedRange(node: DocumentNode, fullText: string): { start: number; end: number } | null {
  const range = node.sourceRange;
  if (range === undefined) return null;
  const start = range.startOffset;
  const end = range.endOffset;
  if (start === undefined || end === undefined) return null;
  if (!Number.isInteger(start) || !Number.isInteger(end)) return null;
  if (start < 0 || end < start || end > fullText.length) return null;
  const text = node.text ?? "";
  const held = fullText.slice(start, end);
  // Word's paragraph range ends after the paragraph mark, which its text leaves out.
  if (!held.startsWith(text) || !PARAGRAPH_MARK.test(held.slice(text.length))) return null;
  return { start, end: start + text.length };
}

function overlapWithWindow(
  start: number,
  end: number,
  windowStart: number,
  windowEnd: number,
): OffsetRange | null {
  const overlapStart = Math.max(start, windowStart);
  const overlapEnd = Math.min(end, windowEnd);
  return overlapStart < overlapEnd ? { start: overlapStart, end: overlapEnd } : null;
}

function headingLevelOf(paragraph: FormattingParagraph | undefined): number {
  const match = HEADING_LEVEL_PATTERN.exec(paragraph?.styleName?.trim() ?? "");
  if (match === null) return 1;
  return Number.parseInt(match[1] ?? "1", 10);
}

/**
 * Build sections, blocks and unmappable-node accounting in one linear pass.
 *
 * Sections follow heading levels; blocks before the first heading open an
 * implicit `Preamble` section. A heading block belongs to the section it opens
 * and is marked ineligible as prose (`heading`). `path` carries ancestor
 * titles, excluding the section's own title, while `parentId` names the
 * enclosing section.
 */
export function buildStructure(input: BuildStructureInput): DocumentStructure {
  const { snapshot, formatting, fullText, analysisStart, analysisEnd } = input;
  assertAnalysisWindow(fullText, analysisStart, analysisEnd);

  const formattingByNode = new Map<string, FormattingParagraph>();
  for (const paragraph of formatting.paragraphs) {
    if (paragraph.nodeId !== undefined && !formattingByNode.has(paragraph.nodeId)) {
      formattingByNode.set(paragraph.nodeId, paragraph);
    }
  }

  const blocks: StructuralBlock[] = [];
  const unmappableNodeIds: string[] = [];
  const sections: SectionNode[] = [];
  const stack: SectionNode[] = [];
  let preamble: SectionNode | null = null;
  let sectionOrdinal = 0;

  const openSection = (title: string, level: number, parent: SectionNode | null): SectionNode => {
    const ordinal = sectionOrdinal;
    sectionOrdinal += 1;
    const section: SectionNode = {
      id: hashText(`${ordinal}:${title}`),
      title,
      level,
      path: parent === null ? [] : [...parent.path, parent.title],
      parentId: parent === null ? null : parent.id,
      blockIds: [],
    };
    sections.push(section);
    return section;
  };

  const quotations = quotationsByNode(snapshot.nodes);
  snapshot.nodes.forEach((node) => {
    if (CONTAINER_NODE_TYPES.has(node.type)) return;
    const mapped = mappedRange(node, fullText);
    if (mapped === null) {
      unmappableNodeIds.push(node.nodeId);
      return;
    }
    const text = node.text ?? "";
    const formattingParagraph = formattingByNode.get(node.nodeId);
    const reasons = blockExclusionReasons({
      kind: node.type,
      styleName: formattingParagraph?.styleName,
      text,
    });
    const block: StructuralBlock = {
      nodeId: node.nodeId,
      kind: node.type,
      text,
      textHash: hashText(text),
      documentStart: mapped.start,
      documentEnd: mapped.end,
      analysisWindowOverlap: overlapWithWindow(
        mapped.start,
        mapped.end,
        analysisStart,
        analysisEnd,
      ),
      eligibility: { eligible: reasons.length === 0, reasons },
      maskedRanges: (quotations.get(node)?.spans ?? []).map(({ start, end }) => ({ start, end })),
    };
    blocks.push(block);

    if (node.type === "heading") {
      const title = text.trim();
      const level = headingLevelOf(formattingParagraph);
      while (stack.length > 0 && (stack[stack.length - 1]?.level ?? 0) >= level) stack.pop();
      const section = openSection(title, level, stack.at(-1) ?? null);
      section.blockIds.push(block.nodeId);
      stack.push(section);
      return;
    }
    const current = stack.at(-1) ?? null;
    if (current !== null) {
      current.blockIds.push(block.nodeId);
      return;
    }
    if (preamble === null) preamble = openSection(PREAMBLE_TITLE, 0, null);
    preamble.blockIds.push(block.nodeId);
  });

  return DocumentStructureSchema.parse({
    sections,
    blocks,
    unmappableNodeIds,
  });
}

/**
 * Diff two structures keyed by `nodeId`, with position as the fallback.
 *
 * Node IDs are matched first so an inserted or removed block does not shift
 * every later comparison; unmatched blocks fall back to the same position.
 * A matched block changed when its `textHash` differs. `changed` and `added`
 * carry next blocks in document order; `removed` carries previous blocks.
 */
export function diffBlocks(
  previous: readonly StructuralBlock[],
  next: readonly StructuralBlock[],
): StructureDiff {
  const previousById = new Map<string, number>();
  previous.forEach((block, index) => {
    if (!previousById.has(block.nodeId)) previousById.set(block.nodeId, index);
  });
  const matchedPrevious = new Set<number>();
  const outcomes: Array<"unchanged" | "changed" | "added"> = new Array(next.length).fill("added");
  const matchedNext = new Array<boolean>(next.length).fill(false);

  next.forEach((block, index) => {
    const previousIndex = previousById.get(block.nodeId);
    if (previousIndex === undefined || matchedPrevious.has(previousIndex)) return;
    matchedPrevious.add(previousIndex);
    matchedNext[index] = true;
    const prior = previous[previousIndex];
    outcomes[index] = prior?.textHash === block.textHash ? "unchanged" : "changed";
  });

  next.forEach((block, index) => {
    if (matchedNext[index] === true) return;
    const prior = previous[index];
    if (prior === undefined || matchedPrevious.has(index)) return;
    matchedPrevious.add(index);
    matchedNext[index] = true;
    outcomes[index] = prior.textHash === block.textHash ? "unchanged" : "changed";
  });

  const changed: StructuralBlock[] = [];
  const added: StructuralBlock[] = [];
  next.forEach((block, index) => {
    const outcome = outcomes[index];
    if (outcome === "changed") changed.push(block);
    else if (outcome === "added") added.push(block);
  });
  const removed = previous.filter((_block, index) => !matchedPrevious.has(index));
  return { changed, added, removed };
}
