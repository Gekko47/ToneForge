/** What every part of the note check is given, and what it answers with. */
import type { DocumentNode } from "../../../core/domain/DocumentSnapshot";
import type { DocumentNote } from "../../../core/domain/DocumentNote";
import type { Span } from "../referencePatterns";
import { datesIn, figuresIn } from "./figures";
import type { NotePart } from "./noteTypes";

export type NoteOutcome = "matches" | "differs" | "unclear";

export interface NoteDifference {
  /** Says what each place gives, never which is right. */
  readonly message: string;
  /** The words in the paragraph that differ, when they can be named. */
  readonly inText?: Span | undefined;
  /** The words in the note that differ. */
  readonly inNote?: Span | undefined;
}

export interface PartResult {
  readonly outcome: NoteOutcome;
  readonly differences: readonly NoteDifference[];
}

export interface NoteContext {
  readonly note: DocumentNote;
  readonly name: string;
  readonly parts: readonly NotePart[];
  readonly node: DocumentNode | undefined;
  /** The whole paragraph; empty when Word could not place the note. */
  readonly text: string;
  readonly mark: number;
  /** The sentence the mark belongs to, in `text`. */
  readonly sentence: Span;
  /** That sentence from the mark before this one, so each note answers for its own words. */
  readonly stretch: Span;
}

export const UNCLEAR: PartResult = { outcome: "unclear", differences: [] };
export const MATCHES: PartResult = { outcome: "matches", differences: [] };
export const differs = (...differences: NoteDifference[]): PartResult => ({
  outcome: "differs",
  differences,
});

/** Items found in part of the paragraph, with their places in the whole of it. */
export function inSpan<T extends Span>(text: string, span: Span, find: (part: string) => T[]): T[] {
  return find(text.slice(span.start, span.end)).map((item) => ({
    ...item,
    start: item.start + span.start,
    end: item.end + span.start,
  }));
}

const COMMON = new Set(
  "a an and are as at be been by for from had has have in into is it its of on or that the their there these they this to was were which with day days week weeks month months year years hour hours".split(
    " ",
  ),
);

/** The words that carry meaning, in the singular, without figures. */
export function subjectOf(text: string): Set<string> {
  const words = text.toLowerCase().match(/\p{L}{3,}/gu) ?? [];
  return new Set(words.filter((word) => !COMMON.has(word)).map((word) => word.replace(/s$/u, "")));
}

export function shared(left: ReadonlySet<string>, right: ReadonlySet<string>): number {
  return [...left].filter((word) => right.has(word)).length;
}

const NUMBERED = /\b(\p{L}+)\s+(\d+[A-Z]?)\b/gu;

/** "Window 2" and "Window 3" are two things, however alike the rest is. */
function namesAnother(left: string, right: string): boolean {
  const names = (text: string): Map<string, string> => {
    const measured = [...figuresIn(text).filter(({ unit }) => unit !== ""), ...datesIn(text)];
    const labels = [...text.matchAll(NUMBERED)].filter(
      ({ index, 0: { length } }) =>
        !measured.some(({ start, end }) => start < index + length && index + length <= end),
    );
    return new Map(labels.map((m) => [(m[1] ?? "").toLowerCase(), m[2] ?? ""]));
  };
  const other = names(right);
  return [...names(left)].some(([word, n]) => other.has(word) && other.get(word) !== n);
}

/** At least two words in common, and more than half of the longer side's. */
export function sameSubject(left: string, right: string): boolean {
  if (namesAnother(left, right)) return false;
  const [a, b] = [subjectOf(left), subjectOf(right)];
  const common = shared(a, b);
  return common >= 2 && common * 2 > Math.max(a.size, b.size);
}
