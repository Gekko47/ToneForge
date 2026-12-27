/**
 * Citation pattern scanner (Batch 29 / W3.10a).
 *
 * Kept beside `citationVariants.ts` so each source file stays under the
 * 400-line cap. Pure deterministic regex scanning over one node's text; DOI
 * hits carry `skipUrlExemption` so the tally counts the presentation
 * form itself.
 */
import { scanLegalLabels } from "./legalLabels";
import type { VariantScanner, VariantScannerHitOptions } from "./types";

export const CITATION_GROUP = {
  authorDate: "citation:author-date",
  numeric: "citation:numeric",
  system: "citation:system",
  etAl: "citation:et-al",
  figureLabel: "citation:figure-label",
  tableLabel: "citation:table-label",
  sectionLabel: "citation:section-label",
  doi: "citation:doi",
} as const;

const AUTHOR_DATE_RE =
  /\((?:(\d{4}[a-z]?),\s*([A-Z][\p{L}'’.-]+(?:\s+et\s+al\.?)?(?:\s+(?:and|&)\s+[A-Z][\p{L}'’.-]+)?))\)|\(([A-Z][\p{L}'’.-]+(?:\s+et\s+al\.?)?(?:\s+(?:and|&)\s+[A-Z][\p{L}'’.-]+)?),\s*(\d{4}[a-z]?)\)|\(([A-Z][\p{L}'’.-]+(?:\s+et\s+al\.?)?(?:\s+(?:and|&)\s+[A-Z][\p{L}'’.-]+)?)\s+(\d{4}[a-z]?)\)|\b([A-Z][\p{L}'’.-]+(?:\s+et\s+al\.?)?)\s+\((\d{4}[a-z]?)\)/gu;
/** "[1992] 3 FC 42" is the year of a law report. */
const NUMERIC_SQUARE_RE = /\[(?!\s*(?:1[89]|20)\d\d\s*\])\s*\d+(?:\s*[,–-]\s*\d+)*\s*\]/gu;
/** "120 m²" is an area. */
const NUMERIC_SUPERSCRIPT_RE =
  /(?<![\d\s](?:m|cm|mm|km|ft))[\u2070\u00B9\u00B2\u00B3\u2074-\u2079]+/gu;
const ET_AL_RE = /\bet\s+al(\.)?/gu;
const FIGURE_LABEL_RE = /\b(Figure|Fig\.|Fig)(?=\s+\d)/gu;
const TABLE_LABEL_RE = /\b(Table|Tbl\.|Tbl)(?=\s+\d)/gu;
const SECTION_LABEL_RE = /\b(Section|s\.)(?=\s*\d)|(§)(?=\s*\d)/gu;
const DOI_RE = /(https?:\/\/(?:dx\.)?doi\.org\/|doi:\s*)10\.\d{4,9}\/\S+/giu;
/** "(May 2014)" is a date. */
const MONTH_RE =
  /^\(?(?:January|February|March|April|May|June|July|August|September|October|November|December|Spring|Summer|Autumn|Fall|Winter|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sept?|Oct|Nov|Dec)\b/u;

function authorDateForm(match: RegExpExecArray): string | null {
  if (match[1] !== undefined) return "year-first";
  if (match[4] !== undefined) return "paren-comma";
  // "the Building Safety Act 2022 (BSA 2022)" gives a short name, not an author.
  if (match[5] !== undefined) return /^\p{Lu}+$/u.test(match[5]) ? null : "paren-space";
  // "Smith (2020) found" is how a sentence names its source, whatever the house style is.
  return null;
}

type CitationEmit = (
  groupKey: string,
  formId: string,
  start: number,
  end: number,
  options?: VariantScannerHitOptions,
) => void;

function emitMatches(
  text: string,
  pattern: RegExp,
  groupKey: string,
  formOf: (match: RegExpExecArray) => string | null,
  emit: CitationEmit,
  hitOptions?: VariantScannerHitOptions,
): void {
  [...text.matchAll(pattern)].forEach((found) => {
    const start = found.index;
    if (start === undefined || found[0].length === 0) return;
    const formId = formOf(found);
    if (formId === null) return;
    if (hitOptions === undefined) emit(groupKey, formId, start, start + found[0].length);
    else emit(groupKey, formId, start, start + found[0].length, hitOptions);
  });
}

function scanCitationText(text: string, emit: CitationEmit): void {
  // Which referencing system each marker belongs to. Only square brackets count
  // as numbered: "(1)" is often a list marker and a superscript a unit. Whether an address
  // opens with http or https is the site's choice, so it is not compared.
  const isDate = (match: RegExpExecArray): boolean => MONTH_RE.test(match[0]);
  emitMatches(
    text,
    AUTHOR_DATE_RE,
    CITATION_GROUP.system,
    (match) => (isDate(match) ? null : "author-date"),
    emit,
  );
  // "[109] The sector …" is a paragraph number carried over from another document.
  const isMarker = (match: RegExpExecArray): string | null =>
    /[\p{L}\p{N}"”’'),;]\s*$/u.test(text.slice(Math.max(0, match.index - 4), match.index))
      ? "numeric"
      : null;
  emitMatches(text, NUMERIC_SQUARE_RE, CITATION_GROUP.system, isMarker, emit);
  emitMatches(
    text,
    AUTHOR_DATE_RE,
    CITATION_GROUP.authorDate,
    (match) => (isDate(match) ? null : authorDateForm(match)),
    emit,
  );
  emitMatches(text, NUMERIC_SQUARE_RE, CITATION_GROUP.numeric, () => "square", emit);
  emitMatches(text, NUMERIC_SUPERSCRIPT_RE, CITATION_GROUP.numeric, () => "superscript", emit);
  emitMatches(
    text,
    ET_AL_RE,
    CITATION_GROUP.etAl,
    (found) => (found[1] === "." ? "dotted" : "undotted"),
    emit,
  );
  emitMatches(
    text,
    FIGURE_LABEL_RE,
    CITATION_GROUP.figureLabel,
    (found) => {
      const token = found[1] ?? "";
      if (token === "Figure") return "figure";
      if (token === "Fig.") return "fig-dot";
      if (token === "Fig") return "fig";
      return null;
    },
    emit,
  );
  emitMatches(
    text,
    TABLE_LABEL_RE,
    CITATION_GROUP.tableLabel,
    (found) => {
      const token = found[1] ?? "";
      if (token === "Table") return "table";
      if (token === "Tbl.") return "tbl-dot";
      if (token === "Tbl") return "tbl";
      return null;
    },
    emit,
  );
  emitMatches(
    text,
    SECTION_LABEL_RE,
    CITATION_GROUP.sectionLabel,
    (found) => {
      if (found[2] === "§") return "section-sign";
      const token = found[1] ?? "";
      if (token === "Section") return "section";
      if (token === "s.") return "s-dot";
      return null;
    },
    emit,
  );
  emitMatches(
    text,
    DOI_RE,
    CITATION_GROUP.doi,
    (found) => (found[1]?.toLowerCase().startsWith("http") === true ? "doi-url" : "doi-prefix"),
    emit,
    { skipUrlExemption: true },
  );
  scanLegalLabels(text, emit);
}

/** The registered citation scanner. */
export const CITATION_SCANNER: VariantScanner = {
  family: "citation",
  scan(text, emit) {
    scanCitationText(text, emit);
  },
};
