---
name: toneforge-domain-state
description: Change ToneForge's persisted state, domain schemas, migrations, or consent flags. Use when adding a persisted field, bumping the state version, writing a migration, touching ProfileRecord or ProviderConnection, or debugging lost settings or corrupt-state startup.
---

# Domain and Persisted State

State is user data. A wrong migration loses settings, a wrong default grants
consent, and a schema field that can hold a secret breaks the credential model.
Treat every change here as a data change, not a type change.

## When to use

- Adding or changing a persisted field.
- Bumping the state version or writing a migration.
- Changing a consent or opt-in flag.
- Changing `ProfileRecord`, `StyleProfile`, `GovernanceProfile`, or `ProviderConnection`.
- Debugging lost settings, migration failures, or a corrupt-state startup.

Trigger phrases: "add a setting", "bump the state version", "migration", "lost settings", "consent flag", "corrupt state", "profile record".

## When NOT to use

- Provider selection, prompts, or model calls: use `toneforge-llm`.
- Which module a new file belongs in: use `toneforge-architecture`.
- Settings page layout, copy, or state presentation: use `toneforge-fluent9-ux`.

## Where it lives

| Concern                     | Location                                                                           |
| --------------------------- | ---------------------------------------------------------------------------------- |
| Domain schemas (Zod)        | `src/core/domain/`                                                                 |
| Persisted shape, load/save  | [`persistence.ts`](../../../src/core/state/persistence.ts:408)                     |
| Version and migrations      | [`migration.ts`](../../../src/core/state/migration.ts:38)                          |
| AI consent record schema    | [`aiConsentRecord.ts`](../../../src/core/state/aiConsentRecord.ts:1)               |
| AI consent writer           | [`aiConsentActions.ts`](../../../src/taskpane/settings/aiConsentActions.ts:1)      |
| Pure profile projections    | [`profileSelectors.ts`](../../../src/core/state/profileSelectors.ts:1)             |
| Profile draft/publish/audit | [`ProfileRecord.ts`](../../../src/core/domain/ProfileRecord.ts:51)                 |
| Snapshot delta codec        | [`profileSnapshot.ts`](../../../src/core/domain/profileSnapshot.ts:1)              |
| Record schemas (v17 + v16)  | [`profileRecordSchema.ts`](../../../src/core/domain/profileRecordSchema.ts:1)      |
| Dual-shape record converter | [`profileRecordMigration.ts`](../../../src/core/state/profileRecordMigration.ts:1) |

## Non-negotiables

1. **One version constant.** [`CURRENT_STATE_VERSION`](../../../src/core/state/migration.ts:38) and `STORAGE_KEY` in [`persistence.ts`](../../../src/core/state/persistence.ts:217) move together. Never copy the number into a document, a comment, or a second constant; a stale copy is how the governance rules drifted. Verify the current values in code before editing.
2. **Migrations are append-only.** Add a new `case`; never edit an earlier one. An older version may still be in a user's storage, and a rewritten step re-runs against data it was not written for.
3. **Bump the key, keep the old one.** Add the previous `ToneForge.State.vN` key to the legacy list so it is read, migrated, and then purged.
4. **Consent is never derived.** A new consent flag defaults to `false` and is set explicitly. `semanticOptIn`, `consistencyReviewConsent` and `toneReviewConsent` are independent; none implies another. A stored non-boolean must not read as permission.
5. **No field capable of holding a secret.** [`ProviderConnection.ts`](../../../src/core/domain/ProviderConnection.ts:1) describes which connection and how it was authenticated. A reflection test keeps it that way; if your change needs a credential there, the architecture is wrong.
6. **Corrupt state returns defaults.** `loadState()` catches parse and migration failures, warns, and returns a usable default state. It must never throw at startup.
7. **Omit cleared optional values.** Do not persist `""` for an unset optional field; omit the property.

## AI consent flags and record (state v16, persisted in v17)

`CURRENT_STATE_VERSION` is **17** and `STORAGE_KEY` is `ToneForge.State.v17`,
with v16 and earlier read through `LEGACY_STORAGE_KEYS` and purged.
`migrateV15ToV16` added `toneReviewConsent: false` and `aiConsentRecord: {}` while
preserving every other setting; `migrateV16ToV17` keeps those values and converts
whole-snapshot records to the v17 delta shape. `normalizeSettings` re-derives
each flag from a strict boolean and parses the record strictly.

- `semanticOptIn` (Selected-text review), `consistencyReviewConsent`
  (Substance) and `toneReviewConsent` (Tone) each default to `false` and are
  never derived from one another.
- `aiConsentRecord` stores only the latest `{ action, at, via }` per feature key
  (`semanticReview`, `consistencyReview`, `toneReview`). It holds no document
  text and is **never** a gate; the boolean flags remain the gates. A flag
  granted before the record existed reads "Allowed (date not recorded)".
- [`grantFeatureConsent` / `revokeFeatureConsent`](../../../src/taskpane/settings/aiConsentActions.ts:1)
  are the single writers. Revoking calls registered feature cleanup so active
  work aborts and in-memory session data clears.

## Sparse StyleProfile variants (D18)

