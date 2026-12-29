/**
 * One paragraph in the accept-all view.
 *
 * `Paragraph.text` still includes text a tracked revision marked as deleted,
 * while a node's offsets count only what is currently in the document. A node's
 * text must be in the same view as its offsets, or every word after a deletion
 * slices to different characters and is dropped (ADR-0175).
 */

import { paragraphStarts, type TextRun } from "./acceptAllText";

export interface AcceptAllParagraph {
  startOffset: number;
  endOffset: number;
  text: string;
}

/*
 * A deletion that takes a paragraph mark with it can throw the offset walk into
 * the next paragraph, so a slice that does not sit between breaks is not used.
 */
const BREAK = /[\r\n\t\u0007]/;

function isWholeParagraph(fullText: string, start: number, end: number): boolean {
  const startsOne = start === 0 || BREAK.test(fullText.charAt(start - 1));
  const endsOne =
    end === fullText.length ||
    BREAK.test(fullText.charAt(end)) ||
    BREAK.test(fullText.charAt(end - 1));
  return startsOne && endsOne;
}

/** Deleting can only remove characters, so anything else is another passage. */
function isLeftAfterDeleting(part: string, whole: string): boolean {
  let from = 0;
  return part.split("").every((char) => {
    from = whole.indexOf(char, from) + 1;
    return from > 0;
  });
}

/** A `body.text` offset, counted in the accept-all text. */
export function lessDeleted(offset: number, deleted: readonly TextRun[]): number {
  return deleted.reduce(
    (left, { start, end }) => left - Math.max(0, Math.min(offset, end) - start),
    offset,
  );
}

/**
 * Where a paragraph sits in the accept-all text, and what it reads there.
 *
 * `text` is the host's own paragraph text and is returned unchanged when there
 * are no revisions, or when the offsets cannot be trusted. `cursor` is where
 * the previous paragraph ended, for a paragraph the offsets cannot place.
 */
export function toAcceptAllParagraph(
  text: string,
  views: { fullText: string; rawText: string; deleted?: readonly TextRun[] },
  rawStart: number,
  rawEnd: number,
  cursor: number,
): AcceptAllParagraph {
  const { fullText, rawText } = views;
  const { deleted = [] } = views;
  const inAccepted = (offset: number): number =>
    offset < 0 || offset > rawText.length ? -1 : lessDeleted(offset, deleted);
  const mappedStart = inAccepted(rawStart);
  // Word counts the final paragraph's mark in its range but not in `body.text`.
  const mappedEnd = inAccepted(Math.min(rawEnd, rawText.length));
  if (mappedStart < 0 || mappedEnd < mappedStart) {
    const located = fullText.indexOf(text, cursor);
    const startOffset = located >= 0 ? located : cursor;
    return { startOffset, endOffset: Math.min(startOffset + text.length, fullText.length), text };
  }
  const startOffset = Math.min(mappedStart, fullText.length);
  const endOffset = Math.min(mappedEnd, fullText.length);
  const range = { startOffset, endOffset };
  if (fullText === rawText || !isWholeParagraph(fullText, startOffset, endOffset)) {
    return { ...range, text };
  }
  const slice = fullText.slice(startOffset, endOffset);
  const accepted = /[\r\n]$/.test(text) ? slice : slice.replace(/\r?\n$|\r$/, "");
  return { ...range, text: isLeftAfterDeleting(accepted, text) ? accepted : text };
}

export interface PlacedParagraph {
  /** By Word's own count, for a selection to be compared with. */
  rawStart: number;
  rawEnd: number;
  view: AcceptAllParagraph;
}

/**
 * Every paragraph's place. The accept-all place is found by the text itself wherever
 * it can be, because Word's own count includes marks the text does not hold (ADR-0206).
 */
export function placeParagraphs(
  paragraphs: readonly { text?: string }[],
  served: readonly ({ start: number; end: number } | null)[],
  views: Parameters<typeof toAcceptAllParagraph>[1],
): PlacedParagraph[] {
  const texts = paragraphs.map(({ text }) => (typeof text === "string" ? text : ""));
  const starts = paragraphStarts(views.rawText, texts);
  let rawCursor = 0;
  let cursor = 0;
  return texts.map((text, index) => {
    const located = views.rawText.indexOf(text, rawCursor);
    const rawStart = served[index]?.start ?? (located >= 0 ? located : rawCursor);
    const rawEnd = served[index]?.end ?? rawStart + text.length;
    rawCursor = rawEnd;
    const start = starts[index];
    const view =
      typeof start === "number"
        ? toAcceptAllParagraph(text, views, start, start + text.length + 1, cursor)
        : toAcceptAllParagraph(text, views, rawStart, rawEnd, cursor);
    cursor = Math.max(cursor, view.endOffset);
    return { rawStart, rawEnd, view };
  });
}
