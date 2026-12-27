/** Changes of protection that are not in use yet, and the list of versions that were (ADR-0195). */
import { z } from "zod";
import {
  GOVERNANCE_RULE_SOURCES,
  ProtectionPolicySchema,
  ScopePolicySchema,
  type GovernanceProfile,
} from "./GovernanceProfile";

/** A rule being written: unlike a saved one, it may have no description yet. */
export const RuleDraftSchema = z.object({
  id: z.string(),
  source: z.enum(GOVERNANCE_RULE_SOURCES),
  description: z.string(),
  severity: z.enum(["mandatory", "advisory", "informational"]),
  autoFix: z.boolean(),
});
export type RuleDraft = z.infer<typeof RuleDraftSchema>;

export const PolicyDraftSchema = z.object({
  rules: z.array(RuleDraftSchema),
  protection: ProtectionPolicySchema,
  scope: ScopePolicySchema,
});
export type PolicyDraft = z.infer<typeof PolicyDraftSchema>;

/** `on` is the version the changes were made on. Once another is in use, they no longer apply. */
export const StoredPolicyDraftSchema = PolicyDraftSchema.extend({
  on: z.number().int().positive(),
});
export type StoredPolicyDraft = z.infer<typeof StoredPolicyDraftSchema>;

/** The stored drafts that can still be read. A damaged one costs only itself. */
export function storedProtectionDrafts(stored: unknown): {
  protectionDrafts?: Record<string, StoredPolicyDraft>;
} {
  if (stored === null || typeof stored !== "object" || Array.isArray(stored)) return {};
  const drafts = Object.entries(stored).flatMap(([id, value]) => {
    const draft = StoredPolicyDraftSchema.safeParse(value);
    return z.string().uuid().safeParse(id).success && draft.success ? [[id, draft.data]] : [];
  });
  return { protectionDrafts: Object.fromEntries(drafts) as Record<string, StoredPolicyDraft> };
}

/** As many as a profile's own history keeps. */
const KEPT_VERSIONS = 20;

/**
 * Add a policy to its history. One version is kept once: a change of style refreshes
 * the copy of it in the policy, and that is not a new version of the protection.
 */
export function withPolicyVersion(
  history: readonly GovernanceProfile[],
  policy: GovernanceProfile,
): GovernanceProfile[] {
  return [...history.filter(({ version }) => version !== policy.version), policy].slice(
    -KEPT_VERSIONS,
  );
}
