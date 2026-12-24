/**
 * Eligible block text cut into mergeable units (Batch 36 / W4.4).
 *
 * A unit is the in-window text of one eligible block, or a sentence-bounded
 * piece of a block longer than `SEGMENT_MAX_WORDS`. Offsets stay provable: the
 * unit text is an exact slice of the captured document text.
 */
import { scanSentences } from "../../structure/sentences";
import type { OffsetRange, StructuralBlock } from "../../structure/types";
import { SEGMENT_MAX_WORDS, SEGMENT_TARGET_WORDS } from "../constants";
import { tokenise } from "../measure/tokenise";

export interface SegmentUnit {
  readonly nodeId: string;
  readonly text: string;
  /** Absolute review-view offset of `text`. */
  readonly documentStart: number;
  /** Quoted ranges relative to `text`. */
  readonly maskedRanges: readonly OffsetRange[];
  readonly words: number;
}

function clipRanges(
  ranges: readonly OffsetRange[],
  start: number,
  end: number,
): readonly OffsetRange[] {
  const clipped: OffsetRange[] = [];
  ranges.forEach((range) => {
    const from = Math.max(range.start, start);
    const to = Math.min(range.end, end);
    if (from < to) clipped.push({ start: from - start, end: to - start });
  });
  return clipped;
}

/** Measured words, so quoted material never counts towards a minimum. */
export function countSegmentWords(text: string, maskedRanges: readonly OffsetRange[]): number {
  return tokenise(text, [], maskedRanges).length;
}

function sliceUnit(unit: SegmentUnit, start: number, end: number): SegmentUnit {
  const text = unit.text.slice(start, end);
  const maskedRanges = clipRanges(unit.maskedRanges, start, end);
  return {
    nodeId: unit.nodeId,
    text,
    documentStart: unit.documentStart + start,
    maskedRanges,
    words: countSegmentWords(text, maskedRanges),
  };
}

/** Pack whole sentences towards the target without passing the maximum. */
function splitLongUnit(unit: SegmentUnit): SegmentUnit[] {
  const pieces: SegmentUnit[] = [];
  let start = -1;
  let end = -1;
  let words = 0;
  const flush = (): void => {
    if (start >= 0) pieces.push(sliceUnit(unit, start, end));
    start = -1;
    words = 0;
  };
  scanSentences(unit.text).forEach((sentence) => {
    const sentenceWords = sliceUnit(unit, sentence.start, sentence.end).words;
    if (words >= SEGMENT_TARGET_WORDS || words + sentenceWords > SEGMENT_MAX_WORDS) flush();
    if (start < 0) start = sentence.start;
    end = sentence.end;
    words += sentenceWords;
  });
  flush();
  return pieces;
}

/** The units of one eligible block, restricted to the analysis window. */
export function blockUnits(block: StructuralBlock): SegmentUnit[] {
  const overlap = block.analysisWindowOverlap;
  if (!block.eligibility.eligible || overlap === null) return [];
  const from = overlap.start - block.documentStart;
  const to = overlap.end - block.documentStart;
  const text = block.text.slice(from, to);
  const maskedRanges = clipRanges(block.maskedRanges, from, to);
  const unit: SegmentUnit = {
    nodeId: block.nodeId,
    text,
    documentStart: overlap.start,
    maskedRanges,
    words: countSegmentWords(text, maskedRanges),
  };
  if (unit.words === 0) return [];
  return unit.words > SEGMENT_MAX_WORDS ? splitLongUnit(unit) : [unit];
}
