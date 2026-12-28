/**
 * Tone with no AI, provider or permission (ADR-0188).
 *
 * Pure and synchronous: it takes the structure the pane already read and returns
 * findings. Nothing here can reach a provider.
 */
import type { DocumentStructure } from "../../structure/types";
import type { BaselinePolicy } from "../baseline/resolveBaseline";
import { classifyStructure, type SectionPurposes } from "../engine/sections";
import { segmentStructure } from "../segment/segmenter";
import { findCertaintySwaps } from "./certainty";
import { findDrift } from "./drift";
import { findMeasuredShifts } from "./measured";
import { findParagraphJumps, paragraphsOf } from "./neighbours";
import {
  findMisplacedOpinion,
  findMixedIntroductions,
  findNewSummaryPoints,
  findOpinionAsFact,
  findVagueLimits,
} from "./opinions";
import { findLegalConclusions, findLoadedWords } from "./ownVoice";
import { findUnevenParties } from "./parties";
import { DEFAULT_LOCAL_TONE } from "./settings";
import type { LocalToneFinding, LocalToneSettings } from "./types";
import { voiceSentences } from "./voice";

export { DEFAULT_LOCAL_TONE, localToneSettings } from "./settings";
export type { LocalToneCheck, LocalToneFinding, LocalToneSettings, TonePlace } from "./types";

export interface LocalToneReport {
  readonly findings: readonly LocalToneFinding[];
  readonly paragraphs: number;
  /** Sections whose heading does not say what they are for. */
  readonly unnamedSections: number;
  readonly sections: number;
  readonly noNorm: number;
}

export function reviewToneLocally(
  structure: DocumentStructure,
  options: {
    settings?: LocalToneSettings;
    policy?: BaselinePolicy | undefined;
    purposes?: SectionPurposes;
  } = {},
): LocalToneReport {
  const settings = options.settings ?? DEFAULT_LOCAL_TONE;
  const { sections: purposes } = classifyStructure(structure, options.purposes);
  const sentences = voiceSentences(structure, purposes);
  const starts = structure.blocks.flatMap(({ analysisWindowOverlap }) =>
    analysisWindowOverlap === null ? [] : [analysisWindowOverlap.start],
  );
  const measured = findMeasuredShifts({
    segments: segmentStructure(structure).segments,
    purposes,
    analysisStart: starts.reduce((least, start) => Math.min(least, start), Infinity),
    avoid: settings.avoid,
    policy: options.policy,
  });
  const paragraphs = paragraphsOf(sentences);
  const drift = findDrift(paragraphs);
  const read = new Set(sentences.map(({ sectionId }) => sectionId));
  return {
    findings: [
      ...findLoadedWords(sentences, settings),
      ...findMisplacedOpinion(sentences, settings),
      ...findOpinionAsFact(sentences, settings),
      ...findMixedIntroductions(sentences),
      ...findNewSummaryPoints(sentences),
      ...findVagueLimits(sentences),
      ...findUnevenParties(sentences),
      ...findLegalConclusions(sentences, settings),
      ...findCertaintySwaps(sentences),
      ...drift.findings,
      ...findParagraphJumps(paragraphs, drift.qualities),
      ...measured.findings,
    ],
    paragraphs: paragraphs.length,
    sections: read.size,
    unnamedSections: purposes.filter(({ id, function: fn }) => read.has(id) && fn === "unknown")
      .length,
    noNorm: measured.noNorm,
  };
}
