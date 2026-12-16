# Stage 20 — Consistency checker

> **Historical record — superseded.** `src/analysis/consistencyChecker.ts` and
> its `checkConsistency` barrel/test surface were deleted. Current owners are
> `src/analysis/deterministic/deterministicReviewEngine.ts` (deterministic
> review), `src/analysis/unifiedFindings.ts` (merge), and
> `src/analysis/consistency/` (the consistency engine, ADR-0096).

**Gate**: Yes

## Objective

Add the hybrid consistency checker.

## Scope

- **Historical, deleted:** `src/analysis/consistencyChecker.ts` — `checkConsistency(options)` orchestrated deterministic typography + house-style engines, the formatting analyzer, and the semantic deviation engine, merged outputs via `unifyFindings`, and returned a findings-only `ConsistencyReport` with summary counts by severity and kind plus `profileId` and `docHash`. No `ChangePlan` generation — the Stage 21 orchestrator composes this output with the Stage 17 planner.
- **Historical, removed:** `src/analysis/index.ts` — barrel re-exported `checkConsistency`, `CheckConsistencyOptions`, `ConsistencyReport`, `ConsistencySummary`, `ConsistencyReportSchema`, `ConsistencySummarySchema`.
- **Historical, deleted:** tests under `tests/unit/analysis/consistencyChecker.test.ts` (10 tests) reusing `MockAdapter` only.

## Verification

- [x] `npm run typecheck` passes
- [x] `npm run lint` passes with zero warnings
- [x] `npm run format` passes
- [x] `npm run test` passes (443 tests across 43 files; 10 new checker tests)
- [x] `npm run build` succeeds
- [x] `npm run validate` passes
- [x] `npm run stage:verify` passes
- [x] `docs/project-state.md` updated

## Status

PASS — `checkConsistency()` reuses `findTypographyIssues`, `findHouseStyleIssues`, `findFormattingIssues`, `detectSemanticDeviations`, and `unifyFindings` within the `src/analysis/` boundary. Empty text short-circuits; formatting is optional; semantic is gated on `includeRawText: true` with `withRetry` and caller-abort non-retryable; provider failures are logged and skipped rather than fatal. Findings-only contract keeps Stage 21 composition clean.
