/**
 * Codes are learnt from the list: how their groups of letters and digits are joined, and
 * what they begin with. A token built the same way is a citation with no word before it.
 */
import type { ReadableText } from "../../reportPlace";

/** "PV-N-010" is letters, letters and digits joined by hyphens: "A-A-9". */
const shapeOf = (code: string): string => code.replace(/[A-Z]+/gu, "A").replace(/\d+/gu, "9");
const groupsOf = (code: string): string[] => code.match(/[A-Z]+/gu) ?? [];
const TOKEN = /(?<![\p{L}\p{N}/.-])[A-Z]{1,5}(?:[-/.](?:[A-Z]{1,5}|\d+)|\d+)+(?![\p{L}\p{N}])/gu;
/** "Type (PV-N-900)" names a thing, not a document. */
const THING =
  /\b(?:type|model|room|door|grid|zone|part|product|component|serial|plot|unit|size|grade|panel)\s+(?:(?:no|ref)\.?\s+)?[([]?\s*$/iu;

/** Whether the words before a code say it names a thing. */
export const namesThing = (before: string): boolean => THING.test(before);

export interface CodeUse {
  readonly entry: ReadableText;
  readonly start: number;
  readonly end: number;
  readonly raw: string;
}

/** Tokens in the text built like a listed code, with the same first group. */
export function shapedUses(listed: readonly string[], text: readonly ReadableText[]): CodeUse[] {
  const shapes = new Set(listed.map(shapeOf));
  const firsts = new Set(listed.map((code) => groupsOf(code)[0]));
  // A middle group the list does not have may be a room or a door, so it needs the word.
  const middles = new Set(listed.flatMap((code) => groupsOf(code).slice(1)));
  return text.flatMap((entry) =>
    [...entry.text.matchAll(TOKEN)].flatMap((match): CodeUse[] => {
      const [raw] = match;
      const [first, ...rest] = groupsOf(raw);
      if (!shapes.has(shapeOf(raw)) || !firsts.has(first)) return [];
      if (rest.some((group) => !middles.has(group))) return [];
      if (namesThing(entry.text.slice(0, match.index))) return [];
      return [{ entry, start: match.index, end: match.index + raw.length, raw }];
    }),
  );
}
