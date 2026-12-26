/** Compares the documents, exhibits, places and notes that a note points to. */
import type { DocumentNote } from "../../../core/domain/DocumentNote";
import { combine } from "./compareFacts";
import {
  differs,
  inSpan,
  MATCHES,
  sameSubject,
  UNCLEAR,
  type NoteContext,
  type PartResult,
} from "./context";
import { compareNoteDates, datesIn } from "./figures";
import { referencesIn, type NotePart, type NoteReference } from "./noteTypes";
import { noteName, pointersIn, type Pointer } from "./pointers";
import { documentsIn, exhibitsIn, type NamedDocument } from "./sources";

/** One key is the other, or a place inside it: JS1 and JS1/45, 4.12 and 4.12.1. */
const within = (a: string, b: string): boolean =>
  a === b ||
  [`${b}/`, `${b}.`].some((p) => a.startsWith(p)) ||
  [`${a}/`, `${a}.`].some((p) => b.startsWith(p));

const ONLY = <T>(items: readonly T[]): T | undefined => (items.length === 1 ? items[0] : undefined);

/* ---- Places in this report ---- */

const EXTRA = /\b(?:also|cf|compare|further|generally|e\.g)\b/iu;

/** A note that says only "Figure 4", or speaks of the same thing, means the text's own target. */
function namesSameTarget(context: NoteContext, own: NoteReference, theirs: NoteReference): boolean {
  const { note, text, mark } = context;
  if (EXTRA.test(note.text) || own.external !== theirs.external) return false;
  if (text.slice(theirs.end, mark).trim().length <= 1) return true;
  if (["Section", "Paragraph"].includes(own.word)) return false;
  const rest = note.text.replace(own.raw, "").match(/\p{L}{2,}/gu)?.length ?? 0;
  return (
    rest <= 2 || sameSubject(note.text, text.slice(context.stretch.start, context.stretch.end))
  );
}

export interface KnownTargets {
  /** Why a reference in this note points nowhere, by the reference's start. */
  readonly missing: ReadonlyMap<number, string>;
  /** Whether the report has targets of this kind at all, so silence means "found". */
  readonly canCheck: (reference: NoteReference) => boolean;
}

export function checkReferences(context: NoteContext, targets: KnownTargets): PartResult {
  const { note, name, text } = context;
  const inSentence = inSpan(text, context.sentence, referencesIn);
  const references = referencesIn(note.text);
  return combine(
    references.map((own): PartResult => {
      const alike = inSentence.filter(({ word }) => word === own.word);
      if (alike.some(({ keys }) => keys.some((a) => own.keys.some((b) => within(a, b))))) {
        return MATCHES;
      }
      const missing = targets.missing.get(own.start);
      const theirs = ONLY(alike);
      const alone = references.filter(({ word }) => word === own.word).length === 1;
      if (theirs !== undefined && alone && namesSameTarget(context, own, theirs)) {
        return differs({
          message: `${name} names ${own.raw}; the text names ${theirs.raw}.`,
          inNote: own,
          inText: theirs,
        });
      }
      if (missing !== undefined) return differs({ message: `${name}: ${missing}`, inNote: own });
      return targets.canCheck(own) ? MATCHES : UNCLEAR;
    }),
  );
}

/* ---- Documents outside this report ---- */

/** "Acme wrote on 12 March 2021" and "letter dated 12 March 2021" are one document. */
const SENT = /\b(?:wrote|written|emailed|e-mailed)\b/iu;

/** Words that say the note names a second document, not the one in the text. */
const SECOND =
  /\b(?:attach|copied|cover|earlier|enclos|follow|further|in response|later|previous|repl(?:y|ied|ies)|respon|see also|cf|compare)/iu;

interface Described {
  readonly noun: string;
  readonly date: NonNullable<NamedDocument["date"]>;
  readonly where: string;
}

/** What each exhibit page is called, wherever the report names exactly one document for it. */
export type ExhibitRegister = ReadonlyMap<string, readonly Described[]>;

