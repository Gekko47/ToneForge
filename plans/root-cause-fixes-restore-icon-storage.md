# Root-Cause Fixes — Restore Auto-Bump, Caret Icon, LocalStorage Warning

> Historical remediation plan. The authoritative current status and sequencing
> are in [`ROADMAP.md`](../ROADMAP.md).

## Context

Three recent patches silenced symptoms instead of fixing causes:

- `3564127` sets both bases to snapshot so auto-bump works but leaves dirty versus save inconsistent.
- [`993b736`](src/taskpane/index.tsx:10) removes invalid caret icon and relies on default fallback plus global test silencing.
- [`993b736`](vitest.config.ts:13) adds forks singleFork and logger mock to hide warnings.

This plan recommends proper fixes in code, [`vitest.config.ts`](vitest.config.ts), [`tests/setup.ts`](tests/setup.ts), [`logger.ts`](src/shared/utils/logger.ts), [`revisionAdapter.test.ts`](tests/unit/word/revisionAdapter.test.ts), [`revisionAdapter.apply.test.ts`](tests/unit/word/revisionAdapter.apply.test.ts) and [`package.json`](package.json).

## 1. Restore History Snapshot Patch Auto-Bump Regression

### Observed behavior

- `restoreHistorySnapshot()` currently sets `baseProfile` and `draftBaseProfile` to snapshot, builds `values` from snapshot, and computes `dirty` against `savedProfile`.
- `save()` computes `contentChanged` and `versionChanged` against `draftBaseProfile`, not against `savedProfile`.
- `derivedDirty` compares `draftProfile` against `savedProfile`.
- Result: after restore without edits, UI shows dirty true but `save()` early-returns as no-op. After restore plus content edit, `shouldAutoPatch` bumps from snapshot version, risking duplicate version numbers already present in `history`.
- Pure engine `bumpProfileVersion()` and `diffProfiles()` are correct and need no change. Fix belongs in `ProfileEditor.tsx`.
- New report: loading earlier revision shows downgrade such as v1.0.2 to v1.0.1 with Tone and Rhetorical style reverting, Save does nothing, and `reset()` does not revert to latest. Expected: restore then Save should bump latest patch such as v1.0.2 to v1.0.3 with restored content, and Reset should revert to latest revision data.

### Root cause

Two sources of truth for change detection. Dirty path uses `savedProfile`. Save path uses `draftBaseProfile`. Restore overwrites `draftBaseProfile` with snapshot, losing latest baseline.

Overwriting baseline causes save no-op and reset failure. After restore `validation.profile` equals `draftBaseProfile`, so `contentChanged` is false and `save()` returns early despite `dirty` true. `reset()` restores from `draftBaseProfile`, now snapshot instead of latest, so Reset stays on old revision rather than reverting to `savedProfile`. Saving snapshot version would also duplicate `history` instead of bumping latest.

### Recommended code change

- Change `restoreHistorySnapshot()` to preserve latest baseline:
  - Keep `draftBaseProfile` as previous latest, do not overwrite with snapshot. Use previous `draftBaseProfile` or `savedProfile` fallback.
  - Set `baseProfile` to snapshot content but with version from `savedProfile`, such as version from latest v1.0.2 instead of snapshot v1.0.1. Preserve `id` so `buildCandidate()` keeps identity.
  - Build `values` from that version-preserved base so `VersionDiff` shows content changes only, not version downgrade.
  - Compute `dirty` against `savedProfile` as now, which will be true for restored content.
- Keep `save()` comparison against `draftBaseProfile`, now still latest. Restored content differs from latest, so `contentChanged` true and `versionChanged` false, therefore `shouldAutoPatch` true and `bumpProfileVersion()` bumps latest such as v1.0.2 to v1.0.3. Immediate save without further edits must now succeed and create v1.0.3, not no-op.
- Keep `reset()` restoring from `draftBaseProfile`. Since restore no longer clobbers baseline, Reset correctly reverts to latest revision data.
- Do not fix by only toggling `draftBaseProfile` assignment back and forth. Fix by preserving latest version on restore.

