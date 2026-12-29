/** The title the text gives an exhibit, on either side of its number. */
import type { Exhibit } from "./sources";

/** Words that name a kind of document, as the last word of a title. */
const TITLE_KIND = new Set(
  "agreement certificate contract diary drawing email invoice letter log memo minutes notice photograph plan programme quotation register report schedule sheet specification statement survey valuation".split(
    " ",
  ),
);
/** Words that show the text is pointing into the document, not naming it. */
const NOT_A_TITLE =
  /(?:^|\s)(?:of|which|that|who|by|in|at|on|to|from|with|kept|same|page|paragraph|copy|extract|first|second|third|last)(?=\s|$)/iu;
const WORDS = String.raw`((?:(?!the\s)[\p{L}'’-]+\s+){0,3}(?!the\s)[\p{L}'’-]+)`;
/** "Exhibit HN-2, the lift log,", "is the lift log", "(the lift log)". */
const AFTER = [
  /^\s*,\s+the\s+((?:[\p{L}'’-]+\s+){0,5}[\p{L}'’-]+)\s*,/u,
  new RegExp(String.raw`^\s+is\s+the\s+${WORDS}(?=\s*(?:[.,;]|$))`, "u"),
  new RegExp(String.raw`^\s*\(\s*the\s+${WORDS}\s*\)`, "u"),
];
/** "The lift log (Exhibit HN-2)" and "the lift log at Exhibit HN-2". */
const BEFORE = new RegExp(String.raw`\b[Tt]he\s+${WORDS}\s*(?:\(\s*|\s+at\s+)$`, "u");

/** "The date of the log" and "a defect listed in the schedule" may name something else. */
const NESTED = /(?<!\b(?:recorded|shown|noted|stated|set out)\s)\b(?:of|in|on|from)\s+$/iu;

/** A diary and a daily record are a log. */
const oneKind = (title: string): string => title.replace(/\b(?:daily record|diary)\b/gu, "log");
const wordsOf = (title: string): string[] =>
  (oneKind(title.toLowerCase()).match(/\p{L}+/gu) ?? []).map((word) =>
    TITLE_KIND.has(word) ? word : word.replace(/s$/u, ""),
  );

export interface GivenTitle {
  readonly title: string;
  readonly start: number;
  readonly end: number;
}

/** Each title the text puts beside this exhibit, with the span of the two together. */
export function givenTitles(text: string, use: Exhibit): GivenTitle[] {
  const after = text.slice(use.end);
  const found = AFTER.flatMap((pattern) => {
    const title = pattern.exec(after)?.[1];
    if (title === undefined) return [];
    const end = use.end + after.indexOf(title) + title.length;
    return [{ title, start: use.start, end }];
  });
  const before = BEFORE.exec(text.slice(0, use.start));
  if (before !== null && !NESTED.test(text.slice(0, before.index))) {
    found.push({ title: before[1] ?? "", start: before.index, end: use.end });
  }
  return found;
}

/** Whether two titles name different kinds of document and share no word. */
export function otherTitle(here: string, listed: string): boolean {
  if (NOT_A_TITLE.test(here)) return false;
  const [one, two] = [wordsOf(here), wordsOf(listed)];
  const [kind, other] = [one.at(-1) ?? "", two.at(-1) ?? ""];
  if (!TITLE_KIND.has(kind) || !TITLE_KIND.has(other)) return false;
  return !one.some((word) => two.includes(word));
}
