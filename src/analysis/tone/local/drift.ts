/**
 * A manner of writing that changes steadily from the start of a report to its end (TN-5).
 *
 * One section beside the next shows nothing: each is only a little further on. So the
 * whole run of sections is measured, and a steady change is reported once.
 */
import type { SectionFunction } from "../../structure/types";
import { shownPlaces, type Paragraph } from "./neighbours";
import type { LocalToneFinding } from "./types";

/** UNCALIBRATED: fewer sections than this cannot show a direction. */
const MIN_SECTIONS = 6;
/** UNCALIBRATED: a shorter section turns one word into a high rate. */
const MIN_SECTION_WORDS = 40;
/** UNCALIBRATED: the share of section pairs that must go the same way, less those that do not. */
const STEADY = 0.7;
/** UNCALIBRATED: marks in each 100 words that the last third must gain on the first. */
const MIN_RISE = 1.5;
/** One or two words are a slip, not a direction. */
const MIN_MARKS = 5;

/** These rightly sound different from the reasoning they sit beside. */
const OWN_MANNER: ReadonlySet<SectionFunction> = new Set([
  "title_cover",
  "executive_summary",
  "conclusions",
  "recommendations",
  "references",
  "appendices",
]);

const TEXT = {
  informal: {
    headline: "The report grows less formal as it goes on",
    summary: "Each part has more words that belong to speech than the parts before it.",
  },
  heated: {
    headline: "The report grows more heated as it goes on",
    summary: "Each part has more strong words than the parts before it.",
  },
  firm: {
    headline: "The report grows more certain as it goes on",
    summary:
      "Each part has more words of certainty than the parts before it. Say what made you surer.",
  },
  hedged: {
    headline: "The report grows more cautious as it goes on",
    summary: "Each part has more words of doubt than the parts before it. Say what is in doubt.",
  },
} as const;
export type DriftQuality = keyof typeof TEXT;
const QUALITIES = Object.keys(TEXT) as DriftQuality[];

interface Part {
  readonly paragraphs: readonly Paragraph[];
  readonly words: number;
}

function partsOf(paragraphs: readonly Paragraph[]): Part[] {
  const bySection = new Map<string, Paragraph[]>();
  paragraphs.forEach((paragraph) => {
    const purpose = paragraph.sentences[0]?.purpose;
    if (purpose !== undefined && OWN_MANNER.has(purpose)) return;
    const own = bySection.get(paragraph.sectionId);
    if (own === undefined) bySection.set(paragraph.sectionId, [paragraph]);
    else own.push(paragraph);
  });
  return [...bySection.values()]
    .map((own) => ({ paragraphs: own, words: own.reduce((sum, { words }) => sum + words, 0) }))
    .filter(({ words }) => words >= MIN_SECTION_WORDS);
}

const marksIn = (parts: readonly Part[], quality: DriftQuality): number =>
  parts.reduce(
    (sum, part) => sum + part.paragraphs.reduce((own, { marks }) => own + marks[quality].length, 0),
    0,
  );
const rateOf = (parts: readonly Part[], quality: DriftQuality): number =>
  (100 * marksIn(parts, quality)) / parts.reduce((sum, { words }) => sum + words, 0);

/** Kendall's measure: 1 when every later part is higher, 0 when there is no direction. */
function steadiness(rates: readonly number[]): number {
  const signs = rates.flatMap((rate, index) =>
    rates.slice(index + 1).map((later) => Math.sign(later - rate)),
  );
  return signs.reduce((sum, sign) => sum + sign, 0) / signs.length;
}

export interface Drift {
  readonly qualities: ReadonlySet<DriftQuality>;
  readonly findings: readonly LocalToneFinding[];
}

export function findDrift(paragraphs: readonly Paragraph[]): Drift {
  const parts = partsOf(paragraphs);
  if (parts.length < MIN_SECTIONS) return { qualities: new Set(), findings: [] };
  const third = Math.floor(parts.length / 3);
  const first = parts.slice(0, third);
  const last = parts.slice(-third);
  const drifting = QUALITIES.filter(
    (quality) =>
      marksIn(last, quality) >= MIN_MARKS &&
      rateOf(last, quality) - rateOf(first, quality) >= MIN_RISE &&
      steadiness(parts.map((part) => rateOf([part], quality))) >= STEADY,
  );
  return {
    qualities: new Set(drifting),
    findings: drifting.map((quality): LocalToneFinding => ({
      key: `tone-local-drift-${quality}`,
      check: "drift",
      priority: "medium",
      confidence: "moderate",
      headline: TEXT[quality].headline,
      summary: TEXT[quality].summary,
      whyItMatters: "The report should read as one piece of work, by one careful writer.",
      places: shownPlaces(
        last.flatMap((part) => part.paragraphs),
        first.flatMap((part) => part.paragraphs),
        quality,
      ),
    })),
  };
}