### Vitest and jsdom test updates

- Extend `ProfileEditor.test.tsx`:
  - Keep existing restore-as-draft test asserting [`upsertProfile`](src/core/state/persistence.ts:182) and [`setActiveProfile`](src/core/state/persistence.ts:221) not called on restore click alone.
  - Add restore earlier revision then Save asserts [`upsertProfile`](src/core/state/persistence.ts:182) called once with tone from snapshot, version bumped from latest patch plus one such as v1.0.2 to v1.0.3, not snapshot version plus one, and `changedCount` greater than zero via `diffProfiles()`.
  - Add restore then Reset asserts tone reverts to latest and version label returns to latest such as v1.0.2, with Save disabled.
  - Add restore then explicit `bumpVersion()` then save asserts no double auto-patch.
  - Add changelog assertion that after restore `VersionDiff` does not show version downgrade.
- Keep deterministic engine tests in `versioning.test.ts` unchanged. They already cover `bumpProfileVersion()`.

## 2. Invalid Caret Icon Resolved With ChevronDown Fallback

### Observed behavior

- Prior code set `buttonIconProps` with invalid name caret on three `ComboBox` controls.
- Valid Fluent MDL2 names include [`ChevronDown`](src/taskpane/index.tsx:10), `CaretSolid`, `CaretDown8`, not lowercase caret.
- Current fix removes `buttonIconProps` entirely and relies on default [`ChevronDown`](src/taskpane/index.tsx:10) fallback after [`initializeIcons()`](src/taskpane/index.tsx:10). Test in `ProfileEditor.test.tsx` now asserts `ChevronDown`.
- Comment in [`index.tsx`](src/taskpane/index.tsx:7) still says caret, chevrondown in lowercase, which are not valid names and mislead future edits.

### Root cause

Explicit invalid icon name. Default `ComboBox` caret is already `ChevronDown` once fonts are registered. No custom icon needed.

### Recommended code change

- In `ProfileEditor.tsx` keep no `buttonIconProps`. Do not reintroduce custom caret.
- In [`index.tsx`](src/taskpane/index.tsx:7) fix comment to PascalCase [`ChevronDown`](src/taskpane/index.tsx:10) and remove mention of invalid caret. Keep bare [`initializeIcons()`](src/taskpane/index.tsx:10) as single production entry point per [`officejs-boundary`](src/shared/office/officeHelpers.ts:37).
- In [`tests/setup.ts`](tests/setup.ts:9) make icon init idempotent to fix duplicate registration warning at its cause:
  - Guard with global flag such as [`__toneforgeIconsInitialized`](tests/setup.ts:9) on [`globalThis`](src/core/state/persistence.ts:37), or check [`getIconContent`](tests/setup.ts:9) for `ChevronDown` before calling [`initializeIcons()`](tests/setup.ts:9).
  - Do not use [`setIconOptions`](tests/setup.ts:9) with disableWarnings to silence. Guarding is the root fix.
- Keep test assertion on `data-icon-name` equals `ChevronDown`. Add comment explaining default caret comes from Fluent, not custom prop.

## 3. Node LocalStorage ExperimentalWarning In Vitest Workers

### Observed behavior

- [`tests/setup.ts`](tests/setup.ts:66) uses bare [`localStorage`](tests/setup.ts:66) typeof check for polyfill.
- [`persistence.ts`](src/core/state/persistence.ts:97) uses bare [`localStorage`](src/core/state/persistence.ts:98) in [`getLocalStorage()`](src/core/state/persistence.ts:97) and [`setLocalStorage()`](src/core/state/persistence.ts:109).
- On Node 22 plus, global [`localStorage`](tests/setup.ts:66) is experimental and emits ExperimentalWarning on any access, including typeof. Vitest forks workers surface this per file. Current [`vitest.config.ts`](vitest.config.ts:13) uses [`pool`](vitest.config.ts:13) forks [`singleFork`](vitest.config.ts:16) which reduces worker count and thus warning volume but does not remove cause. Mocking [`logger`](src/shared/utils/logger.ts:36) in [`revisionAdapter.test.ts`](tests/unit/word/revisionAdapter.test.ts:5) similarly hides expected warn error output instead of asserting it.
- [`package.json`](package.json:9) declares engines node greater than or equal to 20, while [`.nvmrc`](.nvmrc:1) pins 20.18.1. Warning reproduces on 22 where experimental storage exists, not on pinned 20.

