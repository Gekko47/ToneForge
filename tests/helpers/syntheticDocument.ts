/**
 * Deterministic synthetic documents (Batch 3 / W0.3).
 *
 * Every value is generated from a seeded PRNG and a fixed word bank: no
 * `Math.random`, no clock, no I/O, so the same options always produce the same
 * text, nodes and formatting DTOs. Output is parsed through the real domain
 * schemas so a schema change that breaks fixtures fails here instead of in a
 * later batch.
 *
 * The fixture deliberately mixes headings (levels 1–3), body paragraphs, list
 * items, tables, captions, quoted passages and repeated variant forms. That is
 * the shape the Tone, structure and Style perf budgets in the plan measure.
 */

import { DocumentNodeSchema, type DocumentNode } from "../../src/core/domain/DocumentSnapshot";
import {
  FormattingSnapshotSchema,
  type FormattingSnapshot,
} from "../../src/formatting/formattingSnapshot";
import { hashText } from "../../src/shared/utils/text";

export interface SyntheticDocumentOptions {
  /** Target word count; output lands within ±5% (in practice within a few words). */
  readonly words: number;
  /** Section count; defaults to roughly one section per 1,250 words (40 at 50k). */
  readonly sections?: number;
  /** PRNG seed; identical seeds produce identical documents. */
  readonly seed?: number;
  /** Probability a body block carries a repeated variant sentence (0–1, default 0.15). */
  readonly variantRate?: number;
  /** Probability a body paragraph contains a quoted passage (0–1, default 0.08). */
  readonly quoteRate?: number;
}

export interface SyntheticDocument {
  readonly nodes: readonly DocumentNode[];
  readonly formatting: FormattingSnapshot;
  readonly analysisText: string;
}

/** Word presets named by the plan. */
export const SYNTHETIC_PRESETS = Object.freeze({ small: 5_000, large: 50_000 });

/** Fixed word bank for generated prose. */
const WORD_BANK: readonly string[] = [
  "the",
  "review",
  "confirmed",
  "that",
  "programme",
  "schedule",
  "remains",
  "subject",
  "to",
  "the",
  "contract",
  "requirements",
  "and",
  "the",
  "evidence",
  "supports",
  "the",
  "stated",
  "position",
  "in",
  "this",
  "section",
  "the",
  "panel",
  "considered",
  "the",
  "available",
  "records",
  "before",
  "reaching",
  "its",
  "conclusion",
  "a",
  "further",
  "check",
  "of",
  "the",
  "quantities",
  "showed",
  "the",
  "assessment",
  "was",
  "consistent",
  "with",
  "the",
  "documented",
  "basis",
  "the",
  "analysis",
  "noted",
  "the",
  "sequence",
  "of",
  "events",
  "and",
  "the",
  "resulting",
  "effect",
  "on",
  "the",
  "work",
  "the",
  "report",
  "describes",
  "the",
  "method",
  "used",
  "for",
  "each",
  "period",
  "and",
  "records",
  "the",
  "relevant",
  "dates",
  "the",
  "review",
  "team",
  "compared",
  "the",
  "figures",
  "with",
  "the",
  "supporting",
  "material",
];

/** Repeated variant forms inserted at the configurable rate. */
const VARIANT_SENTENCES: readonly string[] = [
  "The organisation recorded the change.",
  "The organization recorded the change.",
  "We analyse the schedule each week.",
  "We analyze the schedule each week.",
  "The email confirmed the arrangement.",
  "The e-mail confirmed the arrangement.",
  "The route covered 10 km in total.",
  "The route covered 10 kilometres in total.",
  "The report is concise -- and direct.",
  "The report is concise — and direct.",
  "The review covered scope, cost, and time.",
  "The review covered scope, cost and time.",
];

/** Count whitespace-delimited words, the same measure the size targets use. */
export function countWords(text: string): number {
  const trimmed = text.trim();
  return trimmed.length === 0 ? 0 : trimmed.split(/\s+/).length;
}