`StyleProfile.variants` is an optional sparse root on the canonical profile; state
stays **v17** here. Family sections and fields are optional and carry no
`.default(...)`. [`resolveVariants`](../../../src/core/domain/StyleProfileVariants.ts:1)
supplies the default view for rules and the editor, while
`resolveResolvedPolicy` / `deterministicProfileOf` preserve the sparse key.
Writers delete a field or section that returns to default, so defaults add zero
bytes per retained snapshot. State v17 also stores every retained snapshot as a
hash-verified delta against one `baseProfile` per record (ADR-0169), so the
all-sections worst case measured 109,547 bytes. [`variantSnapshotBudget.test.ts`](../../../tests/unit/core/state/variantSnapshotBudget.test.ts:1)
guards the zero-byte default, the retention-cap payload and the all-sections
worst case under the half-budget bound; never raise the 256 KB bound.
`StyleVariantSettings.tsx` is the metadata-driven editor surface.
`variants.punctuation.serialComma` (`unspecified | serial | nonSerial`) is
optional and omitted at its `unspecified` default.

## `ProfileRecord` is the profile store

One record per profile: a mutable `draft`, one full `baseProfile`, immutable
published versions, and an append-only revision trail capped at
[`REVISION_RETENTION_CAP`](../../../src/core/domain/ProfileRecord.ts:51) (20) plus
every published revision. Published and revision snapshots are
`ProfileSnapshotRef` deltas materialised through
[`materialiseProfile`](../../../src/core/domain/ProfileRecord.ts:334).

- Transitions are pure functions: [`updateDraft`](../../../src/core/domain/ProfileRecord.ts:146), [`publishDraft`](../../../src/core/domain/ProfileRecord.ts:192), [`activatePublished`](../../../src/core/domain/ProfileRecord.ts:228), [`restoreAsDraft`](../../../src/core/domain/ProfileRecord.ts:252), [`discardDraft`](../../../src/core/domain/ProfileRecord.ts:316).
- A published version never mutates. "Restore" clones it into a new draft.
- [`effectiveProfile`](../../../src/core/domain/ProfileRecord.ts:344) is what analysis consumes: the active published version, else the draft; it materialises its snapshot first.
- Revisions are plain integers, so a `ChangePlan` can cite the exact revision it was built from.
- `ProfileRecordV16Schema` plus `convertProfileRecordToV17` convert whole-snapshot v16 records in the shared normalisers and legacy builders.

## Adding a persisted field

1. Add the field to the Zod schema with a safe `.default()`.
2. Decide whether it is consent, preference, or derived. Derived values are computed, not stored.
3. If it can be absent, make it optional and omit it on clear.
4. Add or extend a migration **only** when the default is not sufficient to reconstruct the value.
5. Add a round-trip test: save → load → equal; and a corrupt-payload test, if the field is parsed.
6. Update [`docs/privacy-security.md`](../../../docs/privacy-security.md:1) if the field affects what leaves the add-in.

## Bumping the state version

1. Write the new migration step against the previous parsed shape.
2. Bump `CURRENT_STATE_VERSION` and `STORAGE_KEY`.
3. Add the previous key to the legacy list.
4. Set any new consent flag to `false`, explicitly.
5. Test the previous version's payload end to end, not just the step function.
6. Record the version bump in [`docs/decision-log.md`](../../../docs/decision-log.md:1) when it changes a contract or a privacy posture.

## Testing

Mirror the source under `tests/unit/core/`. Deterministic schema and transition
functions need no Office mock; persistence tests use the `roamingSettings` double
in [`tests/setup.ts`](../../../tests/setup.ts:46), which round-trips and is cleared
between tests. If a state test needs the network, it is testing the wrong layer.

## Verification

Run `npx vitest run tests/unit/core/` and `npx tsc --noEmit` first; then
`npm run verify` once.

## Referenced resources

- [`migration.ts`](../../../src/core/state/migration.ts:1) — version and migration chain
- [`persistence.ts`](../../../src/core/state/persistence.ts:1) — schema, load, save, fallback
- [`aiConsentRecord.ts`](../../../src/core/state/aiConsentRecord.ts:1) — consent record schema
- [`aiConsentActions.ts`](../../../src/taskpane/settings/aiConsentActions.ts:1) — single consent writer and feature cleanup
- [`ProfileRecord.ts`](../../../src/core/domain/ProfileRecord.ts:1) — draft/publish/audit contract
- [`profileSnapshot.ts`](../../../src/core/domain/profileSnapshot.ts:1) — snapshot delta codec
- [`profileRecordSchema.ts`](../../../src/core/domain/profileRecordSchema.ts:1) — v17 and v16 record schemas
- [`profileRecordMigration.ts`](../../../src/core/state/profileRecordMigration.ts:1) — dual-shape record conversion
- [`ProviderConnection.ts`](../../../src/core/domain/ProviderConnection.ts:1) — non-secret connection contract
- [`docs/privacy-security.md`](../../../docs/privacy-security.md:1) — storage and privacy posture
- [`docs/decision-log.md`](../../../docs/decision-log.md:1) — ADR-0007, ADR-0010, ADR-0015, ADR-0049, ADR-0169
