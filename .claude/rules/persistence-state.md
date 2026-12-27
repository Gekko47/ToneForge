---
paths:
  - "src/core/state/**"
  - "src/core/domain/ProfileRecord.ts"
  - "src/taskpane/state/**"
  - "src/taskpane/settings/**"
---

# Persistence and State

State must survive restarts without crashing the add-in, and must never carry a
credential.

## Current facts

- `CURRENT_STATE_VERSION` in `src/core/state/migration.ts` and `STORAGE_KEY` in
  `src/core/state/persistence.ts` move together; earlier keys stay in
  `LEGACY_STORAGE_KEYS`. Read the values there; do not copy them into prose.
- One map, `profileRecords`, holds every profile, and `activeProfileId` names the one in
  use (state v18, ADR-0194). `StyleProfile.kind` says which halves are set:
  `deterministic` style, `semantic` tone, `combined` both. Ask with `hasStyle` and
  `hasTone` from `src/core/domain/profileHalves.ts`, never by comparing `kind`, and never
  treat the defaults of a half that is not set as choices.
- `ProfileRecord` is the single persisted store for a profile: one mutable draft,
  one full `baseProfile`, immutable published versions with explicit activation
  and restore-as-draft, and an append-only revision audit trail capped at the
  newest 20 plus every published revision. Published and revision snapshots are
  `ProfileSnapshotRef` deltas materialised through `materialiseProfile`; a
  `ChangePlan` cites the exact integer revision it was built from.
- The snapshot-delta codec (`ADR-0169`, since state v17) is in
  `src/core/domain/profileSnapshot.ts`, with dual-shape record schemas in
  `profileRecordSchema.ts`; `src/core/state/profileRecordMigration.ts` converts
  whole-snapshot v16 records in the shared normalisers and legacy builders.
- `StyleProfile.variants` is an optional sparse root.
  Family sections and fields are optional with no `.default(...)`; `resolveVariants`
  supplies defaults, writers delete fields/sections at default, and
  `tests/unit/core/state/variantSnapshotBudget.test.ts` guards zero default bytes,
  the retention-cap payload and the all-sections worst case (109,547 bytes
  measured at v17) under the half-budget bound (D18). Never raise the 256 KB
  bound.
- Ordinary state holds provider, model, broker configuration, and consent —
  **never a key**. State v16 introduced three independent
  consent flags (`semanticOptIn`, `consistencyReviewConsent`, `toneReviewConsent`,
  each default `false`), and `earlierReviewConsent` (ADR-0203) works the same way.
  `aiConsentRecord` holds the metadata-only latest `{ action, at, via }` per feature. It is never a gate and holds no
  document text; `src/taskpane/settings/aiConsentActions.ts` is the single writer,
  and revoking clears registered feature work.

## Rules

### 1. `loadState()` never throws on corrupt data

It catches parse and validation failures and returns defaults, logging a warning.
A user must never see a startup crash because of bad state.

### 2. Migrations run before schema parse, and they are additive

`loadState()` calls `migrate(raw)` before `StateSchema.parse`. To add a version:

1. **Add** a migration step — do not edit an existing one. Earlier versions may
   still be present in a user's storage.
2. Bump `CURRENT_STATE_VERSION` and `STORAGE_KEY`, and add the previous key to
   `LEGACY_STORAGE_KEYS` so it is read and then purged.
3. Preserve existing values over defaults, and fill only what is missing.
4. Set new consent flags explicitly to `false`; never derive a consent from
   another flag.

### 3. Write both stores

`saveState()` writes to `Office.roamingSettings` when available and falls back to
`localStorage`, always calling `saveAsync()` so changes survive add-in close.

The superseded copy is removed only after the new one has been written and read back.

### 4. Credentials are stripped, not migrated

Legacy `openAiApiKey` values are removed and legacy storage keys purged, while
consent is preserved. Every consent flag is re-derived from a strict boolean by
`normalizeSettings`, so a stored `"yes"` cannot read as permission.

### 5. Optional settings are cleared, not stored empty

A blank optional broker setting is omitted from the persisted record rather than
saved as `""`.

## Referenced resources

- [src/core/state/persistence.ts](../../src/core/state/persistence.ts) — load, save, schema
- [src/core/state/migration.ts](../../src/core/state/migration.ts) — versioned migrations
- [src/core/state/profileSelectors.ts](../../src/core/state/profileSelectors.ts) — pure projections
- [src/core/domain/profileSnapshot.ts](../../src/core/domain/profileSnapshot.ts) — snapshot delta codec
- [src/core/domain/profileRecordSchema.ts](../../src/core/domain/profileRecordSchema.ts) — v17 and v16 record schemas
- [src/core/state/profileJoin.ts](../../src/core/state/profileJoin.ts) — joining the two stores, v17 to v18
- [src/core/state/profileRecordMigration.ts](../../src/core/state/profileRecordMigration.ts) — dual-shape conversion
- [docs/decision-log.md](../../docs/decision-log.md) — ADR-0007, ADR-0010, ADR-0015, ADR-0169, ADR-0194
