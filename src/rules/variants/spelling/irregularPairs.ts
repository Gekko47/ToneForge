/**
 * Closed irregular spelling pairs (Batch 27 / R:B2.2).
 *
 * Irregular pairs are internal-only: they are never driven by `enforceLocale`
 * or `variants.spelling.preferred`; they exist only to report inconsistency
 * within the document.
 */
import type { SpellingPair } from "./families";

export const IRREGULAR_PAIRS: readonly SpellingPair[] = [
  { key: "judgement", a: "judgement", b: "judgment" },
  { key: "ageing", a: "ageing", b: "aging" },
  { key: "acknowledgement", a: "acknowledgement", b: "acknowledgment" },
  { key: "grey", a: "grey", b: "gray" },
  { key: "sceptic", a: "sceptic", b: "skeptic" },
  { key: "mould", a: "mould", b: "mold" },
  { key: "plough", a: "plough", b: "plow" },
  { key: "aluminium", a: "aluminium", b: "aluminum" },
  { key: "sulphur", a: "sulphur", b: "sulfur" },
  { key: "artefact", a: "artefact", b: "artifact" },
  { key: "manoeuvre", a: "manoeuvre", b: "maneuver" },
  { key: "enrol", a: "enrol", b: "enroll" },
  { key: "fulfil", a: "fulfil", b: "fulfill" },
  { key: "instalment", a: "instalment", b: "installment" },
];
