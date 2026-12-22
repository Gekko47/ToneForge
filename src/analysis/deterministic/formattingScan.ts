/**
 * Per-run cache for the shared formatting scan.
 *
 * Every formatting rule filters the same `findFormattingIssues` result by
 * category; scanning the snapshot once per distinct input avoids ten full
 * passes over the paragraph graph in one deterministic review. The cache is
 * keyed by the four input object identities the scan reads, so a changed
 * formatting snapshot, profile, structure or capability set cannot reuse a
 * stale result.
 */
import type { Finding } from "../../core/domain/Finding";
import { findFormattingIssues } from "../../formatting/analyzer";
import type { DeterministicRuleContext } from "./contracts";

const CACHE = new WeakMap<object, WeakMap<object, WeakMap<object, WeakMap<object, Finding[]>>>>();

export function scanFormattingIssues(ruleContext: DeterministicRuleContext): Finding[] {
  const snapshot = ruleContext.context.formatting;
  const profile = ruleContext.policy.formatting;
  const structure = ruleContext.policy.structure;
  const capabilities = ruleContext.context.capabilities;
  let byProfile = CACHE.get(snapshot);
  if (byProfile === undefined) {
    byProfile = new WeakMap();
    CACHE.set(snapshot, byProfile);
  }
  let byStructure = byProfile.get(profile);
  if (byStructure === undefined) {
    byStructure = new WeakMap();
    byProfile.set(profile, byStructure);
  }
  let byCapabilities = byStructure.get(structure);
  if (byCapabilities === undefined) {
    byCapabilities = new WeakMap();
    byStructure.set(structure, byCapabilities);
  }
  const cached = byCapabilities.get(capabilities);
  if (cached !== undefined) return cached;
  const findings = findFormattingIssues({ snapshot, profile, structure, capabilities });
  byCapabilities.set(capabilities, findings);
  return findings;
}
