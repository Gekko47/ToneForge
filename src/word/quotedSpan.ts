/** Where a finding's words are in the document text. */
import type { Finding } from "../core/domain/Finding";

/**
 * Substance counts its offsets in its own copy of the text, which marks headings and
 * parts paragraphs with more characters than Word does. So its offsets are always at or
 * after the true place, and the exact quotation decides. Null when the words have gone.
 */
export function quotedSpan(
  text: string,
  { kind, range: { start, end }, actual = "" }: Pick<Finding, "kind" | "range" | "actual">,
): { start: number; end: number } | null {
  if (kind !== "consistency" || actual === "" || text.slice(start, end) === actual) {
    return { start, end };
  }
  const before = text.lastIndexOf(actual, start);
  const at = before === -1 ? text.indexOf(actual) : before;
  return at === -1 ? null : { start: at, end: at + actual.length };
}
