/**
 * Closed `our` / `or` spelling stems (Batch 27 / R:B2.2).
 *
 * Unit names (`metre`, `litre`, `kilometre`) and technical pairs (`program`,
 * `disk`, `dialog`, `analog`, `practice/practise`, `licence/license`,
 * `tyre/tire`, `kerb/curb`, `draught/draft`, `cheque/check`) are deliberately
 * absent. Endings are explicit so no algorithmic suffix stripping is involved.
 */
import type { SpellingStem, SpellingSuffixPair } from "./families";

const COLOUR: readonly SpellingSuffixPair[] = [
  { a: "our", b: "or" },
  { a: "ours", b: "ors" },
  { a: "oured", b: "ored" },
  { a: "ouring", b: "oring" },
  { a: "ourful", b: "orful" },
  { a: "ourless", b: "orless" },
];

const FAVOUR: readonly SpellingSuffixPair[] = [
  { a: "our", b: "or" },
  { a: "ours", b: "ors" },
  { a: "oured", b: "ored" },
  { a: "ouring", b: "oring" },
  { a: "ourite", b: "orite" },
  { a: "ourites", b: "orites" },
  { a: "ourable", b: "orable" },
];

const HONOUR: readonly SpellingSuffixPair[] = [
  { a: "our", b: "or" },
  { a: "ours", b: "ors" },
  { a: "oured", b: "ored" },
  { a: "ouring", b: "oring" },
  { a: "ourable", b: "orable" },
];

const BEHAVIOUR: readonly SpellingSuffixPair[] = [
  { a: "iour", b: "ior" },
  { a: "iours", b: "iors" },
  { a: "ioural", b: "ioral" },
  { a: "iourally", b: "iorally" },
];

const NEIGHBOUR: readonly SpellingSuffixPair[] = [
  { a: "our", b: "or" },
  { a: "ours", b: "ors" },
  { a: "oured", b: "ored" },
  { a: "ouring", b: "oring" },
  { a: "ourhood", b: "orhood" },
  { a: "ourhoods", b: "orhoods" },
];

const LABOUR: readonly SpellingSuffixPair[] = [
  { a: "our", b: "or" },
  { a: "ours", b: "ors" },
  { a: "oured", b: "ored" },
  { a: "ouring", b: "oring" },
  { a: "ourer", b: "orer" },
  { a: "ourers", b: "orers" },
];

export const OUR_STEMS: readonly SpellingStem[] = [
  { key: "color", stem: "col", endings: COLOUR },
  { key: "favor", stem: "fav", endings: FAVOUR },
  { key: "honor", stem: "hon", endings: HONOUR },
  { key: "behavior", stem: "behav", endings: BEHAVIOUR },
  { key: "neighbor", stem: "neighb", endings: NEIGHBOUR },
  { key: "labor", stem: "lab", endings: LABOUR },
  { key: "flavor", stem: "flav" },
  { key: "humor", stem: "hum" },
  { key: "rumor", stem: "rum" },
  { key: "vigor", stem: "vig" },
  { key: "armor", stem: "arm" },
  { key: "harbor", stem: "harb" },
  { key: "tumor", stem: "tum" },
  { key: "odor", stem: "od" },
  { key: "savor", stem: "sav" },
  { key: "valor", stem: "val" },
];
