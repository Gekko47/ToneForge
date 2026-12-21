import { describe, expect, it } from "vitest";
import { variantKey as sharedVariantKey } from "../../../../src/shared/utils/variantKey";
import {
  variantKey as rulesVariantKey,
  VARIANT_KEY_ENTRIES,
} from "../../../../src/rules/variants/variantKey";
import {
  VARIANT_KEY_ENTRIES as indexEntries,
  variantKey as indexVariantKey,
} from "../../../../src/rules/variants";

describe("rules/variants variantKey re-export", () => {
  it("re-exports the shared map without a second copy", () => {
    expect(rulesVariantKey).toBe(sharedVariantKey);
    expect(indexVariantKey).toBe(sharedVariantKey);
    expect(VARIANT_KEY_ENTRIES).toBe(indexEntries);
  });
});
