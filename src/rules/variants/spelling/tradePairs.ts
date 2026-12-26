/**
 * Hyphens that construction and legal reports write two ways (ST-19).
 *
 * Both forms mean the same and are the same part of speech wherever they are matched. A
 * hyphen that depends on grammar is left out ("set off a claim", "a set-off"; "on site",
 * "on-site"), or is matched only before the nouns it describes ("as-built drawings").
 * A pair the author wants enforced goes in the profile's preferred terms.
 */
import type { SpellingPair } from "./families";

/** joined, hyphenated, and the endings each takes. */
const JOINED: readonly (readonly [string, string, string])[] = [
  ["subcontractor", "sub-contractor", " s"],
  ["subcontract", "sub-contract", " s ed ing"],
  ["subconsultant", "sub-consultant", " s"],
  ["substructure", "sub-structure", " s"],
  ["superstructure", "super-structure", " s"],
  ["counterclaim", "counter-claim", " s ed"],
  ["coordination", "co-ordination", ""],
  ["coordinator", "co-ordinator", " s"],
  ["cooperation", "co-operation", ""],
  ["timescale", "time-scale", " s"],
  ["workforce", "work-force", " s"],
  ["shortfall", "short-fall", " s"],
  ["overrun", "over-run", " s"],
  ["precast", "pre-cast", ""],
  ["prefabricated", "pre-fabricated", ""],
  ["backfill", "back-fill", " ed ing"],
  ["blockwork", "block-work", ""],
  ["brickwork", "brick-work", ""],
  ["formwork", "form-work", ""],
  ["groundworks", "ground-works", ""],
  ["earthworks", "earth-works", ""],
  ["daywork", "day-work", " s"],
  ["remeasure", "re-measure", " d ment"],
  ["redesign", "re-design", " ed ing"],
  ["resequence", "re-sequence", " d"],
  ["resequencing", "re-sequencing", ""],
  ["rework", "re-work", " ed ing"],
  ["reprogramme", "re-programme", " d"],
  ["reprogramming", "re-programming", ""],
  ["noncompliance", "non-compliance", " s"],
  ["nonconformance", "non-conformance", " s"],
  ["precommencement", "pre-commencement", ""],
  ["rebaseline", "re-baseline", " d"],
  ["rebaselining", "re-baselining", ""],
  ["retender", "re-tender", " ed ing"],
  ["reinspection", "re-inspection", " s"],
  ["handover", "hand-over", " s"],
  ["sitewide", "site-wide", ""],
  ["postcontract", "post-contract", ""],
];

export const TRADE_PAIRS: readonly SpellingPair[] = [
  ...JOINED.flatMap(([a, b, endings]) =>
    ["", ...endings.trim().split(" ").filter(Boolean)].map((ending) => ({
      key: `${a}${ending}`,
      a: `${a}${ending}`,
      b: `${b}${ending}`,
    })),
  ),
  { key: "as-built", a: "as-built", b: "as built" },
  { key: "as-planned", a: "as-planned", b: "as planned" },
];

const NOUNS =
  /^\s+(?:and\s+as[- ]\p{L}+\s+)?(?:drawings?|records?|programmes?|programs?|information|dates?|durations?|logic|data|surveys?|schedules?|comparison|analysis|versus|v|vs)\b/iu;

/** "The slab as built" is good English; "the as built drawings" is the other spelling. */
export function describesNoun(surface: string, rest: string): boolean {
  return !/^as[- ](?:built|planned)$/iu.test(surface) || NOUNS.test(rest);
}

/** The word itself, since "joined" does not describe "as-built". */
export function tradeLabel(formId: string, groupKey: string | undefined): string | undefined {
  const pair = TRADE_PAIRS.find(({ key }) => groupKey === `spelling:trade:${key}`);
  return formId === "a" ? pair?.a : pair?.b;
}
