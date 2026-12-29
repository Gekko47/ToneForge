/**
 * Hyphens that construction and legal reports write two ways (ST-19).
 *
 * Both forms mean the same and are the same part of speech wherever they are matched. A
 * hyphen that depends on grammar is left out ("set off a claim", "a set-off"; "on site",
 * "on-site"), or is matched only before the nouns it describes ("as-built drawings").
 * "Re-cover", "re-form" and "re-sign" are other words than "recover", "reform" and "resign".
 * A pair the author wants enforced goes in the profile's preferred terms.
 */
import type { SpellingPair } from "./families";

/** joined, hyphenated, and the endings each takes. */
const JOINED: readonly (readonly [string, string, string])[] = [
  ["superstructure", "super-structure", " s"],
  ["counterclaim", "counter-claim", " s ed"],
  ["coordination", "co-ordination", ""],
  ["coordinator", "co-ordinator", " s"],
  ["cooperation", "co-operation", ""],
  ["timescale", "time-scale", " s"],
  ["workforce", "work-force", " s"],
  ["shortfall", "short-fall", " s"],
  ["overrun", "over-run", " s"],
  ["backfill", "back-fill", " ed ing"],
  ["blockwork", "block-work", ""],
  ["brickwork", "brick-work", ""],
  ["formwork", "form-work", ""],
  ["groundworks", "ground-works", ""],
  ["earthworks", "earth-works", ""],
  ["daywork", "day-work", " s"],
  ["handover", "hand-over", " s"],
  ["sitewide", "site-wide", ""],
];

/**
 * Each prefix is paired before each stem, so a form is not missed for want of a whole
 * word. A stem must mean the same with either spelling: "cover", "form", "sign" and
 * "creation" are not listed, since "re-cover" and "recover" are two words.
 */
const PREFIXES = ["pre", "post", "re", "de", "sub", "non"] as const;
const STEMS: readonly (readonly [string, string])[] = [
  ["contractor", " s"],
  ["contract", " s ed ing"],
  ["consultant", " s"],
  ["structure", " s"],
  ["cast", ""],
  ["fabricated", ""],
  ["measure", " d ment"],
  ["design", " ed ing"],
  ["sequence", " d"],
  ["sequencing", ""],
  ["work", " ed ing"],
  ["programme", " d"],
  ["programming", ""],
  ["compliance", " s"],
  ["conformance", " s"],
  ["commencement", ""],
  ["baseline", " d"],
  ["baselining", ""],
  ["tender", " ed ing"],
  ["inspection", " s"],
  ["commissioning", ""],
  ["construction", ""],
  ["installation", " s"],
  ["assembly", ""],
  ["assembled", ""],
  ["mobilisation", " s"],
  ["tensioning", ""],
  ["tensioned", ""],
  ["commission", " ed ing"],
  ["construct", " ed ing"],
  ["install", " ed ing"],
  ["assemble", " d"],
  ["mobilise", " d"],
  ["watering", ""],
  ["completion", ""],
  ["fabrication", ""],
  ["floor", " s"],
  ["base", " s"],
  ["finish", " ed ing"],
  ["finished", ""],
];

const PREFIXED = PREFIXES.flatMap((prefix) =>
  STEMS.map(([stem, endings]) => [`${prefix}${stem}`, `${prefix}-${stem}`, endings] as const),
);

/** "Commissioning" is a stem and an ending of "commission", so each surface is kept once. */
const GENERATED: readonly SpellingPair[] = [...JOINED, ...PREFIXED].flatMap(([a, b, endings]) =>
  ["", ...endings.trim().split(" ").filter(Boolean)].map((ending) => ({
    key: `${a}${ending}`,
    a: `${a}${ending}`,
    b: `${b}${ending}`,
  })),
);

export const TRADE_PAIRS: readonly SpellingPair[] = [
  ...new Map(GENERATED.map((pair) => [pair.key, pair])).values(),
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
