/**
 * The parts of a statement that several figure checks compare: the part of the report it
 * comes from, the words for what is measured, and what limits it (a month, a place, a
 * basis, a party). Two statements are compared only where these can be read and agree.
 */

const NUMBERED = String.raw`(?:\s+(?:[A-Z]?\d+(?:\.\d+)*|[A-Z]\b))`;
const PART = String.raw`(?:(?:the|a|an|another)\s+)?(?:(?:separate|executive|closing|final|opening|main|cost|delay)\s+)?(?:(?:summary|conclusions?|narrative|analysis|tables?|schedule|paragraph|passage|body)${NUMBERED}?|(?:section|appendix)${NUMBERED})(?![\p{L}\p{N}])(?:\s+of\s+(?:the|this)\s+report)?`;
/** "Section 3 of the lease" is a part of something else. */
const PARTS = new RegExp(String.raw`(?<![\p{L}\p{N}])${PART}(?!\s+of\s)`, "giu");

export interface Stretch {
  readonly start: number;
  readonly end: number;
  readonly words: string;
}

export const partsIn = (text: string): Stretch[] =>
  [...text.matchAll(PARTS)].map((m) => ({
    start: m.index,
    end: m.index + m[0].length,
    words: m[0],
  }));

/** Words that carry no subject of their own: grammar, and saying where a value is given. */
const PLAIN = new Set(
  "a an the and but or nor whereas while yet however it its this that these those there here is are was were be been as at in on of to by for from with according only also then so therefore gives give given shows show shown states state stated says said records record recorded puts put lists listed reports reported appears appear totals total totalled combined figure figures amount amounts number sum value same report comes come came".split(
    " ",
  ),
);

/** "Closed", "closure" and "closing" are one word. */
const stemOf = (word: string): string =>
  word.replace(/(?<=\p{L}{3})(?:ures?|ings?|ions?|als?|ed|es|e|s)$/u, "");

/** The words that say what a clause is about. */
export function subjectWords(text: string): Set<string> {
  return new Set(
    (text.toLowerCase().match(/\p{L}{2,}/gu) ?? []).filter((w) => !PLAIN.has(w)).map(stemOf),
  );
}

const MONTHS =
  "january|february|march|april|may|june|july|august|september|october|november|december";
/** "May" alone is usually the verb, so a month needs "in" or a year beside it. */
const MONTH = new RegExp(
  String.raw`\b(?:(?:in|for|during|of)\s+(${MONTHS})|(${MONTHS})\s+\d{4})\b`,
  "giu",
);
const HEADER_MONTH = new RegExp(String.raw`\b(${MONTHS})\b`, "giu");
const PLACE =
  /\b(?:(?:first|second|third|fourth|ground|upper|lower|top|basement)[\s-]+(?:floor|phase|stage|fix)|(?:north|south|east|west|front|rear)(?:ern)?[\s-]+(?:wing|side|block|elevation)|(?:last|this|next)\s+(?:year|month|week|quarter))\b|\b(?:phase|block|stage|area|zone|level|plot|unit|house|flat|room|building|option)\s+(?:\d+[a-z]?|[a-z])\b/giu;
const BASIS: readonly (readonly [string, RegExp])[] = [
  ["budget", /\bbudget\w*\b/iu],
  ["quote", /\bquot(?:e|es|ed|ation|ations)\b/iu],
  ["tender", /\btender\w*\b/iu],
  ["estimate", /\b(?:estimat\w+|forecast\w*)\b/iu],
  ["invoice", /\binvoic\w+\b/iu],
  ["application", /\b(?:applied|application)\b/iu],
  ["paid", /\b(?:paid|payments?|certified)\b/iu],
];
const PARTY = /\b(?:claimant|claimed|claims|defendant|respondent|alleg\w+|contend\w+)\b/iu;

export const isPartys = (text: string): boolean => PARTY.test(text);

/** What a statement is limited to, as tags; a column header may name a month on its own. */
export function limitsOf(text: string, header = false): string {
  const months = [...text.matchAll(header ? HEADER_MONTH : MONTH)].map(
    (m) => `month:${(m[1] ?? m[2] ?? "").toLowerCase()}`,
  );
  const places = [...text.matchAll(PLACE)].map((m) => m[0].toLowerCase().replace(/[\s-]+/gu, " "));
  const bases = BASIS.filter(([, pattern]) => pattern.test(text)).map(([name]) => name);
  return [...new Set([...months, ...places, ...bases])].sort().join("|");
}
