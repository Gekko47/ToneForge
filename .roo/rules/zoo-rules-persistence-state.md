---
name: toneforge-persistence-state
description: Persist state gracefully — fall back to defaults on corrupt data and wire versioned migrations into loadState.
---

# Persistence & State

Application state must survive restarts without crashing the add-in.
Corrupt or version-incompatible state must fall back to defaults; migrations
must be wired into the load path.

## When to use

- Modifying `src/core/state/persistence.ts` or `src/core/state/migration.ts`.
- Adding new persisted fields or changing the state schema.
- Debugging startup crashes, lost settings, or migration failures.

## Rules

### 1. `loadState()` never throws on corrupt data

`loadState()` catches parse/validation failures and returns defaults,
logging a warning. Users must never see a startup crash from bad state.

- If persisted data is corrupt, return the default state (empty profiles,
  null active profile, default settings).
- Log a warning via `logger.warn` so the failure is visible in diagnostics.

**Evidence:** ADR-0010 in `docs/decision-log.md`;
`src/core/state/persistence.ts` (catch + defaults pattern).

### 2. Migrations run before schema parse

`loadState()` calls `migrate(raw)` before `StateSchema.parse`. Migration is
versioned (`CURRENT_STATE_VERSION`, currently 17). Legacy state is upgraded
on load, not discarded. Read the constant rather than trusting this sentence;
it moved from 13 to 16 and then 17 without the rule being updated.

- When adding a new state version, **add** a migration step — do not edit an
  existing one, since earlier versions may still be in a user's storage.
- Bump `CURRENT_STATE_VERSION` and `STORAGE_KEY`, and add the previous key to
  `LEGACY_STORAGE_KEYS` so it is read and then purged.
- Migrations must preserve existing values over defaults and only fill
  missing fields.
- New consent flags are **set** to `false`, never derived from another flag.

**Evidence:** ADR-0015 in `docs/decision-log.md`;
`src/core/state/migration.ts`.

### 3. Write to both Office roamingSettings and localStorage

`saveState()` persists to `Office.roamingSettings` when available and falls
back to `localStorage` when the Office runtime is unavailable (e.g. unit
tests). Always call `saveAsync()` on roamingSettings so changes survive
add-in close.

- The storage key is versioned. `CURRENT_STATE_VERSION` is **17** and
  `STORAGE_KEY` is `ToneForge.State.v17`; v16 and earlier are in
  `LEGACY_STORAGE_KEYS`.
- `ProfileRecord` is the single persisted store for a profile: one mutable
  draft, one full `baseProfile`, immutable published versions with explicit
  activation and restore-as-draft, and an append-only revision audit trail
  capped at the newest 20 plus every published revision. Published and revision
  snapshots are `ProfileSnapshotRef` deltas materialised through
  `materialiseProfile`; a `ChangePlan` cites the exact integer revision it was
  built from.
- **Persisted state never holds a credential.** It carries provider, model,
  broker configuration, and consent only. Legacy `openAiApiKey` values are
  stripped and legacy keys purged while consent is preserved.
- Optional settings are omitted when cleared rather than persisted as `""`.
- State v16 adds `toneReviewConsent` (default `false`, never derived) and the
  metadata-only `aiConsentRecord` (default `{}`, latest `{ action, at, via }` per
  feature). `migrateV15ToV16` sets both clean; `normalizeSettings` re-derives
  every consent flag from a strict boolean and parses the record strictly. The
  record is never a gate and holds no document text.
- The single consent writer is `src/taskpane/settings/aiConsentActions.ts`;
  `revokeFeatureConsent` also clears registered in-memory work for that feature
  and the record line is shown in Settings (`aiFeatureDisclosure.ts`).
- State v17 (ADR-0169) keeps one full `baseProfile` per record and stores every
  published/revision snapshot as a hash-verified delta (`ProfileSnapshotRef`).
  `ProfileRecordV16Schema` plus `convertProfileRecordToV17` in
  `src/core/state/profileRecordMigration.ts` convert whole-snapshot v16 records
  inside the shared normalisers, so cases 0–16 all reach v17 without a second
  chaining assumption. Readers materialise through `materialiseProfile`.
- `StyleProfile.variants` is an optional sparse key; state stays **v17** here.
  Family sections and fields are optional with no `.default(...)`;
  `resolveVariants(profile)` supplies the default view, `resolveResolvedPolicy`
  and `deterministicProfileOf` preserve the sparse key, and writers delete a
  field/section that returns to default, so defaults add zero bytes per snapshot.
  `tests/unit/core/state/variantSnapshotBudget.test.ts` guards zero default
  bytes, the three-profile retention-cap bound and the all-sections worst case
  (109,547 bytes measured at v17) under the 256 KB half-budget bound (D18);
  never raise that bound.

**Evidence:** `src/core/state/persistence.ts`; `src/core/domain/ProfileRecord.ts`;
`src/core/domain/profileSnapshot.ts`; `src/core/domain/profileRecordSchema.ts`;
`src/core/domain/StyleProfileVariants.ts`; ADRs 0007, 0163, 0169;
`tests/unit/core/state/variantSnapshotBudget.test.ts`;
`tests/unit/core/state/profileSnapshotMigration.test.ts`.

### 4. State schema is Zod-validated

`StateSchema` in `persistence.ts` defines the persisted shape with Zod.
All fields have `.default()` values so partial/legacy data parses safely.

**Evidence:** `src/core/state/persistence.ts` — `StateSchema`.

## Referenced resources

- `src/core/state/persistence.ts` — load/save with fallback and migration
- `src/core/state/migration.ts` — versioned migrations
- `docs/decision-log.md` — ADR-0007, ADR-0010, ADR-0015, ADR-0169
- `docs/privacy-security.md` — storage encryption notes
