/**
 * Turn the shared document structure into tone segments (Batch 36 / W4.4).
 *
 * Eligible blocks of one section merge up to `SEGMENT_TARGET_WORDS`, long
 * blocks are split at sentence boundaries and fragments that stay under
 * `MIN_WORDS_FOR_OBSERVATION` are counted as skipped. Merged text is joined
 * with a newline so paragraph measures survive. Pure and synchronous.
 */
import { hashText } from "../../../shared/utils/text";
import type { DocumentStructure, OffsetRange, StructuralBlock } from "../../structure/types";
import { MIN_WORDS_FOR_OBSERVATION, SEGMENT_MAX_WORDS, SEGMENT_TARGET_WORDS } from "../constants";
import { blockUnits, type SegmentUnit } from "./units";

/** Maps one stretch of segment text back to the document. */
export interface SegmentPart {
  readonly nodeId: string;
  readonly segmentStart: number;
  readonly segmentEnd: number;
  readonly documentStart: number;
}

export interface ToneSegment {
  /** Stable for the same section, nodes and exact text. */
  readonly segmentId: string;
  readonly textHash: string;
  readonly sectionId: string;
  readonly text: string;
  readonly wordCount: number;
  readonly maskedRanges: readonly OffsetRange[];
  readonly parts: readonly SegmentPart[];
}

export interface SegmentationResult {
  readonly segments: readonly ToneSegment[];
  readonly skippedSegments: number;
  readonly eligibleCharacters: number;
  readonly excludedCharacters: number;
  readonly excludedByReason: Readonly<Record<string, number>>;
}

interface Group {
  units: SegmentUnit[];
  words: number;
}

/** A paragraph too short to stand alone joins a full-length neighbour, or nobody reads it. */
const MOST_WITH_A_SHORT_ONE = SEGMENT_MAX_WORDS + MIN_WORDS_FOR_OBSERVATION;

function canAppend(group: Group, unit: SegmentUnit): boolean {
  const combined = group.words + unit.words;
  if (combined <= SEGMENT_TARGET_WORDS) return true;
  return group.words < MIN_WORDS_FOR_OBSERVATION && combined <= MOST_WITH_A_SHORT_ONE;
}

/** Group one section's units, folding a short tail back into its predecessor. */
function groupUnits(units: readonly SegmentUnit[]): Group[] {
  const groups: Group[] = [];
  units.forEach((unit) => {
    const last = groups[groups.length - 1];
    if (last !== undefined && canAppend(last, unit)) {
      last.units.push(unit);
      last.words += unit.words;
      return;
    }
    groups.push({ units: [unit], words: unit.words });
  });
  const tail = groups[groups.length - 1];
  const previous = groups[groups.length - 2];
  if (
    tail !== undefined &&
    previous !== undefined &&
    tail.words < MIN_WORDS_FOR_OBSERVATION &&
    previous.words + tail.words <= MOST_WITH_A_SHORT_ONE
  ) {
    previous.units.push(...tail.units);
    previous.words += tail.words;
    groups.pop();
  }
  return groups;
}

function toSegment(sectionId: string, group: Group, seen: Map<string, number>): ToneSegment {
  const parts: SegmentPart[] = [];
  const maskedRanges: OffsetRange[] = [];
  let offset = 0;
  group.units.forEach((unit) => {
    parts.push({
      nodeId: unit.nodeId,
      segmentStart: offset,
      segmentEnd: offset + unit.text.length,
      documentStart: unit.documentStart,
    });
    unit.maskedRanges.forEach((range) => {
      maskedRanges.push({ start: range.start + offset, end: range.end + offset });
    });
    offset += unit.text.length + 1;
  });
  const text = group.units.map((unit) => unit.text).join("\n");
  const textHash = hashText(text);
  const nodes = group.units.map((unit) => unit.nodeId).join(",");
  const key = hashText(`${sectionId}|${nodes}|${textHash}`);
  const repeat = seen.get(key) ?? 0;
  seen.set(key, repeat + 1);
  return {
    segmentId: repeat === 0 ? key : `${key}~${repeat}`,
    textHash,
    sectionId,
    text,
    wordCount: group.words,
    maskedRanges,
    parts,
  };
}

/** Segment every section of `structure` in document order. */
export function segmentStructure(structure: DocumentStructure): SegmentationResult {
  const blocksById = new Map<string, StructuralBlock>();
  const excludedByReason: Record<string, number> = {};
  let eligibleCharacters = 0;
  let excludedCharacters = 0;
  structure.blocks.forEach((block) => {
    blocksById.set(block.nodeId, block);
    const overlap = block.analysisWindowOverlap;
    if (overlap === null) return;
    const length = overlap.end - overlap.start;
    if (block.eligibility.eligible) {
      eligibleCharacters += length;
      return;
    }
    excludedCharacters += length;
    const reason = block.eligibility.reasons[0] ?? "unknown";
    excludedByReason[reason] = (excludedByReason[reason] ?? 0) + length;
  });

  const segments: ToneSegment[] = [];
  const seen = new Map<string, number>();
  let skippedSegments = 0;
  structure.sections.forEach((section) => {
    const units = section.blockIds.flatMap((id) => {
      const block = blocksById.get(id);
      return block === undefined ? [] : blockUnits(block);
    });
    groupUnits(units).forEach((group) => {
      if (group.words < MIN_WORDS_FOR_OBSERVATION) {
        skippedSegments += 1;
        return;
      }
      segments.push(toSegment(section.id, group, seen));
    });
  });
  return {
    segments,
    skippedSegments,
    eligibleCharacters,
    excludedCharacters,
    excludedByReason,
  };
}
