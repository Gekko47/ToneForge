/**
 * Re-export of the shared closed variant map (Batch 18 / D4).
 *
 * Consistency cannot import `rules`, so the implementation lives in
 * `src/shared/utils/variantKey.ts`; this module keeps the planned
 * `rules/variants/variantKey` import path for Style-side callers.
 */
export {
  VARIANT_FAMILIES,
  VARIANT_KEY_ENTRIES,
  variantKey,
  type VariantFamily,
  type VariantKeyEntry,
} from "../../shared/utils/variantKey";
