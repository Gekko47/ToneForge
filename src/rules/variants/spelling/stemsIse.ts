/**
 * Closed `ise` / `ize` spelling stems (Batch 27 / R:B2.2).
 *
 * The `-ise/-ize` family is internal-only outside `en-US`; `en-US` policy
 * prefers `-ize` only when `variants.spelling.enforceLocale` is true. Unit
 * names, technical pairs and noun/verb-alternating pairs are excluded.
 */
import type { SpellingStem } from "./families";

export const ISE_STEMS: readonly SpellingStem[] = [
  { key: "organ", stem: "organ" },
  { key: "recogn", stem: "recogn" },
  { key: "real", stem: "real" },
  { key: "critic", stem: "critic" },
  { key: "priorit", stem: "priorit" },
  { key: "emphas", stem: "emphas" },
  { key: "summar", stem: "summar" },
  { key: "minim", stem: "minim" },
  { key: "maxim", stem: "maxim" },
  { key: "standard", stem: "standard" },
  { key: "custom", stem: "custom" },
  { key: "special", stem: "special" },
  { key: "optim", stem: "optim" },
  { key: "final", stem: "final" },
  { key: "author", stem: "author" },
  { key: "character", stem: "character" },
  { key: "categor", stem: "categor" },
  { key: "central", stem: "central" },
  { key: "util", stem: "util" },
  { key: "apolog", stem: "apolog" },
  { key: "memor", stem: "memor" },
  { key: "modern", stem: "modern" },
  { key: "civil", stem: "civil" },
];
