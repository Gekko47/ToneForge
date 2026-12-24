/**
 * Pack segments into model batches in document order (Batch 36 / W4.4).
 *
 * A batch holds at most `TONE_BATCH_MAX_SEGMENTS` segments and, unless one
 * segment alone is larger, `TONE_BATCH_CHAR_BUDGET` characters. A segment is
 * never split.
 */
import { TONE_BATCH_CHAR_BUDGET, TONE_BATCH_MAX_SEGMENTS } from "../constants";
import type { ToneSegment } from "./segmenter";

export interface ToneBatch {
  readonly segments: readonly ToneSegment[];
  readonly characters: number;
}

export function batchSegments(segments: readonly ToneSegment[]): ToneBatch[] {
  const batches: ToneBatch[] = [];
  let current: ToneSegment[] = [];
  let characters = 0;
  const flush = (): void => {
    if (current.length > 0) batches.push({ segments: current, characters });
    current = [];
    characters = 0;
  };
  segments.forEach((segment) => {
    const size = segment.text.length;
    if (current.length >= TONE_BATCH_MAX_SEGMENTS || characters + size > TONE_BATCH_CHAR_BUDGET) {
      flush();
    }
    current.push(segment);
    characters += size;
  });
  flush();
  return batches;
}
