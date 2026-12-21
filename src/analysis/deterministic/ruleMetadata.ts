/**
 * Pure deterministic-rule metadata helpers (Batch 13 / D5).
 *
 * Kept beside the registry rather than inside it so the oversized registry file
 * only grows by the declared wiring lines. No rule body, Word or UI dependency.
 */
import type { DeterministicClassification } from "../../core/domain/Finding";
import type { DeterministicFinding } from "./contracts";

/** The minimum rule metadata the registry audit validates. */
export interface RuleMetadataLike {
  id: string;
  profilePaths: readonly string[];
  requiresProfile?: boolean;
}

/** Problems with a rule's metadata; empty when the declaration is sound. */
export function validateRuleMetadata(rule: RuleMetadataLike): readonly string[] {
  if (rule.requiresProfile !== false && rule.profilePaths.length === 0) {
    return [
      `Rule "${rule.id}" requires a profile but declares no profilePaths; mark it requiresProfile: false or name a field`,
    ];
  }
  return [];
}

/** The minimum rule shape needed to attach a declared classification. */
export interface ClassifiedRuleLike {
  id: string;
  category: string;
  profilePaths: readonly string[];
  classification?: DeterministicClassification;
}

/** Attach a rule's declared classification when the finding carries none. */
export function attachRuleClassification(
  finding: DeterministicFinding,
  rule: ClassifiedRuleLike,
): DeterministicFinding {
  if (rule.classification === undefined) return finding;
  if (finding.deterministic?.classification !== undefined) return finding;
  const existing = finding.deterministic;
  const profilePath = existing?.profilePath ?? rule.profilePaths[0] ?? rule.category;
  return {
    ...finding,
    deterministic: {
      ...(existing ?? {}),
      profilePath,
      classification: rule.classification,
    },
  };
}

/** The minimum rule shape needed to summarise skipped groups. */
export interface GroupedRuleLike {
  id: string;
  group: string;
  requiresProfile?: boolean;
}

/** The reason a group is skipped in document-only mode. */
export const SKIPPED_RULE_GROUP_REASON = "requires a style profile";

/**
 * One entry per distinct rule group that had at least one skipped rule.
 * Order follows first encounter in the registry, so the output is stable.
 */
export function summariseSkippedRuleGroups(
  rules: readonly GroupedRuleLike[],
  filter?: (rule: { id: string; requiresProfile?: boolean }) => boolean,
): { group: string; reason: string }[] {
  if (filter === undefined) return [];
  const skipped: { group: string; reason: string }[] = [];
  const seen = new Set<string>();
  rules.forEach((rule) => {
    if (filter(rule)) return;
    if (seen.has(rule.group)) return;
    seen.add(rule.group);
    skipped.push({ group: rule.group, reason: SKIPPED_RULE_GROUP_REASON });
  });
  return skipped;
}

/** Add skipped rule groups to a coverage projection without mutating it. */
export function withSkippedRuleGroups<T extends object>(
  coverage: T,
  skippedRuleGroups: { group: string; reason: string }[],
): T & { skippedRuleGroups: { group: string; reason: string }[] } {
  return { ...coverage, skippedRuleGroups };
}
