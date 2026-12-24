/**
 * Link findings from different engines that sit on the same sentence
 * (Batch 56). Links only point; nothing is merged, suppressed or rewritten.
 */
import { splitSentences } from "../../shared/utils/text";
import type { DocumentStructure } from "../structure/types";
import type { EngineId } from "./types";

export interface RelatedEvidence {
  readonly engine: EngineId;
  readonly itemId: string;
  /** What kind of finding this is, in the words `RELATION_TABLE` uses. */
  readonly tags: readonly string[];
  readonly passages: readonly {
    readonly nodeId?: string | undefined;
    /** Offset in the document, for findings that name no paragraph. */
    readonly start?: number | undefined;
    readonly excerpt: string;
  }[];
}

export interface RelatedEndpoint {
  readonly engine: EngineId;
  readonly itemId: string;
}
export interface RelatedLink {
  readonly from: RelatedEndpoint;
  readonly to: RelatedEndpoint;
}

interface Relation {
  readonly from: readonly [EngineId, readonly string[]];
  readonly to: readonly [EngineId, readonly string[]];
}

export const RELATION_TABLE: readonly Relation[] = [
  { from: ["style", ["spelling", "abbreviation", "units"]], to: ["substance", ["C1", "C6"]] },
  { from: ["tone", ["T5", "T6", "T8"]], to: ["substance", ["qualified"]] },
  { from: ["tone", ["T15"]], to: ["style", ["terminology"]] },
  { from: ["tone", ["T5", "T6", "T16"]], to: ["substance", ["X6"]] },
];

interface SentenceIndex {
  readonly byNode: ReadonlyMap<string, readonly string[]>;
  readonly byText: ReadonlyMap<string, readonly string[]>;
  readonly blocks: DocumentStructure["blocks"];
}

const normalise = (text: string): string => text.replace(/\s+/g, " ").trim().toLowerCase();

function indexSentences(structure: DocumentStructure): SentenceIndex {
  const byNode = new Map<string, readonly string[]>();
  const byText = new Map<string, string[]>();
  structure.blocks.forEach((block) => {
    const sentences = splitSentences(block.text).map(normalise);
    byNode.set(block.nodeId, sentences);
    sentences.forEach((sentence, index) => {
      const keys = byText.get(sentence) ?? [];
      keys.push(`${block.nodeId}#${index}`);
      byText.set(sentence, keys);
    });
  });
  return { byNode, byText, blocks: structure.blocks };
}

/** The paragraph holding an offset; blocks are in document order. */
function blockAt(blocks: DocumentStructure["blocks"], offset: number): string | undefined {
  let low = 0;
  let high = blocks.length - 1;
  while (low <= high) {
    const middle = (low + high) >> 1;
    const block = blocks[middle]!;
    if (offset < block.documentStart) high = middle - 1;
    else if (offset >= block.documentEnd) low = middle + 1;
    else return block.nodeId;
  }
  return undefined;
}

/** The sentences a passage sits in: within its block when that is known. */
function sentenceKeys(
  passage: RelatedEvidence["passages"][number],
  index: SentenceIndex,
): readonly string[] {
  const excerpt = normalise(passage.excerpt);
  if (excerpt.length === 0) return [];
  const nodeId =
    passage.nodeId ??
    (passage.start === undefined ? undefined : blockAt(index.blocks, passage.start));
  const block = nodeId === undefined ? undefined : index.byNode.get(nodeId);
  if (block !== undefined) {
    return block.flatMap((sentence, position) =>
      sentence.includes(excerpt) || excerpt.includes(sentence) ? [`${nodeId}#${position}`] : [],
    );
  }
  return splitSentences(excerpt).flatMap((sentence) => index.byText.get(sentence) ?? []);
}

/** Items per sentence and `engine:tag`, so no pair of items is scanned blindly. */
function bucket(
  evidence: readonly RelatedEvidence[],
  index: SentenceIndex,
): Map<string, Map<string, Set<string>>> {
  const buckets = new Map<string, Map<string, Set<string>>>();
  evidence.forEach((item) => {
    item.passages.forEach((passage) => {
      sentenceKeys(passage, index).forEach((key) => {
        const tagged = buckets.get(key) ?? new Map<string, Set<string>>();
        buckets.set(key, tagged);
        item.tags.forEach((tag) => {
          const name = `${item.engine}:${tag}`;
          tagged.set(name, (tagged.get(name) ?? new Set<string>()).add(item.itemId));
        });
      });
    });
  });
  return buckets;
}

export function relatedFindings(
  evidence: readonly RelatedEvidence[],
  structure: DocumentStructure,
): RelatedLink[] {
  const links = new Map<string, RelatedLink>();
  bucket(evidence, indexSentences(structure)).forEach((tagged) => {
    RELATION_TABLE.forEach(({ from: [fromEngine, fromTags], to: [toEngine, toTags] }) => {
      const sources = fromTags.flatMap((tag) => [...(tagged.get(`${fromEngine}:${tag}`) ?? [])]);
      if (sources.length === 0) return;
      const targets = toTags.flatMap((tag) => [...(tagged.get(`${toEngine}:${tag}`) ?? [])]);
      sources.forEach((source) => {
        targets.forEach((target) => {
          links.set(JSON.stringify([fromEngine, source, toEngine, target]), {
            from: { engine: fromEngine, itemId: source },
            to: { engine: toEngine, itemId: target },
          });
        });
      });
    });
  });
  return [...links.values()];
}
