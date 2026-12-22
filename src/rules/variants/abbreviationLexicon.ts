/**
 * Closed vocabulary and token helpers for S3 abbreviation consistency (Batch 25).
 *
 * The definition parser has no POS tagger: a closed connector list allows words
 * such as `of` and `the` inside an expansion and trims them from its start, and
 * a closed clause-stop list ends a backwards scan at a verb or pronoun. Pure and
 * node-local.
 */
export interface WordToken {
  readonly start: number;
  readonly end: number;
  readonly text: string;
}

export interface ExpansionRange {
  readonly start: number;
  readonly end: number;
  readonly text: string;
}

export const WORD_PATTERN = /[\p{L}][\p{L}'’\-]*/gu;
const ABBREVIATION_PATTERN = /^[A-Z][A-Z0-9&./-]*$/u;
const EXPANSION_WORD_PATTERN = /^[\p{L}][\p{L}'’\-]*$/u;
const WHITESPACE_GAP_PATTERN = /^\s+$/u;
const AMPERSAND_GAP_PATTERN = /^\s*&\s*$/u;

/** Closed connector list: allowed inside an expansion and trimmed from its start. */
export const CONNECTORS: ReadonlySet<string> = new Set([
  "a",
  "an",
  "the",
  "of",
  "for",
  "and",
  "or",
  "nor",
  "on",
  "in",
  "to",
  "at",
  "by",
  "with",
  "from",
  "as",
  "per",
  "via",
  "into",
  "onto",
  "upon",
  "about",
  "between",
  "among",
  "during",
  "before",
  "after",
  "under",
  "over",
  "above",
  "below",
  "de",
  "la",
  "le",
  "van",
  "von",
  "du",
  "da",
  "el",
  "&",
]);

/** Closed clause-boundary list used only to stop a backwards expansion scan. */
export const CLAUSE_STOP_WORDS: ReadonlySet<string> = new Set([
  "we",
  "our",
  "ours",
  "you",
  "your",
  "yours",
  "they",
  "their",
  "theirs",
  "it",
  "its",
  "he",
  "she",
  "his",
  "her",
  "him",
  "them",
  "this",
  "that",
  "these",
  "those",
  "am",
  "is",
  "are",
  "was",
  "were",
  "be",
  "been",
  "being",
  "has",
  "have",
  "had",
  "do",
  "does",
  "did",
  "can",
  "may",
  "might",
  "must",
  "should",
  "would",
  "could",
  "will",
  "shall",
  "use",
  "uses",
  "used",
  "using",
  "define",
  "defines",
  "defined",
  "mean",
  "means",
  "meant",
  "call",
  "calls",
  "called",
  "know",
  "known",
  "see",
  "saw",
  "seen",
  "refer",
  "refers",
  "referred",
  "if",
  "when",
  "while",
  "which",
  "who",
  "whom",
  "whose",
  "where",
  "also",
  "then",
  "than",
  "so",
  "because",
  "not",
  "no",
  "but",
  "yet",
]);

/** Normalised expansion used for competing-expansion comparison. */
export function normaliseExpansion(text: string): string {
  return text.trim().toLowerCase().replace(/\s+/gu, " ");
}

/** Normalised abbreviation key used for grouping. */
export function normaliseAbbreviation(text: string): string {
  return text.trim();
}

export function tokenizeWords(text: string): WordToken[] {
  const tokens: WordToken[] = [];
  for (const match of text.matchAll(WORD_PATTERN)) {
    const start = match.index;
    if (start === undefined) continue;
    tokens.push({ start, end: start + match[0].length, text: match[0] });
  }
  return tokens;
}

export function isAbbreviation(text: string): boolean {
  if (!ABBREVIATION_PATTERN.test(text)) return false;
  return text.replace(/[^A-Z]/gu, "").length >= 2;
}

export function isConnector(text: string): boolean {
  return CONNECTORS.has(text.toLowerCase());
}

export function isExpansionGap(gap: string): boolean {
  return WHITESPACE_GAP_PATTERN.test(gap) || AMPERSAND_GAP_PATTERN.test(gap);
}

function gapsValid(text: string, tokens: readonly WordToken[]): boolean {
  return tokens.slice(1).every((token, index) => {
    const previous = tokens[index];
    return previous !== undefined && isExpansionGap(text.slice(previous.end, token.start));
  });
}

/**
 * Either every word starts lower case, every content word starts upper case, or
 * the sentence-case shape (first upper, remaining lower). Mixed shapes such as
 * "see Appendix" are rejected because they are ordinary parentheticals.
 */
function shapeMatches(tokens: readonly WordToken[]): boolean {
  const content = tokens.filter((token) => !isConnector(token.text));
  if (content.length === 0) return false;
  const upper = content.map((token) => /^\p{Lu}/u.test(token.text));
  const allUpper = upper.every(Boolean);
  const allLower = upper.every((flag) => !flag);
  const sentence = (upper[0] ?? false) && upper.slice(1).every((flag) => !flag);
  return allUpper || allLower || sentence;
}

export function buildExpansion(text: string, tokens: readonly WordToken[]): ExpansionRange | null {
  let startIndex = 0;
  while (startIndex < tokens.length) {
    const token = tokens[startIndex];
    if (token === undefined || !isConnector(token.text)) break;
    startIndex += 1;
  }
  const kept = tokens.slice(startIndex);
  if (kept.length < 2 || kept.length > 6) return null;
  const last = kept[kept.length - 1];
  if (last === undefined || isConnector(last.text)) return null;
  if (!kept.every((token) => EXPANSION_WORD_PATTERN.test(token.text))) return null;
  if (!gapsValid(text, kept) || !shapeMatches(kept)) return null;
  const first = kept[0];
  if (first === undefined) return null;
  return { start: first.start, end: last.end, text: text.slice(first.start, last.end) };
}
