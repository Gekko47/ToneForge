/** Where a change to a selection sits in the accept-all text. Pure: no Word here. */

import type { Change } from "../core/domain/Change";
import type { DocumentNode } from "../core/domain/DocumentSnapshot";
import { acceptAllText } from "../word/acceptAllText";
import { lessDeleted } from "../word/paragraphView";

export interface TextBefore {
  text?: string;
  rawText?: string;
  nodes?: readonly DocumentNode[];
}

/**
 * The same change, placed in the accept-all text as it stood before the write.
 *
 * A selection is held in Word's own positions. The raw text cannot confirm it, because
 * after a tracked write that holds the new words and the words just deleted. Word may
 * also count hidden marks that the text leaves out (ADR-0206), so the second place
 * tried is counted from the start of the paragraph. A place is used only when it holds
 * exactly the approved words; otherwise null, and the change stays unverified.
 */
export function toAcceptAllChange(change: Change, before: TextBefore): Change | null {
  const { text, rawText, nodes = [] } = before;
  const expected =
    change.precondition?.kind === "text" ? change.precondition.expectedText : undefined;
  if (text === undefined || rawText === undefined || expected === undefined) return null;
  const { start } = change.range;
  const read = acceptAllText(text, rawText);
  const places: number[] = [];
  if (read !== null && rawText.slice(start, change.range.end) === expected) {
    places.push(lessDeleted(start, read.deleted));
  }
  nodes.forEach(({ sourceRange }) => {
    const { startOffset, rawStartOffset, rawEndOffset } = sourceRange ?? {};
    if (startOffset === undefined || rawStartOffset === undefined) return;
    if (start < rawStartOffset || start > (rawEndOffset ?? -1)) return;
    places.push(startOffset + start - rawStartOffset);
  });
  const place = places.find((at) => text.slice(at, at + expected.length) === expected);
  if (place === undefined) return null;
  const range = { ...change.range, start: place, end: place + expected.length };
  return { ...change, range: { ...range, coordinateSpace: "reviewed" } };
}
