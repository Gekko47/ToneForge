/** What a note is for, decided from its words alone. */
import { followsAnotherDocument, isExternalReference } from "../otherDocuments";
import {
  REFERENCE_WORD_RE,
  parseReferenceLabel,
  parseReferenceRange,
  referenceWordInfo,
  type Span,
  type TargetKind,
} from "../referencePatterns";
import { looksLikeWorking } from "./calculation";
import { pointersIn } from "./pointers";
import { quotedIn } from "./quoted";
import { sentencesOf } from "./sentence";
import { exhibitsIn, namesSource } from "./sources";

export type NotePart =
  "calculation" | "reference" | "source" | "quotation" | "explanation" | "pointer";
export type NoteType = NotePart | "mixed" | "unidentified";

export interface NoteReference extends Span {
  readonly raw: string;
  /** "Section" and "Paragraph" are told apart, as the author did. */
  readonly word: string;
  readonly kind: TargetKind | "exhibit";
  readonly keys: readonly string[];
  /** It names a place in some other document. */
  readonly external: boolean;
}

/** Fewer words than this, with nothing else to go on, say too little to judge. */
const FEWEST_WORDS = 4;
/** Words that make a sentence about a reference into a limit or an explanation. */
const LIMITS =
  /\b(?:exclud|includ|assum|unless|except|subject to|limited to|does not|do not|cannot|rather than)/iu;

export function referencesIn(text: string): NoteReference[] {
  const places = [...text.matchAll(REFERENCE_WORD_RE)].flatMap((found): NoteReference[] => {
    const info = referenceWordInfo(found[1] ?? "");
    const first = parseReferenceLabel(text, found.index + found[0].length, info.targetKind);
    if (first === null) return [];
    const range = parseReferenceRange(text, first, info.targetKind);
    const end = range?.end ?? first.end;
    return [
      {
        raw: text.slice(found.index, end),
        word: info.display.replace("Para.", "Paragraph"),
        kind: info.targetKind,
        keys: (range?.labels ?? [first.label]).map(({ key }) => key),
        external: isExternalReference(text, end) || followsAnotherDocument(text, found.index),
        start: found.index,
        end,
      },
    ];
  });
  const exhibits = exhibitsIn(text).map((exhibit): NoteReference => ({
    ...exhibit,
    word: "Exhibit",
    kind: "exhibit",
    keys: [exhibit.key],
    external: false,
  }));
  return [...places, ...exhibits].sort((left, right) => left.start - right.start);
}

function partsOfSentence(text: string): NotePart[] {
  const parts: NotePart[] = [];
  if (quotedIn(text).length > 0) parts.push("quotation");
  if (pointersIn(text).length > 0) parts.push("pointer");
  if (looksLikeWorking(text)) parts.push("calculation");
  if (namesSource(text)) parts.push("source");
  // "Letter dated 3 May 2021, paragraph 4" is one source, not a source and a reference.
  else if (referencesIn(text).length > 0) {
    parts.push("reference");
    if (LIMITS.test(text)) parts.push("explanation");
  }
  const words = text.match(/\p{L}{2,}/gu)?.length ?? 0;
  return parts.length === 0 && words >= FEWEST_WORDS ? ["explanation"] : parts;
}

export function partsOf(text: string): readonly NotePart[] {
  // A quotation may hold several sentences, so quoted words are read as one piece.
  const quotes = quotedIn(text);
  const masked = quotes.reduce(
    (rest, { start, end }) =>
      rest.slice(0, start) + rest.slice(start, end).replace(/[^\s\p{L}]/gu, "_") + rest.slice(end),
    text,
  );
  const parts = sentencesOf(masked).flatMap(({ start, end }) =>
    partsOfSentence(text.slice(start, end)),
  );
  return [...new Set(parts)];
}

export function typeOf(parts: readonly NotePart[]): NoteType {
  const [only] = parts;
  if (only === undefined) return "unidentified";
  return parts.length === 1 ? only : "mixed";
}
