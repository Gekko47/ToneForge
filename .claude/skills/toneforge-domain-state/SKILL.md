---
name: toneforge-domain-state
description: Change ToneForge's persisted state safely. Use when adding or changing a stored setting, consent flag, domain schema, ProfileRecord or ProviderConnection, writing a migration, or debugging lost settings or a bad startup.
---

# Persisted state

State is user data. A bad migration loses settings, a bad default grants consent,
and a loose schema can store a secret. `.claude/rules/persistence-state.md` holds
the rules; these are the procedures.

## Map

| Concern                         | Module                                                                           |
| ------------------------------- | -------------------------------------------------------------------------------- |
| Load, save, schema, keys        | `src/core/state/persistence.ts`                                                  |
| Version and migration chain     | `src/core/state/migration.ts`                                                    |
| Consent record, consent writer  | `src/core/state/aiConsentRecord.ts`, `src/taskpane/settings/aiConsentActions.ts` |
| Profile draft, publish, audit   | `src/core/domain/ProfileRecord.ts`                                               |
| Which halves a profile holds    | `src/core/domain/profileHalves.ts`                                               |
| Protection: use, draft, go back | `src/core/state/protection.ts`, `src/core/domain/ProtectionDraft.ts`             |
| Snapshot deltas, record schema  | `src/core/domain/profileSnapshot.ts`, `src/core/domain/profileRecordSchema.ts`   |
| Sparse style variants           | `src/core/domain/StyleProfileVariants.ts`                                        |
| Connection without a secret     | `src/core/domain/ProviderConnection.ts`                                          |

## Add a stored field

1. Ask whether it should be stored. Compute derived values; keep session values in
   memory.
2. Add it to the Zod schema with a safe default, or make it optional and omit it when
   cleared. Do not store `""`.
3. Read it back in `readCurrentState` or `readJoinedState` in `migration.ts`. They copy named fields
   only, so a field missing there is saved and then lost on the next load.
4. Bump the version only when a default cannot rebuild the value for existing users.
5. Test save, load, equal; and that a corrupt value falls back without throwing.
6. If it affects what leaves the add-in, update `docs/privacy-security.md`.

## Bump the version

1. Add a new step to the chain. Never edit an existing one: older payloads still run
   through it.
2. Move `CURRENT_STATE_VERSION` and `STORAGE_KEY` together, and add the old key to
   `LEGACY_STORAGE_KEYS`.
3. Set any new consent flag to `false` explicitly.
4. Test a complete payload from the previous version through `loadState()`, not only
   the new step.
5. Record it in an ADR, and update `.claude/rules/persistence-state.md`.

## Consent

`semanticOptIn` (Selection), `consistencyReviewConsent` (Substance), `toneReviewConsent`
(Tone) and `earlierReviewConsent` (opinions in an earlier report) are independent. They are
written only by `grantFeatureConsent` and `revokeFeatureConsent`. New AI work registers its cleanup
with `registerFeatureWork`, so that revoking stops it and clears its results.
`aiConsentRecord` is a history, never a gate.

## Profiles

- Transitions are pure functions in `ProfileRecord.ts`. A published version never
  changes; restoring clones it into a draft.
- Analysis reads `effectiveProfile`: the active published version, else the draft.
- Read snapshots with `materialiseProfile`; they are stored as deltas (ADR-0169).
- `StyleProfile.variants` is sparse. No `.default()` inside it: `resolveVariants`
  supplies defaults, and writers delete a value that returns to default.
- `tests/unit/core/state/variantSnapshotBudget.test.ts` guards the 256 KB roaming
  limit. If it fails, store less; never raise the bound.
