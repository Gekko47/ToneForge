import type { SectionFunction } from "../../structure/types";

/**
 * Section functions a heading can resolve to. `unknown` and `mixed` are
 * classification outcomes, not lexical targets.
 */
export type ClassifiableSectionFunction = Exclude<SectionFunction, "unknown" | "mixed">;

export interface HeadingPattern {
  readonly function: ClassifiableSectionFunction;
  readonly source: string;
  readonly pattern: RegExp;
  readonly requiresDocumentEnd: boolean;
}

function headingPattern(
  target: ClassifiableSectionFunction,
  source: string,
  requiresDocumentEnd = false,
): HeadingPattern {
  return {
    function: target,
    source,
    pattern: new RegExp(`^(?:${source})(?=$|[^A-Za-z0-9])`, "i"),
    requiresDocumentEnd,
  };
}

/**
 * Ordered, anchored, case-insensitive heading lexicons. Every pattern is
 * compiled once at module scope; nothing here is built inside a classifier
 * call. `references` only matches at the document end because a mid-document
 * "Reference data" or "References to the contract" heading is not a reference
 * list.
 */
export const HEADING_PATTERNS: readonly HeadingPattern[] = Object.freeze([
  headingPattern(
    "title_cover",
    "title(?:\\s+(?:page|sheet))?|cover(?:\\s+(?:page|sheet))?|front cover|document title",
  ),
  headingPattern(
    "executive_summary",
    "executive summary|summary(?: of opinion)?|abstract|synopsis",
  ),
  headingPattern(
    "introduction",
    "introduction|introductory (?:remarks|section|summary|note)|purpose(?: and scope)?|scope(?: and purpose)?|aims? and objectives?|scope of the report",
  ),
  headingPattern(
    "instructions",
    "instructions?|terms of reference|letter of instruction|scope of work|commissioning (?:letter|instructions?)",
  ),
  headingPattern(
    "background",
    "background|context|context and background|background and context|project background|case background|factual background",
  ),
  headingPattern(
    "chronology",
    "chronology|chronological (?:summary|account|overview|record)|timeline|time line|sequence of events|events? chronology|key (?:events?|dates?)|history|historical background|project history",
  ),
  headingPattern(
    "methodology",
    "methodology|methods?|method of analysis|approach|analytical approach|basis of (?:analysis|assessment|review)|review methodology|our approach",
  ),
  headingPattern(
    "evidence_considered",
    "evidence(?: considered| reviewed| submitted| available| base)?|materials? (?:considered|reviewed)|information considered|documents reviewed|material reviewed",
  ),
  headingPattern(
    "analysis",
    "analysis|data analysis|detailed analysis|critical analysis|technical analysis|substantive analysis|assessment|evaluation|considerations?|review of (?:the )?(?:evidence|documents|material)|examination",
  ),
  headingPattern(
    "findings",
    "findings?|key findings|principal findings|main findings|findings of fact|observations|results?|outcomes?",
  ),
  headingPattern(
    "discussion",
    "discussion|general discussion|discussion of (?:the )?(?:findings|results|evidence)|commentary|interpretation|implications|significance|comments",
  ),
  headingPattern(
    "opinion",
    "opinion|expert opinion|professional opinion|opinion of (?:the )?(?:author|expert|reviewer)|conclusion(?:s)? and opinion",
  ),
  headingPattern(
    "limitations_assumptions",
    "limitations?|limits?|assumptions?|qualifications?|reservations?|caveats?|uncertaint(?:y|ies)|limitations? and assumptions?|assumptions? and limitations?|qualifications? and assumptions?|scope limitations?",
  ),
  headingPattern(
    "conclusions",
    "conclusions?|summary of conclusions|concluding (?:remarks|summary|comments)|conclusions? drawn|final conclusions?|overall conclusions?",
  ),
  headingPattern(
    "recommendations",
    "recommendations?|recommended (?:actions?|changes?|next steps?)|recommendations? for action|next steps|action plan|proposals? for action",
  ),
  headingPattern(
    "responses_to_questions",
    "responses? to (?:the )?questions|answers? to (?:the )?questions|questions? and (?:answers?|responses?)|questions? (?:considered|raised|posed)|responses? to (?:the )?terms of reference",
  ),
  headingPattern(
    "appendices",
    "appendix|appendices|annex(?:es)?|annexures?|attachments?|schedules?|exhibits?|supporting (?:material|information|documents?)|supplementary (?:material|information)",
  ),
  headingPattern(
    "references",
    "references?|bibliography|works? cited|sources? cited|reference list|documents? considered|table of authorities|cases? cited|legislation cited|authorities|sources?",
    true,
  ),
  headingPattern(
    "tables_data",
    "tables?(?!\\s+of\\s+contents)|data\\s+(?:tables?|appendix|appendices|summary|sets?|sources?|sheets?)|figures?(?:\\s+and\\s+tables?)?|list of (?:tables?|figures?)|statistics?|financial (?:data|statements?)|quantum",
  ),
]);

/**
 * Leading numbering forms: `Section 2:`, `Part 4 -`, `1.`, `1.1.2.`, `(1)`,
 * `(a)`, `A.`, and a bare `2 Background`. A year such as `2024 Review` is kept.
 */
const NUMBERING_PREFIX =
  /^(?:(?:section|part)\s+\d+(?:\.\d+)*\s*(?:[.:)\-–—]\s*)?|\(?\d+(?:\.\d+)+\)?[.:)\-–—]?\s*|\(?\d+[.):]\s*|\d{1,2}\s+(?=[A-Za-z])|\([A-Za-z0-9]+\)\s*|[A-Za-z][.)]\s+)/i;

const WHITESPACE = /\s+/g;
const TRAILING_PUNCTUATION = /[\s.:;,–—-]+$/;

/** Strips every leading numbering form, repeating for stacked prefixes. */
export function stripLeadingNumbering(title: string): string {
  let current = title.trim();
  let previous = "";
  while (current.length > 0 && current !== previous) {
    previous = current;
    current = current.replace(NUMBERING_PREFIX, "").trimStart();
  }
  return current;
}

/** "My instructions" and "The chronology" are the same headings without the first word. */
const LEADING_WORD = /^(?:the|my)\s+/i;

/** Numbering stripped, whitespace collapsed, trailing punctuation removed. */
export function normalizeHeading(title: string): string {
  return stripLeadingNumbering(title)
    .replace(WHITESPACE, " ")
    .trim()
    .replace(TRAILING_PUNCTUATION, "");
}

export interface HeadingMatchOptions {
  readonly atDocumentEnd: boolean;
}

export interface HeadingMatch {
  readonly function: ClassifiableSectionFunction;
  readonly source: string;
}

/** Returns every function whose heading pattern matches the normalised title. */
export function matchHeadingPatterns(title: string, options: HeadingMatchOptions): HeadingMatch[] {
  const normalized = normalizeHeading(title).replace(LEADING_WORD, "");
  if (normalized.length === 0) return [];
  const matches: HeadingMatch[] = [];
  for (const entry of HEADING_PATTERNS) {
    if (entry.requiresDocumentEnd && !options.atDocumentEnd) continue;
    if (entry.pattern.test(normalized)) {
      matches.push({ function: entry.function, source: entry.source });
    }
  }
  return matches;
}