### Root cause

Bare global [`localStorage`](src/core/state/persistence.ts:98) access hits Node experimental getter in workers instead of jsdom-provided storage. Logger mock and singleFork hide output rather than fixing access path.

### Recommended code change

- In [`persistence.ts`](src/core/state/persistence.ts:97) avoid bare global:
  - Prefer [`window.localStorage`](src/core/state/persistence.ts:97) when [`window`](tests/setup.ts:66) exists, as jsdom provides it without warning.
  - Fall back to in-memory Map only if neither [`window.localStorage`](src/core/state/persistence.ts:97) nor safe [`globalThis`](src/core/state/persistence.ts:37) storage exists.
  - Implement helper [`getSafeStorage()`](src/core/state/persistence.ts:97) that checks `typeof window` first, then uses [`Object.getOwnPropertyDescriptor`](src/core/state/persistence.ts:97) style safe probe or try access without triggering Node warning. Never reference bare [`localStorage`](src/core/state/persistence.ts:98) directly.
  - Apply same pattern in [`getLocalStorage()`](src/core/state/persistence.ts:97) and [`setLocalStorage()`](src/core/state/persistence.ts:109).
- In [`tests/setup.ts`](tests/setup.ts:65) apply same safe probe:
  - If jsdom already provides [`window.localStorage`](src/core/state/persistence.ts:97), do nothing.
  - Else install in-memory polyfill on both [`globalThis`](src/core/state/persistence.ts:37) and [`window`](tests/setup.ts:66) without reading Node experimental [`localStorage`](tests/setup.ts:66).
  - Ensure polyfill implements [`getItem`](tests/setup.ts:69), [`setItem`](tests/setup.ts:70), [`removeItem`](tests/setup.ts:73), [`clear`](tests/setup.ts:76), [`key`](tests/setup.ts:79) and [`length`](tests/setup.ts:80) as now, but keyed off safe check.
- In [`vitest.config.ts`](vitest.config.ts:8) remove [`pool`](vitest.config.ts:13) forks [`singleFork`](vitest.config.ts:16) silencing. Revert to default threads pool for isolation and speed unless Office mock requires single process. Document reason if singleFork is retained for unrelated determinism, not for warning suppression.
- In [`logger.ts`](src/shared/utils/logger.ts:24) keep production behavior: [`info`](src/shared/utils/logger.ts:37) gated by [`TELEMETRY_DISABLED`](src/shared/utils/logger.ts:25), [`warn`](src/shared/utils/logger.ts:38) and [`error`](src/shared/utils/logger.ts:39) always emitting via [`console`](src/shared/utils/logger.ts:33). Do not add test-only silencing there.
- In [`revisionAdapter.test.ts`](tests/unit/word/revisionAdapter.test.ts:3) replace global [`vi.mock`](tests/unit/word/revisionAdapter.test.ts:5) of [`logger`](src/shared/utils/logger.ts:36) with per-test spies:
  - Use [`vi.spyOn`](tests/unit/word/revisionAdapter.test.ts:90) on [`logger`](src/word/revisionAdapter.ts:14) warn error with mockImplementation no-op, then assert expected messages for Stage 01 gate, validation failure, hash mismatch in [`applyChangePlan()`](src/word/revisionAdapter.ts:38).
  - Mirror same spy pattern in [`revisionAdapter.apply.test.ts`](tests/unit/word/revisionAdapter.apply.test.ts:9) for consistency. Do not leave one file mocked and the other unmocked.
  - This keeps stderr clean while verifying logging contract instead of hiding it.

