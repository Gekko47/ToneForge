/**
 * Registered variant family adapters and scanners (Batch 18).
 *
 * Kept in its own module so the resolution builder can read the default adapter
 * list without importing the public barrel that also re-exports it.
 */
import type { VariantFamilyAdapter } from "./adapter";
import type { VariantScanner } from "./types";
import { ABBREVIATIONS_ADAPTER } from "./abbreviations";
import { CAPITALISATION_ADAPTER } from "./capitalisation";
import { CITATION_ADAPTER } from "./citationVariants";
import { NAME_ADAPTER } from "./nameForms";
import { NUMBER_DATE_ADAPTER } from "./numberDateVariants";
import { SPELLING_ADAPTER } from "./spelling/findSpellingVariants";
import { TYPOGRAPHY_ADAPTER } from "./typographyVariants";
import { UNIT_VARIANTS_ADAPTER } from "./unitVariants";

/** Registered family adapters; family batches append their own here. */
export const VARIANT_ADAPTERS: readonly VariantFamilyAdapter[] = [
  SPELLING_ADAPTER,
  UNIT_VARIANTS_ADAPTER,
  NUMBER_DATE_ADAPTER,
  TYPOGRAPHY_ADAPTER,
  CAPITALISATION_ADAPTER,
  ABBREVIATIONS_ADAPTER,
  CITATION_ADAPTER,
  NAME_ADAPTER,
];

/** Stable scanner registry identity, derived from the registered adapters. */
export const VARIANT_SCANNERS: readonly VariantScanner[] = VARIANT_ADAPTERS.map(
  (adapter) => adapter.scanner,
);
