/**
 * Compares each footnote and endnote with the sentence that holds its mark (EN-6).
 *
 * This reads notes and never changes one. It says what each place gives, never which is
 * right. A note it cannot compare is counted as "could not tell", never as matching.
 */
import { v4 as uuidv4 } from "uuid";
import type { DocumentNode } from "../../../core/domain/DocumentSnapshot";
import type { DocumentNote } from "../../../core/domain/DocumentNote";
import type { Finding } from "../../../core/domain/Finding";
import { scanInternalReferences } from "../internalReferences";
import { KIND_NOUNS, sourceSpan, type Span } from "../referencePatterns";
import { checkCalculation, checkExplanation, checkQuotation, combine } from "./compareFacts";
import {
  checkPointers,
  checkReferences,
  checkSource,
  describeExhibit,
  type KnownTargets,
} from "./comparePlaces";
import {
  UNCLEAR,
  type NoteContext,
  type NoteDifference,
  type NoteOutcome,
  type PartResult,
} from "./context";
import { partsOf, typeOf, type NotePart, type NoteReference, type NoteType } from "./noteTypes";
import { noteName } from "./pointers";
import { wordsOnly } from "./quoted";
import { sentenceAt, sentencesOf } from "./sentence";

export const NOTE_CATEGORY = "integrity.notes";
export const NOTE_RULE_ID = "integrity/notes";
export const NOTE_CORRECTION_REASON =
  "Notes are read, never changed. Edit the text or the note in Word.";

export interface NoteResult {
  readonly note: DocumentNote;
  readonly type: NoteType;
  readonly outcome: NoteOutcome;
  /** The sentence an explanatory note explains, when nothing in the two differs already. */
  readonly explains?: string | undefined;
}

export interface NoteCheck {
  readonly results: readonly NoteResult[];
  readonly findings: readonly (Finding & { readonly kind: "deterministic" })[];
}

const MAX_EXCERPT = 240;
const LEAD = 80;

/** The note around the words that differ, short enough to show beside the sentence. */
function excerptOf(text: string, span: Span | undefined) {
  if (span === undefined) return { excerpt: text.slice(0, MAX_EXCERPT) };
  const from = span.end <= MAX_EXCERPT ? 0 : Math.max(0, span.start - LEAD);
  const excerpt = text.slice(from, from + MAX_EXCERPT);
  const mark: [number, number] = [span.start - from, Math.min(span.end - from, excerpt.length)];
  return { excerpt, mark };
}

/** With nothing in the sentence to name, the finding sits on the word the mark follows. */
function wordBefore(text: string, mark: number): Span {
  const match = /[\p{L}\p{N}][^\s]*?(?=[^\p{L}\p{N}]*$)/u.exec(text.slice(0, mark));
  if (match === null) return { start: 0, end: text.length };
  return { start: match.index, end: match.index + match[0].length };
}

function findingFor(
  { note, name, node, text, mark }: NoteContext,
  difference: NoteDifference,
  at: number,
): (Finding & { readonly kind: "deterministic" }) | null {
  const paragraph = node === undefined ? null : sourceSpan(node);
  if (node === undefined || paragraph === null || text.trim() === "") return null;
  const span = difference.inText ?? wordBefore(text, mark);
  const words = text.slice(span.start, span.end);
  return {
    id: uuidv4(),
    kind: "deterministic",
    category: NOTE_CATEGORY,
    range: {
      start: paragraph.start + span.start,
      end: paragraph.start + span.end,
      unit: "character",
    },
    message: difference.message,
    severity: "warning",
    evidence: words,
    confidence: 1,
    ruleId: NOTE_RULE_ID,
    nodeIds: [node.nodeId],
    source: "deterministic",
    risk: "none",
    reversible: true,
    status: "new",
    actual: words,
    deterministic: {
      profilePath: NOTE_CATEGORY,
      occurrenceGroupKey: `${NOTE_RULE_ID}|${note.kind}:${note.index}:${at}`,
      classification: "possible_inconsistency",
      correctionAvailable: false,
      correctionReason: NOTE_CORRECTION_REASON,
      compared: {
        label: name,
        ...excerptOf(note.text, difference.inNote),
        note: { kind: note.kind, index: note.index },
      },
    },
  };
}

const noteNodeId = ({ kind, index }: DocumentNote): string => `note:${kind}:${index}`;

