/**
 * Where one quoted value sits in the document (Batch 51). The quote must occur
 * exactly once and the value exactly once inside it, or there is no span.
 */
export type ValueSpan =
  { ok: true; range: { start: number; end: number } } | { ok: false; reason: string };

export const QUOTE_NOT_UNIQUE =
  "The sentence could not be found exactly once in the document. Edit it in Word.";
export const VALUE_NOT_UNIQUE =
  "The value appears more than once in that sentence. Edit it in Word.";

function once(haystack: string, needle: string): number | null {
  const first = haystack.indexOf(needle);
  if (needle.length === 0 || first < 0) return null;
  return haystack.indexOf(needle, first + 1) < 0 ? first : null;
}

export function locateValueSpan(fullText: string, quote: string, value: string): ValueSpan {
  const quoteAt = once(fullText, quote);
  if (quoteAt === null) return { ok: false, reason: QUOTE_NOT_UNIQUE };
  const valueAt = once(quote, value);
  if (valueAt === null) return { ok: false, reason: VALUE_NOT_UNIQUE };
  const start = quoteAt + valueAt;
  return { ok: true, range: { start, end: start + value.length } };
}
