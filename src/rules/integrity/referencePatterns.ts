/**
 * Closed patterns and pure label helpers for W3.11 internal reference integrity
 * (Batch 31 / D7).
 *
 * Every regex is module-scope; helpers only read strings and DTO spans. The
 * module stays inside `rules/`, so it imports core/domain types and
 * rules/protection only.
 */
import type { DocumentNode } from "../../core/domain/DocumentSnapshot";

export type TargetKind =
  "heading" | "appendix" | "schedule" | "figure" | "table" | "chart" | "plate";

export interface Span {
  readonly start: number;
  readonly end: number;
}

export interface TargetSpec extends Span {
  readonly kind: TargetKind;
  readonly key: string;
  readonly display: string;
}

export interface ReferenceLabel {
  readonly key: string;
  readonly display: string;
}

export const SUPPORTED_NODE_TYPES: ReadonlySet<string> = new Set([
  "heading",
  "caption",
  "paragraph",
  "listItem",
] satisfies readonly string[]);

export const REFERENCE_KINDS: readonly TargetKind[] = [
  "heading",
  "appendix",
  "schedule",
  "figure",
  "table",
  "chart",
];

export const KIND_NOUNS: Readonly<Record<TargetKind, string>> = {
  heading: "section numbers",
  appendix: "appendix labels",
  schedule: "schedule numbers",
  figure: "figure labels",
  table: "table labels",
  chart: "chart labels",
  plate: "plate labels",
};

const APPENDIX_HEADING_RE = /^(\s*)Appendix\s+([A-Za-z]|\d+)(?=[\s.:)\-\u2013\u2014]|$)/iu;
const SCHEDULE_HEADING_RE = /^(\s*)Schedule\s+(\d+)(?=[\s.:)\-\u2013\u2014]|$)/iu;
const PAREN_LETTER_HEADING_RE = /^(\s*)\(([A-Za-z])\)(?=[\s.:)]|$)/u;
const NUMERIC_HEADING_RE = /^(\s*)(\d+(?:\.\d+)*)\.?(?=\s|$|[):])/u;
const LETTER_HEADING_RE = /^(\s*)([A-Za-z])\.(?=\s|$)/u;
const CAPTION_TARGET_RE =
  /^(\s*)(Figure|Table|Chart|Plate)\s+((?:[A-Z]\.?)?\d+(?:\.\d+)*)(?![-\u2013]\d)(?=[\s.:)\-\u2013\u2014]|$)/iu;
