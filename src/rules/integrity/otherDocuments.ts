/**
 * Whether a reference points into another document.
 *
 * A report cites paragraphs of contracts, statutes, pleadings and other experts' reports
 * far more often than its own. The words on either side usually say which; when they name
 * any other document, the reference is not checked.
 */
const DOCUMENT =
  "act|addendum|affidavit|agreement|annex|award|bible|code|conditions|contract|convention|decision|declaration|decree|deed|defence|directions?|directive|exhibit|guidance|guidelines?|judgment|law|lease|letter|manual|memorandum|memorial|module|notice|order|plan|pleadings?|procedure|protocol|regulations?|reply|report|rules|specification|standard|statement|statute|sub-?contract|submissions?|terms|treaty|volume";
const BEFORE = new RegExp(
  `(?<!\\bthis\\s)\\b(?:${DOCUMENT}|art(?:icle|\\.)|chapter)(?!\\p{L})(?:\\s+Nos?\\.\\s*\\d+)?[^.;]{0,12}$`,
  "iu",
);
/** "the Expert Report of Ada Vance at paragraph". */
const TITLE_BEFORE = /\b(?:Report|Statement|Award|Memorial|Letter|Judgment)\b[^.;]{0,45}\bat\s$/u;
const MONTH =
  "January|February|March|April|May|June|July|August|September|October|November|December";
/** "Building Safety Act 2022, section", "Harlow (2014), Table". */
const YEAR_BEFORE = new RegExp(
  `(?<!\\p{L})(?!(?:${MONTH})\\s)\\p{Lu}[\\p{L}’'.&]*\\s\\(?(?:19|20)\\d\\d\\)?[^.;]{0,12}$`,
  "u",
);
/** "(C-0066, Section", "RT-4 at paragraph". */
const CODE_BEFORE = /(?<![\p{L}\p{N}])\p{Lu}{1,5}-\d+[^.;]{0,20}$/u;
/** "Dr Vance’s paragraph", "her section". */
const OWNER_BEFORE = /(?:\p{Lu}\p{L}+(?:['’]s|s['’])|\b(?:his|her|their|its))\s+(?:\p{Ll}+\s+)?$/u;

/** Whether the words just before a reference name another document. */
export function followsAnotherDocument(text: string, start: number): boolean {
  const before = text.slice(Math.max(0, start - 60), start);
  return [BEFORE, TITLE_BEFORE, YEAR_BEFORE, CODE_BEFORE, OWNER_BEFORE].some((pattern) =>
    pattern.test(before),
  );
}

/** ", 4.3 and 5(b)": the rest of a list of numbers. */
const MORE_NUMBERS =
  /^(?:\s*(?:\([\p{L}\d]{1,4}\)|(?:,\s*(?:and\s+|or\s+)?|and\s+|or\s+|to\s+|&\s*|[-–—]\s*)\(?\d[\d.]*\)?(?![\p{L}\d])))+/u;
const OWNER_AFTER = new RegExp(
  `^[\\s,)]*(?:of|in|to|from|under|at)\\s+(?:my|our|his|her|their|its|that|those|these|each|both|an?other)\\b`,
  "iu",
);
const NAMED_AFTER = new RegExp(
  `^[\\s,)]*(?:of|in|to|from|under)\\s+(?:the|an?)\\s+(?:\\p{L}+\\s+){0,2}(?:${DOCUMENT})\\b`,
  "iu",
);
/** "Section 238 ICCP", "section 14 CPR". */
const CODE_AFTER = /^\s+\p{Lu}[\p{L}.]*\p{Lu}\p{L}*(?!\p{L})/u;
const EDGES = /^[("'“‘[{]+|[.,;:!?)\]}"'”’]+$/gu;

/** Whether the words just after a reference name another document. */
export function isExternalReference(text: string, end: number): boolean {
  const following = text.slice(end, end + 160);
  const rest = following.slice(MORE_NUMBERS.exec(following)?.[0].length ?? 0);
  if ([OWNER_AFTER, NAMED_AFTER, CODE_AFTER].some((pattern) => pattern.test(rest))) return true;
  const tokens = rest
    .trimStart()
    .split(/\s+/u)
    .slice(0, 5)
    .map((token) => token.replace(EDGES, ""));
  return tokens.slice(0, 3).some((token, index) => {
    const next = tokens[index + 1] ?? "";
    const isCapital = (word: string): boolean => /^\p{Lu}/u.test(word);
    if (/^of$/iu.test(token)) return next.toLowerCase() === "the" || isCapital(next);
    return (
      /^in$/iu.test(token) && next.toLowerCase() === "the" && isCapital(tokens[index + 2] ?? "")
    );
  });
}
