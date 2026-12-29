/**
 * Closed vocabularies for S2 capitalisation consistency (Batch 24 / R:B2.4).
 *
 * The stop-word list keeps common function words out of recurring-term
 * findings; the definition patterns recognise the four R:B2.4 definition forms.
 */
export const PAREN_PATTERNS: readonly RegExp[] = [
  /\(\s*(?:the\s+)?"([^"\n\r]{1,80})"\s*\)/gu,
  /\(\s*(?:the\s+)?\u201c([^\u201d\n\r]{1,80})\u201d\s*\)/gu,
];

export const MEANS_PATTERNS: readonly RegExp[] = [
  /"([^"\n\r]{1,80})"\s+means\b/gu,
  /\u201c([^\u201d\n\r]{1,80})\u201d\s+means\b/gu,
];

/** Closed function-word list: casing variation there is noise, not a term. */
export const STOP_WORDS: ReadonlySet<string> = new Set([
  "a",
  "an",
  "and",
  "are",
  "as",
  "at",
  "be",
  "been",
  "being",
  "but",
  "by",
  "can",
  "could",
  "did",
  "do",
  "does",
  "for",
  "from",
  "had",
  "has",
  "have",
  "he",
  "her",
  "his",
  "i",
  "if",
  "in",
  "into",
  "is",
  "it",
  "its",
  "may",
  "might",
  "must",
  "no",
  "not",
  "of",
  "on",
  "or",
  "our",
  "shall",
  "she",
  "should",
  "so",
  "such",
  "than",
  "that",
  "the",
  "their",
  "then",
  "these",
  "they",
  "this",
  "those",
  "to",
  "was",
  "we",
  "were",
  "will",
  "with",
  "would",
  "you",
]);

/** A capitalised word, then "plc", "ltd" or "llp": a company's name ends there. */
const COMPANY_SUFFIX = /(?<=(\p{Lu}[\p{L}'’&.-]*)\)?[ \u00a0])(?:plc|ltd|llp)(?![\p{L}-])/gu;
/** "The plc cabinet" and "Each plc" name no company. */
const DETERMINERS = new Set([
  "a",
  "an",
  "the",
  "each",
  "every",
  "one",
  "any",
  "our",
  "both",
  "new",
]);

export function companySuffixRanges(text: string): { start: number; end: number }[] {
  return [...text.matchAll(COMPANY_SUFFIX)]
    .filter(([, before = ""]) => {
      const word = before.toLowerCase();
      return !STOP_WORDS.has(word) && !DETERMINERS.has(word);
    })
    .map((match) => ({ start: match.index, end: match.index + match[0].length }));
}
