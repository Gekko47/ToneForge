/** Where a span sits: its section, the words around it and the range to mark. */
import type { DocumentStructure } from "../../analysis/structure/types";

export interface PlacedPassage {
  readonly section: string | undefined;
  readonly excerpt: string;
  readonly mark: [number, number] | undefined;
}

export type Place = (
  nodeId: string | undefined,
  start: number,
  end: number,
) => PlacedPassage | null;

const BEFORE = 70;
const EXCERPT = 200;

function windowOf(text: string, from: number, to: number): [number, number] {
  let start = Math.max(0, from - BEFORE);
  if (start > 0) {
    const space = text.indexOf(" ", start);
    if (space >= 0 && space < from) start = space + 1;
  }
  return [start, Math.min(text.length, Math.max(to, start + EXCERPT))];
}

/** Where something is missing there are no words to mark, so those on either side are. */
function around(text: string, at: number): [number, number] {
  const before = /\S+\s*$/.exec(text.slice(0, at))?.[0].length ?? 0;
  const after = /^\s*\S+/.exec(text.slice(at))?.[0].length ?? 0;
  return [at - before, at + after];
}

export function placeIn(structure: DocumentStructure): Place {
  return (nodeId, start, end) => {
    const holds = (block: DocumentStructure["blocks"][number]): boolean =>
      start >= block.documentStart && end <= block.documentEnd;
    const block =
      structure.blocks.find((entry) => entry.nodeId === nodeId && holds(entry)) ??
      structure.blocks.find(holds);
    if (block === undefined) return null;
    const at = start - block.documentStart;
    if (at < 0 || end - block.documentStart > block.text.length) return null;
    const [from, to] = end > start ? [at, end - block.documentStart] : around(block.text, at);
    const [open, close] = windowOf(block.text, from, to);
    const lead = open > 0 ? "…" : "";
    const tail = close < block.text.length ? "…" : "";
    const section = structure.sections
      .filter((entry) => entry.blockIds.includes(block.nodeId) && entry.title.trim().length > 0)
      .sort((left, right) => right.level - left.level)[0];
    return {
      section: section?.title.trim(),
      excerpt: `${lead}${block.text.slice(open, close)}${tail}`,
      mark: to > from ? [lead.length + from - open, lead.length + to - open] : undefined,
    };
  };
}
