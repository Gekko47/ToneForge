/** The sentence a note's mark belongs to. */
import type { Span } from "../referencePatterns";

const END = /[.!?][\u201d\u2019"')\]\p{Cc}]*(?=\s+[\u201c\u2018"'(]?[\p{Lu}\p{N}])/gu;
const ABBREVIATION =
  /(?:\b(?:mr|mrs|ms|dr|prof|no|nos|para|paras|cl|fig|figs|app|appx|ltd|co|inc|v|vs|p|pp|vol|ref|approx|c|ca|e\.g|i\.e|cf|al|etc|jan|feb|mar|apr|aug|sept?|oct|nov|dec)|\b\p{Lu})\.$/iu;

export function sentencesOf(text: string): Span[] {
  const spans: Span[] = [];
  let start = 0;
  const push = (end: number): void => {
    const lead = text.slice(start, end).search(/\S/u);
    if (lead >= 0) spans.push({ start: start + lead, end });
    start = end;
  };
  for (const match of text.matchAll(END)) {
    const stop = match.index + 1;
    if (text[match.index] === "." && ABBREVIATION.test(text.slice(Math.max(0, stop - 8), stop))) {
      continue;
    }
    push(match.index + match[0].length);
  }
  push(text.length);
  return spans;
}

/** A mark after a full stop belongs to the sentence it follows. */
export function sentenceAt(text: string, mark: number): Span {
  const spans = sentencesOf(text);
  const before = text.slice(0, mark).trimEnd().length;
  return (
    spans.find((span) => span.start < before && before <= span.end) ??
    spans[0] ?? { start: 0, end: text.length }
  );
}