/** Mulberry32 seeded PRNG; returns values in [0, 1). */
function createRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pick<T>(items: readonly T[], random: () => number): T {
  const index = Math.floor(random() * items.length);
  const item = items[index] ?? items[0];
  if (item === undefined) throw new Error("Cannot pick from an empty list");
  return item;
}

function capitaliseFirst(text: string): string {
  const first = text.charAt(0);
  return first.length === 0 ? text : first.toUpperCase() + text.slice(1);
}

function makeSentence(random: () => number, length: number): string {
  const words = Array.from({ length: 1 }, () => pick(WORD_BANK, random));
  const target = Math.max(4, length);
  while (words.length < target) {
    const word = pick(WORD_BANK, random);
    // English does not write "the the"; the next word in the bank is always a different one.
    const repeated = word === words[words.length - 1];
    words.push(repeated ? (WORD_BANK[WORD_BANK.indexOf(word) + 1] ?? "and") : word);
  }
  words[0] = capitaliseFirst(words[0] ?? "the");
  return `${words.join(" ")}.`;
}

function makeBaseText(random: () => number, quoteRate: number): string {
  const sentenceCount = 1 + (random() < 0.6 ? 1 : 0);
  const sentences = Array.from({ length: sentenceCount }, () =>
    makeSentence(random, 9 + Math.floor(random() * 5)),
  );
  if (random() < quoteRate) {
    const quoted = makeSentence(random, 8 + Math.floor(random() * 4));
    const prefix = sentences.length > 1 ? `${sentences[0]} ` : "";
    return `${prefix}The record states "${quoted}" in full.`;
  }
  return sentences.join(" ");
}

function makeBodyText(random: () => number, quoteRate: number, variantRate: number): string {
  const base = makeBaseText(random, quoteRate);
  if (random() >= variantRate) return base;
  return `${base} ${pick(VARIANT_SENTENCES, random)}`;
}

interface BlockSpec {
  readonly kind: "heading" | "paragraph" | "listItem" | "caption" | "table";
  readonly text: string;
  readonly styleName: string;
  readonly sourcePath: string;
}

/** Build the logical blocks first; offsets and node ids are assigned once. */
function buildBlocks(options: Required<SyntheticDocumentOptions>): BlockSpec[] {
  const { words, sections, seed, variantRate, quoteRate } = options;
  const random = createRandom(seed);
  const blocks: BlockSpec[] = [];
  const tableEvery = Math.max(1, Math.round(sections / 4));
  let totalWords = 0;
  let sectionIndex = 0;
  let tableCount = 0;

  while (sectionIndex < sections && totalWords < words) {
    const sectionNumber = sectionIndex + 1;
    const headingLevel = (sectionIndex % 3) + 1;
    const headingText = capitaliseFirst(`section ${sectionNumber} review overview of the schedule`);
    blocks.push({
      kind: "heading",
      text: `${headingText}.`,
      styleName: `Heading ${headingLevel}`,
      sourcePath: `body/section/${sectionIndex}/heading`,
    });
    totalWords += countWords(`${headingText}.`);

    const sectionTarget = Math.ceil(((sectionIndex + 1) / sections) * words);
    let localIndex = 0;
    while (totalWords < sectionTarget && totalWords < words) {
      if (localIndex > 0 && localIndex % 11 === 0) {
        const text = makeSentence(random, 7 + Math.floor(random() * 4));
        blocks.push({
          kind: "listItem",
          text,
          styleName: "List Paragraph",
          sourcePath: `body/section/${sectionIndex}/listItem/${localIndex}`,
        });
        totalWords += countWords(text);
      } else {
        const text = makeBodyText(random, quoteRate, variantRate);
        blocks.push({
          kind: "paragraph",
          text,
          styleName: "Normal",
          sourcePath: `body/section/${sectionIndex}/paragraph/${localIndex}`,
        });
        totalWords += countWords(text);
      }
      localIndex += 1;
    }

    if (sectionIndex === 0 || sectionNumber % tableEvery === 0) {
      const captionIndex = tableCount;
      const captionText = `Table ${tableCount + 1}. Synthetic summary of section ${sectionNumber}.`;
      blocks.push({
        kind: "caption",
        text: captionText,
        styleName: "Caption",
        sourcePath: `body/section/${sectionIndex}/caption/${captionIndex}`,
      });
      const rowLabel = pick(WORD_BANK, random);
      const tableText = `Item | Value\n${rowLabel} | ${10 + Math.floor(random() * 40)}\nSecond | ${10 + Math.floor(random() * 40)}`;
      blocks.push({
        kind: "table",
        text: tableText,
        styleName: "Table Grid",
        sourcePath: `body/section/${sectionIndex}/table/${captionIndex}`,
      });
      totalWords += countWords(captionText) + countWords(tableText);
      tableCount += 1;
    }

    sectionIndex += 1;
  }

  return blocks;
}

