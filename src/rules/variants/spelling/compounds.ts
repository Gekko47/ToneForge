/**
 * Closed hyphenation/compound pair list (Batch 27 / S1b).
 *
 * Admission criteria match R:B2.2: both forms are standard, have identical
 * meaning and part of speech, and are not technical terms. Pairs whose hyphen
 * changes meaning (`resign/re-sign`, `recover/re-cover`, `coop/co-op`) are
 * deliberately absent and pinned by test.
 */
import type { SpellingPair } from "./families";

export const COMPOUND_PAIRS: readonly SpellingPair[] = [
  { key: "email", a: "email", b: "e-mail" },
  { key: "online", a: "online", b: "on-line" },
  { key: "website", a: "website", b: "web site" },
  { key: "database", a: "database", b: "data base" },
  { key: "cooperate", a: "cooperate", b: "co-operate" },
  { key: "coordinate", a: "coordinate", b: "co-ordinate" },
  { key: "policymaker", a: "policymaker", b: "policy maker" },
];
