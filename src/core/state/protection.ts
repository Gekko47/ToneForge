/** Saves a profile's protection: the policy in use, and the changes waiting to be used. */
import { GovernanceProfileSchema, type GovernanceProfile } from "../domain/GovernanceProfile";
import {
  withPolicyVersion,
  type PolicyDraft,
  type StoredPolicyDraft,
} from "../domain/ProtectionDraft";
import { loadState, saveState, type PersistedState } from "./persistence";

function dropDraft(state: PersistedState, id: string): void {
  const { [id]: _used, ...rest } = state.protectionDrafts ?? {};
  state.protectionDrafts = rest;
}

/**
 * Replace a record's governance policy, versioning and recording the change.
 *
 * `saveProfileRecord` is the only other writer of governance data, and it
 * refreshes only the wrapped style.
 *
 * Every save bumps `version` and appends to `governanceHistory`, so the audit
 * trail is not optional: a policy the author cannot see the history of is a
 * policy they cannot safely change. `ChangePlan` already cites
 * `governancePolicyRevision`, so a plan built under an older policy is refused
 * at apply time.
 *
 * Throws rather than writing a policy that would silently protect nothing. The
 * failure a caller most needs to hear about is "you just excluded every kind of
 * content from analysis", and a schema with no rule against it would accept it.
 */
export function updateGovernancePolicy(
  id: string,
  policy: Omit<GovernanceProfile, "version"> & { version?: number },
): GovernanceProfile {
  const state = loadState();
  const previous = state.governanceProfiles[id];
  if (!previous) {
    throw new Error(`updateGovernancePolicy: no governance profile for "${id}"`);
  }
  const next = GovernanceProfileSchema.parse({
    ...policy,
    id,
    version: previous.version + 1,
    savedAt: new Date().toISOString(),
  });
  if (policy.style.id !== previous.style.id) {
    throw new Error("updateGovernancePolicy: a policy cannot change the style profile it governs");
  }
  state.governanceProfiles[id] = next;
  const history = state.governanceHistory[id] ?? [];
  state.governanceHistory[id] = withPolicyVersion(history, next);
  dropDraft(state, id);
  saveState(state);
  return next;
}

/** Keep changes that are not in use, or drop them with `null`. Reviews and Apply never read them. */
export function saveProtectionDraft(id: string, draft: PolicyDraft | null): void {
  const state = loadState();
  const policy = state.governanceProfiles[id];
  if (policy === undefined) return;
  if (draft === null) {
    if (state.protectionDrafts?.[id] === undefined) return;
    dropDraft(state, id);
  } else {
    state.protectionDrafts = {
      ...state.protectionDrafts,
      [id]: { ...draft, on: policy.version },
    };
  }
  saveState(state);
}

/** The waiting changes made on the version in use, or null. */
export function loadProtectionDraft(id: string): PolicyDraft | null {
  const state = loadState();
  const stored: StoredPolicyDraft | undefined = state.protectionDrafts?.[id];
  if (stored === undefined || stored.on !== state.governanceProfiles[id]?.version) return null;
  const { on: _version, ...draft } = stored;
  return draft;
}

/** Use an earlier version of the protection again, as a new version. */
export function goBackToProtection(id: string, version: number): void {
  const state = loadState();
  const current = state.governanceProfiles[id];
  const earlier = state.governanceHistory[id]?.find((entry) => entry.version === version);
  if (current === undefined || earlier === undefined) {
    throw new Error(`There is no version ${version} of this protection.`);
  }
  const { rules, scope, protection, editorial } = earlier;
  updateGovernancePolicy(id, { ...current, rules, scope, protection, editorial });
}

/** Read the notes, or stop. Changes that wait to be used are kept, with this one among them. */
export function setNoteCheck(id: string, checkNotesAgainstText: boolean): void {
  const current = loadState().governanceProfiles[id];
  if (current === undefined) throw new Error(`There is no protection for "${id}".`);
  const waiting = loadProtectionDraft(id);
  updateGovernancePolicy(id, { ...current, scope: { ...current.scope, checkNotesAgainstText } });
  if (waiting === null) return;
  saveProtectionDraft(id, { ...waiting, scope: { ...waiting.scope, checkNotesAgainstText } });
}