export function describeExhibit(
  text: string,
  where: string,
  register: Map<string, Described[]>,
): void {
  if (!/exh|tab|\[/iu.test(text)) return;
  const exhibit = ONLY(exhibitsIn(text));
  const document = ONLY(documentsIn(text).filter(({ date }) => date !== null));
  // An exhibit can hold many documents; only a page or item in it is one of them.
  if (exhibit === undefined || !/[/.]/u.test(exhibit.key) || document?.date == null) return;
  const entry = { noun: document.noun, date: document.date, where };
  register.set(exhibit.key, [...(register.get(exhibit.key) ?? []), entry]);
}

function compareDocument(context: NoteContext, own: NamedDocument, theirs: NamedDocument) {
  const { name } = context;
  const results: PartResult[] = [];
  if (own.date !== null && theirs.date !== null) {
    const compared = compareNoteDates(own.date, theirs.date);
    if (compared === "same") results.push(MATCHES);
    if (compared === "differs") {
      results.push(
        differs({
          message: `${name} dates the ${own.noun} ${own.date.raw}; the text gives ${theirs.date.raw}.`,
          inNote: own.date,
          inText: theirs.date,
        }),
      );
    }
  }
  if (own.reference !== null && theirs.reference !== null) {
    results.push(
      within(own.reference, theirs.reference)
        ? MATCHES
        : differs({
            message: `${name} gives the ${own.noun} reference ${own.reference}; the text gives ${theirs.reference}.`,
            inNote: own,
            inText: theirs,
          }),
    );
  }
  return results;
}

export function checkSource(context: NoteContext, register: ExhibitRegister): PartResult {
  const { note, name, text, stretch, sentence } = context;
  const owned = SECOND.test(note.text) ? [] : documentsIn(note.text);
  const named = inSpan(text, stretch, (part) => documentsIn(part)).map((document) =>
    document.date === null
      ? document
      : {
          ...document,
          date: {
            ...document.date,
            start: document.date.start + stretch.start,
            end: document.date.end + stretch.start,
          },
        },
  );
  const results: PartResult[] = [];
  owned.forEach((own) => {
    const theirs = ONLY(named.filter(({ noun }) => noun === own.noun));
    if (theirs === undefined || owned.filter(({ noun }) => noun === own.noun).length > 1) return;
    results.push(...compareDocument(context, own, theirs));
  });

  const sent = ONLY(inSpan(text, stretch, datesIn));
  const letter = ONLY(owned);
  if (
    results.length === 0 &&
    sent !== undefined &&
    letter?.date != null &&
    ["letter", "email"].includes(letter.noun) &&
    SENT.test(text.slice(stretch.start, stretch.end))
  ) {
    const wrote = { ...letter, reference: null, date: sent };
    results.push(...compareDocument(context, letter, wrote));
  }

  const exhibit = ONLY(exhibitsIn(note.text));
  const cited = ONLY(inSpan(text, sentence, exhibitsIn));
  if (exhibit !== undefined && cited !== undefined) {
    results.push(
      within(exhibit.key, cited.key)
        ? MATCHES
        : differs({
            message: `${name} names ${exhibit.raw}; the text names ${cited.raw}.`,
            inNote: exhibit,
            inText: cited,
          }),
    );
  }
  if (exhibit !== undefined && letter?.date != null) {
    const own = letter.date;
    const others = (register.get(exhibit.key) ?? []).filter(
      ({ noun, where }) => noun === letter.noun && where !== name,
    );
    const other = others.find(({ date }) => compareNoteDates(own, date) === "differs");
    if (other !== undefined && results.every(({ outcome }) => outcome === "matches")) {
      results.push(
        differs({
          message: `${name} dates the ${letter.noun} at ${exhibit.raw} ${own.raw}; ${other.where} gives ${other.date.raw}.`,
          inNote: own,
        }),
      );
    } else if (others.some(({ date }) => compareNoteDates(own, date) === "same")) {
      results.push(MATCHES);
    }
  }
  return combine(results);
}

/* ---- Other notes ---- */

export interface NoteList {
  readonly notes: readonly DocumentNote[];
  readonly partsOf: (note: DocumentNote) => readonly NotePart[];
}

function checkPointer(context: NoteContext, pointer: Pointer, list: NoteList): PartResult {
  const { note, name } = context;
  const kind = pointer.kind ?? note.kind;
  const ofKind = list.notes.filter((other) => other.kind === kind);
  const says = (message: string): PartResult =>
    differs({ message: `${name} ${message}`, inNote: pointer });
  if (pointer.to === null) return UNCLEAR;
  if (pointer.to === "previous") {
    if (note.index === 0)
      return says(`says \u201c${pointer.raw}\u201d, but no ${kind} comes before it.`);
    // A run of "ibid" repeats the last source named.
    const earlier = ofKind
      .slice(0, note.index)
      .reverse()
      .find((other) => !pointersIn(other.text).some(({ to }) => to === "previous"));
    const parts = earlier === undefined ? [] : list.partsOf(earlier);
    if (parts.length === 0) return UNCLEAR;
    if (parts.some((part) => ["source", "reference", "pointer"].includes(part))) return MATCHES;
    return says(
      `says \u201c${pointer.raw}\u201d, but ${noteName(earlier ?? note).toLowerCase()} names no source.`,
    );
  }
  const target = ofKind[pointer.to - 1];
  if (target === undefined) {
    return says(`points to ${kind} ${pointer.to}, but there are ${ofKind.length} ${kind}s.`);
  }
  if (target === note) return says("points to itself.");
  if (pointer.direction !== null && kind === note.kind) {
    const lies = target.index < note.index ? "above" : "below";
    if (lies !== pointer.direction) {
      return says(`says ${kind} ${pointer.to} is ${pointer.direction}, but it is ${lies}.`);
    }
  }
  const parts = list.partsOf(target);
  if (pointer.expects === null) return MATCHES;
  if (parts.length === 0) return UNCLEAR;
  const accepted: readonly NotePart[] =
    pointer.expects === "source" ? ["source", "reference", "pointer"] : [pointer.expects];
  return parts.some((part) => accepted.includes(part))
    ? MATCHES
    : says(`points to ${kind} ${pointer.to} for a ${pointer.expects}, but that note gives none.`);
}

export const checkPointers = (context: NoteContext, list: NoteList): PartResult =>
  combine(pointersIn(context.note.text).map((pointer) => checkPointer(context, pointer, list)));