/**
 * Build a seeded synthetic document.
 *
 * Returns `{ nodes, formatting, analysisText }`, each parsed through the real
 * schemas. Nodes carry absolute analysis-view source ranges matching
 * `analysisText` (`startOffset`/`endOffset` and `rawStartOffset`/`rawEndOffset`)
 * and formatting paragraphs reference the same node ids.
 */
export function buildSyntheticDocument(options: SyntheticDocumentOptions): SyntheticDocument {
  const words = Math.max(1, Math.floor(options.words));
  const sections =
    options.sections === undefined
      ? Math.max(1, Math.round(words / 1_250))
      : Math.max(1, Math.floor(options.sections));
  const seed = options.seed ?? 1;
  const variantRate = options.variantRate ?? 0.15;
  const quoteRate = options.quoteRate ?? 0.08;
  const blocks = buildBlocks({ words, sections, seed, variantRate, quoteRate });

  const nodes: DocumentNode[] = [];
  const paragraphInputs: Array<Record<string, unknown>> = [];
  const tableInputs: Array<Record<string, unknown>> = [];
  let cursor = 0;
  let paragraphIndex = 0;
  let tableIndex = 0;

  blocks.forEach((block, blockIndex) => {
    if (cursor > 0) cursor += 2;
    const startOffset = cursor;
    const endOffset = startOffset + block.text.length;
    cursor = endOffset;
    const nodeId = `synthetic-${block.kind}-${blockIndex}`;
    const isTable = block.kind === "table";
    const sourceRange = {
      nodeId,
      ...(isTable ? {} : { paragraphIndex }),
      startOffset,
      endOffset,
      rawStartOffset: startOffset,
      rawEndOffset: endOffset,
      structuralPath: block.sourcePath,
    };
    nodes.push(
      DocumentNodeSchema.parse({
        nodeId,
        type: block.kind,
        text: block.text,
        sourcePath: block.sourcePath,
        sourceRange,
        editable: true,
        includedInGovernance: true,
        includedInAIReview: true,
      }),
    );
    if (isTable) {
      tableInputs.push({
        index: tableIndex,
        nodeId,
        sourcePath: block.sourcePath,
        text: block.text,
        styleName: block.styleName,
        headerRow: true,
        headerRowCount: 1,
        cellStyleName: "Normal Table",
        rowCount: 3,
        columnCount: 2,
      });
      tableIndex += 1;
      return;
    }
    paragraphInputs.push({
      index: paragraphIndex,
      nodeId,
      sourcePath: block.sourcePath,
      text: block.text,
      styleName: block.styleName,
    });
    paragraphIndex += 1;
  });

  const analysisText = blocks.map((block) => block.text).join("\n\n");
  const formatting = FormattingSnapshotSchema.parse({
    id: `synthetic-${seed}-${words}`,
    text: analysisText,
    fullText: analysisText,
    paragraphs: paragraphInputs,
    tables: tableInputs,
    capturedAt: "2026-01-01T00:00:00.000Z",
    hash: hashText(analysisText),
  });

  return { nodes, formatting, analysisText };
}

