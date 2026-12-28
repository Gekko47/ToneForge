/** Notes that point at another note: "ibid", "see note 12 above". */
import type { DocumentNote, NoteKind } from "../../../core/domain/DocumentNote";
import type { Span } from "../referencePatterns";

export interface Pointer extends Span {
  readonly raw: string;
  /** "previous" for ibid, a number, or null where no note is named. */
  readonly to: "previous" | number | null;
  /** The kind named, or null for a plain "note". */
  readonly kind: NoteKind | null;
  readonly direction: "above" | "below" | null;
  /** What the pointer says it will find there. */
  readonly expects: "source" | "calculation" | "quotation" | null;
}

const IBID = /\b(?:ibid(?:em)?|idem)\b\.?/giu;
const NUMBERED =
  /\b((?:foot|end)?notes?|fns?\.?|nn?\.)\s*(\d{1,4})\b(?!\s*(?:of|in)\s+(?:the\s+)?\p{Lu})(?:\s*,?\s*\(?(above|below))?/giu;
const VAGUE = /^(?:see|as)\s+(above|below)\b/giu;
const EXPECTS =
  /\b(?:(?:op\.?\s*cit|supra|source|document|letter)|(calculation|working|breakdown)|(quotation|quote|words quoted))\b/iu;
/** How close to the pointer those words must stand. */
const REACH = 40;

function expectsNear(text: string, { start, end }: Span): Pointer["expects"] {
  const match = EXPECTS.exec(text.slice(Math.max(0, start - REACH), end + REACH));
  if (match === null) return null;
  if (match[1] !== undefined) return "calculation";
  return match[2] === undefined ? "source" : "quotation";
}

export function pointersIn(text: string): Pointer[] {
  const at = (match: RegExpMatchArray): Span & { raw: string } => ({
    raw: match[0],
    start: match.index ?? 0,
    end: (match.index ?? 0) + match[0].length,
  });
  const direction = (word: string | undefined): Pointer["direction"] =>
    word === undefined ? null : (word.toLowerCase() as "above" | "below");
  const kindOf = (word: string): NoteKind | null =>
    /^f/iu.test(word) ? "footnote" : /^e/iu.test(word) ? "endnote" : null;
  return [
    ...[...text.matchAll(IBID)].map((match): Pointer => ({
      ...at(match),
      to: "previous",
      kind: null,
      direction: null,
      expects: "source",
    })),
    ...[...text.matchAll(NUMBERED)].map((match): Pointer => ({
      ...at(match),
      to: Number(match[2]),
      kind: kindOf(match[1] ?? ""),
      direction: direction(match[3]),
      expects: expectsNear(text, at(match)),
    })),
    ...[...text.matchAll(VAGUE)].map((match): Pointer => ({
      ...at(match),
      to: null,
      kind: null,
      direction: direction(match[1]),
      expects: null,
    })),
  ].sort((left, right) => left.start - right.start);
}

export const noteName = ({ kind, index }: Pick<DocumentNote, "kind" | "index">): string =>
  `${kind === "footnote" ? "Footnote" : "Endnote"} ${index + 1}`;
