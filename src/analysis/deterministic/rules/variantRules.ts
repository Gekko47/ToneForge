/**
 * Deterministic variant rule registry entries (Batch 19 / W3.2).
 *
 * Family batches append their rules here and declare their `variants.*`
 * profile paths; `ruleRegistry.ts` spreads this list into `DETERMINISTIC_RULES`
 * so the existing registry audit covers them without a second registry. No
 * family rule is implemented in Batch 19, so the list is empty until Batch 20.
 */
import type { DeterministicRule } from "../ruleRegistry";

export const VARIANT_RULES: readonly DeterministicRule[] = [];
