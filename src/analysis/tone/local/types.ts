/** What the Tone checks that need no AI report (TN-1, TN-4 and TN-11 to TN-16). */
import type { SectionFunction } from "../../structure/types";
import type { ConfidenceLabel } from "../contracts/observation";

export const LOCAL_TONE_CHECKS = [
  "advocacy",
  "opinionAsFact",
  "opinionWords",
  "factAsOpinion",
  "sectionPurpose",
  "summaryPoint",
  "vagueLimit",
  "parties",
  "legal",
  "certainty",
  "neighbour",
  "drift",
  "measured",
] as const;
export type LocalToneCheck = (typeof LOCAL_TONE_CHECKS)[number];

/** Exact document words, as absolute offsets. */
export interface TonePlace {
  readonly nodeId: string;
  readonly start: number;
  readonly end: number;
  readonly text: string;
  /** A passage shown beside the finding, not one that it questions. */
  readonly compared?: boolean;
}

export interface LocalToneFinding {
  /** Stable while the words and their section stay the same. */
  readonly key: string;
  readonly check: LocalToneCheck;
  readonly priority: "medium" | "low";
  readonly confidence: ConfidenceLabel;
  readonly headline: string;
  readonly summary: string;
  readonly whyItMatters: string;
  readonly places: readonly TonePlace[];
  /** Names the press that accepts the finding for the whole report. */
  readonly acceptLabel?: string;
}

export interface LocalToneSettings {
  /** Words the author never wants, from the tone profile. */
  readonly avoid: readonly string[];
  /** Built-in words the author accepts. */
  readonly allow: readonly string[];
  /** Sections that should hold no opinion. */
  readonly factualSections: readonly SectionFunction[];
  /** False when the instructions ask for legal conclusions. */
  readonly askLegalConclusions: boolean;
}
