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

export const UNSELECTABLE_TARGET =
  "Word did not select the exact text to change, so nothing was changed.";

/** Hosts spell a paragraph mark differently; nothing else is forgiven. */
function normaliseParagraphMarks(text: string): string {
  return text.replace(/\r\n?/g, "\n");
}

/**
 * The verified range, or undefined when no reading of the bounds selects the
 * span. A collapsed span is an insertion point with no text to check.
 */
export async function selectVerifiedRange(
  context: Office.Context,
  body: Office.Body,
  text: string,
  start: number,
  end: number,
): Promise<Office.Range | undefined> {
  if (start === end) {
    const point = body.getRange("Whole");
    point.set({ start, end });
    return point;
  }
  if (start < 0 || end < start || end > text.length) return undefined;
  const expected = normaliseParagraphMarks(text.slice(start, end));
  // Exclusive `end` first, then inclusive. One at a time: each needs its own sync.
  for await (const bound of [end, end - 1]) {
    try {
      // A fresh range each time: `set` narrows the proxy it is called on.
      const range = body.getRange("Whole");
      range.set({ start, end: bound });
      range.load("text");
      await context.sync();
      if (normaliseParagraphMarks(range.text) === expected) return range;
    } catch {
      // Bounds the host rejects are bounds that did not select the span.
    }
  }
  return undefined;
}

/**
 * Preflight form, so an unresolvable target refuses a plan before any write.
 * Paragraph and section targets are not resolved by offsets, so they pass.
 */
export async function isTargetSelectable(range: ChangeRange): Promise<boolean> {
  const { start, end, unit } = range;
  if (start === end || (unit !== undefined && unit !== "character")) return true;
  return runInWord(async (context) => {
    const body = context.document.body;
    body.load("text");
    await context.sync();
    return (await selectVerifiedRange(context, body, body.text ?? "", start, end)) !== undefined;
  });
}
