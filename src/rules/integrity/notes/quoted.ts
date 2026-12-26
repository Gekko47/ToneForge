/** Compares the words a note quotes with the words the text quotes. */
import type { Span } from "../referencePatterns";
import { quotationsIn } from "../../../shared/utils/quotations";

export interface QuotedWords extends Span {
  readonly text: string;
}

/** Fewer words than this are a term or a title, not a quotation. */
const FEWEST = 4;
/** At this share of common words in order, two quotations are the same passage. */
const SAME_PASSAGE = 0.6;

const words = (text: string): string[] =>
  text
    .toLowerCase()
    .replace(/[\u2018\u2019]/gu, "'")
    .replace(/\[(?!\.\.\.|…)([^\]]*)\]/gu, "$1")
    .match(/[\p{L}\p{N}£$€%]+(?:['.,][\p{L}\p{N}]+)*/gu) ?? [];

export function quotedIn(text: string): QuotedWords[] {
  return quotationsIn(text).spans.flatMap(({ wordsStart, wordsEnd }) => {
    const quoted = text.slice(wordsStart, wordsEnd);
    return words(quoted).length < FEWEST
      ? []
      : [{ start: wordsStart, end: wordsEnd, text: quoted }];
  });
}

/** Text as its words alone, ready for `holdsWords`. */
export const wordsOnly = (text: string): string => ` ${words(text).join(" ")} `;

/** The words between omission marks, each ready to look for in `wordsOnly` text. */
export const stretchesOf = (quotation: string): string[] =>
  quotation
    .split(/\[?(?:…|\.\s?\.\s?\.)\]?/u)
    .map(wordsOnly)
    .filter((stretch) => stretch.trim() !== "");

/** Whether every stretch appears, in order. */
export function holdsWords(whole: string, stretches: readonly string[]): boolean {
  let from = 0;
  return stretches.every((stretch) => {
    const at = whole.indexOf(stretch, from);
    from = at + stretch.length - 1;
    return at >= 0;
  });
}

function commonInOrder(left: readonly string[], right: readonly string[]): number {
  let row = new Array<number>(right.length + 1).fill(0);
  left.forEach((word) => {
    const next = [0];
    right.forEach((other, i) => {
      next.push(word === other ? (row[i] ?? 0) + 1 : Math.max(row[i + 1] ?? 0, next[i] ?? 0));
    });
    row = next;
  });
  return row[right.length] ?? 0;
}

/** Long enough to recognise a passage, short enough to stay quick on a long quotation. */
const MOST = 200;

export function compareQuotations(a: string, b: string): "same" | "differs" | "unrelated" {
  if (holdsWords(wordsOnly(a), stretchesOf(b)) || holdsWords(wordsOnly(b), stretchesOf(a)))
    return "same";
  const [left, right] = [words(a).slice(0, MOST), words(b).slice(0, MOST)];
  const share = commonInOrder(left, right) / Math.min(left.length, right.length);
  return share >= SAME_PASSAGE ? "differs" : "unrelated";
}