### Vitest and jsdom test updates

- Update [`tests/setup.ts`](tests/setup.ts:1) per above and add regression test file such as storage probe test asserting no ExperimentalWarning on import and that [`localStorage`](tests/setup.ts:66) resolves to jsdom or polyfill, not Node experimental.
- Update both revision adapter suites to assert [`logger.warn`](src/word/revisionAdapter.ts:45) called with planId on gate refusal, [`logger.warn`](src/word/revisionAdapter.ts:60) on [`validatePlanBeforeApply()`](src/word/revisionAdapter.ts:227) failure, [`logger.error`](src/word/revisionAdapter.ts:96) on per-change failure.
- Ensure [`persistence.test.ts`](tests/unit/core/state/persistence.test.ts:11) and [`persistenceOffice.test.ts`](tests/unit/core/state/persistenceOffice.test.ts:16) clear via safe storage helper, not bare global, to avoid reintroducing warning.

## Verification Steps

- Run full chain in order per build manifest rule:
  - [`typecheck`](package.json:29) via `npm run typecheck`
  - [`lint`](package.json:25) via `npm run lint` with zero warnings
  - [`format`](package.json:27) via `npm run format`
  - [`test`](package.json:22) via `npm run test` and confirm zero ExperimentalWarning and zero icon not registered warnings in stderr
  - [`build`](package.json:14) via `npm run build`
  - [`validate`](package.json:20) via `npm run validate`
- Targeted suites:
  - `npm run test -- tests/unit/taskpane/components/ProfileEditor.test.tsx` for restore and caret cases
  - `npm run test -- tests/unit/style/versioning.test.ts` for `bumpProfileVersion()`
  - `npm run test -- tests/unit/word/revisionAdapter.test.ts tests/unit/word/revisionAdapter.apply.test.ts` for logger spy assertions
  - `npm run test -- tests/unit/core/state/persistence.test.ts` for safe storage
- Manual checks:
  - Launch taskpane via [`dev`](package.json:14) and confirm `ComboBox` carets render as `ChevronDown` with no console warning.
  - Restore earlier revision such as v1.0.1 when latest is v1.0.2, confirm `VersionDiff` shows content changes without version downgrade, Save creates v1.0.3 with restored Tone and Rhetorical style via `bumpProfileVersion()`, Reset reverts to latest v1.0.2 data, explicit Major Minor Patch via `bumpVersion()` does not double-bump.
  - Run tests on Node 20.18.1 per [`.nvmrc`](.nvmrc:1) and Node 22 to confirm warning gone on both without `NODE_OPTIONS` no-warnings flag.

## Workflow Diagram

```mermaid
flowchart TD
  A[Investigate restore icon storage causes] --> B[Fix ProfileEditor save basis]
  B --> C[Fix icon init idempotent guard]
  C --> D[Fix safe storage access]
  D --> E[Update Vitest jsdom suites]
  E --> F[Run verify chain]
  F --> G[Manual taskpane check]
```

## Files To Change

- `ProfileEditor.tsx` save basis and restore semantics
- [`index.tsx`](src/taskpane/index.tsx:7) comment correction, keep [`initializeIcons()`](src/taskpane/index.tsx:10)
- [`tests/setup.ts`](tests/setup.ts:9) idempotent icons plus safe storage polyfill
- [`persistence.ts`](src/core/state/persistence.ts:97) safe storage helper
- [`vitest.config.ts`](vitest.config.ts:13) remove singleFork silencing
- [`revisionAdapter.test.ts`](tests/unit/word/revisionAdapter.test.ts:5) spy instead of mock
- [`revisionAdapter.apply.test.ts`](tests/unit/word/revisionAdapter.apply.test.ts:9) matching spy assertions
- `ProfileEditor.test.tsx` restore regression tests
