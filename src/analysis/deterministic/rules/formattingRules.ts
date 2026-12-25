/**
 * Formatting-group deterministic rule declaration for peer consistency
 * (Batch 28 / W3.9).
 *
 * Declared outside `ruleRegistry.ts` and `analyzer.ts` so the registry grows by
 * a spread rather than a full rule body; the engine accepts it because rule
 * dispatch is registry-driven and `groupOf` buckets by finding kind.
 */
import type { DeterministicRule } from "../ruleRegistry";
import type { DeterministicFinding } from "../contracts";
import { findFormattingPeerIssues } from "../../../formatting/peerConsistency";

export const FORMATTING_RULES: readonly DeterministicRule[] = [
  {
    id: "formatting/peerConsistency",
    group: "formatting",
    scope: "paragraph",
    category: "formatting.variant.paragraph",
    emits: [
      "formatting.variant.paragraph",
      "formatting.variant.heading",
      "formatting.variant.caption",
      "formatting.variant.table",
    ],
    filterCategories: [
      "formatting.variant.heading",
      "formatting.variant.caption",
      "formatting.variant.table",
    ],
    profilePaths: [],
    requiresProfile: false,
    classification: "internal_inconsistency",
    correctable: false,
    analyze: (ruleContext) =>
      findFormattingPeerIssues({
        snapshot: ruleContext.context.formatting,
        capabilities: ruleContext.context.capabilities,
        includeDirectOverrides: ruleContext.policy.profileFree === true,
      }) as unknown as DeterministicFinding[],
  },
];