/** A caption repeated because its table runs on is not a second caption. */
const CONTINUED_RE = /\bcont(?:inued|['\u2019]?d)?\b/iu;
export const REFERENCE_WORD_RE =
  /(?<![\p{L}\p{N}_])(sections?|paragraphs?|paras?\.?|clauses?|appendi(?:x|ces)|schedules?|figures?|tables?|charts?)(?![\p{L}\p{N}_])/giu;
const CONNECTOR_RE = /^\s*(to|and|[\u2013\u2014-])\s*/iu;
const NUMERIC_LABEL_RE = /^(\d+(?:\.\d+)*)/u;
const PAREN_LABEL_RE = /^\(([A-Za-z])\)(?![\p{L}\p{N}_])/u;
const LETTER_LABEL_RE = /^([A-Za-z])(?![\p{L}\p{N}_])/u;
const LABEL_CONTINUATION_RE = /[\p{L}\p{N}_]/u;
const NUMERIC_PARTS_RE = /^(.*\.)?(\d+)$/u;
const WHITESPACE_SPLIT_RE = /\s+/u;
const WHITESPACE_CHAR_RE = /\s/u;
const LEADING_PUNCT_RE = /^[("'“‘\[{]+/u;
const TRAILING_PUNCT_RE = /[.,;:!?)\]}"'”’]+$/u;
const CAPITALISED_RE = /^\p{Lu}/u;

export function sourceSpan(node: DocumentNode): Span | null {
  const source = node.sourceRange;
  const start = source?.startOffset;
  const end = source?.endOffset;
  if (start === undefined || end === undefined || end < start) return null;
  if (end - start < (node.text ?? "").length) return null;
  return { start, end };
}

export function overlaps(span: Span, start: number, end: number): boolean {
  return start < span.end && end > span.start;
}

export function overlapsQuoted(quotes: readonly Span[], start: number, end: number): boolean {
  return quotes.some((quote) => overlaps(quote, start, end));
}

function targetSpec(kind: TargetKind, display: string, start: number): TargetSpec {
  return {
    kind,
    key: display.toLowerCase(),
    display,
    start,
    end: start + display.length,
  };
}

function matchHeadingTarget(text: string): TargetSpec | null {
  const appendix = APPENDIX_HEADING_RE.exec(text);
  if (appendix !== null) {
    return targetSpec("appendix", appendix[2] ?? "", appendix[1]?.length ?? 0);
  }
  const schedule = SCHEDULE_HEADING_RE.exec(text);
  if (schedule !== null) {
    return targetSpec("schedule", schedule[2] ?? "", schedule[1]?.length ?? 0);
  }
  const parenLetter = PAREN_LETTER_HEADING_RE.exec(text);
  if (parenLetter !== null) {
    return targetSpec("heading", `(${parenLetter[2] ?? ""})`, parenLetter[1]?.length ?? 0);
  }
  const numeric = NUMERIC_HEADING_RE.exec(text);
  if (numeric !== null) {
    return targetSpec("heading", numeric[2] ?? "", numeric[1]?.length ?? 0);
  }
  const letter = LETTER_HEADING_RE.exec(text);
  if (letter !== null) {
    return targetSpec("heading", letter[2] ?? "", letter[1]?.length ?? 0);
  }
  return null;
}

function matchCaptionTarget(text: string): TargetSpec | null {
  const match = CAPTION_TARGET_RE.exec(text);
  if (match === null || CONTINUED_RE.test(text)) return null;
  const kind = (match[2] ?? "").toLowerCase() as TargetKind;
  const display = match[3] ?? "";
  return targetSpec(kind, display, (match[0]?.length ?? 0) - display.length);
}

export function extractTarget(type: "heading" | "caption", text: string): TargetSpec | null {
  return type === "heading" ? matchHeadingTarget(text) : matchCaptionTarget(text);
}

export function referenceWordInfo(raw: string): {
  readonly targetKind: TargetKind;
  readonly display: string;
} {
  const lower = raw.toLowerCase();
  if (lower.startsWith("para")) {
    return {
      targetKind: "heading",
      display: lower.endsWith(".") ? "Para." : "Paragraph",
    };
  }
  if (lower.startsWith("section")) return { targetKind: "heading", display: "Section" };
  if (lower.startsWith("clause")) return { targetKind: "heading", display: "Clause" };
  if (lower.startsWith("appendi")) return { targetKind: "appendix", display: "Appendix" };
  if (lower.startsWith("schedule")) return { targetKind: "schedule", display: "Schedule" };
  if (lower.startsWith("figure")) return { targetKind: "figure", display: "Figure" };
  if (lower.startsWith("table")) return { targetKind: "table", display: "Table" };
  return { targetKind: "chart", display: "Chart" };
}

function skipSpaces(text: string, start: number): number {
  let index = start;
  while (index < text.length && WHITESPACE_CHAR_RE.test(text.charAt(index))) index += 1;
  return index;
}

export function parseReferenceLabel(
  text: string,
  start: number,
  targetKind: TargetKind,
): { readonly label: ReferenceLabel; readonly end: number } | null {
  const position = skipSpaces(text, start);
  const rest = text.slice(position);
  const numericOnly =
    targetKind === "figure" ||
    targetKind === "table" ||
    targetKind === "chart" ||
    targetKind === "plate";
  const numeric = NUMERIC_LABEL_RE.exec(rest);
  if (numeric !== null) {
    const display = numeric[1] ?? "";
    if (!LABEL_CONTINUATION_RE.test(rest.charAt(display.length))) {
      return {
        label: { key: display.toLowerCase(), display },
        end: position + display.length,
      };
    }
  }
  if (numericOnly) return null;
  const paren = PAREN_LABEL_RE.exec(rest);
  if (paren !== null && targetKind === "heading") {
    const display = `(${paren[1] ?? ""})`;
    return {
      label: { key: display.toLowerCase(), display },
      end: position + (paren[0]?.length ?? 0),
    };
  }
  const letter = LETTER_LABEL_RE.exec(rest);
  if (letter !== null) {
    const display = letter[1] ?? "";
    return {
      label: { key: display.toLowerCase(), display },
      end: position + display.length,
    };
  }
  return null;
}

export function numericParts(
  display: string,
): { readonly prefix: string; readonly value: number } | null {
  const match = NUMERIC_PARTS_RE.exec(display);
  if (match === null) return null;
  return { prefix: match[1] ?? "", value: Number(match[2]) };
}

export function expandReferenceRange(
  first: { readonly label: ReferenceLabel; readonly end: number },
  second: { readonly label: ReferenceLabel; readonly end: number },
  connector: string,
): readonly ReferenceLabel[] {
  if (connector.toLowerCase() === "and") return [first.label, second.label];
  const firstNumeric = numericParts(first.label.display);
  const secondNumeric = numericParts(second.label.display);
  if (
    firstNumeric === null ||
    secondNumeric === null ||
    firstNumeric.prefix !== secondNumeric.prefix
  ) {
    return [first.label, second.label];
  }
  const distance = secondNumeric.value - firstNumeric.value;
  if (distance <= 0 || distance > 50) return [first.label, second.label];
  return Array.from({ length: distance + 1 }, (_unused, offset) => {
    const display = `${firstNumeric.prefix}${firstNumeric.value + offset}`;
    return { key: display.toLowerCase(), display };
  });
}

export function parseReferenceRange(
  text: string,
  first: { readonly label: ReferenceLabel; readonly end: number },
  targetKind: TargetKind,
): { readonly labels: readonly ReferenceLabel[]; readonly end: number } | null {
  const connector = CONNECTOR_RE.exec(text.slice(first.end));
  if (connector === null) return null;
  const second = parseReferenceLabel(text, first.end + connector[0].length, targetKind);
  if (second === null) return null;
  return {
    labels: expandReferenceRange(first, second, connector[1] ?? ""),
    end: second.end,
  };
}

const APPENDIX_START_RE = /^\s*(?:appendix|annex|schedule|exhibit)\b/iu;

/** Whether this heading starts an appendix, where numbering may begin again. */
export function startsAppendix(node: DocumentNode): boolean {
  return (
    APPENDIX_START_RE.test(node.numbering?.label ?? "") ||
    (node.type === "heading" && APPENDIX_START_RE.test(node.text ?? ""))
  );
}

/**
 * How this rule reads a node. Word gives a caption as a protected paragraph; its
 * number is read, and nothing here can change it.
 */
export function readAs(node: DocumentNode): string {
  return node.type === "paragraph" && node.protectionReason === "caption" ? "caption" : node.type;
}

const OTHER_DOCUMENT_RE =
  /(?<!\bthis\s)\b(?:act|agreement|contract|conditions|directions?|exhibit|guidance|judgment|letter|order|protocol|regulations?|report|statement|subcontract|sub-contract)\b[^.;]{0,12}$/iu;

/** Whether the words just before a reference name another document. */
export function followsAnotherDocument(text: string, start: number): boolean {
  return OTHER_DOCUMENT_RE.test(text.slice(Math.max(0, start - 60), start));
}

export function isExternalReference(text: string, end: number): boolean {
  const tokens = text
    .slice(end)
    .trimStart()
    .split(WHITESPACE_SPLIT_RE)
    .slice(0, 5)
    .map((token) => token.replace(LEADING_PUNCT_RE, "").replace(TRAILING_PUNCT_RE, ""));
  return tokens.slice(0, 3).some((token, index) => {
    const lower = token.toLowerCase();
    if (lower === "of") {
      const next = tokens[index + 1];
      return next !== undefined && (next.toLowerCase() === "the" || CAPITALISED_RE.test(next));
    }
    if (lower === "in") {
      return (
        tokens[index + 1]?.toLowerCase() === "the" && CAPITALISED_RE.test(tokens[index + 2] ?? "")
      );
    }
    return false;
  });
}
