/**
 * Resolve a half-open `[start, end)` span of `body.text` to a Word Range that
 * reads back as that span (ADR-0174).
 *
 * How a host reads the `end` of `Range.set` is not established: passing the
 * exclusive end once selected a character too many (ADR-0156), and passing the
 * inclusive one has since left a character behind. So neither is assumed. Each
 * reading is tried and only a range whose text matches is returned.
 *
 * Boundary rule: word/ may import from shared/office, core/domain, and
 * shared/utils. It reads the document and never mutates it.
 */

import { runInWord } from "../shared/office/officeHelpers";
import type { ChangeRange } from "../core/domain/Change";
import { countsMore, hostSpan, requestBodyLength } from "./hostPositions";

export const UNSELECTABLE_TARGET =
  "Word did not select the exact text to change, so nothing was changed.";

/** Hosts spell a paragraph mark differently; nothing else is forgiven. */
function normaliseParagraphMarks(text: string): string {
  return text.replace(/\r\n?/g, "\n");
}

/**
 * The verified range, or undefined when no reading of the bounds selects the span.
 *
 * `purpose: "change"` also refuses a span with a link's edge, a content control or an
 * anchored picture inside it: the text would read back right, and writing over it would
 * take the hidden part away unseen.
 */
export async function selectVerifiedRange(
  context: Office.Context,
  body: Office.Body,
  text: string,
  start: number,
  end: number,
  purpose: "show" | "change" = "show",
): Promise<Office.Range | undefined> {
  if (start < 0 || end < start || end > text.length) return undefined;
  const expected = normaliseParagraphMarks(text.slice(start, end));
  let marked = false;
  // Exclusive `end` first, then inclusive. One at a time: each needs its own sync.
  for await (const bound of start === end ? [end] : [end, end - 1]) {
    try {
      // A fresh range each time: `set` narrows the proxy it is called on.
      const range = body.getRange("Whole");
      range.set({ start, end: bound });
      range.load("text");
      const length = requestBodyLength(body);
      await context.sync();
      marked = countsMore(length, text);
      if (marked) break;
      // An insertion point has no text to check.
      if (start === end || normaliseParagraphMarks(range.text) === expected) return range;
    } catch {
      // Bounds the host rejects are bounds that did not select the span.
    }
  }
  return marked ? selectAmongMarks(context, body, text, { start, end }, purpose) : undefined;
}

/** The same span in a document where Word counts more than its text. */
async function selectAmongMarks(
  context: Office.Context,
  body: Office.Body,
  text: string,
  span: { start: number; end: number },
  purpose: "show" | "change",
): Promise<Office.Range | undefined> {
  const place = await hostSpan(context, body, text, span);
  if (place === undefined) return undefined;
  if (purpose === "change" && place.end - place.start !== span.end - span.start) return undefined;
  const range = body.getRange("Whole");
  range.set(place);
  range.load("text");
  await context.sync();
  const expected = normaliseParagraphMarks(text.slice(span.start, span.end));
  return normaliseParagraphMarks(range.text) === expected ? range : undefined;
}

/**
 * Preflight form, so an unresolvable target refuses a plan before any write.
 * Paragraph and section targets are not resolved by offsets, so they pass.
 */
export async function isTargetSelectable(range: ChangeRange): Promise<boolean> {
  const { start, end, unit } = range;
  if (unit !== undefined && unit !== "character") return true;
  return runInWord(async (context) => {
    const body = context.document.body;
    body.load("text");
    await context.sync();
    const text = body.text ?? "";
    const range = await selectVerifiedRange(context, body, text, start, end, "change");
    return range !== undefined;
  });
}
