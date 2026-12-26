/**
 * Reads footnotes and endnotes, and goes to one (EN-6). It has no way to change a note.
 *
 * Called only when the user switched on "Check footnotes against the text". A failure
 * costs the note check and never the scan: `null` means Word could not answer.
 *
 * Requirement sets, from Microsoft's reference: `Body.footnotes`, `Body.endnotes` and
 * `NoteItem` WordApi 1.5; `Body.getReviewedText` 1.4; `Range.expandTo` 1.3. The manifest
 * asks only for 1.1, so 1.5 is checked here.
 */
import type { DocumentNode } from "../core/domain/DocumentSnapshot";
import type { DocumentNote, NoteKind } from "../core/domain/DocumentNote";
import { runInWord } from "../shared/office/officeHelpers";
import { supportsRequirementSet } from "../shared/office/requirements";
import { describeError, logger } from "../shared/utils/logger";

interface Loadable {
  load?: (properties: string | string[]) => unknown;
}

interface HostParagraph extends Loadable {
  uniqueLocalId?: string;
  text?: string;
  getRange?: (location: "Start") => NoteRange;
}

interface NoteRange extends Loadable {
  text?: string;
  paragraphs?: { getFirst: () => HostParagraph };
  getRange?: (location: "Start") => NoteRange;
  expandTo?: (other: NoteRange) => NoteRange;
  select?: () => void;
}

interface NoteItem {
  body: { getReviewedText: (view: "Current") => { value: string }; getRange: () => NoteRange };
  reference: NoteRange;
}

type NoteCollection = Loadable & { items?: NoteItem[] };

interface NotesHost {
  document: { body: { footnotes?: NoteCollection; endnotes?: NoteCollection } };
}

export interface NoteRead {
  readonly kind: NoteKind;
  readonly index: number;
  readonly text: string;
  /** Index of the paragraph that holds the mark, or null where Word could not say. */
  readonly paragraph: number | null;
  /** The paragraph's own text up to the mark. */
  readonly before: string;
}

export interface NotesRead {
  /** Null when Word could not provide the notes. */
  readonly notes: readonly NoteRead[] | null;
  /** How many `context.sync()` calls succeeded, for the acquisition's own count. */
  readonly syncs: number;
}

const COLLECTIONS = [
  ["footnote", "footnotes"],
  ["endnote", "endnotes"],
] as const;

/** Word marks the note's own number, and any note inside the text, with a control character. */
const withoutMarks = (text: string): string =>
  text.replace(/\r\n?/gu, "\n").replace(/[\u0000-\u0008\u000b-\u001f]/gu, "");

/** Which paragraph holds the mark: by Word's own id, or by text only one paragraph has. */
function finder(paragraphs: readonly HostParagraph[]): (host: HostParagraph) => number | null {
  const byId = new Map<string, number>();
  const byText = new Map<string, number | null>();
  paragraphs.forEach(({ uniqueLocalId, text = "" }, index) => {
    if (uniqueLocalId !== undefined) byId.set(uniqueLocalId, index);
    byText.set(text, byText.has(text) ? null : index);
  });
  return ({ uniqueLocalId, text = "" }) =>
    byId.get(uniqueLocalId ?? "") ?? byText.get(text) ?? null;
}

/** Read inside the acquisition's own transaction, so indexes match its paragraphs. */
export async function readNotes(
  context: Office.Context,
  paragraphs: readonly unknown[],
): Promise<NotesRead> {
  const unread = (syncs: number): NotesRead => ({ notes: null, syncs });
  if (!supportsRequirementSet(context, "WordApi", "1.5")) return unread(0);
  let syncs = 0;
  try {
    const { body } = (context as unknown as NotesHost).document;
    const collections = COLLECTIONS.flatMap(([kind, name]) => {
      const collection = body[name];
      return collection === undefined ? [] : [{ kind, collection }];
    });
    if (collections.length < COLLECTIONS.length) return unread(0);
    collections.forEach(({ collection }) => collection.load?.("items"));
    await context.sync();
    syncs += 1;

    const pending = collections.flatMap(({ kind, collection }) =>
      (collection.items ?? []).map((item, index) => {
        const text = item.body.getReviewedText("Current");
        const host = item.reference.paragraphs?.getFirst();
        const mark = item.reference.getRange?.("Start");
        const before = mark === undefined ? undefined : host?.getRange?.("Start").expandTo?.(mark);
        host?.load?.(["uniqueLocalId", "text"]);
        before?.load?.("text");
        return { kind, index, text, host, before };
      }),
    );
    if (pending.length === 0) return { notes: [], syncs };
    await context.sync();
    syncs += 1;

    const find = finder(paragraphs as readonly HostParagraph[]);
    return {
      notes: pending.map(({ kind, index, text, host, before }) => ({
        kind,
        index,
        text: withoutMarks(text.value).trim(),
        paragraph: host === undefined || before === undefined ? null : find(host),
        before: before?.text ?? "",
      })),
      syncs,
    };
  } catch (error: unknown) {
    logger.warn("Footnotes could not be read", { ...describeError(error) });
    return unread(syncs);
  }
}

/** Characters before the mark, longest first, that find the place again after a tracked deletion. */
const TAILS = [40, 20, 10];

/** The mark's place in the text the checks read, which leaves out tracked deletions. */
export function markPlace(before: string, text: string): number | undefined {
  if (text.startsWith(before)) return before.length;
  const tail = TAILS.map((length) => before.slice(-length)).find(
    (words) => words.trim() !== "" && text.split(words).length === 2,
  );
  return tail === undefined ? undefined : text.indexOf(tail) + tail.length;
}

/** Tie each note to the paragraph node the checks know. A note that cannot be tied keeps no place. */
export function placeNotes(
  read: NotesRead | null,
  nodes: readonly DocumentNode[],
): readonly DocumentNote[] | null | undefined {
  if (read === null) return undefined;
  if (read.notes === null) return null;
  const byParagraph = new Map(
    nodes.flatMap((node) =>
      node.sourceRange?.paragraphIndex === undefined
        ? []
        : [[node.sourceRange.paragraphIndex, node] as const],
    ),
  );
  return read.notes.map(({ kind, index, text, paragraph, before }): DocumentNote => {
    const node = paragraph === null ? undefined : byParagraph.get(paragraph);
    const markAt = node === undefined ? undefined : markPlace(before, node.text ?? "");
    return {
      kind,
      index,
      text,
      ...(node === undefined || markAt === undefined ? {} : { nodeId: node.nodeId, markAt }),
    };
  });
}

/** Show one note in Word. Selecting is the only thing done to it. */
export async function navigateToNote(note: {
  readonly kind: NoteKind;
  readonly index: number;
}): Promise<{ navigated: boolean; message: string }> {
  try {
    return await runInWord(async (context) => {
      const { body } = (context as unknown as NotesHost).document;
      const collection = note.kind === "footnote" ? body.footnotes : body.endnotes;
      collection?.load?.("items");
      await context.sync();
      const range = collection?.items?.[note.index]?.body.getRange();
      if (range?.select === undefined) {
        return { navigated: false, message: "Word could not find that note." };
      }
      range.select();
      await context.sync();
      return { navigated: true, message: "Selected the note." };
    });
  } catch (error: unknown) {
    logger.warn("A note could not be selected", { ...describeError(error) });
    return { navigated: false, message: "Word could not select that note." };
  }
}
