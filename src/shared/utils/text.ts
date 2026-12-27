/**
 * Pure text helpers used by deterministic rules and metrics.
 * No Office dependency — fully unit-testable.
 */

export const ELLIPSIS = "\u2026";
export const EM_DASH = "\u2014";
export const EN_DASH = "\u2013";
export const LEFT_DOUBLE_QUOTE = "\u201c";
export const RIGHT_DOUBLE_QUOTE = "\u201d";
export const LEFT_SINGLE_QUOTE = "\u2018";
export const RIGHT_SINGLE_QUOTE = "\u2019";
export const NON_BREAKING_SPACE = "\u00a0";

/** Split text into sentences on `.`, `!`, `?` boundaries. */
export function splitSentences(text: string): string[] {
  return text
    .split(/(?<=[.!?]\p{Cc}*)\s+/u)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

/** Split text into paragraphs on blank lines. */
export function splitParagraphs(text: string): string[] {
  return text
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter((p) => p.length > 0);
}

/** Count words (whitespace-delimited tokens). */
export function countWords(text: string): number {
  const trimmed = text.trim();
  if (trimmed.length === 0) return 0;
  return trimmed.split(/\s+/).length;
}

/** Count occurrences of a substring (overlapping allowed). */
export function countSubstring(text: string, needle: string): number {
  if (needle.length === 0) return 0;
  let count = 0;
  let idx = 0;
  while ((idx = text.indexOf(needle, idx)) !== -1) {
    count++;
    idx += 1;
  }
  return count;
}

/**
 * The twelve English month names, in calendar order.
 *
 * A plain table rather than a locale API: the date rule names the month when it
 * writes the `day-month-year` shape, and it must do so the same way whether or
 * not the host ships `Intl`. `monthNumber` reverses the table so a spelled date
 * can be rewritten into a numeric one.
 */
export const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

/**
 * The 1–12 month number a name denotes, or null if it is not a month name.
 *
 * A three-letter prefix matches, so `Jan` and `Sept` resolve as well as the full
 * names: the date recogniser accepts `[A-Za-z]{3,9}`, and `31 Jan 2026` names
 * the same month as `31 January 2026`. A name shorter than three letters is
 * refused rather than guessed — `Ma` is May and March both.
 */
export function monthNumber(name: string): number | null {
  const needle = name.trim().toLowerCase();
  if (needle.length < 3) return null;
  const index = MONTH_NAMES.findIndex((month) => month.toLowerCase().startsWith(needle));
  return index === -1 ? null : index + 1;
}

/**
 * Whether the character at `index` is a thousands group mark.
 *
 * **Why this lives here.** Two rules decide whether a separator between digits is a
 * decimal point or a group mark, and they must agree exactly: when they disagree, one
 * of them offers to rewrite `1,000` as `1.000` and the other reports the same comma as
 * correct, and the planner then holds two overlapping changes over one character.
 * A shared predicate is what makes "exactly one section owns each behaviour" checkable
 * rather than aspirational.
 *
 * The test is structural and separator-agnostic, because `1.000` is grouped under a
 * comma-decimal profile just as `1,000` is under a dot-decimal one. A mark is a group
 * mark when it has one to three digits before it since the last non-digit, and exactly
 * three after it.
 */
export function isThousandsGroupMark(text: string, index: number): boolean {
  let leading = 0;
  while (index - leading > 0 && /\d/u.test(text[index - leading - 1] ?? "")) leading += 1;
  if (leading < 1 || leading > 3) return false;
  const boundary = text[index - leading - 1];
  if (boundary !== undefined && /\d/u.test(boundary)) return false;
  return /^\d{3}(?!\d)/u.test(text.slice(index + 1));
}

/** Mean of a numeric array; returns null for empty input. */
export function mean(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  return values.reduce((a, b) => a + b, 0) / values.length;
}

/** Population standard deviation; returns null for empty input. */
export function stdDev(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  const m = mean(values);
  if (m === null) return null;
  const variance = values.reduce((sum, v) => sum + (v - m) ** 2, 0) / values.length;
  return Math.sqrt(variance);
}

/** Strip leading/trailing whitespace from each line without collapsing internal spaces. */
export function normalizeLineEndings(text: string): string {
  return text.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
}

/**
 * Remove a single trailing paragraph mark from host-returned text.
 *
 * Word's `Paragraph.text` ends in a paragraph mark — `\r` for a body paragraph,
 * `\u0007` in a table cell — while a `Selection`'s text normally does not, and
 * both describe the same paragraph. Any comparison between "the text the user
 * selected" and "the paragraph's own text" must normalise the mark away first,
 * or a whole-paragraph check reads an unchanged paragraph as changed. Only one
 * trailing mark is removed, so additional trailing line breaks or soft breaks
 * are preserved as content, and a real edit — a merged or split paragraph, or
 * any character change — still differs.
 *
 * Shared by the selection capture (`word/selectionScope`, deciding whether a
 * selection is a whole paragraph) and the change precondition
 * (`changes/preconditions`, matching a live paragraph against its expected
 * text) so the two cannot drift on what "the same paragraph text" means.
 */
export function stripParagraphMark(text: string): string {
  return text.replace(/[\r\n\u0007]$/, "");
}

/** FNV-1a 32-bit hash — fast, deterministic, good enough for stale guards. */
export function hashText(text: string): string {
  return [...text]
    .reduce((hash, char) => {
      const h = (hash ^ char.charCodeAt(0)) >>> 0;
      return (h * 16777619) >>> 0;
    }, 2166136261)
    .toString(16)
    .padStart(8, "0");
}

/**
 * The position in `haystack` of the `needle` occurrence nearest to `near`.
 *
 * A tracked edit drifts a recorded offset by the length of the deleted text
 * before it, so a recorded offset names only roughly where the text sits; the
 * closest occurrence is the one that offset meant. Returns `near` itself when the
 * text already sits exactly there, and -1 when `needle` is absent (or empty).
 *
 * Shared by the apply path (`word/revisionAdapter` relocating a change) and the
 * highlight path (`word/sourceLocator` relocating a finding) so the two agree on
 * where a reviewed-view offset lands in the raw view `Range.set` counts.
 */
export function nearestOccurrence(haystack: string, needle: string, near: number): number {
  if (needle.length === 0) return -1;
  if (haystack.slice(near, near + needle.length) === needle) return near;
  let best = -1;
  let cursor = haystack.indexOf(needle);
  while (cursor !== -1) {
    if (best === -1 || Math.abs(cursor - near) < Math.abs(best - near)) best = cursor;
    cursor = haystack.indexOf(needle, cursor + 1);
  }
  return best;
}

/**
 * Locate `needle` in the raw view, searching forward from `from` and skipping
 * occurrences that overlap a tracked deleted range.
 *
 * A reviewed-view offset names only roughly where the text sits in the raw view
 * `Range.set` counts, because a tracked deletion before it shifts the position
 * by the deleted length (ADR-0144). The occurrence the offset meant is the first
 * one at or after `from` that is not itself inside text a revision marked for
 * deletion — a deleted occurrence is not live text, so selecting it would
 * highlight or rewrite something the user cannot see. Returns -1 when no live
 * occurrence exists.
 *
 * Shared by the apply path (`word/revisionAdapter`) and the highlight path
 * (`word/sourceLocator`) so the two agree on which occurrence is live.
 */
export function locateInRawView(
  haystack: string,
  needle: string,
  from: number,
  deletedRanges: readonly { start: number; end: number }[],
): number {
  if (needle.length === 0) return -1;
  const overlapsDeleted = (start: number, end: number): boolean =>
    deletedRanges.some((range) => start < range.end && range.start < end);
  let cursor = haystack.indexOf(needle, Math.max(0, from));
  while (cursor !== -1) {
    if (!overlapsDeleted(cursor, cursor + needle.length)) return cursor;
    cursor = haystack.indexOf(needle, cursor + 1);
  }
  return -1;
}

/**
 * Translate a reviewed-view (accept-all) offset into the raw view offset.
 *
 * Detection reads `getReviewedText("Current")`, which omits text a tracked
 * revision marked for deletion, while `Range.set`/`Range.select` count the raw
 * body text that still holds it (ADR-0144). Every character of tracked deletion
 * before an offset shifts its raw position by that length, so a reviewed offset
 * names a raw position only once that shift is added back. `deletedRanges` are
 * raw coordinates (from `Body.getTrackedChanges`).
 *
 * This is what keeps a relocation honest for a repeated character. Searching the
 * raw text from the unreconciled reviewed offset starts too early, so a needle
 * such as `"` can match an EARLIER live quote than the one the finding named —
 * which is why the same quote is rewritten while the intended one is never
 * reached. With the mapped offset the search begins at the occurrence itself.
 *
 * A deleted range that begins at or before the mapped position pushes the
 * position past it; because the ranges are sorted, the first one that begins
 * after the position ends the walk. Returns the offset unchanged when nothing
 * was deleted.
 */
export function reviewedToRawOffset(
  reviewedOffset: number,
  deletedRanges: readonly { start: number; end: number }[],
): number {
  if (deletedRanges.length === 0) return reviewedOffset;
  let mapped = reviewedOffset;
  [...deletedRanges]
    .sort((left, right) => left.start - right.start)
    .every((range) => {
      if (range.start > mapped) return false;
      mapped += Math.max(0, range.end - range.start);
      return true;
    });
  return mapped;
}

/**
 * Map a raw-view offset back into the accept-all view.
 *
 * The inverse of [`alignReviewedToRaw`]: an accept-all view is the raw view
 * with tracked-deletion runs removed, so raw characters that do not match the
 * next reviewed character are skipped. Returns -1 when the offset is outside
 * the raw text, and 0 when the reviewed view is empty.
 *
 * Node source ranges are compared against analysis text and finding offsets,
 * both of which live in the accept-all view. Word range APIs keep counting the
 * raw view, so callers that need raw coordinates carry them separately and
 * translate at the boundary rather than mixing the two spaces.
 */
export function alignRawToReviewed(
  reviewedText: string,
  rawText: string,
  rawOffset: number,
): number {
  if (rawOffset < 0) return -1;
  if (rawOffset > rawText.length) return -1;
  if (reviewedText.length === 0) return 0;
  // Code-unit walk, not code points: offsets are UTF-16 indices into the string.
  let reviewedAt = 0;
  let rawAt = 0;
  while (rawAt < rawOffset) {
    if (reviewedAt < reviewedText.length && rawText[rawAt] === reviewedText[reviewedAt]) {
      reviewedAt += 1;
    }
    rawAt += 1;
  }
  return reviewedAt;
}

/**
 * Align the accept-all view against the raw view and map an offset across.
 *
 * Detection reads `getReviewedText("Current")`, which omits text a tracked
 * revision marked for deletion, while `Range.set`/`Range.select` count the
 * raw body text that still holds it (ADR-0144). The host's
 * `Body.getTrackedChanges` is supposed to name the deleted runs so their
 * length can be added back, but after ToneForge applies its own corrections
 * as OOXML insertions the collections report no `Deleted` revisions, so the
 * offset mapping is the identity and a reviewed offset names a raw position
 * too early by exactly the deleted length before it. For a repeated needle
 * such as `"` that drift relocates the target onto an earlier live quote, so
 * the finding is rewritten while the intended one is never reached and is
 * identified again on the next run.
 *
 * The two views themselves are the ground truth the host does agree on: the
 * accept-all view is the raw view with the deleted runs removed, so walking
 * both in step and skipping the extra raw characters reproduces the deleted
 * length without asking `getTrackedChanges` for it. Returns -1 when the two
 * views cannot be aligned at that offset (a divergence the walk cannot
 * explain, or an offset past the accept-all text), so the caller falls back
 * to the reviewed offset rather than trusting a position the views no longer
 * justify.
 */
export function alignReviewedToRaw(
  reviewedText: string,
  rawText: string,
  reviewedOffset: number,
): number {
  if (reviewedOffset < 0) return -1;
  if (reviewedOffset > reviewedText.length) return -1;
  if (reviewedText.length === 0) return 0;
  // Code-unit walk, not code points: offsets are UTF-16 indices into the string.
  let reviewedAt = 0;
  let rawAt = 0;
  /*
   * Walk the reviewed code units that come BEFORE the offset, matching each
   * to its raw counterpart and skipping the extra raw code units (the tracked
   * deletions the accept-all view omits). The offset is a position between
   * code units: it sits just past the last matched reviewed code unit, so if
   * there is a next reviewed code unit the raw position advances to it;
   * otherwise the offset is at the end of the reviewed text and the raw
   * position is the current raw cursor.
   */
  while (reviewedAt < reviewedOffset) {
    const next = reviewedText[reviewedAt];
    while (rawAt < rawText.length && rawText[rawAt] !== next) {
      rawAt += 1;
    }
    if (rawAt >= rawText.length) return -1;
    reviewedAt += 1;
    rawAt += 1;
  }
  if (reviewedOffset < reviewedText.length) {
    const next = reviewedText[reviewedOffset];
    while (rawAt < rawText.length && rawText[rawAt] !== next) {
      rawAt += 1;
    }
    if (rawAt >= rawText.length) return -1;
  }
  return rawAt;
}
