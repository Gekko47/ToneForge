/**
 * One paragraph in the accept-all view.
 *
 * `Paragraph.text` still includes text a tracked revision marked as deleted,
 * while a node's offsets count only what is currently in the document. A node's
 * text must be in the same view as its offsets, or every word after a deletion
 * slices to different characters and is dropped (ADR-0175).
 */

import { alignRawToReviewed } from "../shared/utils/text";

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

/**
 * Where a paragraph sits in the accept-all text, and what it reads there.
 *
 * `text` is the host's own paragraph text and is returned unchanged when there
 * are no revisions, or when the offsets cannot be trusted. `cursor` is where
 * the previous paragraph ended, for a paragraph the offsets cannot place.
 */
export function toAcceptAllParagraph(
  text: string,
  views: { fullText: string; rawText: string },
  rawStart: number,
  rawEnd: number,
  cursor: number,
): AcceptAllParagraph {
  const { fullText, rawText } = views;
  const mappedStart = alignRawToReviewed(fullText, rawText, rawStart);
  // Word counts the final paragraph's mark in its range but not in `body.text`.
  const mappedEnd = alignRawToReviewed(fullText, rawText, Math.min(rawEnd, rawText.length));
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
