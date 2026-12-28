/**
 * Labels a court follows to a source, and notes on quotations (ST-17, ST-21).
 *
 * Only the label is compared or changed. The number after it, and an exhibit's own
 * reference, are what the reader searches for, so they are reported and never altered.
 */
import { quotationsIn } from "../../shared/utils/quotations";
import { isSentenceInitial } from "./capitalisationText";
import type { VariantScannerHitOptions } from "./types";

type Emit = (
  groupKey: string,
  formId: string,
  start: number,
  end: number,
  options?: VariantScannerHitOptions,
) => void;

interface LabelGroup {
  readonly key: string;
  readonly name: string;
  readonly noun: string;
  readonly pattern: RegExp;
}

const NUMBER = String.raw`(?=[ \u00a0]+\(?[A-Z]{0,3}\d)`;
const label = (forms: string, after = NUMBER): RegExp =>
  new RegExp(`(?<![\\p{L}\\p{N}])(${forms})${after}`, "gu");

const LABELS: readonly LabelGroup[] = [
  {
    key: "citation:clause-label",
    name: "Clause labels",
    noun: "clause label",
    pattern: label(String.raw`[Cc]lause|[Cc]l\.?`),
  },
  {
    key: "citation:paragraph-label",
    name: "Paragraph labels",
    noun: "paragraph label",
    pattern: label(String.raw`[Pp]aragraph|[Pp]ara\.?`),
  },
  {
    key: "citation:appendix-label",
    name: "Appendix labels",
    noun: "appendix label",
    pattern: label(
      String.raw`[Aa]ppendix|[Aa]ppx?\.?`,
      String.raw`(?=[ \u00a0]+(?:\d|[A-Z](?![\p{L}])))`,
    ),
  },
  {
    key: "citation:exhibit-label",
    name: "Exhibit labels",
    noun: "exhibit label",
    pattern: label(
      String.raw`[Ee]xhibit|[Ee]xh\.?|Ex\.`,
      String.raw`(?=[ \u00a0]+[A-Z]{0,5}[- ]?\d)`,
    ),
  },
];

const EXHIBIT_REFERENCE = "citation:exhibit-reference:";
const EXHIBIT =
  /(?<![\p{L}\p{N}])(?:[Ee]xhibits?|[Ee]xh\.?|Ex\.)[ \u00a0]+([A-Z]{1,5})([- ]?)(\d+)/gu;
const REFERENCE_FORMS: Readonly<Record<string, string>> = {
  "": "joined",
  "-": "hyphenated",
  " ": "spaced",
};
const SEPARATORS: Readonly<Record<string, string>> = { joined: "", hyphenated: "-", spaced: " " };

const EMPHASIS = "citation:emphasis-note";
const EMPHASIS_NOTE =
  /[[(]\s*(?:(?:emphasis|underlining|italics|bold) (?:added|supplied|mine)|my emphasis|added emphasis)\s*[\])]/giu;
const SIC = "citation:sic-note";
const SIC_NOTE = /[[(]\s*sic\s*[\])]/giu;
const OMISSION = "citation:omission";
const OMISSION_MARK = /[[(]\s*(?:\.{3}|\. \. \.|…)\s*[\])]|\.{3}|\. \. \.|…/gu;

const QUOTATION_NOTES: Readonly<Record<string, readonly [name: string, noun: string]>> = {
  [EMPHASIS]: ["Notes that emphasis was added", "note that emphasis was added"],
  [SIC]: ["[sic] notes", "[sic] note"],
  [OMISSION]: ["Marks for omitted words", "mark for omitted words"],
};

/** These notes sit inside the quotation they are about, and are still the author's own. */
const WITHIN_QUOTES: VariantScannerHitOptions = { skipQuotedExemption: true };

/** Most paragraphs hold no label, and this is far quicker than the patterns above. */
const HAS_LABEL = /[Cc]l(?:ause|[.\s])|[Pp]ara|[Aa]pp(?:endix|x|[.\s])|[Ee]xh|Ex\./;

export function scanLegalLabels(text: string, emit: Emit): void {
  if (HAS_LABEL.test(text)) scanLabels(text, emit);
  scanQuotationNotes(text, emit);
}

function scanLabels(text: string, emit: Emit): void {
  LABELS.forEach(({ key, pattern }) => {
    for (const match of text.matchAll(pattern)) {
      const written = match[1] ?? "";
      // A sentence opens with a capital whatever the house style is.
      if (/^\p{Lu}/u.test(written) && isSentenceInitial(text, match.index)) continue;
      emit(key, written, match.index, match.index + written.length);
    }
  });
  for (const match of text.matchAll(EXHIBIT)) {
    const [whole, letters = "", gap = "", digits = ""] = match;
    const end = match.index + whole.length;
    const start = end - letters.length - gap.length - digits.length;
    emit(`${EXHIBIT_REFERENCE}${letters}`, REFERENCE_FORMS[gap] ?? "joined", start, end);
  }
}

function scanQuotationNotes(text: string, emit: Emit): void {
  if (!/[[(.…]/u.test(text)) return;
  const note = (key: string, pattern: RegExp): void => {
    for (const match of text.matchAll(pattern)) {
      const form = match[0].toLowerCase().replace(/\s+/gu, " ");
      emit(key, form, match.index, match.index + match[0].length, WITHIN_QUOTES);
    }
  };
  note(EMPHASIS, EMPHASIS_NOTE);
  note(SIC, SIC_NOTE);
  const marks = [...text.matchAll(OMISSION_MARK)];
  if (marks.length === 0) return;
  const { spans } = quotationsIn(text);
  marks.forEach((match) => {
    const start = match.index;
    const end = start + match[0].length;
    if (!spans.some((span) => start >= span.wordsStart && end <= span.wordsEnd)) return;
    const form = /^[[(]/u.test(match[0]) ? "in brackets" : "without brackets";
    emit(OMISSION, form, start, end, WITHIN_QUOTES);
  });
}

const LABEL_BY_KEY = new Map(LABELS.map((group) => [group.key, group]));

/** The label written another way, or null where this module does not own the group. */
export function renderLegalLabel(groupKey: string, targetFormId: string): string | null {
  return LABEL_BY_KEY.has(groupKey) ? targetFormId : null;
}

export function legalGroupName(groupKey: string): string | null {
  if (groupKey.startsWith(EXHIBIT_REFERENCE)) {
    return `References to ${groupKey.slice(EXHIBIT_REFERENCE.length)} exhibits`;
  }
  return LABEL_BY_KEY.get(groupKey)?.name ?? QUOTATION_NOTES[groupKey]?.[0] ?? null;
}

export function legalGroupNoun(groupKey: string): string | null {
  if (groupKey.startsWith(EXHIBIT_REFERENCE)) return "exhibit reference";
  return LABEL_BY_KEY.get(groupKey)?.noun ?? QUOTATION_NOTES[groupKey]?.[1] ?? null;
}

/** "JS-1", "JS1" or "JS 1", rather than the name of a form. */
export function legalFormLabel(formId: string, groupKey: string): string | null {
  if (groupKey.startsWith(EXHIBIT_REFERENCE)) {
    return `${groupKey.slice(EXHIBIT_REFERENCE.length)}${SEPARATORS[formId] ?? ""}1`;
  }
  return legalGroupName(groupKey) === null ? null : formId;
}