/** Reuses the report's own reference check, with the notes read as extra paragraphs. */
function knownTargets(notes: readonly DocumentNote[], nodes: readonly DocumentNode[]) {
  let cursor = nodes.reduce((end, node) => Math.max(end, node.sourceRange?.endOffset ?? 0), 0) + 1;
  const starts = new Map<string, number>();
  const extra = notes.map((note): DocumentNode => {
    const nodeId = noteNodeId(note);
    const startOffset = cursor;
    starts.set(nodeId, startOffset);
    cursor += note.text.length + 1;
    return {
      nodeId,
      type: "paragraph",
      text: note.text,
      sourcePath: nodeId,
      sourceRange: { nodeId, startOffset, endOffset: startOffset + note.text.length },
      editable: false,
      includedInGovernance: true,
      includedInAIReview: false,
    };
  });
  const scan = scanInternalReferences([...nodes, ...extra]);
  const missing = new Map<string, Map<number, string>>();
  scan.findings.forEach((finding) => {
    const nodeId = finding.nodeIds[0] ?? "";
    const start = starts.get(nodeId);
    if (start === undefined) return;
    const own = missing.get(nodeId) ?? new Map<number, string>();
    own.set(finding.range.start - start, `${finding.message.replace(/\.$/u, "")}.`);
    missing.set(nodeId, own);
  });
  const numbered = nodes.some((node) => node.numbering !== undefined);
  const canCheck = ({ kind, word, external }: NoteReference): boolean => {
    if (kind === "exhibit" || word === "Clause" || external) return false;
    if (kind === "heading" && numbered) return true;
    return !scan.coverage.notes.some((line) => line.includes(`no typed ${KIND_NOUNS[kind]} `));
  };
  return (note: DocumentNote): KnownTargets => ({
    missing: missing.get(noteNodeId(note)) ?? new Map<number, string>(),
    canCheck,
  });
}

function contextsOf(
  notes: readonly DocumentNote[],
  nodes: readonly DocumentNode[],
  parts: (note: DocumentNote) => readonly NotePart[],
): NoteContext[] {
  const byId = new Map(nodes.map((node) => [node.nodeId, node]));
  const marks = new Map<string, number[]>();
  notes.forEach(({ nodeId, markAt }) => {
    if (nodeId === undefined || markAt === undefined) return;
    marks.set(nodeId, [...(marks.get(nodeId) ?? []), markAt]);
  });
  return notes.map((note) => {
    const node = note.markAt === undefined ? undefined : byId.get(note.nodeId ?? "");
    const text = node?.text ?? "";
    const mark = Math.min(note.markAt ?? 0, text.length);
    const sentence = sentenceAt(text, mark);
    const previous = Math.max(
      sentence.start,
      ...(marks.get(note.nodeId ?? "") ?? []).filter((at) => at < mark),
    );
    return {
      note,
      name: noteName(note),
      parts: parts(note),
      node,
      text,
      mark,
      sentence,
      stretch: { start: previous, end: Math.max(previous, Math.min(sentence.end, mark)) },
    };
  });
}

export function checkNotes(
  notes: readonly DocumentNote[],
  nodes: readonly DocumentNode[],
): NoteCheck {
  if (notes.length === 0) return { results: [], findings: [] };
  const parts = new Map(notes.map((note) => [note, partsOf(note.text)]));
  const list = { notes, partsOf: (note: DocumentNote) => parts.get(note) ?? [] };
  const contexts = contextsOf(notes, nodes, list.partsOf);
  const targetsFor = knownTargets(notes, nodes);
  let bodyWords: readonly string[] | null = null;
  const body = (): readonly string[] =>
    (bodyWords ??= nodes.map(({ text }) => wordsOnly(text ?? "")));

  const register = new Map();
  if (contexts.some((context) => context.parts.includes("source"))) {
    nodes.forEach(({ text = "" }) =>
      sentencesOf(/exh|tab|\[/iu.test(text) ? text : "").forEach(({ start, end }) =>
        describeExhibit(text.slice(start, end), "the text", register),
      ),
    );
    contexts.forEach(({ note, name }) => describeExhibit(note.text, name, register));
  }

  const check: Readonly<Record<NotePart, (context: NoteContext) => PartResult>> = {
    calculation: checkCalculation,
    explanation: (context) =>
      // Its figures belong to the sum, which has its own answer.
      context.parts.includes("calculation") ? UNCLEAR : checkExplanation(context),
    quotation: (context) => checkQuotation(context, body),
    reference: (context) => checkReferences(context, targetsFor(context.note)),
    source: (context) => checkSource(context, register),
    pointer: (context) => checkPointers(context, list),
  };
  const findings: NoteCheck["findings"][number][] = [];
  const results = contexts.map((context): NoteResult => {
    const type = typeOf(context.parts);
    const { outcome, differences } = combine(context.parts.map((part) => check[part](context)));
    const reported = differences.flatMap(
      (difference, at) => findingFor(context, difference, at) ?? [],
    );
    findings.push(...reported);
    const placed = outcome !== "differs" || reported.length > 0;
    const { start, end } = context.sentence;
    const explains =
      outcome !== "differs" && context.parts.includes("explanation")
        ? context.text.slice(start, end).trim()
        : "";
    return {
      note: context.note,
      type,
      outcome: placed ? outcome : "unclear",
      ...(explains === "" ? {} : { explains }),
    };
  });
  return { results, findings };
}