function shiftNode(
  node: DocumentNode,
  oldEnd: number,
  delta: number,
  targetId: string,
  newText: string,
): DocumentNode {
  if (node.nodeId === targetId) {
    if (node.sourceRange?.startOffset === undefined) {
      throw new Error(`Block ${node.nodeId} has no source range to edit`);
    }
    const startOffset = node.sourceRange.startOffset;
    return DocumentNodeSchema.parse({
      ...node,
      text: newText,
      sourceRange: {
        ...node.sourceRange,
        endOffset: startOffset + newText.length,
        rawStartOffset:
          node.sourceRange.rawStartOffset === undefined
            ? startOffset
            : node.sourceRange.rawStartOffset,
        rawEndOffset:
          node.sourceRange.rawStartOffset === undefined
            ? startOffset + newText.length
            : node.sourceRange.rawStartOffset + newText.length,
      },
    });
  }
  if (node.sourceRange?.startOffset === undefined || node.sourceRange.startOffset < oldEnd) {
    return node;
  }
  const startOffset = node.sourceRange.startOffset + delta;
  const endOffset = (node.sourceRange.endOffset ?? node.sourceRange.startOffset) + delta;
  const rawStart =
    node.sourceRange.rawStartOffset === undefined
      ? undefined
      : node.sourceRange.rawStartOffset + delta;
  const rawEnd =
    node.sourceRange.rawEndOffset === undefined ? undefined : node.sourceRange.rawEndOffset + delta;
  const nextRange = {
    ...node.sourceRange,
    startOffset,
    endOffset,
    ...(rawStart === undefined ? {} : { rawStartOffset: rawStart }),
    ...(rawEnd === undefined ? {} : { rawEndOffset: rawEnd }),
  };
  return DocumentNodeSchema.parse({ ...node, sourceRange: nextRange });
}

/**
 * Replace one formatting-paragraph block's text and return a new document.
 *
 * The original document is not mutated. Only the addressed paragraph changes;
 * later source ranges shift by the length delta, formatting paragraphs stay
 * aligned with their nodes and `analysisText` reflects the edit.
 */
export function editBlock(
  doc: SyntheticDocument,
  index: number,
  newText: string,
): SyntheticDocument {
  const paragraphs = doc.formatting.paragraphs;
  const target = paragraphs[index];
  if (target === undefined) {
    throw new RangeError(`Block index ${index} is outside 0..${paragraphs.length - 1}`);
  }
  const targetId = target.nodeId;
  if (targetId === undefined) {
    throw new Error(`Block ${index} has no node id`);
  }
  const targetNode = doc.nodes.find((node) => node.nodeId === targetId);
  if (targetNode?.sourceRange?.startOffset === undefined) {
    throw new Error(`Block ${index} has no source range`);
  }
  const oldStart = targetNode.sourceRange.startOffset;
  const oldEnd = targetNode.sourceRange.endOffset ?? oldStart + (targetNode.text ?? "").length;
  const delta = newText.length - (oldEnd - oldStart);
  const analysisText =
    doc.analysisText.slice(0, oldStart) + newText + doc.analysisText.slice(oldEnd);
  const nodes = doc.nodes.map((node) => shiftNode(node, oldEnd, delta, targetId, newText));
  const paragraphsNext = paragraphs.map((paragraph, position) => ({
    ...paragraph,
    ...(position === index ? { text: newText } : {}),
  }));
  const formatting = FormattingSnapshotSchema.parse({
    ...doc.formatting,
    text: analysisText,
    fullText: analysisText,
    paragraphs: paragraphsNext,
    hash: hashText(analysisText),
  });
  return { nodes, formatting, analysisText };
}
