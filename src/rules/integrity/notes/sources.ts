/** Which document a passage names: what it is, its date, its reference and its exhibit. */
import type { Span } from "../referencePatterns";
import { datesIn, type NoteDate } from "./figures";

export interface NamedDocument extends Span {
  /** "letter", "invoice"; the last word that says what kind of document it is. */
  readonly noun: string;
  readonly date: NoteDate | null;
  /** "1043" in "Invoice No. 1043". */
  readonly reference: string | null;
}

export interface Exhibit extends Span {
  readonly raw: string;
  /** Without spaces and hyphens: JS1/45. */
  readonly key: string;
}

const NOUN =
  "letter|e-?mail|report|invoice|minutes?|programme|certificate|notice|drawing|agreement|contract|instruction|statement|record|diary|memo(?:randum)?|valuation|schedule of works|specification|order|application|variation|quotation|submission|judgment|transcript";
const NOUNS = new RegExp(`\\b(${NOUN})s?\\b`, "giu");
const REFERENCE =
  /^\s*(?:[Nn]o\.?|[Nn]umber|[Rr]ef\.?|[Rr]eference|#)?\s*:?\s*((?=[\p{L}\p{N}/-]*\d)[\p{Lu}\d][\p{L}\p{N}]*(?:[-/][\p{L}\p{N}]+)*)/u;
/** "Exhibit RT-1", "tab 4", "[KR-4]"; a coded one, "Exhibit ZQ-L-033", is read whole. */
const EXHIBIT =
  /\b(?:exhibit|exh\.?|tab)\s+((?:[A-Z]{1,5}-){0,2}(?:[A-Z]{1,5}[-\s]?)?\d+(?:[/.]\d+)*[A-Z]?|[A-Z]{1,5}\d*)(?![\p{L}\p{N}])|\[((?:[A-Z]{1,5}-){0,2}[A-Z]{1,5}[-\s]?\d+(?:[/.]\d+)*)\]/giu;
/** The date and reference of a document stand close to its name. */
const REACH = 80;
/**
 * The only lower-case words that may stand between a document and its own date. "Dated"
 * joins them; "shows completion on" or "received" makes it the date of something else.
 */
const JOINS = new Set(
  "a an and at between by date dated for from head in issue issued letter meeting no number of office on page para prepared progress ref reference rev revision sent signed site the to".split(
    " ",
  ),
);
/** Documents cited by author, case name or address instead of by kind. */
const PUBLISHED =
  /\bhttps?:\/\/|\bdoi\b|\bISBN\b|\b\p{Lu}[\p{L}'’-]+(?: (?:and|&) \p{Lu}[\p{L}'’-]+| et al\.?)?,? \((?:19|20)\d\d[a-z]?\)|\(\p{Lu}[\p{L}'’-]+(?: (?:and|&) \p{Lu}[\p{L}'’-]+| et al\.?)?,? (?:19|20)\d\d[a-z]?\)|\b\p{Lu}[\p{L}'’&. -]+ v\.? \p{Lu}|\[(?:19|20)\d\d\]/u;
/** "Report", "statement" and similar also name this report, or nothing in particular. */
const THIS_DOCUMENT = /\b(?:this|my|the present)\s+(?:\p{L}+\s+)?$/iu;

export function exhibitsIn(text: string): Exhibit[] {
  return [...text.matchAll(EXHIBIT)].map((match) => ({
    raw: match[0],
    key: (match[1] ?? match[2] ?? "").replace(/[-\s]/gu, "").toUpperCase(),
    start: match.index,
    end: match.index + match[0].length,
  }));
}

const joined = (gap: string): boolean =>
  (gap.match(/(?<![\p{L}\p{N}])\p{Ll}[\p{L}'\u2019]*/gu) ?? []).every((word) => JOINS.has(word));

export function documentsIn(text: string): NamedDocument[] {
  const dates = datesIn(text);
  const nouns = [...text.matchAll(NOUNS)].filter(
    (match) => !THIS_DOCUMENT.test(text.slice(Math.max(0, match.index - 30), match.index)),
  );
  return nouns.map((match, i) => {
    const start = match.index;
    const end = start + match[0].length;
    const next = nouns[i + 1]?.index ?? text.length;
    const previous = nouns[i - 1];
    const floor = previous === undefined ? 0 : previous.index + previous[0].length;
    const clear = (from: number, to: number): boolean =>
      to - from <= REACH &&
      joined(text.slice(from, to)) &&
      !/[;]|[.](?=\s+\p{Lu})/u.test(text.slice(from, to));
    const after = dates.find((d) => d.start >= end && d.start < next && clear(end, d.start));
    // "the 12 March 2021 letter": only what stands right before it.
    const before = dates.find((d) => d.end > floor && d.end <= start && start - d.end <= 12);
    const reference = REFERENCE.exec(text.slice(end, end + 40));
    const referenceAt = end + (reference?.[0].length ?? 0) - (reference?.[1]?.length ?? 0);
    const isDate = dates.some((d) => referenceAt >= d.start && referenceAt < d.end);
    return {
      noun: (match[1] ?? "")
        .toLowerCase()
        .replace("e-mail", "email")
        .replace(/^minute$/u, "minutes"),
      date: before ?? after ?? null,
      // "Annual Report 2009" gives a year, not a number.
      reference:
        isDate || /^(?:19|20)\d{2}$/u.test(reference?.[1] ?? "")
          ? null
          : (reference?.[1]?.toUpperCase() ?? null),
      start,
      end,
    };
  });
}

/** A book, a case or a web page, which has no exhibit number or date to compare. */
export const namesPublished = (text: string): boolean => PUBLISHED.test(text);

/** Whether a note names where something came from. */
export function namesSource(text: string): boolean {
  if (namesPublished(text)) return true;
  const exhibit = exhibitsIn(text).length > 0;
  return documentsIn(text).some(
    ({ date, reference }) => date !== null || reference !== null || exhibit,
  );
}
