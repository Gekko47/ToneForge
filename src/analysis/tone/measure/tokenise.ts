/**
 * Single-pass word/token scanner for measured tone features.
 *
 * Offsets are relative to `text`; sentence indexes come from the shared
 * `SentenceSpan[]` produced by `analysis/structure/sentences.ts`. Masked ranges
 * (inline quotations) are skipped so quoted material is never measured. The
 * scanner uses one `while` loop over char codes; no regex is built inside it.
 */
import type { SentenceSpan } from "../../structure/sentences";
import type { OffsetRange } from "../../structure/types";

export interface WordToken {
  readonly text: string;
  readonly lower: string;
  readonly start: number;
  readonly end: number;
  /** Shared sentence index, or `-1` when the token sits outside every span. */
  readonly sentenceIndex: number;
}

export interface NormalizedOffsetRange {
  readonly start: number;
  readonly end: number;
}

const APOSTROPHE_GLOBAL = /\u2019/g;
const HYPHEN = 45;
const DOT = 46;

function isLetterCode(code: number): boolean {
  return (code >= 65 && code <= 90) || (code >= 97 && code <= 122);
}

function isDigitCode(code: number): boolean {
  return code >= 48 && code <= 57;
}

function isWordCode(code: number): boolean {
  return isLetterCode(code) || isDigitCode(code);
}

function isApostropheCode(code: number): boolean {
  return code === 39 || code === 8217;
}

/** Sorts and clamps masked ranges to `text`, dropping empty spans. */
export function normalizeMaskedRanges(
  text: string,
  ranges: readonly OffsetRange[],
): NormalizedOffsetRange[] {
  const normalized: NormalizedOffsetRange[] = [];
  ranges.forEach((range) => {
    const start = Math.max(0, Math.min(range.start, text.length));
    const end = Math.max(0, Math.min(range.end, text.length));
    if (start < end) normalized.push({ start, end });
  });
  normalized.sort((left, right) => left.start - right.start || left.end - right.end);
  return normalized;
}

function lowerToken(surface: string): string {
  return surface.toLowerCase().replace(APOSTROPHE_GLOBAL, "'");
}

type MaskLookup = (position: number) => NormalizedOffsetRange | undefined;

function extendToken(text: string, start: number, maskedAt: MaskLookup): number {
  let end = start + 1;
  while (end < text.length) {
    if (maskedAt(end) !== undefined) break;
    const code = text.charCodeAt(end);
    if (isWordCode(code)) {
      end += 1;
      continue;
    }
    if (end + 1 >= text.length) break;
    const after = text.charCodeAt(end + 1);
    if (!isWordCode(after)) break;
    if (isApostropheCode(code) || code === HYPHEN) {
      end += 1;
      continue;
    }
    if (code === DOT) {
      const previous = text.charCodeAt(end - 1);
      if (isDigitCode(previous) && isDigitCode(after)) {
        end += 1;
        continue;
      }
    }
    break;
  }
  return end;
}

/**
 * Tokenise `text` once, skipping every masked range.
 *
 * Apostrophes are kept inside contractions and hyphens inside compounds, and
 * decimal points between digits stay in the token, so word counts match the
 * whitespace word measure used by the synthetic fixtures.
 */
export function tokenise(
  text: string,
  sentences: readonly SentenceSpan[],
  maskedRanges: readonly OffsetRange[] = [],
): WordToken[] {
  const tokens: WordToken[] = [];
  const masks = normalizeMaskedRanges(text, maskedRanges);
  let maskCursor = 0;
  let sentenceCursor = 0;
  const maskedAt: MaskLookup = (position) => {
    while (maskCursor < masks.length) {
      const candidate = masks[maskCursor];
      if (candidate === undefined) return undefined;
      if (candidate.end <= position) {
        maskCursor += 1;
        continue;
      }
      return candidate.start <= position ? candidate : undefined;
    }
    return undefined;
  };

  let index = 0;
  while (index < text.length) {
    const masked = maskedAt(index);
    if (masked !== undefined) {
      index = masked.end;
      continue;
    }
    if (!isWordCode(text.charCodeAt(index))) {
      index += 1;
      continue;
    }
    const end = extendToken(text, index, maskedAt);
    let sentenceIndex = -1;
    while (sentenceCursor < sentences.length) {
      const span = sentences[sentenceCursor];
      if (span === undefined || span.end <= index) {
        sentenceCursor += 1;
        continue;
      }
      if (span.start <= index) sentenceIndex = span.index;
      break;
    }
    const surface = text.slice(index, end);
    tokens.push({ text: surface, lower: lowerToken(surface), start: index, end, sentenceIndex });
    index = end;
  }
  return tokens;
}
