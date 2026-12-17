# ToneForge — Systematic Codebase Review Ledger

Status: implementation record for batch B1 (S01 verification/build/manifests/release
automation; S02 architecture guards/ESLint boundaries/governance), including the
N01–N08 re-review follow-up, the F1–F4 follow-up findings, the F1 re-verification
follow-up (F1a, F1b, and two minors), the final F1b re-verification follow-up
(F1b blocker and one docs minor), the final B1 re-verification follow-up
(B1, B2, M1–M3), batch B2 (S03 core domain contracts/schemas, S04 state
persistence/migrations/selectors, S05 shared utilities/Office helper boundary),
batch B3 (S06 formatting/rules/style fixes, S07 planner/preconditions/
governance/overlap fixes, plus the residual B2 minors S03-F10–S03-F13),
including the residual B1 computed `module.require` minor, the B3
re-verification follow-up (B3-N01–B3-N04), batch B4/S08 (analysis core,
deterministic review, coverage, unified findings; S08-F01–S08-F12) including
the S08 re-verification outcome (verified pass; two non-blocking minor
observations deferred), batch B4/S09 (AI providers, prompts, gateway and
privacy; S09-F01–S09-F11 re-verification verdict verified pass, with two
non-blocking minor observations and two optional nits deferred), and batch
B4/S10 (semantic review engine and preservation validator; S10 fully verified
at code level — 0 blockers, 0 majors, 0 open minors; S10-F01–S10-F12 verified
— closed, with deferred non-blocking minor observations noted separately), and
batch B4/S11a (consistency engine contracts, extraction, normalisation,
indices, candidates and checks; final re-verification 14/14 verified — S11a
verified/closed — pass, with one optional non-blocking test-strength nit
deferred to S16), batch B4/S11b (comparison, decision, System One; final
re-verification 18/18 verified — S11b verified/closed — pass, 0
blockers/majors/minors), and batch B4/S11c (consistency persistence, bridge,
indexedEngine, preflight, grouping, issues, benchmark; re-verification 16/16
verified — S11c verified/closed — pass, 0 blockers, 0 majors, 0 open minors,
with two non-blocking minor observations and three optional nits deferred and
not marked PASS), and batch B5/S12 (Word read boundary: acquisition, probes,
readers, observer, selection, navigation; re-verification 11/11 verified —
S12 verified/closed — pass, 0 blockers, 0 majors, 0 open minors, with two
non-blocking minor observations fixed in the follow-up pass recorded below).
S11a + S11b + S11c are all verified/closed, so S11 is verified at code level;
B4 (S08–S11) code-level review, fix, and verification is complete after the
batch verify result recorded at the bottom of this file. S12 is verified at
code level. Batch B5/S13 findings S13-F01–S13-F15 and re-review findings
S13-R1–S13-R17 have been verified by the final senior verification, whose verdict
is **READY TO CLOSE (0 Blockers, 0 Majors, 0 Minors, 1 optional Nit)**. The one
optional Nit is a deferred non-blocking test-strength observation (a missing
rejected-second-`context.sync()` test for the reviewed-text degrade path in
`tests/unit/word/documentReader.test.ts`; code inspection confirmed the
behaviour). S13 is verified/closed, and batch B5 (S12 + S13) is closed at code
level. B6/S14 has since had its first Senior Reviewer pass: verdict **NOT READY**
— 4 Blockers (S14-F01–S14-F04), 6 Majors (S14-F05–S14-F10), 6 Minors
(S14-F11–S14-F16). The four Blockers were fixed in the blocker pass, and
S14-F05–S14-F16 were fixed in the follow-up pass below; all sixteen are
implemented and pending senior re-review. A residual Senior Reviewer pass then
returned **NOT READY** — **0 Blockers, 2 Majors, 5 Minors, 4 Nits**, and a
further residual re-verification returned **NOT READY** — **0 Blockers, 2
Majors, 6 Minors, 1 Nit**. Those residuals were addressed in the residual
passes recorded at the bottom, with every residual implemented — pending senior
re-review, and S14-F09 recorded as an external Word-host limitation (not
closed). The full `npm run verify` graph passed all stages in the latest pass
with the `word-host-evidence` gate still open. A further senior re-review of
the latest residual pass returned **NOT READY** — **0 Blockers, 4 Majors, 2
Minors, 2 Nits** (S14-R01–S14-R08). A code fix pass addressed all eight
findings — **Implemented — pending senior re-review** — as recorded in the
"B6/S14 R01–R08 fix pass" section below. A senior re-review of that fix pass
then returned **NOT READY** — **0 Blockers, 1 Major, 1 Minor**: seven of the
eight R01–R08 fixes were verified, S14-R03 was not verified, and two new
findings were raised — S14-S01 (Major) and S14-S02 (Minor). Both are
**Implemented — pending senior re-review** as recorded in the "B6/S14 S01–S02
fix pass" section below; the prior S14-R03 claim is superseded by the S14-S01
fix. The orchestrator's S04/S17 deferred observation on best-effort persistence
is recorded as an open, non-PASS observation in that section. A senior re-review
of that S01–S02 fix pass verified S14-S01 and S14-S02 and confirmed R01–R08
remain intact, returning **NOT READY** — **0 Blockers, 0 Majors, 2 Minors, 1
Nit**: S14-T01 (Minor), S14-T02 (Minor), and S14-T03 (Nit). All three were
implemented and then verified in the final senior re-review of the T01–T03 fix
pass, which returned **READY TO CLOSE — 0 Blockers, 0 Majors, 0 Minors, 3
optional Nits** (S14-U01, S14-U02, S14-U03): S14-T01, S14-T02, S14-T03,
R01–R08, and S01/S02 were verified intact. S14-U01 (note wording) and S14-U02
(stray zero-byte untracked file deleted) are fixed; S14-U03 (test-strength
observation) is deferred to S16 as an accepted optional nit. S14 is **verified —
closed at code level** as recorded in the "B6/S14 close-out — senior
re-verification verdict and closure" section below. S15 (taskpane UI/UX, theme
and accessibility) has since completed two fix passes (S15-F01–S15-F14 and
S15-U01–S15-U02 in the first; S15-F15–S15-F17 and S15-U03 in the second) and a
read-only senior re-review that returned **READY TO CLOSE for S15 at code
level** — 0 Blockers, 0 Majors, 1 new docs-only Minor (S15-F18), 0 Nits;
S15-F15, S15-F16, S15-F17 and S15-U03 verified fixed; S15-F01–S15-F14 and
S15-U01–S15-U02 remain verified; no regressions to the S14 concerns. S15-F18 is
fixed in the close-out pass recorded at the bottom of this file, so S15 open
finding counts are now **0 Blockers, 0 Majors, 0 Minors, 0 Nits**. S15 is
**verified — closed at code level** and batch B6 (S14 + S15) is **closed at
code level**. S14-F09 remains an external Word-host limitation under ADR-0051
(not closed). External gates also remain open: `word-host-evidence` remains
pending (ADR-0051); the host matrix recorded state remains 4 hosts, 0 fully
passing (not re-run in the close-out); visual, assistive-technology and real
Word-host evidence remain external and are not PASS. The full `npm run verify`
graph passed all stages with the `word-host-evidence` gate still open; no
Word-host or release verification is claimed (ADR-0051 remains open). The
close-out is recorded in a conventional commit; no existing commit was amended.
Batch B7 (cross-cutting close-out: S16 then S17) is **closed at code level**.
S16 (test infrastructure, coverage, fixtures, guards) had a senior-reviewer
discovery pass (S16-F01–S16-F17: 4 Major, 13 Minor), a test-only fix pass
committed as `6df9973` (`test: close test infrastructure and coverage
findings`), and a read-only senior re-review that returned **Approve with
changes (documentation/truthfulness nits only) — 0 Blockers, 0 Majors; all
S16-F01–S16-F17 closed** — with two new minor documentation nits (S16-F18,
S16-F19). Both documentation nits and two test-hygiene nits were fixed in the
S16 close-out pass (`9d7e4b4`), so S16 open-finding counts are **0 Blockers, 0
Majors, 0 Minors, 0 Nits**. S16 is **closed at code level** by `6df9973` and
`9d7e4b4`.
S17 (documentation, ADR, privacy and status truth) had a senior-reviewer
discovery pass (S17-F01–S17-F12: 1 Major, 11 Minor), a docs-only fix pass
committed as `deaca8e` (`docs: reconcile s17 documentation, adr and status
truth`), and a read-only senior re-verification that returned **ACCEPT WITH
MINOR NOTES — 0 Blockers, 0 Majors; all S17-F01–S17-F12 closed** — raising four
non-blocking residuals (S17-F13–S17-F16: 3 Minor, 1 Nit). All four are fixed in
the S17 close-out pass recorded at the bottom of this file, so S17
open-finding counts are **0 Blockers, 0 Majors, 0 Minors, 0 Nits**. S17 is
**closed at code level** by `deaca8e` and the S17 close-out commit. The
`toneforge-testing` skill baseline and timeout claim were reconciled in
`deaca8e`: both skill roots contain the same 11 canonical skills (validator
parity), the measured baseline is 279 test files / 4209 tests, and the skill's
20 s claim matches `tests/setup.ts:15` (`asyncUtilTimeout: 20_000`); the stale
items were the `vitest.config.ts:43` citation (now `:49`) and the
`vitest.config.ts:46` "(10s)" comment. Batch B7 is the final batch in the review
plan; no further review batch follows. External gates are unchanged:
`word-host-evidence` remains pending (a human step in real Word, ADR-0051,
`docs/manual-verification.md`); the host matrix recorded state remains 4 hosts /
0 fully passing (`build/verification/host-matrix.md`); `release:check` remains
blocked. No Word-host or release verification is claimed.
Findings IDs refer to the Senior Reviewer
B1/B2/B3/B4/S08/S09/S10/S11a/S11b/S11c/S12/S13/S14/S15/S16/S17 baselines and re-reviews.

Verification commands and outcomes are recorded at the bottom of this file. A
green automated run is not a release claim; the human Word-host evidence gate
remains open (ADR-0051).

## B1 findings

| Finding | Status | One-line fix summary                                                                                                | Verification outcome                                                          |
| ------- | ------ | ------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| S01-F01 | Fixed  | Parse ROADMAP/host-matrix table cells by trimming and check accepted status sets, not whole-document prose.         | `releaseCheck.test.ts` passes; `npm run release:check` fails only open gates. |
| S01-F02 | Fixed  | Exact-scan emitted dist files with `findSentinels()`, report variable names, and test all 5 sentinel shapes.        | `sentinelScanner.test.ts` and `sentinelInjection.test.ts` pass.               |
| S01-F03 | Fixed  | Added production XML derivation, release-mode packaging/check guards, and wired release workflow origin env.        | `releasePackaging.test.ts` and production-manifest tests pass.                |
| S02-F01 | Fixed  | Added `analysis/semantic/**` ESLint scope, preservation `changes` ban, and semantic boundary regression tests.      | `moduleBoundaries.test.ts` passes; `npm run lint` passes.                     |
| S02-F02 | Fixed  | Removed mutation exports from the `word` barrel and blocked the directory index in UI/analysis scopes.              | Barrel absence and boundary tests pass; lint passes.                          |
| S02-F03 | Fixed  | Extended core/rules/formatting scopes, added style base scope + ADR-0158 semantic-profiler exception, Office bans.  | `moduleBoundaries.test.ts` and lint pass.                                     |
| S02-F04 | Fixed  | Normalized bare-directory forms across scopes and added pure troubleshooting scope with shared constants.           | Boundary cases for every documented layer pass; lint passes.                  |
| S02-F05 | Fixed  | Re-added `ForStatement` selector to taskpane syntax override and converted five taskpane loops to array methods.    | Taskpane loop lint fixture test passes; converted module tests pass.          |
| S02-F06 | Fixed  | Updated governance rules to ADR-0096/actual enforcement and extended skill validation to rule roots/content parity. | `npm run skills:validate` passes; rules and docs verified.                    |
| S01-F04 | Fixed  | Replaced ignored-path `git diff` check with a tracked-index `git ls-files` guard in CI.                             | Workflow reviewed; local index check returns no tracked generated artifacts.  |
| S01-F05 | Fixed  | Aligned the enforced 720 KiB budget in checker comments, Webpack hints, architecture, changelog, and ROADMAP.       | `npm run build:check` passes under the unified budget.                        |
| S01-F06 | Fixed  | Removed untracked root log artifacts, kept `.env`, and documented scanner scope excluding local `.env`/logs.        | Root logs absent; `.env` retained; `npm run secrets:scan` passes.             |
| S02-F07 | Fixed  | Corrected architecture stack to React 19 and Fluent UI v9 (ADR-0130, ADR-0142).                                     | `npm run docs:validate` passes.                                               |
| S02-F08 | Fixed  | Replaced stale `analysis/consistencyChecker` references with actual deterministic review/analysis owners.           | `npm run docs:validate` passes.                                               |
| S02-F09 | Fixed  | Documented that the V8 coverage gate excludes taskpane layer and aligned ROADMAP wording.                           | `npm run test:coverage` passes; architecture docs truthful.                   |
| S02-F10 | Fixed  | Corrected taskpane manifest comment, retitled mock-only LLM smoke harness, and replaced stale ESLint line cites.    | `npm run lint`, `docs:validate`, and targeted architecture tests pass.        |

## B1 re-review findings (N01–N08)

| Finding | Status | One-line fix summary                                                                                                                                                                                            | Verification outcome                                                               |
| ------- | ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| N01     | Fixed  | Added `core/state` bans to deterministic/style/changes/analysis/consistency/semantic/AI ESLint scopes and tightened ADR-0158 style scopes against `core/state` and `ai/gateway`; added subpath boundary probes. | `moduleBoundaries.test.ts` passes; `npm run lint` passes.                          |
| N02     | Fixed  | Tightened `taskpane/troubleshooting` scope to block `core/config`, `shared/office`, and taskpane-root sibling modules including `usePageNavigation`; added regression probes.                                   | `moduleBoundaries.test.ts` passes; `troubleshooting/checks.ts` stays compliant.    |
| N03     | Fixed  | Blocked the bare `../word` directory import in analysis/UI scopes with an exact regex (a `**/word` glob would over-block allowed readers), corrected comments, and added bare-directory tests.                  | `moduleBoundaries.test.ts` passes; `npm run lint` passes.                          |
| N04     | Fixed  | Updated `.roo` and `.cline` architecture/consistency skills to the ADR-0096 sanctioned set (consistency + semantic) and ADR-0158 style-profiler exception, keeping both roots identical.                        | `npm run skills:validate` passes including cross-root content parity.              |
| N05     | Fixed  | `release-check` now reports missing or renamed `Host`/`Task pane`/`Probe` (and any expected) host-matrix columns instead of silently skipping checks.                                                           | `releaseCheck.test.ts` passes; `release:check` reports only genuine open gates.    |
| N06     | Fixed  | `stageReleasePackage` validates and derives production manifests before deleting staging; corrected the check CLI origin message; added resolver/staging tests with temp roots.                                 | `releasePackaging.test.ts` passes; `npm run typecheck` and `lint` pass.            |
| N07     | Fixed  | Replaced stale line-number citations with block/rule/symbol names, corrected the base-rules and allowlist comments, and made `validateSkills` testable with parity/rule-root failure tests.                     | `validateSkills.test.ts`, `docs:validate`, `skills:validate`, `secrets:scan` pass. |
| N08     | Fixed  | Updated the decision-log stack summary to React 19 / Fluent UI v9 citing ADR-0130 and ADR-0142.                                                                                                                 | `npm run docs:validate` passes.                                                    |

Re-review of N01–N08: N02, N05, N06, and N08 passed. N01, N03, N04, and N07
remained partial and are followed up by F1–F4 below.

## B1 re-review follow-up findings (F1–F4)

| Finding | Status | One-line fix summary                                                                                                                                                                                                                          | Verification outcome                                                                           |
| ------- | ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| F1      | Fixed  | Closed the analysis barrel/directory and `rules` escape in profiler, consistency, and semantic scopes; removed the Word acquisition re-export from `src/analysis/index.ts`; added blocked/allowed probe tests.                                | `moduleBoundaries.test.ts` passes; `npm run lint` and `npm run typecheck` pass.                |
| F2      | Fixed  | Added the `no-restricted-globals` Office ban to `src/analysis/**/*.ts`; corrected the architecture skill enforcement wording and aligned docs/skill tables for `core/state`, `shared/office`, `ai/gateway`, and troubleshooting sibling bans. | `moduleBoundaries.test.ts` passes; `npm run docs:validate` and `npm run skills:validate` pass. |
| F3      | Fixed  | Updated the analysis and UI bare-word regexes to `(?:^                                                                                                                                                                                        | /)word/?$`; added trailing-slash blocked probes and allowed `word/` subpath probes.            | `moduleBoundaries.test.ts` passes; `npm run lint` passes. |
| F4      | Fixed  | Replaced stale `package.json` and `officeHelpers.ts` line-number citations with script/symbol names; checked `.cline/rules` mirrors and found no stale line citations.                                                                        | `npm run docs:validate` and `npm run skills:validate` pass.                                    |

## F1 re-verification follow-up findings

Re-verification of F1–F4: F2, F3, and F4 passed; F1 remained failing on the
preservation-scope override and normalized specifier bypasses, with two minor
boundary gaps.

| Finding | Status | One-line fix summary                                                                                                                                                                          | Verification outcome                                                                                  |
| ------- | ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| F1a     | Fixed  | Repeated the semantic scope's `rules` ban, relative/barrel guards, and sibling-engine ban in the preservation block, and probed all three real preservation filenames with allowed imports.   | `moduleBoundaries.test.ts` passes real-file preservation probes; `npm run lint` passes.               |
| F1b     | Fixed  | Added a shared non-canonical dot-segment restriction to every boundary scope so normalized specifiers resolve into blocked targets while leading `./`/`../` prefixes stay allowed.            | ESLint `lintText` + TypeScript `resolveModuleName` probes pass for every listed normalized specifier. |
| F1-M1   | Fixed  | Banned sibling analysis engine directories (`consistency`, `semantic`, `deterministic`) from the consistency and semantic scopes without breaking own-directory aliases or sanctioned layers. | Sibling-engine blocked probes pass; permitted own-subpath probes pass; production lint stays clean.   |
| F1-M2   | Fixed  | Added `rules` and `formatting` to the `analysis/coverage` scope's forbidden list while leaving the deterministic engine's documented rules/formatting allowance intact.                       | Coverage blocked probes pass; deterministic rules/formatting allowed probes pass; lint stays clean.   |

## Final F1b re-verification follow-up findings

Re-verification of F1a, F1-M1, and F1-M2 passed. F1b still failed the
normalized-specifier bypass check, and one architecture documentation gap
remained.

| Finding | Status | One-line fix summary                                                                                                                                                                                                                                                                                                                                                                                                    | Verification outcome                                                                                                                                                                             |
| ------- | ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| F1b     | Fixed  | Replaced the dot-segment regex with a project-local `toneforge/canonical-import-specifier` ESLint rule enabled in all 18 boundary-restricted scopes. It rejects backslashes, empty segments (`//`), leading/trailing slash forms, and dot segments beyond a canonical leading `./`/`../`/`../../` prefix; it validates `@/` alias paths after the alias and checks import, export, dynamic import, and `require` forms. | `moduleBoundaries.test.ts` (150 tests) passes; all reviewer bypasses below are blocked by the canonical rule with resolution evidence, and all allowed canonical imports report zero violations. |
| F1b-M1  | Fixed  | Added sibling-engine bans to `docs/architecture.md` and both architecture skill tables: `analysis/consistency` forbids `analysis/semantic` and `analysis/deterministic`; `analysis/semantic` forbids `analysis/consistency` and `analysis/deterministic`.                                                                                                                                                               | `npm run docs:validate` and `npm run skills:validate` pass, including `.cline`/`.roo` skill content parity.                                                                                      |

## Final B1 re-verification follow-up findings

Re-verification of F1b and F1b-M1 passed. Two blockers and three minors remained.

| Finding | Status | One-line fix summary                                                                                                                                                                                                                                                                                       | Verification outcome                                                                                                                                                                                            |
| ------- | ------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| B1      | Fixed  | Rejected `require(...)` and `module.require(...)` in every boundary-restricted scope through the canonical rule; no production `require(` calls exist in `src`. Fixtures cover taskpane→revisionAdapter, taskpane→word barrel, rules→ai, analysis→word, `module.require`, and an otherwise allowed module. | `moduleBoundaries.test.ts` (157 tests) passes; actual ESLint `lintText` probes report `toneforge/canonical-import-specifier` with the CommonJS ban message; `npm run lint` passes.                              |
| B2      | Fixed  | Rejected non-literal `import()` in boundary scopes (template expressions, concatenation, identifiers) and applied each scope's restriction patterns to static dynamic imports, because core `no-restricted-imports` does not inspect `ImportExpression`.                                                   | Template-expression, concatenation, and identifier fixtures report the canonical rule; allowed static lazy-page dynamic imports stay clean; restricted static dynamic imports report the scope pattern message. |
| M1      | Fixed  | Visited `TSImportEqualsDeclaration`, rejected `?`/`#` specifier suffixes, rejected `@/` alias paths whose first segment is `.` or `..`, and kept canonical-rule enforcement scoped to boundary-restricted files.                                                                                           | New import-equals, query/hash, alias-dot, and non-boundary-scope fixtures pass; `npm run lint` passes.                                                                                                          |
| M2      | Fixed  | Added require and non-static dynamic-import fixtures, asserted rule IDs, added a config-inspection test that every `no-restricted-imports` block enables the canonical rule with matching patterns, and added a table-driven canonical probe for all 18 boundary scopes.                                   | `moduleBoundaries.test.ts` 157 tests pass; config inspection reports 18 boundary blocks with matching patterns; the table covers 18 scopes.                                                                     |
| M3      | Fixed  | Replaced the UI-scope canonical-rule message with scope-neutral canonical/static wording so unrelated paths such as `../shared//utils` are not diagnosed as revisionAdapter imports.                                                                                                                       | UI fixture asserts the new scope-neutral message and the absence of `revisionAdapter`; boundary-restricted static imports still report the revisionAdapter restriction.                                         |

## B2 findings

| Finding           | Status | One-line fix summary                                                                                                                                                                     | Verification outcome                                                                 |
| ----------------- | ------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| S04-F01           | Fixed  | `normalizeSettings` validates and preserves `decisionFallbackPolicy`, defaulting only absent/invalid values to `"unresolved"`.                                                           | Migration tests plus localStorage/Office round-trip tests pass.                      |
| S04-F02           | Fixed  | Wrapped `migrate(raw)` in the `loadState` fallback guard and made `migrateSemanticStyleFromV1` use `safeParse`/fallback so a corrupt V1 block cannot throw from the schema preprocessor. | Corrupt V1 semantic regression test passes; existing V1 upgrade tests remain green.  |
| S03-F01           | Fixed  | Added a recursive `ProviderConnection` secret reflection guard with an explicit safe-string allowlist, including nested `baseOrigin.origin` and `lastVerifiedAt`.                        | Positive guard and negative extended-string-fixture tests pass.                      |
| S03-F02           | Fixed  | Added shared structural target refinement requiring matching target for table/header/footer/section ranges and target-kind/range-unit coherence; reused by deterministic findings.       | Positive/negative FindingSchema tests pass; formatting/changes/analysis tests pass.  |
| S03-F03           | Fixed  | Replaced `z.coerce.boolean()` for telemetry/OAuth flags with explicit `"1"/"true"/"0"/"false"` normalization and rejection.                                                              | Table-driven env tests pass for both flags.                                          |
| S03-F04           | Fixed  | Rejected backslashes and control characters in relative `LLM_BROKER_URL` paths and verified same-origin resolution against a fixed base.                                                 | Env tests cover backslash, protocol-relative, loopback, and valid same-origin paths. |
| S04-F03           | Fixed  | `readLegacyState()` now includes empty `llmRoleBindings`, matching every current top-level state field.                                                                                  | v0–v6 top-level-field parity test passes.                                            |
| S04-F04           | Fixed  | Added direct v14→v15 migration coverage for connection re-keying, duplicates/malformed drops, empty bindings, fallback reset, version, and idempotence.                                  | `migration-v15.test.ts` passes.                                                      |
| S05-F01           | Fixed  | Taskpane storage writes serialize once and compare the read-back value; consumption wraps storage access in try/catch.                                                                   | Stale read-back and throwing-getItem navigation tests pass.                          |
| S05-F02           | Fixed  | Expanded diagnostic content-key redaction for answer/response/completion/selection/body/paragraph/original/proposed/sample/excerpt/quote/notes and related keys.                         | Table-driven content-key and safe-key redaction tests pass.                          |
| S03-F05           | Fixed  | Editor normalises `formality.label` from the edited score and the read-only view derives it on display, so stored stale labels cannot surface.                                           | Editor formality-edit test asserts `score: 80, label: "highly formal"`.              |
| S03-F06           | Fixed  | `CoverageReportSchema.complete` now defaults false (fail-closed).                                                                                                                        | Omitted-complete test asserts incomplete.                                            |
| S03-F07           | Fixed  | Corrected stale V1-retirement/terminology comments and removed inert `terminology: {}` from governance creation and migration seeding.                                                   | Typecheck/tests pass.                                                                |
| S03-F08           | Fixed  | `RevisionSchema` and review-session identity revisions are positive; boundary tests reject zero.                                                                                         | StyleProfile and review-session boundary tests pass.                                 |
| S03-F09           | Fixed  | Formatting payloads require at least one effective field; `setListLevel.level` is capped at 8 in schema and planner defense.                                                             | Change boundary tests and existing planner tests pass.                               |
| S04-F05           | Fixed  | `StateSchema.version` defaults to `CURRENT_STATE_VERSION` (15).                                                                                                                          | Omitted-version save test yields 15.                                                 |
| S04-F06           | Fixed  | Governance normalization requires map-key/id agreement and a surviving active policy; active id is cleared otherwise.                                                                    | Corrupt-fixture migration tests pass; legacy invalid-id expectation updated.         |
| S04-F07           | Fixed  | Updated privacy/security docs to state retired consent keys are dropped on read, not kept in schema/defaults/migrations.                                                                 | `docs:validate` passes.                                                              |
| S05-F03           | Fixed  | Added `logger.debug` gated by `DEBUG_CONSISTENCY` (independent of telemetry), routed consistency debug logs through it with redaction.                                                   | Logger tests cover enabled+telemetry-disabled structured log and default silence.    |
| S05-F04           | Fixed  | Added focused tests for `caseConversion`, `debounce`/`throttle`, Office diagnostics outside Office, and cached host info.                                                                | New shared-utility test files pass.                                                  |
| Residual B1 minor | Fixed  | Computed `module["require"]`/template and optional member forms use `staticSpecifier`; syntactic limits for aliasing/concatenation documented.                                           | Boundary `lintText` probes cover literal, template, and optional computed forms.     |

## Decisions and remaining notes

- ADR-0158 records the narrow semantic-profiler exception in `src/style/`
  (`profiler.ts` and `learnStyle.ts`) while the rest of `style/` is guarded as
  deterministic. `style/sampleCapture.ts` no longer imports `word/`.
- Release packaging now requires `TONEFORGE_PRODUCTION_ORIGIN` via repository
  variable or secret for `--release`; the checked-in manifests remain localhost
  for `npm run sideload`, and the local `npm run verify` package flow is unchanged.
- `npm run release:check` remains blocked only by the genuine open gates
  (Stage 27/28 statuses and incomplete manual host matrix evidence). The human
  Word-host evidence gate is not closed by automated or mocked results.
- No B1 findings are deferred.
- No B2 findings are deferred. S03-F05 keeps the persisted `formality.label`
  field for compatibility but normalises it on edit and derives it on display;
  existing profiles need no migration because the label can no longer surface
  stale. B2 changes do not close or weaken the human Word-host evidence gate.
- B1 re-review N01–N08 passed except N01/N03/N04/N07 follow-up findings F1–F4,
  which are now fixed; F1a, F1-M1, and F1-M2 passed re-verification, the final
  F1b blocker and F1b-M1 docs gap were fixed in the prior pass, and the final
  B1 re-verification blockers B1/B2 and minors M1–M3 are fixed in this pass.
  `release:check` still fails only for the genuine open Stage 27/28 and manual
  Word-host evidence gates.

## Verification

- `npx vitest run tests/unit/architecture tests/unit/scripts` — passed
  (15 files, 370 tests); includes real preservation-file, normalized-specifier,
  sibling-engine, canonical-specifier bypass, require, non-static/static dynamic
  import, import-equals, query/hash, alias-dot, all-18-scope, config-inspection,
  allowed-import, and coverage-scope probes.
- `npx vitest run` — passed (267 files, 3724 tests).
- `npm run typecheck` — passed.
- `npm run lint` — passed (zero warnings).
- `npm run format` — passed (Prettier check clean).
- `npm run docs:validate` — passed (157 Markdown files).
- `npm run skills:validate` — passed (including rule roots and skill content
  parity).
- `npm run secrets:scan` — passed; `.env` and runtime logs excluded by design.
- `npm run release:check` — failed only for genuine open gates: Stage 27/28
  statuses and incomplete manual host evidence (Word on Windows Probe PARTIAL;
  Word on the web Chrome/Edge Sideload, Task pane, and Probe PENDING); no false
  FAIL/BLOCKED prose error and no missing-column errors.
- `npm run verify` — passed (automated graph); `word-host-evidence` remains
  pending and is not closed by this pass.

## B2 verification

- Targeted affected tests (domain contracts, state/migrations, config/env,
  shared utilities, Office navigation/diagnostics, architecture boundaries,
  formatting analyzer, changes planner, deterministic analysis, and the
  SemanticProfileEditor component) — passed (59 files, 916 tests).
- `npx vitest run` — passed (274 files, 3816 tests).
- `npm run typecheck` — passed.
- `npm run lint` — passed (zero warnings).
- `npm run format` — passed (Prettier check clean).
- `npm run docs:validate` — passed (157 Markdown files).
- `npm run skills:validate` — passed (skill roots and content parity).
- `npm run secrets:scan` — passed.
- `npm run release:check` — failed only for the genuine open gates: Stage
  27/28 statuses and incomplete manual host evidence (Word on Windows Probe
  PARTIAL; Word on the web Chrome/Edge Sideload, Task pane, and Probe
  PENDING).
- `npm run verify` — passed all automated stages; `word-host-evidence` remains
  open and is not closed by this pass. No commit was created.

Actual probe outcomes (ESLint `lintText` + TypeScript `resolveModuleName`):
preservation files `protectedFacts.ts`, `qualifiers.ts`, and
`preservationValidator.ts` all block `..`/`../`/`../index` (resolving to
`src/analysis/index.ts`), `../../analysis`, `../../analysis/index`, `../../rules`
(resolving to `src/rules/index.ts`), and `../../rules/typography` (resolving to
`src/rules/typography.ts`), while allowing `./protectedFacts` and
`../../shared/utils/text`. Normalized specifiers resolve and block:
`src/style/profiler.ts` `../analysis/semantic/..` → `src/analysis/index.ts`;
consistency `../consistency/../index` and `../consistency/..` →
`src/analysis/index.ts`; semantic `../semantic/../index` →
`src/analysis/index.ts`; taskpane/analysis `../word/./revisionAdapter` →
`src/word/revisionAdapter.ts` and `../word/.` + `../word/./index` →
`src/word/index.ts`. Sibling engines block consistency → semantic/deterministic
and semantic → consistency/deterministic; coverage blocks `../rules/typography`
and `../formatting/analyzer` while deterministic still allows them.

Final F1b bypass probes — all blocked by
`toneforge/canonical-import-specifier` with the resolved target:

- `src/analysis/consistency/probe.ts`: `.././` → `src/analysis/index.ts`
  (trailing slash); `./../index` → `src/analysis/index.ts` (dot segment after
  leading prefix).
- `src/analysis/semantic/probe.ts`: `.././` → `src/analysis/index.ts`
  (trailing slash); `./../index` → `src/analysis/index.ts` (dot segment after
  leading prefix).
- `src/analysis/semantic/preservationValidator.ts`: `./..` →
  `src/analysis/index.ts`; `.././index` → `src/analysis/index.ts`;
  `../../analysis//index` → `src/analysis/index.ts`;
  `@/analysis//semantic/..` → `src/analysis/index.ts`.
- `src/style/profiler.ts`: `../analysis//index` → `src/analysis/index.ts`;
  `../analysis/semantic//..` → `src/analysis/index.ts`.
- `src/taskpane/probe.ts`: `../word//revisionAdapter` →
  `src/word/revisionAdapter.ts`; `@/word//revisionAdapter` →
  `src/word/revisionAdapter.ts`; `../word\.\revisionAdapter` →
  `src/word/revisionAdapter.ts`; `../word//index` → `src/word/index.ts`;
  `../word//.` → `src/word/index.ts`; `../word///revisionAdapter` →
  `src/word/revisionAdapter.ts`.
- Related checks: `src/taskpane/probe.ts` `@/word/./revisionAdapter`,
  `@/word/../word/revisionAdapter`, and `@/word\revisionAdapter` → blocked
  (last two also by `no-restricted-imports`);
  `src/analysis/consistency/probe.ts` `@/analysis/consistency//contracts/report`
  → blocked; `src/analysis/semantic/probe.ts`
  `@//analysis/semantic/contracts` → blocked; `src/style/profiler.ts`
  `../analysis/semantic/./semanticStyleExtraction` → blocked;
  `src/analysis/probe.ts` `../word\documentReader` → blocked.

Final F1b allowed canonical probes — zero violations:

- `src/analysis/semantic/preservationValidator.ts`: `./protectedFacts` →
  `src/analysis/semantic/protectedFacts.ts`; `../../shared/utils/text` →
  `src/shared/utils/text.ts`.
- `src/style/profiler.ts`: `../analysis/semantic/semanticStyleExtraction` →
  `src/analysis/semantic/semanticStyleExtraction.ts`.
- `src/taskpane/probe.ts`: `../word/documentReader` →
  `src/word/documentReader.ts`.
- `src/analysis/consistency/probe.ts`: `./contracts/report` and
  `@/analysis/consistency/contracts/report` →
  `src/analysis/consistency/contracts/report.ts`.
- `src/analysis/deterministic/probe.ts`: `../../rules/typography` →
  `src/rules/typography.ts`; `../../formatting/analyzer` →
  `src/formatting/analyzer.ts`.

Final B1 re-verification probes — actual ESLint `lintText` outcomes with the
production config:

- `src/taskpane/probe.ts` `require("../word/revisionAdapter")`,
  `require("../word")`, `module.require("../word")`, `require("react")`:
  `toneforge/canonical-import-specifier` with
  “CommonJS require()/module.require() is not allowed in boundary-restricted
  scopes”.
- `src/rules/probe.ts` `require("../ai/providers")` and `src/analysis/probe.ts`
  `require("../word")`: `toneforge/canonical-import-specifier` with the same
  CommonJS ban and each scope's boundary message.
- `src/taskpane/probe.ts` ``import(`../word/${name}`)``,
  `import("../word/" + name)`, and `import(name)`; `src/rules/probe.ts`
  ``import(`../ai/${name}`)``: `toneforge/canonical-import-specifier` with
  “Dynamic import() must use a static string literal in boundary-restricted
  scopes”.
- `src/taskpane/probe.ts` `import("../word/revisionAdapter")` (static):
  `toneforge/canonical-import-specifier` with “Restricted import…” and the UI
  revisionAdapter message. `import("../shared/utils/text")` (static allowed):
  zero boundary messages.
- M1 fixtures: `import x = require("../word/./revisionAdapter")` and `//`
  import-equals forms report the canonical rule; `../word/index?x`,
  `../word?x`, `../word/index#fragment`, `@/./word/documentReader`, and
  `@/../word/documentReader` all report the canonical rule; the same
  non-canonical form outside boundary scopes reports zero boundary messages.
- M3 fixture: `src/taskpane/probe.ts` `import { x } from "../shared//utils"`
  reports the canonical rule with the scope-neutral
  “ui/\* imports must use canonical, static specifiers…” message and no
  revisionAdapter wording.

## B3 findings

| Finding | Status | One-line fix summary                                                                                                                                                                                            | Verification outcome                                                                                              |
| ------- | ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| S06-F01 | Fixed  | Made `checkThousandsSeparator` decimal-aware, so a configured decimal separator is never reported as a wrong thousands separator.                                                                               | `typography.test.ts` covers dot/comma, dot/space, dot/none and comma/space, comma/none cases.                     |
| S06-F02 | Fixed  | Assigned one owner to trailing multi-space runs and prevented slash-gap whitespace findings from double-reporting; scanner and planner conflict tests added.                                                    | `typography.test.ts` asserts single findings, ranges, and zero plan conflicts for both shapes.                    |
| S06-F03 | Fixed  | Centralized node protection on policy flags plus node reason/type, passed policy/reasons through `isProtectedRange`, and made acquisition rely on the policy instead of hard-coded quoted/caption immutability. | Flag on/off matrix for every protection field, policy passthrough, apply-path, and acquisition policy tests pass. |
| S06-F04 | Fixed  | Restricted body-style comparison to configured/default body styles; arbitrary custom styles are now unknown-style findings only, never bodyStyle corrections to Normal.                                         | Analyzer custom-style test asserts no bodyStyle finding; planner unknownStyle case remains correction-free.       |
| S06-F05 | Fixed  | Gated list-style comparison on `standardIsChecked("lists", …) && capabilities.supportsStyles`, and style-derived list-level integrity on `supportsStyles`, preserving explicit level-integrity reads.           | Analyzer list requested/capability tests and no-style-support case pass.                                          |
| S06-F06 | Fixed  | Completed profile diff table with the six typography fields and per-field language entries, removing duplicate whole-language entries.                                                                          | `versioning.test.ts` covers nonzero changedCount for every typography field and single terminology entry.         |
| S06-F07 | Fixed  | Treated omitted snapshot properties identically to `null` as not read, including table columns and page width/height/margins.                                                                                   | Analyzer omitted-field fixtures produce no spurious findings.                                                     |
| S06-F08 | Fixed  | Corrected profiler comments and tests to describe the strict V2-only extraction path with no V1 fallback.                                                                                                       | Profiler and learnStyle tests pass with V2-only wording.                                                          |
| S07-F01 | Fixed  | Added one canonical `sourceMatchesCategory` matcher (family prefix for coarse sources, exact dotted match) and made `ruleForSource`/planner binding use it.                                                     | Table-driven matcher and planner concrete-category binding tests pass.                                            |
| S07-F02 | Fixed  | Removed unconditional validation flags; planner now derives range/precondition/approval checks it can perform and leaves host-dependent protection/identity checks false until apply.                           | Planner validation-flag positive and precondition-negative tests pass.                                            |
| S07-F03 | Fixed  | Implemented the formatting precondition branch using `matchesFormatting(precondition.expected, state.formatting)`, failing closed when formatting state is unavailable.                                         | Precondition matching/mismatch/unavailable tests pass.                                                            |
| S07-F04 | Fixed  | Filtered ignored, deferred, and `actionable: false` findings centrally in `changesForFinding` for every kind, including semantic.                                                                               | Planner semantic ignored/deferred/non-actionable tests pass.                                                      |
| S07-F05 | Fixed  | Chose fail-closed invalid-finding handling: `planChanges` throws a contextual error on schema-invalid findings rather than silently dropping them.                                                              | Planner invalid/inverted findings test asserts the throw; plan schema remains parse-safe.                         |
| S07-F06 | Fixed  | Required `governancePolicyRevision` whenever non-empty governance rules influence planning; ungoverned plans remain valid.                                                                                      | Governance binding helper and missing-revision rejection tests pass.                                              |
| S07-F07 | Fixed  | Guarded revision overlap on character offsets/unknown for unconverted paragraph or section ranges, while the adapter resolves paragraph targets and passes resolved character offsets.                          | Reference overlap paragraph/section refusal tests and adapter suite pass.                                         |
| S03-F10 | Fixed  | Expanded secret-reflection unwrapping (Effects/Readonly/Catch/Branded/Lazy), record/union recursion, and restricted field-name allowlisting to plain ZodString leaves.                                          | Negative refined-string, record, and allowlisted-name type-replacement fixtures pass.                             |
| S03-F11 | Fixed  | Corrected `SelectedTextStyle` summary to use the register value rather than the formality label, with a component assertion.                                                                                    | New component test asserts register wording and value.                                                            |
| S03-F12 | Fixed  | Aligned revision schemas to positive integers, normalized stored governance version below 1 to 1 during load, and kept review-session identity positive.                                                        | v15 governance-version-0 migration boundary test proves load and session identity parse.                          |
| S03-F13 | Fixed  | Constrained `setCharacterFormat` name/color to non-empty trimmed strings so blank fields cannot satisfy the no-op guard.                                                                                        | `Change.test.ts` rejects empty/whitespace name and color.                                                         |

## B3 re-verification follow-up findings (B3-N01–N04)

| Finding | Status | One-line fix summary                                                                                                                                                                                                                                                                                                                                                      | Verification outcome                                                                                                                                                                            |
| ------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| B3-N01  | Fixed  | Centralized paragraph protection classification in `paragraphProtectionReason`, used by both acquisition and `getStructuredSnapshot` so live apply nodes carry `protectionReason` for quoted/caption paragraphs; filtered deterministic findings whose range or node ids touch policy-protected nodes; extracted the live-snapshot apply refusal into an end-to-end test. | `protectionApply.test.ts` refuses quoted/caption changes under the default policy and accepts only with the relevant flag off; deterministic protected-span and structured snapshot tests pass. |
| B3-N02  | Fixed  | Split list-style and list-level capability gates: list style checks `requested && supportsStyles`, list level keeps `requested && supportsListLevel`; qualified the lists reason, documented `ListFormattingStandardSchema.requested`, and updated structural/UI copy tests.                                                                                              | Analyzer tests cover styles-only hosts and requested false/true; structural-standards and editor copy tests pass.                                                                               |
| B3-N03  | Fixed  | Added `protectTextBoxes` and `protectShapes` controls to the governance protection UI and added a schema-key parity test over every boolean `ProtectionPolicySchema` field.                                                                                                                                                                                               | `GovernancePolicySection.test.tsx` fails if a boolean protection flag is omitted from `PROTECTION_FLAGS`.                                                                                       |
| B3-N04  | Fixed  | Made `schemaCouldHoldSecret` fail closed for `z.any`/`z.unknown` and unsupported composites while recursing intersection/tuple/map/set/pipeline/promise; inspected `LlmRoleBindingsSchema.shape`, and validated `DecisionFallbackPolicySchema` with the secret guard rather than an option count.                                                                         | Negative fixtures for any/unknown/intersection and new binding/bindings/fallback fields pass; existing positive guards remain green.                                                            |

### B3 decisions and deferred notes

- S07-F02: the pure planner does not have live document nodes, so
  `protectionChecked` and `identityChecked` remain false until
  `validatePlanBeforeApply` performs them; checking guards are not claimed as
  performed.
- S07-F05: invalid findings fail closed with a thrown, contextual error rather
  than a structured rejection list. This keeps the plan schema unchanged and
  makes a malformed engine result visible instead of silently incomplete.
- S07-F07: overlap refusal is fail-closed for unconverted paragraph/section
  units; the adapter converts a located paragraph target to character offsets
  before assessment.
- S03-F12: stored governance version 0 is normalized to 1 on read, while the
  persisted contract now requires a positive version; no historical profile is
  discarded.
- S06-F03: every protection policy field, including comment protection, now
  follows its policy flag. Safety-critical flags still require confirmation in
  the UI, and non-editable host ranges remain protected regardless.
- No B3 findings are deferred. No automated result closes the human
  Word-host evidence gate (ADR-0051); the automated graph remains separate from
  a release claim.

## B3 verification

- Targeted changes/domain/state/rules/formatting/style/word/analysis/taskpane
  tests — passed (49 files, 879 tests before the final component-test fix, plus
  the affected component/state reruns).
- `npx vitest run` — passed (275 files, 3897 tests).
- `npm run typecheck` — passed.
- `npm run lint` — passed (zero warnings).
- `npm run format` — passed (Prettier check clean after formatting).
- `npm run docs:validate` — passed (157 Markdown files).
- `npm run skills:validate` — passed.
- `npm run secrets:scan` — passed.
- `npm run release:check` — failed only for the genuine open gates: Stage 27
  and Stage 28 must be PASS; manual host evidence incomplete (Word on Windows
  Probe PARTIAL; Word on the web Chrome and Edge Sideload, Task pane, and Probe
  PENDING).
- `npm run verify` — passed all automated stages (`typecheck`, `lint`, `format`,
  `secret-scan`, `docs`, `skills`, `test`, coverage, build artifacts, built
  secret scan, manifest, package, package-check); `word-host-evidence` remains
  open and is not closed by this pass. No commit was created.

## B3 re-verification follow-up verification

- Targeted rules/formatting/style/changes/word/analysis/taskpane/core/integration
  tests — passed (234 files, 3182 tests).
- `npx vitest run` — passed (276 files, 3914 tests).
- `npm run typecheck` — passed.
- `npm run lint` — passed (zero warnings).
- `npm run format` — passed (Prettier check clean after formatting).
- `npm run docs:validate` — passed (157 Markdown files).
- `npm run skills:validate` — passed (skill roots and content parity).
- `npm run secrets:scan` — passed.
- `npm run release:check` — failed only for the genuine open gates: Stage 27
  and Stage 28 must be PASS; manual host evidence incomplete (Word on Windows
  Probe PARTIAL; Word on the web Chrome and Edge Sideload, Task pane, and Probe
  PENDING).
- `npm run verify` — passed all automated stages (`typecheck`, `lint`, `format`,
  `secret-scan`, `docs`, `skills`, `test`, coverage, build-artifacts,
  built-secret-scan, manifest, package, package-check); `word-host-evidence`
  remains open and is not closed by this pass. No commit was created.
- Residual risk noted: deterministic protected-span suppression matches finding
  character ranges against node `sourceRange` offsets; where a document carries
  tracked deletions, analysis text and raw offsets can diverge per ADR-0144, so
  the apply-time protection refusal remains the backstop.

## B4/S08 findings

Review pass: Senior Reviewer B4/S08 (analysis core, deterministic review,
coverage, unified findings).

Initial re-verification outcome: Senior Reviewer returned **Request changes** —
1 blocker (S08-F01 residual), 2 majors (S08-F03, S08-F08), and 5 minor residuals
(S08-F04, S08-F06, S08-F07, S08-F10, S08-F12). The follow-up fixes are recorded
in "B4/S08 re-review follow-up" below.

Final re-verification outcome: Senior Reviewer verdict **S08 verified — pass**;
all S08 findings S08-F01–S08-F12 are verified/closed. Remaining counts: 0
blocker, 0 major, 0 prior residual minor; 2 new non-blocking minor observations
are recorded as deferred in "B4/S08 re-verification outcome" below.

| Finding | Status            | One-line fix summary                                                                                                                                                                                                                                                                                                                                                                         | Verification outcome                                                                                                                            |
| ------- | ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| S08-F01 | Verified — closed | Mapped `wordParagraphCollection`/`paragraphCollection` and degraded `structuralCoverage: "unsupported"` to body/headings/lists so degraded acquisition is incomplete with host blockers. Re-verification found a body-off policy could still report complete; follow-up makes degraded acquisition an unconditional body blocker.                                                            | `coverageTruthfulness.test.ts` degraded-acquisition, token-less, and body-off tests pass.                                                       |
| S08-F02 | Verified — closed | Added sibling-engine and relative/analysis-barrel bans to deterministic and coverage ESLint scopes plus an incremental-coordinator consistency/semantic ban; added boundary probes and updated the 19-scope config guard.                                                                                                                                                                    | `moduleBoundaries.test.ts` (158 tests) and `npm run lint` pass.                                                                                 |
| S08-F03 | Verified — closed | Propagated deterministic blockers/narrowed completeness into shared `CoverageReport.complete`, gated `reformatDocument` before planning/applying, aligned shared incremental coverage to incomplete, and added cross-system apply/export tests. Re-verification found the pre-plan gate ignored shared-only blockers; follow-up gates on shared coverage before planning.                    | `coverage.test.ts`, `coverageGate.test.ts`, `reformatOrchestrator.test.ts`, `changes/exportAdapter.test.ts` pass; truncated-window test passes. |
| S08-F04 | Verified — closed | Restricted rule context text/nodes to examined nodes (masking unexamined offsets), filtered findings to examined ranges, carried examined ids through the empty-text branch, and kept degraded text rules reporting while coverage stays incomplete. Follow-up also narrows `formatting` to the examined scope and strengthens the empty-text test.                                          | `deterministicReviewEngine.test.ts` narrowed-findings and empty-branch tests pass; `documentObserver.test.ts` passes.                           |
| S08-F05 | Verified — closed | Derived examined scopes from examined node presence, computed examined characters from examined nodes/source ranges, and mapped protected node types to their scopes.                                                                                                                                                                                                                        | `coverageTruthfulness.test.ts` narrowed-scope/character and per-type protected-scope tests pass.                                                |
| S08-F06 | Verified — closed | Deduplicated and intersected examined node ids with acquired nodes in one coverage boundary and in the engine, deriving counts/shortfall/completeness from unique valid ids. Follow-up also filters unknown ids in shared `buildCoverage`.                                                                                                                                                   | `coverageTruthfulness.test.ts` duplicate/unknown-id test, `coverage.test.ts`, and `deterministicReviewEngine.test.ts` empty-branch test pass.   |
| S08-F07 | Verified — closed | Accepted full `AcquisitionDiagnostics` (partial-compatible) in `CoverageOptions`, copied real run id/sync/collection/incremental diagnostics, and added optional `runId` to the acquisition coverage schema. Follow-up removes the partial compatibility and fabricated fallbacks; `acquisition` is optional on `CoverageOptions`, but when supplied requires full `AcquisitionDiagnostics`. | `coverage.test.ts` acquisition passthrough/omission tests pass; `npm run typecheck` passes.                                                     |
| S08-F08 | Verified — closed | Re-verification found `resolveAnchor` still had no production caller while ADR-0064 described it as live. Follow-up deletes the dead module and test, removes its profiler import-ban entry, amends ADR-0064 to record the ADR-0097 selection-anchor path as current, and fixes the broken semantic-plan link/references.                                                                    | `npm run docs:validate` passes (157 Markdown files); no production/test imports remain.                                                         |
| S08-F09 | Verified — closed | Built one category→owner map over `emits ?? [category]` with duplicate rejection, used it in `ruleByCategory`, and dropped unowned finding categories in the engine boundary.                                                                                                                                                                                                                | `ruleRegistry.test.ts` secondary/unknown-category tests pass; `taxonomyConvergence.test.ts` passes.                                             |
| S08-F10 | Verified — closed | Wired `unifiedFindings` as the deterministic engine's single merge owner, removed unreferenced incremental helper exports/tests while keeping `createRunId`, and aligned the architecture data-flow line. Follow-up updates historical `markDirtyNodes` references to the current `createRunId`/`documentObserver` behaviour.                                                                | `unifiedFindings.test.ts`, `incrementalCoordinator.test.ts`, deterministic engine tests and `docs:validate` pass.                               |
| S08-F11 | Verified — closed | Removed unused deterministic `coverage` input and shared `text` option, updated stale capability comments, and included text/headings/lists examined counts in the fingerprint.                                                                                                                                                                                                              | `coverage.test.ts`, `coverageTruthfulness.test.ts` fingerprint/scope tests and `npm run typecheck` pass.                                        |
| S08-F12 | Verified — closed | Replaced ADR-0045's deleted `analysis/consistencyChecker.ts` evidence path with `analysis/analysisContext.ts` and `analysis/deterministic/deterministicReviewEngine.ts`. Follow-up marks remaining historical stage/plan docs as deleted and names current owners.                                                                                                                           | `docs:validate` passes (157 Markdown files).                                                                                                    |

### B4/S08 affected systems and deferred notes

- Cross-system affected systems: S02 (ESLint scope/guard table and 19-scope
  config guard), S07 (shared coverage/export gate), S12 (analysis acquisition
  diagnostics/coverage DTO), S13 (orchestrator apply gate/cross-budget tests),
  S14 (PaneRouter coverage wiring comment/test), S17 (ADR-0045 evidence and
  architecture data-flow reference).
- S08-F08: the semantic review path uses the local selection anchor
  (`word/selectionScope.ts`, ADR-0097). The dead `resolveAnchor` module/test had
  no production caller and were deleted in the follow-up; ADR-0064 is amended to
  record the selection-anchor path as current and the broken semantic-plan
  link/references were fixed (plain-text historical references remain elsewhere;
  no broken links or imports remain). Verified — closed.
- S08-F10: `unifiedFindings` is retained and wired as the one merge owner in the
  deterministic engine (so its existing S08 tests remain meaningful); the
  unreferenced incremental helpers `markDirtyNodes`, `mergeFindings`,
  `shouldFullRescan`, and `cancelStaleRun` were deleted, keeping only
  `createRunId`. Historical ADR-0115 references to `markDirtyNodes` now name
  that deletion and the current `createRunId`/`documentObserver` behaviour.
- No automated result closes the human Word-host evidence gate (ADR-0051); the
  automated graph remains separate from a release claim.

## B4/S08 verification

- Targeted tests (analysis, deterministic, word analysisAcquisition, document
  observer/auto-scan, architecture module boundaries, changes export,
  coverage verdict, PaneRouter shell/auto-scan/profile, reformat and
  integration coverage gate/orchestrator): passed (58 files, 904 tests).
- `npm run typecheck` — passed.
- `npm run lint` — passed (zero warnings).
- `npm run format` — passed (Prettier check clean).
- `npm run docs:validate` — passed (157 Markdown files).
- No commit was created; no full `npm run verify` was run in this pass.

## B4/S08 re-review follow-up

Senior Reviewer B4/S08 re-verification verdict (prior pass): **Request changes**
— 1 blocker (S08-F01 residual), 2 majors (S08-F03, S08-F08), 5 minor residuals
(S08-F04, S08-F06, S08-F07, S08-F10, S08-F12). The fixes below were applied in
response and are now recorded as verified/closed by the final re-verification
(**S08 verified — pass**); see "B4/S08 re-verification outcome" below.

| Finding | Status            | Follow-up fix summary                                                                                                                                                                                                                                                                                                                              | Verification outcome                                                                       |
| ------- | ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| S08-F01 | Verified — closed | Degraded acquisition (`structuralCoverage: "unsupported"` or `paragraphCollectionRead: false`) is an unconditional body blocker even when the policy sets `includeBody: false`; host scopes report body/headings/lists unsupported. Test asserts `complete === false`, an `unsupportedByHost` body blocker, and `coverageVerdict` is `incomplete`. | `coverageTruthfulness.test.ts` passes (20 tests).                                          |
| S08-F03 | Verified — closed | `reformatDocument` builds shared coverage before `planChanges` and gates preview/apply on its `complete`, so shared-only blockers such as a truncated analysis window yield zero changes and no adapter call. Integration test uses a truncated acquisition; mock paragraphs now carry text so normal coverage is genuinely complete.              | `reformatOrchestrator.test.ts` passes (27 tests); `coverageGate.test.ts` passes (3 tests). |
| S08-F04 | Verified — closed | `restrictedRuleContext` narrows `formatting` (paragraphs, tables, sections, headersFooters, text/fullText) to examined nodes. Empty-text test now asserts examined counts and the shortfall blocker without relying on `incremental: true`.                                                                                                        | `deterministicReviewEngine.test.ts` passes (33 tests).                                     |
| S08-F06 | Verified — closed | Shared `buildCoverage` filters unknown `examinedNodeIds`; test covers duplicates and unknown ids.                                                                                                                                                                                                                                                  | `coverage.test.ts` passes (21 tests).                                                      |
| S08-F07 | Verified — closed | Removed fabricated `??` defaults and the derived `paragraphCollectionRead`; `CoverageOptions.acquisition` is optional, but when supplied requires full `AcquisitionDiagnostics`. Updated tests/callers pass real values; passthrough and omission tests guard against fabricated defaults.                                                         | `coverage.test.ts`, `analysisContext.test.ts` and `npm run typecheck` pass.                |
| S08-F08 | Verified — closed | Deleted dead `src/analysis/anchorResolution.ts` and its test; removed its profiler import-ban entry; amended ADR-0064 to record the ADR-0097 selection-anchor path as current and fixed the broken semantic-plan link/references (plain-text historical references remain elsewhere; no broken links or imports remain).                           | `npm run docs:validate` passes (157 Markdown files); no production/test imports remain.    |
| S08-F10 | Verified — closed | Updated historical ADR-0115 `markDirtyNodes` references to note deletion and the current `createRunId`/`documentObserver` behaviour.                                                                                                                                                                                                               | `npm run docs:validate` passes.                                                            |
| S08-F12 | Verified — closed | Marked `docs/stages/20-consistency-checker.md` historical/deleted, updated the stage-20 plan note, and replaced the stage-21 plan upstream reference with the current deterministic review owner.                                                                                                                                                  | `npm run docs:validate` passes.                                                            |

### B4/S08 re-review follow-up verification

- Targeted tests (analysis, deterministic, word analysisAcquisition,
  architecture module boundaries, changes export, coverage verdict, PaneRouter,
  document observer/auto-scan, integration coverage gate/orchestrator, reformat):
  passed (55 files, 876 tests).
- `npm run typecheck` — passed.
- `npm run lint` — passed (zero warnings).
- `npm run format` — passed (Prettier check clean).
- `npm run docs:validate` — passed (157 Markdown files).
- No commit was created; no full `npm run verify` was run in this follow-up pass.
- Re-review status: the Senior Reviewer's final re-verification returned
  **S08 verified — pass**; see "B4/S08 re-verification outcome" below. No
  automated result closes the human Word-host evidence gate (ADR-0051).

## B4/S08 re-verification outcome

Senior Reviewer S08 follow-up re-verification verdict: **S08 verified — pass.**

Remaining counts: 0 blocker, 0 major, 0 prior residual minor; 2 new non-blocking
minor observations recorded below.

All S08 findings S08-F01–S08-F12 are verified/closed, including S08-F08 resolved
by deleting the dead `anchorResolution` module and test, removing the profiler
ESLint ban entry, amending ADR-0064 to the ADR-0097 selection-anchor path, and
fixing the semantic-plan link.

Verified commands and outcomes:

- Targeted tests — passed (55 files, 876 tests).
- `npm run lint` — passed (zero warnings).
- `npm run typecheck` — passed.
- `npm run format` — passed.
- `npm run docs:validate` — passed (157 Markdown files).

No full `npm run verify` was run in this pass; no commit was created. Ledger
truthfulness was verified. No automated result closes the human Word-host
evidence gate (ADR-0051).

### B4/S08 deferred non-blocking minor observations

| Observation                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | Classification | Owner                                              | Tracking location                                                           | Status                                               | Notes                                                                                                              |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------- | -------------------------------------------------- | --------------------------------------------------------------------------- | ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Truncated analysis window is not reflected in the CoverageBanner/PaneRouter banner verdict: `CoverageBanner` computes its verdict solely from `deterministicCoverage`, and `PaneRouter` `coverageIncomplete` is solely `deterministicCoverage.complete`. For a truncated analysis window, `report.coverage.complete` can be true while `sharedCoverage.complete` is false; apply is safely blocked by the shared gate and observer phase becomes incomplete, but the banner can still render "Compliant within checked scope" if no findings are open. | minor-deferred | S14 (banner/`coverageIncomplete` signal)           | This ledger — B4/S08 re-verification outcome; S14 review scope              | Accepted minor deferral — S14                        | Deferred by orchestrator disposition; no PASS claimed.                                                             |
| No direct test for narrowed formatting filtering: formatting narrowing exists in `deterministicReviewEngine` `restrictedRuleContext`, but the narrowed-findings test uses empty `formatting`. Add a focused test with non-empty paragraphs/tables outside the examined node set asserting those formatting entries do not produce findings.                                                                                                                                                                                                            | minor-deferred | S08/S14 or S17 as appropriate (test-gap close-out) | This ledger — B4/S08 re-verification outcome; S14 or S17 test-gap close-out | Accepted minor deferral / test-gap note — S14 or S17 | Deferred by orchestrator disposition; record owner explicitly per plan deferred-limitation rules; no PASS claimed. |

## B4/S09 findings

Review pass: Senior Reviewer B4/S09 (AI providers, prompts, gateway, privacy).
Initial verdict: **Request changes** — 1 blocker (S09-F01), 6 majors
(S09-F02–S09-F07), 4 minors (S09-F08–S09-F11). The fixes below were applied and
re-verified.

Final re-verification outcome: Senior Reviewer verdict **S09 verified — pass**;
all S09 findings S09-F01–S09-F11 are verified/closed. Remaining counts: 0
blocker, 0 major, 0 prior residual minor; 2 new non-blocking minor observations
and 2 optional nits are recorded as deferred in "B4/S09 re-verification outcome"
below (none marked PASS).

| Finding | Status            | One-line fix summary                                                                                                                                                                                                                                                                                                                          | Verification outcome                                                                                                                                                                                                                            |
| ------- | ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| S09-F01 | Verified — closed | Added one shared `isAllowedGatewayOrigin` helper (rejecting backslashes, control characters, `//`, non-canonical absolute forms, credentials, queries, and fragments) and used it from env loading and `isValidGatewayOrigin`; gateway-origin checks applied in `connectionFromSettings` and `gatewayOriginFromSettings`.                     | `gatewayClient.test.ts` and `env.test.ts` cover `/\evil.example`, control characters, query/fragment loopback forms, same-origin resolution, and invalid persisted base URLs; targeted tests pass.                                              |
| S09-F02 | Verified — closed | Made `submitBrokerApiKey`, `startAuthorization`, and `completeAuthorization` explicitly non-retrying (`maxRetries: 0`); idempotent reads and disconnect keep the configured retry policy; `testConnection` stays non-retrying.                                                                                                                | New default-retry tests assert one fetch and one key transmission under 503, 429, and network failure, plus one fetch for authorization creation/callback; targeted tests pass.                                                                 |
| S09-F03 | Verified — closed | Added Zod schemas for OpenAI-compatible chat-completions and Anthropic response envelopes, validated in `parseResponse`, and separated response parsing from the transport `TypeError` path so malformed payloads throw non-retryable `LlmError` (status 200); mapped 2xx invalid-response status in `classifyProviderFailure`.               | New malformed-envelope tests (null, scalar, missing/wrong-typed choices/content, invalid usage) assert non-retryable `LlmError` and one fetch across OpenAI, Anthropic, and OpenRouter; semantic failure test passes.                           |
| S09-F04 | Verified — closed | Threaded `AbortSignal` into `withRetry`, made backoff waits abortable, checked caller abort at every attempt and initialised `abortedByCaller` from `signal.aborted`; gateway adapter/client normalise abort-during-backoff to non-retryable caller-abort errors.                                                                             | New tests cover in-flight abort and abort during backoff for retry helper, `GatewayRoutedAdapter`, and `HttpProviderGatewayClient`, asserting prompt settlement, one fetch, and non-retryable aborted/caller-abort errors; targeted tests pass. |
| S09-F05 | Verified — closed | `LlmRegistry` registers a remote adapter only when `adapter.configured` (valid connected unrefused connection plus usable origin); `connectionFromSettings` rejects non-connected/refused connections and missing gateway origins; readiness checks use `connectionRefusal` and gateway-origin availability; legacy-general fallback covered. | `registry.test.ts` and `llmRoles.test.ts` cover disconnected/revoked/policy-rejected/origin-less fallback to mock, invalid persisted base URLs, and legacy `generalRegistryFromState`; targeted tests pass.                                     |
| S09-F06 | Verified — closed | Chose strict same-origin equality in `dev-gateway.mjs` (Host and Origin must match including port and HTTPS scheme), removed the broad loopback-origin relaxation, limited CORS headers to same-origin requests, and retained only the Origin-less loopback GET simple-request case; ADR-0050 and privacy doc wording aligned.                | New `devGateway.test.ts` cases reject different loopback ports/hostnames and HTTP origins without a nonce and accept same-origin or nonce requests; `docs:validate` passes.                                                                     |
| S09-F07 | Verified — closed | Bounded `OPENAI_TIMEOUT_MS` (positive integer, max 600000) and `OPENAI_MAX_RETRIES` (non-negative integer, max 10); added `assertRetryOptions` used by `withRetry` and gateway client/adapter/registry constructors to throw `RangeError` for invalid programmatic values.                                                                    | `env.test.ts` covers -1, 0, fraction, oversized, and valid boundaries; retry/adapter/client tests assert negative/max values throw; targeted tests pass.                                                                                        |
| S09-F08 | Verified — closed | Prompt gates in `profilePrompts`, `reviewPrompt`, and consistency extraction require `includeRawText === true` (rejecting truthy non-booleans); deleted the unused retired `spotPrompts.ts`; updated ADR-0032 evidence and historical-plan reference.                                                                                         | New truthy-non-boolean tests in prompt suites pass; `promptSchemaSync`/`profilePrompts` tests pass; `docs:validate` passes.                                                                                                                     |
| S09-F09 | Verified — closed | `dev-gateway.mjs` callback now rejects a body provider that differs from the provider stored in `consumeAuthorizeState`, and uses the authorized provider for the stored connection/response.                                                                                                                                                 | New mismatch regression test expects 400 and no connection created; existing matching/forged-state callback tests pass.                                                                                                                         |
| S09-F10 | Verified — closed | `OpenRouterConnectionSettings` maps `GatewayError` to `describeGatewayError(caught.kind)` instead of echoing raw message; comment updated; non-GatewayError fallback retained.                                                                                                                                                                | Component test mock uses real gateway exports and asserts stable network copy with no raw `ECONNREFUSED`/address text; component suite passes.                                                                                                  |
| S09-F11 | Verified — closed | Removed retired `deviations()`/`rewrite()` from `LlmSemanticProvider`/`withSemanticHelpers` and test doubles; removed the unused `ANTHROPIC_OAUTH_ENABLED` env field; stopped re-exporting `oauthState` from the gateway barrel and documented it as future-only pure scaffolding; amended ADR-0060.                                          | Provider/registry/profiler/semantic tests pass; `env.test.ts` no longer parses the removed flag; `npm run typecheck`, `npm run lint`, and `docs:validate` pass.                                                                                 |

### B4/S09 affected systems and deferred notes

- Cross-system affected systems: S01 (dev gateway/broker script security contract),
  S02 (module boundary and docs/skills validation), S03 (env contract and domain
  status semantics), S10 (semantic review failure classification and prompt gate),
  S11 (consistency extraction prompt gate and retry usage), S14 (settings/provider
  composition and OpenRouter connection UI copy), S15 (OpenRouter connection UI
  accessibility/error copy), S17 (ADR-0050/ADR-0060/privacy wording reconciliation).
- S09-F06 chose the strict same-origin path rather than wiring a browser-visible
  nonce header: a same-origin loopback GET without `Origin` remains allowed as the
  simple-GET case, while every mismatched Origin needs the session nonce. No
  production gateway/nonce custody is claimed; the dev gateway remains a
  development-only trust boundary.
- S09-F11 retains `src/ai/gateway/oauthState.ts` as reviewed pure validation
  scaffolding for a future Phase 6 connection surface, with no runtime flag and
  no barrel re-export. No production OAuth flow or live provider behaviour is
  claimed.
- S09-F01–S09-F11 are all verified/closed. Two new non-blocking minor
  observations and two optional nits are deferred/accepted (not marked PASS);
  see "B4/S09 re-verification outcome" below for owners and tracking. No
  automated result closes the human Word-host evidence gate (ADR-0051); the
  automated graph remains separate from a release claim.

## B4/S09 verification

- Targeted tests (AI providers/prompts/gateway, LLM registry integration, dev
  gateway/broker scripts, taskpane settings/setupStatus, OpenRouter and
  LlmConnectionSettings components, env config, semantic analysis, consistency,
  profiler): passed (59 files, 955 tests).
- The 60-file / 959-test run is the same targeted command with
  `tests/unit/taskpane/setupStatus.test.ts` included — passed, matching the
  previously recorded count.
- `npx vitest run tests/unit/architecture/moduleBoundaries.test.ts` — passed
  (1 file, 158 tests).
- `npm run typecheck` — passed.
- `npm run lint` — passed (zero warnings).
- `npm run format` — passed.
- `npm run secrets:scan` — passed.
- `npm run docs:validate` — passed (157 Markdown files).
- No full `npm run verify` was run in this pass; no commit was created.
- Re-verification status: Senior Reviewer verdict **S09 verified — pass**; all
  S09-F01–S09-F11 are verified/closed. No automated result closes the human
  Word-host evidence gate (ADR-0051).

## B4/S09 re-verification outcome

Senior Reviewer S09 follow-up re-verification verdict: **S09 verified — pass.**

Remaining counts: 0 blocker, 0 major, 0 prior residual minor; 2 new non-blocking
minor observations and 2 optional nits recorded below (none marked PASS).

All S09 findings S09-F01–S09-F11 are verified/closed, including S09-F11
resolving the stale `deviations()`/`rewrite()` helpers and `ANTHROPIC_OAUTH_ENABLED`
field and amending ADR-0060.

Verified commands and outcomes:

- Targeted tests — passed (59 files, 955 tests).
- The 60-file / 959-test run is the same targeted command with
  `tests/unit/taskpane/setupStatus.test.ts` included — passed, matching the
  ledger's previously recorded count.
- `npx vitest run tests/unit/architecture/moduleBoundaries.test.ts` — passed
  (1 file, 158 tests).
- `npm run lint` — passed (zero warnings).
- `npm run typecheck` — passed.
- `npm run secrets:scan` — passed.
- `npm run format` — passed.
- `npm run docs:validate` — passed (157 Markdown files).

No full `npm run verify` was run in this pass; no commit was created. Ledger
truthfulness was verified. No automated result closes the human Word-host
evidence gate (ADR-0051).

### B4/S09 deferred minor observations and optional nits

| Observation                                                                                                                                                                                                                                                                                                                                                                                     | Classification | Owner   | Tracking location                                                              | Status                            | Notes                                                                                       |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- | ------- | ------------------------------------------------------------------------------ | --------------------------------- | ------------------------------------------------------------------------------------------- |
| Stale active-plan references in `plans/navigation-and-tab-restructure-plan.md` (lines ~52, ~350, ~362) still describe the removed `rewrite()` in `withSemanticHelpers` and instruct setting `ANTHROPIC_OAUTH_ENABLED=true`, contradicting `env.ts`/`LlmProvider.ts`/ADR-0060. The plan is marked ready-to-implement, not historical; update it or mark the OAuth setup section historical.      | minor-deferred | S17     | This ledger — B4/S09 re-verification outcome; S17 review scope                 | Accepted minor deferral — S17     | Non-PASS; update the plan or mark the OAuth setup section historical.                       |
| `HttpProviderGatewayClient` lacks older-host caller-signal fallback: `gatewayClient.ts:604` uses `timeoutController.signal` when `AbortSignal.any` is unavailable, without forwarding the caller signal (unlike `gatewayAdapter.ts:229`). No current production caller passes a signal to the gateway client; contract-level only. Recommend mirroring the adapter fallback or a shared helper. | minor-deferred | S09/S14 | This ledger — B4/S09 re-verification outcome; S09/S14 contract/providers scope | Accepted minor deferral — S09/S14 | Non-PASS; contract-level only; recommend mirroring the adapter fallback or a shared helper. |
| `gatewayOrigin.ts:35` checks `url.search === ""`/`url.hash === ""`, which still accepts bare trailing `?`/`#`; checking the raw string for `?`/`#` matches the "rejects query/fragment forms" claim (no origin escape occurs).                                                                                                                                                                  | optional nit   | S09/S17 | This ledger — B4/S09 re-verification outcome; S09/S17 review scope             | Accepted optional nit — S09/S17   | Non-PASS; no origin escape occurs.                                                          |
| No direct regression test for the internal-timeout-retryable path after abort changes; caller-abort/backoff paths are tested and code inspection confirms timeout remains retryable; a focused test would close the gap.                                                                                                                                                                        | optional nit   | S09     | This ledger — B4/S09 re-verification outcome; S09 test-gap close-out           | Accepted optional nit — S09       | Non-PASS; focused test would close the gap.                                                 |

## B4/S10 findings

Review pass: Senior Reviewer B4/S10 (semantic review engine and preservation
validator). Initial verdict: **Request changes** — 1 blocker (S10-F01), 7 majors
(S10-F02–S10-F08), 4 minors (S10-F09–S10-F12). Re-verification verdict:
**S10 pass** — 0 blockers, 0 majors, 1 minor comment residual (S10-F12).
Senior-reviewer follow-up verified the S10-F12 comment fix: S10 fully verified
at code level — 0 blockers, 0 majors, 0 open minors. S10-F01–S10-F12 are
**Verified — closed**; deferred non-blocking minor observations are noted
separately.

| Finding | Status            | One-line fix summary                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | Verification outcome                                                                                                                                                                                                                                                                                                                    |
| ------- | ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| S10-F01 | Verified — closed | Parse `SemanticReviewRequestSchema` at engine entry, replace `z.custom<SemanticStyleProfile>()` with `SemanticStyleProfileSchema`, enforce `MAX_REVIEW_SELECTION_CHARS`, and throw existing `E_INPUT_*` codes before prompt/provider use.                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `semanticReviewEngine.test.ts` (62 tests) invalid-shape, false-consent engine request, over-cap, and malformed-profile (non-object) tests pass; missing-consent coverage is prompt-builder only; provider spy not called.                                                                                                               |
| S10-F02 | Verified — closed | Reject invented dimension, alignment, and overall-alignment values as schema issues; accept only exact values plus documented aliases instead of coercing to defaults.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | `reviewSchema.test.ts` invented-enum tests and `semanticReviewEngine.test.ts` invented dimension/alignment/overall tests pass (`E_RESPONSE_SCHEMA_INVALID`).                                                                                                                                                                            |
| S10-F03 | Verified — closed | Made response, assessment, observation, proposed-revision, and meaning-preservation schemas `.strict()` so misspelled/unknown keys enter repair or `E_RESPONSE_SCHEMA_INVALID`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | `reviewSchema.test.ts` strict-key tests and engine misspelled `proposedRevision`/nested unknown-key tests pass.                                                                                                                                                                                                                         |
| S10-F04 | Verified — closed | Verify each `evidenceQuote` is a substring of `selectedText` after line-ending/paragraph-mark normalisation; drop unverified quotes and log only the rejected count.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | Engine invented-quote dropped and valid-quote retained tests pass; assessment view renders only string quotes.                                                                                                                                                                                                                          |
| S10-F05 | Verified — closed | Stop logging raw model enum values; log only the fixed field name and value length.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | Engine logging test asserts an invented enum value never appears in logger context; `npm run secrets:scan` passed.                                                                                                                                                                                                                      |
| S10-F06 | Verified — closed | Guard `runReview` and `runRecovery` on current consent and `reviewGate.allowed`, disable review recovery actions when blocked, and add consent-off page tests.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | `SemanticReview.test.tsx` (16 tests) consent-off primary path and withdrawn-consent recovery test pass.                                                                                                                                                                                                                                 |
| S10-F07 | Verified — closed | Extract month-first dates (`June 30, 2025`) to the same `(year, month, day)` identity and allow a hyphen between duration number/unit (`42-day`); add fixture hard cases.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `protectedFacts.test.ts` (24 tests), `preservationValidator.test.ts`, and fixture hyphen-duration cases pass.                                                                                                                                                                                                                           |
| S10-F08 | Verified — closed | Compare party/suspected-entity identities case-insensitively in `findFactsPresentIn` and return the matched free-text surface for refusal copy.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | `protectedFacts.test.ts` lowercase/possessive test and `semanticStyleExtraction.test.ts` lowercase party-leakage test pass.                                                                                                                                                                                                             |
| S10-F09 | Verified — closed | Change optional response fields `evidenceQuote` and `rationale` to `.nullish()` and normalise explicit nulls to absent/fallback before use.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | `reviewSchema.test.ts` explicit-null response test and engine explicit-null normalisation test pass.                                                                                                                                                                                                                                    |
| S10-F10 | Verified — closed | Use `createLlmRegistry({ provider: "mock" })` / `MockAdapter` for ordinary semantic-engine test paths; keep narrowly documented doubles only for timing, retry, and retry-metadata shapes.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | `semanticReviewEngine.test.ts` (62 tests) pass with MockAdapter ordinary paths and documented narrow doubles.                                                                                                                                                                                                                           |
| S10-F11 | Verified — closed | Reworded the `selectionScope.ts` comment to describe the prior whole-document read and current ADR-0097 selection-anchor path without naming the deleted `resolveAnchor`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `tests/unit/word/selectionScope.test.ts`, `npm run lint`, and `npm run typecheck` pass.                                                                                                                                                                                                                                                 |
| S10-F12 | Verified — closed | Corrected extraction-contract comments in `semanticStyleExtraction.ts` and `SemanticStyleProfile.ts`: groups are required, omitted leaves in an answered group fill from persisted defaults, and all-default responses are refused as empty. Re-review residual corrected the header comment's "throws" claim and stale `toPersistedSemanticStyle` reference, and the stale `.nullish()` comment in `reviewSchema.ts`. Senior-reviewer follow-up verified the `semanticStyleExtraction.ts:14` header matches `parseSemanticStyleExtraction` behavior, no `toPersistedSemanticStyle` remains in the edited comment or under `src`, and the `reviewSchema.ts:50` comment matches `.nullish()`. | `semanticStyleExtraction.test.ts` (14 tests), `reviewSchema.test.ts` (4 tests) — 2 files/18 tests pass; `npm run format`, `npm run lint`, `npm run typecheck`, and `npm run docs:validate` (157 Markdown files) pass. Senior-reviewer follow-up confirmed the comment fix and passed tests, lint, typecheck, docs:validate, and format. |

### B4/S10 affected systems and deferred notes

- Cross-system affected systems: S03 (semantic profile schema reused for engine
  request validation and profile contract comments), S05 (logger/redaction
  context for enum rejection and pure `findFactsPresentIn` helper), S12
  (selection-scope comment and analysis read boundary), S14 (SemanticReview page
  gate/recovery guards and assessment rendering), S15 (assessment view quote
  rendering and accessibility behaviour), S17 (privacy/security claim for
  Zod-validated review requests retained; docs wording checked).
- S10-F01 decision: implemented real engine-boundary request validation to
  satisfy `docs/privacy-security.md`; the claim was not retracted. The engine
  emits `E_INPUT_NO_CONSENT`, `E_INPUT_NO_PROFILE`, `E_INPUT_NO_SELECTION`, and
  `E_INPUT_SELECTION_TOO_LONG`. `E_INPUT_NO_PROVIDER` is a taskpane gate
  condition, not a failure code emitted by the engine or taskpane: the engine's
  default registry is the offline `MockAdapter`, and only the taskpane calls the
  engine in production, so the engine cannot know whether a remote provider is
  configured.
- No S10 findings are deferred; S10-F01–S10-F12 are verified — closed. The
  S10-F12 comment fix was confirmed by senior-reviewer verification.
  Non-blocking minor observations are recorded in "B4/S10 re-verification
  outcome" below (none marked PASS; deferred observations noted separately).
- No automated result closes the human Word-host evidence gate (ADR-0051).

## B4/S10 verification

- `npx vitest run tests/unit/analysis/semantic tests/integration/semanticReviewApply.test.ts tests/unit/taskpane/pages/SemanticReview.test.tsx tests/unit/taskpane/semantic tests/unit/taskpane/components/semantic tests/unit/word/selectionScope.test.ts` — passed (17 files, 263 tests).
- `npm run typecheck` — passed.
- `npm run lint` — passed (zero warnings).
- `npm run format` — passed (Prettier check clean).
- `npm run secrets:scan` — passed.
- `npm run docs:validate` — passed (157 Markdown files).
- No full `npm run verify` was run in this pass; no commit was created.
- Status: S10-F01–S10-F12 verified — closed. Re-verification verdict: S10 pass
  (0 blockers, 0 majors, 1 minor comment residual corrected in this pass).
  Senior-reviewer follow-up verified the S10-F12 comment fix — S10 fully
  verified at code level with 0 blockers, 0 majors, 0 open minors (deferred
  non-blocking minor observations recorded separately). No human Word-host
  verification is claimed.

## B4/S10 re-verification outcome

Re-verification verdict: **S10 pass** — 0 blockers, 0 majors; 1 minor comment
residual (S10-F12) corrected and then verified by senior-reviewer follow-up.
S10-F01–S10-F12 are verified — closed; S10 is fully verified at code level with
0 blockers, 0 majors, and 0 open minors. Non-blocking minor observations are
recorded below with truthful non-PASS disposition (deferred separately).

Senior-reviewer verification of S10-F12:

- `semanticStyleExtraction.ts:14` header matches `parseSemanticStyleExtraction`
  behavior; no `toPersistedSemanticStyle` remains in the edited comment or
  anywhere under `src`.
- `reviewSchema.ts:50` comment matches the `.nullish()` contract.
- Commands passed: targeted tests (2 files, 18 tests), `npm run lint`,
  `npm run typecheck`, `npm run docs:validate`, and `npm run format`.

Verification commands and outcomes from re-verification:

- Targeted vitest — passed (17 files, 263 tests): engine 62,
  protected facts 24, preservation validator 29, semantic style extraction 14,
  review page 16, `reviewSchema` 4.
- `npm run lint` — passed (zero warnings).
- `npm run typecheck` — passed.
- `npm run format` — passed (Prettier check clean).
- `npm run docs:validate` — passed (157 Markdown files).
- `npm run secrets:scan` — passed.
- No full `npm run verify` was run in this pass; no commit was created.

Corrections requested by the reviewer:

- S10-F01 evidence row now records false-consent engine request tests; missing
  consent coverage is only at the prompt-builder level, and the malformed-profile
  test covers a non-object.
- `E_INPUT_NO_PROVIDER` is clarified as a taskpane gate condition, not a failure
  code emitted by the engine or taskpane: the default registry is the offline
  `MockAdapter` and only the taskpane calls the engine in production.
- The stale `reviewSchema.ts` "Optional rather than nullable" comment above the
  `.nullish()` field was corrected in this pass as part of S10-F12 and verified
  by senior-reviewer follow-up.

### B4/S10 non-blocking observations

| Observation                                                                                                   | Classification | Owner   | Tracking location                                                    | Status                          | Notes                                                                                                          |
| ------------------------------------------------------------------------------------------------------------- | -------------- | ------- | -------------------------------------------------------------------- | ------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| No focused CRLF/paragraph-mark quote normalisation test for S10-F04.                                          | optional nit   | S10     | This ledger — B4/S10 re-verification outcome; S10 test-gap close-out | Accepted optional nit — S10     | Non-PASS; a focused CRLF/paragraph-mark normalisation test would close the gap.                                |
| S10-F06 page tests assert the disabled state and no-call behaviour rather than invoking the handler directly. | optional nit   | S14/S10 | This ledger — B4/S10 re-verification outcome; S14 page test scope    | Accepted optional nit — S14/S10 | Non-PASS; handler guards are covered by code inspection; a direct handler-invocation test would close the gap. |
| No dedicated lowercase `suspectedEntity` test for S10-F08 case-insensitive matching.                          | optional nit   | S10     | This ledger — B4/S10 re-verification outcome; S10 test-gap close-out | Accepted optional nit — S10     | Non-PASS; add a dedicated lowercase `suspectedEntity` case.                                                    |

The stale `reviewSchema.ts` "Optional rather than nullable" comment observation
was resolved by S10-F12 and verified — closed; it is removed from the deferred
table.

No automated result closes the human Word-host evidence gate (ADR-0051).

## B4/S11a findings

Review pass: Senior Reviewer B4/S11a (consistency engine: contracts, extraction,
normalisation, indices, candidates, checks/primitives). Initial verdict:
**Request changes** — 0 blockers, 8 majors (S11a-F01–S11a-F08), 6 minors
(S11a-F09–S11a-F14). Fixes were applied in this pass. Re-verification and the
final re-verification follow-up verified 14/14 findings — S11a-F01–S11a-F14 are
**Verified — closed**, so S11a is **verified — pass**. One optional
non-blocking test-strength nit is deferred to S16 (recorded in "B4/S11a
re-verification outcome" below). S11b (comparison, decision, systemOne) and S11c
(persistence, bridge, indexedEngine, preflight, grouping, issues, benchmark)
remain pending separate review; S11 is not complete.

| Finding  | Status            | One-line fix summary                                                                                                                                                                                                                                                                                                                                                               | Verification outcome                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| -------- | ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| S11a-F01 | Verified — closed | C3 retrieval groups date-bearing claims by event/predicate plus date role; the exact date key is comparison data, not a blocking key, and differing dates retrieve one candidate.                                                                                                                                                                                                  | `retrieval.test.ts` newly asserts one event with two dates in one role retrieves C3 with `different-dates`; consistency suite passes.                                                                                                                                                                                                                                                                                                                                                  |
| S11a-F02 | Verified — closed | Pass B dedupe now compares the full semantic payload via key-sorted JSON excluding provisional `id`, `reviewSessionId`, and `extraction` provenance, so polarity, adoption, scenario, temporal, values, scope, and qualifiers remain distinct.                                                                                                                                     | `globalResolver.test.ts` asserts same-speaker/same-predicate/same-span claims differing only in polarity, scenario, or adoption both survive; true duplicate still collapses.                                                                                                                                                                                                                                                                                                          |
| S11a-F03 | Verified — closed | Attached optional `programme: ProgrammeContextSchema` to `ExpertReportClaimSchema` and `RawExtractedClaimSchema`, populated it in the extractor, described it in the prompt, and compared programme context in `claimPairDiff` (`programmeContext`).                                                                                                                               | `contracts.test.ts`, `prompt.test.ts`, `batchExtractor.test.ts`, and `comparison.test.ts` cover schema, prompt, extraction passthrough, and comparison difference; suite passes.                                                                                                                                                                                                                                                                                                       |
| S11a-F04 | Verified — closed | Extraction prompt lists the top-level fields of each facet (derived from Zod shape keys) and every enum vocabulary, and now expands the optional quantum nested shapes: `baseDate` as `{ raw, iso, year, month, day, coarse }` and `valuationPeriod` as `{ start?, end? }` with dates.                                                                                             | `prompt.test.ts` prompt-sync test asserts nested schema field names, `valuationPeriod` `{ start?, end? }`, `baseDate` DateValue fields, and all enum options appear in the prompt; suite passes.                                                                                                                                                                                                                                                                                       |
| S11a-F05 | Verified — closed | Removed lowercase `m` from `UNIT_MULTIPLIERS`, tokenised numeric magnitude and suffix tokens before multiplier/unit classification so multi-token forms such as `1.5 million USD` and `1.5 million metres` keep multiplier separate from currency/unit, and preserved `20 m`/`20m` metre behaviour.                                                                                | `normalisation.test.ts` covers `1.5 million USD`, explicit `normalized`, `1.5 million metres`, `1.5 million m`, `20 m`, `20m`, `1.5 million`, `1.5m`, quantity extraction, and metre conversion; consistency suite passes (29 files, 379 tests). Final senior re-review verified the fix; one optional non-blocking test-strength nit deferred to S16 (explicit `normalized` test value matches the re-parsed raw value; preservation confirmed by inspection at `quantities.ts:116`). |
| S11a-F06 | Verified — closed | Pass B canonicalises party ids and reference-id arrays deterministically from normalised labels/ids using union-find and collision-safe ids, rewriting speaker, attributedTo, scenario owner, responsibility party, and all reference-id arrays before dedupe and validation; typed reference fields match exact party ids only, and distinct labels/separators no longer collide. | `globalResolver.test.ts` asserts deterministic rewrites across all reference fields, collision/preservation of `Item 1` vs `item-1`, party-label vs non-party-id separation, distinct party ids for `A B` vs `A-B`, and a two-batch different-label/different-id entity unifying into C1 and C4 candidates; suite passes.                                                                                                                                                              |
| S11a-F07 | Verified — closed | C1 applies identical-predicate suppression only when there is no multi-label alias signal; an entity with more than one alias is retrieved on labels alone.                                                                                                                                                                                                                        | `retrieval.test.ts` asserts same predicate with two labels on one entity retrieves C1 with `multiple-labels`; suite passes.                                                                                                                                                                                                                                                                                                                                                            |
| S11a-F08 | Verified — closed | C9 skips the empty root/opening pseudo-section, so it never emits a section subject with an empty heading.                                                                                                                                                                                                                                                                         | `retrieval.test.ts` asserts opening text before the first heading produces no C9 candidate; suite passes.                                                                                                                                                                                                                                                                                                                                                                              |
| S11a-F09 | Verified — closed | C6 passes the computed base unit into the quantum subject `unit` and records `base-unit:<unit>` in retrieval reason codes for every subject kind.                                                                                                                                                                                                                                  | `retrieval.test.ts` asserts the C6 quantum subject carries `unit: "day"` and `base-unit:day`; suite passes.                                                                                                                                                                                                                                                                                                                                                                            |
| S11a-F10 | Verified — closed | `parseDurationDays` requires exactly one duration match (`matchAll`) and returns null for compound durations rather than silently truncating to the first component.                                                                                                                                                                                                               | `normalisation.test.ts` asserts compound durations return null and a single duration in surrounding text still parses; suite passes.                                                                                                                                                                                                                                                                                                                                                   |
| S11a-F11 | Verified — closed | Deduplicated check ids in stable order in `parseConsistencyReviewRequest` and `retrieveCandidates`, so a repeated selection runs once and cannot duplicate candidate ids/fingerprints.                                                                                                                                                                                             | `contracts.test.ts` asserts stable dedupe of requested ids; `retrieval.test.ts` asserts duplicate `C1` selection yields one `C1-0001`; suite passes.                                                                                                                                                                                                                                                                                                                                   |
| S11a-F12 | Verified — closed | Reconciled `deterministicFirst` with the authoritative plan: C5 false, C7 false (also aligned with the plan's decision-led classification), C9 true; updated registry comment.                                                                                                                                                                                                     | `contracts.test.ts` asserts the flag for all ten checks; suite passes.                                                                                                                                                                                                                                                                                                                                                                                                                 |
| S11a-F13 | Verified — closed | `EvidenceAnchorSchema` requires non-empty `exactText` and `startOffset < endOffset`; the validator additionally quarantines zero-length spans and empty/whitespace text.                                                                                                                                                                                                           | `contracts.test.ts` asserts schema rejection; `evidenceValidator.test.ts` asserts quarantine for zero-length span and empty exactText; suite passes.                                                                                                                                                                                                                                                                                                                                   |
| S11a-F14 | Verified — closed | Consistency README now names `indices/`, names `contracts/registry.ts` for the ten check identities and deterministic-first flags with `checks/` for the shared pure primitives, and describes the boundary as the ADR-0096 sanctioned `consistency` + `semantic` pair with the allowed/forbidden layers.                                                                          | `npm run docs:validate` passes (157 Markdown files).                                                                                                                                                                                                                                                                                                                                                                                                                                   |

### B4/S11a affected systems and notes

- Cross-system affected areas: S11b `comparison` (`claimPairDiff` now compares
  `programmeContext`; needs re-review with S11b), S11b `decision/systemOne`
  (programme context is now carried on the claim contract; no decision schema
  change), S11a `indices` (`EntityIndex`, `TemporalIndex` read paths exercised
  through retrieval tests), S11c `bridge` (unchanged; claim contract extension
  is additive), and S17 documentation/README reconciliation.
- S11a-F12 also set C7 to `false`: the finding named C5 and C9, but the
  authoritative plan classifies C7 as decision-led after its deterministic
  exclusive-state shortlist, so the all-ten assertion records the plan's table.
- S11a is verified — pass (14/14 findings verified/closed); no S11a findings
  remain open. One optional non-blocking test-strength nit is deferred to S16
  (see "B4/S11a re-verification outcome" below). S11b was pending separate
  review at this point; S11b and S11c are now verified/closed and S11 is
  verified at code level (see "B4/S11 final verification" below). No host or
  release verification is claimed.

## B4/S11a verification

- `npx vitest run tests/unit/analysis/consistency` — passed (29 files, 375 tests).
- `npx vitest run tests/unit/analysis/consistency tests/unit/taskpane/components/consistencyReview.test.tsx tests/unit/taskpane/pages/ConsistencyReview.test.tsx tests/unit/shared/utils/logger.test.ts tests/unit/architecture/moduleBoundaries.test.ts` — passed (33 files, 568 tests).
- `npm run typecheck` — passed.
- `npm run lint` — passed (zero warnings).
- `npm run format` — passed (Prettier check clean; the five modified files were formatted with Prettier).
- `npm run docs:validate` — passed (157 Markdown files).
- No full `npm run verify` was run in this pass; no commit was created.
- No automated result closes the human Word-host evidence gate (ADR-0051).
  S11b/S11c remain pending separate review.

## B4/S11a re-verification outcome

Re-verification verdict: **S11a verified — pass (14/14 findings verified)** —
S11a-F01–F14 are verified/closed; 0 blockers, 0 majors, 0 open minors. One
optional non-blocking test-strength nit is deferred to S16 (recorded below).
S11b and S11c were pending separate review at this point; both are now
verified/closed and S11 is verified at code level (see "B4/S11 final
verification" below).

Re-verification verification commands and outcomes:

- `npx vitest run tests/unit/analysis/consistency` — passed (29 files, 375 tests).
- `npx vitest run tests/unit/analysis/consistency tests/unit/taskpane/components/consistencyReview.test.tsx tests/unit/taskpane/pages/ConsistencyReview.test.tsx tests/unit/shared/utils/logger.test.ts tests/unit/architecture/moduleBoundaries.test.ts` — passed (33 files, 568 tests).
- `npm run lint` — passed (zero warnings).
- `npm run typecheck` — passed.
- `npm run format` — passed (Prettier check clean).
- `npm run docs:validate` — passed (157 Markdown files).

Corrections requested by the reviewer and applied in the follow-up pass:

- S11a-F04 ledger wording overclaimed that the prompt expanded "every nested
  facet field (derived from Zod shape keys)" while the optional quantum nested
  shapes were missing. The prompt now names `baseDate` as
  `{ raw, iso, year, month, day, coarse }` and `valuationPeriod` as
  `{ start?, end? }` with dates; `prompt.test.ts` asserts both, and the ledger
  wording distinguishes top-level fields from expanded nested shapes.
- S11a-F14 README still said `checks/` held the ten check identities and flags;
  the README now names `contracts/registry.ts` for check identities/flags and
  `checks/` for the shared pure primitives in `checks/primitives.ts`.
- S11a-F05 summary no longer claims multi-token quantities are handled
  unambiguously until the suffix-tokenisation fix: `parseNumericParts` now
  tokenises magnitude and trailing suffix tokens before multiplier/unit/currency
  classification, so `1.5 million USD` yields `1500000` with currency `USD` and
  no bogus unit, and `1.5 million metres`/`1.5 million m` keep the correct
  magnitude and metre unit; `20 m`/`20m` behaviour is preserved.

### B4/S11a residual and new observations

The four follow-up observations below were resolved and verified — closed in
final senior re-review, and are removed from the deferred table per ledger
convention: the S11a-F05 multi-token quantity residual, the S11a-F06 namespace
collision risk in reference-id canonicalisation, the S11a-F04 optional quantum
nested-shapes prompt/ledger overclaim, and the S11a-F14 stale README `checks/`
line.

| Observation                                                                                                                                                                                   | Classification | Owner | Tracking location                                                     | Status                      | Notes                                                                                                                                                                                               |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- | ----- | --------------------------------------------------------------------- | --------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Explicit-`normalized` test in `normalisation.test.ts` passes `1500000`, the same value as the re-parsed raw value, so it would not catch an implementation overwriting explicit `normalized`. | optional nit   | S16   | This ledger — B4/S11a re-verification outcome; S16 test hygiene scope | Accepted optional nit — S16 | Non-PASS; code inspection confirms explicit `normalized` is preserved at `quantities.ts:116`; recommend a differing explicit value (e.g. raw `"1.5 million"`, normalized `42`) in S16 test hygiene. |

### B4/S11a final re-verification outcome

Final senior re-review verdict: **S11a verified — pass (14/14 verified)** —
S11a-F01–F14 verified/closed; 0 blockers, 0 majors, 0 open minors; one optional
non-blocking test-strength nit deferred to S16. S11b
(comparison/decision/systemOne) and S11c
(persistence/bridge/indexedEngine/preflight/grouping/issues/benchmark) were
pending separate review at this point; both are now verified/closed and S11 is
verified at code level (see "B4/S11 final verification" below).

Final re-verification commands and outcomes:

- Consistency suite (`npx vitest run tests/unit/analysis/consistency`) — passed (29 files, 379 tests).
- Targeted vitest (consistency + consistency review/logger/architecture boundaries) — passed (33 files, 572 tests).
- `npm run lint` — passed.
- `npm run typecheck` — passed.
- `npm run format` — passed.
- `npm run docs:validate` — passed (157 Markdown files).
- No full `npm run verify` was run in this pass; no commit was created.
- No automated result closes the human Word-host evidence gate (ADR-0051); no
  host or release verification is claimed.

## B4/S11b findings

Review pass: Senior Reviewer B4/S11b (consistency engine: comparison,
decision, System One). Findings S11b-F01–S11b-F18 were addressed with minimal
diffs and targeted tests. Final re-verification: **S11b verified — pass
(18/18 verified/closed)**, 0 blockers, 0 majors, 0 open minors. S11c
(persistence, bridge, indexedEngine, preflight, grouping, issues, benchmark)
was pending separate review at this point; it is now verified/closed and S11
is verified at code level (see "B4/S11 final verification" below).

| Finding  | Status            | One-line fix summary                                                                                                                                                                                                                                                                                                                                                                            | Verification outcome                                                                                                                                                                                                                                                                         |
| -------- | ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| S11b-F01 | Verified — closed | Added mandatory `includeRawText === true` gate to `SystemOneCompiler.compile`/`SystemOneDecisionProvider.evaluate`, kept `allowUnredacted` as the separate redaction toggle, and passed the opt-in from the engine after the run's redaction opt-out.                                                                                                                                           | `SystemOneCompiler.test.ts` covers omitted/false/truthy non-boolean gates and redaction; `SystemOneDecisionProvider.test.ts` covers omitted gate; consistency suite passes.                                                                                                                  |
| S11b-F02 | Verified — closed | Aligned the C2 `unresolved-source-evidence` gate with the populated primary `evidence` anchor (and secondary basis) in both resolver and hard gates, and added an extraction → resolution → pre-gate integration test proving a C2 candidate is not gated out.                                                                                                                                  | `comparison.test.ts` extraction-to-comparison integration test asserts no `unresolved-source-evidence` gate; consistency suite passes.                                                                                                                                                       |
| S11b-F03 | Verified — closed | Made profile facet checks `=== false` (not falsy), made `deriveDOutcome` accept unresolved questions and return `D-AMBIGUOUS` when required facets are unanswered/refused, and filtered unusable/unclear model answers in the engine before derivation.                                                                                                                                         | `dDerivation.test.ts` table tests undefined facets and refusal/empty answers; `engine.test.ts` model-refusal test leaves coverage unresolved; consistency suite passes.                                                                                                                      |
| S11b-F04 | Verified — closed | `resolveCandidate` iterates every claim pair and carries the driving pair and pair count on `DeterministicResolution`; `indexedEngine` passes `resolution.pairClaimIds` to `runPreModelGates()` and issue construction, `issues.ts` builds the issue from that pair, and the plan compiler projects the resolved pair.                                                                          | `comparison.test.ts` multi-claim test; `DecisionPlanCompiler.test.ts` resolved pair; new `engine.test.ts` three-claim end-to-end test gates claims 1–2 out while claims 2–3 conflict and asserts conflict issue (not gated) with driving-pair IDs/ranges/evidence; consistency suite passes. |
| S11b-F05 | Verified — closed | Routed `E-DEFINITION-INCOMPATIBLE` (and the other semantic questions) as unresolved from the check profile's relevant list instead of `checkId === "C5"` only, so C1 ambiguity reaches the decision plan.                                                                                                                                                                                       | `comparison.test.ts` C1 same-entity/same-predicate/evidence case reaches `E-DEFINITION-INCOMPATIBLE`; `DecisionPlanCompiler.test.ts` emits the C1 definition question/context; consistency suite passes.                                                                                     |
| S11b-F06 | Verified — closed | Added check-specific decisive contradiction mapping for C3/C8/C9/C10 to `D-CONFLICT`; re-verification aligned the C3/C8/C9/C10 corpus fixtures to `E-TEMPORAL-COMPARABLE`, `E-REFERENCE-SUPPORTS-CLAIM`, `E-SECTION-FULFILS-PROMISE`, and `E-SCOPE-EXCEPTION`, restored a C3 non-conflict fixture, corrected `COMPARABLE` `E-SCOPE-EXCEPTION`, and regenerated `docs/consistency-benchmark.md`. | `dDerivation.test.ts` covers each check's decisive contradiction; `comparison.test.ts` C10/resolver coverage; `benchmark.test.ts` and `report.test.ts` pass (19 fixtures, oracle 100/100/100); consistency suite passes.                                                                     |
| S11b-F07 | Verified — closed | Extended projected claim state and projection to serialize C-relevant programme context, value currency, quantum/delay fields, document references, section/promise evidence, and full diff matches/differences/unknowns, deterministic answers, and unresolved questions; System One renders these details with redaction applied.                                                             | `SystemOneCompiler.test.ts` prompt-content snapshot test asserts required facts appear and omitted non-required fields do not; `DecisionPlanCompiler.test.ts` verifies C2/C8/C9 projection; consistency suite passes.                                                                        |
| S11b-F08 | Verified — closed | `resolveCandidate` passes normalised values into `buildClaimPairDiff`; the diff compares all value pairs with `compareValues` and compatibility-converted units instead of raw/first values.                                                                                                                                                                                                    | `comparison.test.ts` normalisation-before-diff/resolver test proves `1 km` vs `1000 m` is not a difference/conflict; consistency suite passes.                                                                                                                                               |
| S11b-F09 | Verified — closed | `compareValues` compares identical units directly by magnitude, reserving base-unit conversion for convertible units, and now requires `leftCurrency === rightCurrency` before comparing so one-sided currency returns `incomparable` for empty and equal non-empty units.                                                                                                                      | `comparison.test.ts` covers identical/different currency-only values, currency-only vs unitless and one-sided currency with equal units (`incomparable`), percentages, counts, and unitless values; consistency suite passes.                                                                |
| S11b-F10 | Verified — closed | Included programme context (type/identifier/revision/status/data date) in `E-PROGRAMME-BASIS-SAME`, `different-programme-basis` gates, `EvaluationVector.sameProgrammeBasis`, profile derivation, and projected state.                                                                                                                                                                          | `comparison.test.ts` equal programme IDs with different programme type derive `D-DIFFERENT-PROGRAMME-BASIS` and gate `not_comparable`; `dDerivation.test.ts` vector facet test; consistency suite passes.                                                                                    |
| S11b-F11 | Verified — closed | Replaced cross-role date-presence prediction with one `isForecastVsActual` helper using explicit forecast modality/claim class and only cross-role dates when neither side carries both roles; removed the duplicate hard-gate implementation.                                                                                                                                                  | `comparison.test.ts` tests both claims carrying both dates (no false positive) and one explicit forecast modality (blocked); consistency suite passes.                                                                                                                                       |
| S11b-F12 | Verified — closed | Surrounded-paragraph expansion slices document text from evidence offsets, term definitions include definition/qualification/opinion variants, and expansion results carry truthful `"document"`/`"index"` provenance.                                                                                                                                                                          | `contextExpansion.test.ts` asserts surrounding content/source, QUALIFICATION definition inclusion, index provenance; consistency suite passes.                                                                                                                                               |
| S11b-F13 | Verified — closed | `expandContext` accepts a max-expansions budget and the engine caps expansion requests at `plan.budget.maxExpansions` before expanding; zero budget expands none.                                                                                                                                                                                                                               | `contextExpansion.test.ts` caps four requests to budget two and zero to empty; consistency suite passes.                                                                                                                                                                                     |
| S11b-F14 | Verified — closed | Changed `attributionKey` to key on canonical party IDs (speaker and attributedTo) with names display-only.                                                                                                                                                                                                                                                                                      | `globalResolver.test.ts` cross-slice canonical alias test asserts equal canonical IDs/attribution key with differing names; consistency suite passes.                                                                                                                                        |
| S11b-F15 | Verified — closed | Typed `allowedContextRequests` as `ContextRequestKind[]`, reconciled every profile to the plan vocabulary, and filtered compiled question context requests through the profile's allowed kinds.                                                                                                                                                                                                 | `comparison.test.ts` asserts every profile kind is in `ContextRequestSchema`; `DecisionPlanCompiler.test.ts` asserts only allowed requests are emitted and disallowed requests return empty; consistency suite passes.                                                                       |
| S11b-F16 | Verified — closed | Confidence interval ratios use relevant deterministic/model answers only, and E-vector dispersion widens the interval for undefined facets instead of ignoring the vector.                                                                                                                                                                                                                      | `confidenceEngine.test.ts` verifies irrelevant answers do not change confidence and sparse E-vectors widen the interval; consistency suite passes.                                                                                                                                           |
| S11b-F17 | Verified — closed | Aligned compiler projection types with the plan schema, removed the `as unknown as` bypass, and returned `DecisionPlanSchema.parse(planInput)`.                                                                                                                                                                                                                                                 | `DecisionPlanCompiler.test.ts` asserts schema validation succeeds; `npm run typecheck` passes.                                                                                                                                                                                               |
| S11b-F18 | Verified — closed | Linked an internal `AbortController` to the timeout and caller signal so a timeout cancels the in-flight request, classified internal timeout retryable and caller abort non-retryable, made timeout configurable for tests, and added provider-level signal/timeout/metadata tests.                                                                                                            | `SystemOneDecisionProvider.test.ts` covers timeout abort + retryable error, caller abort propagation + non-retryable error, parse-failed metadata, and read answer metadata; consistency suite passes.                                                                                       |

### B4/S11b affected systems and notes

- Cross-system affected systems: S11a contracts/normalisation (`plan.ts`
  projection schema, `evaluation.ts` vector facet, `primitives.ts`
  attribution key, `corpus.ts` benchmark fixture semantics), S11c
  engine/orchestration/coverage (`indexedEngine.ts` pair comparison counting,
  model refusal handling, expansion budget, decision opt-in), S09 privacy
  (`includeRawText` prompt gate, redaction separation, caller abort/timeout
  behaviour), and S17 documentation/benchmark reconciliation
  (`docs/consistency-benchmark.md` changed for the C2 period-difference fixture
  move, the COMPARABLE `E-SCOPE-EXCEPTION` correction, the restored
  `C3-temporal-consistent` fixture, and the C3/C8/C9/C10 check-specific
  alignment — documented below ~lines 970–982 — which is why the over-eager
  precision/C2 metrics changed; the report is generated and byte-for-byte
  asserted).
- S11b-F01–S11b-F18 are all verified — closed (18/18; 0 blockers, 0 majors,
  0 open minors). S11b is verified/closed; S11c was pending separate review at
  this point and is now verified/closed, so S11 is verified at code level (see
  "B4/S11 final verification" below). The reviewer's optional non-blocking
  observations are recorded as non-PASS minor-deferred notes below. No
  automated result closes the human Word-host evidence gate (ADR-0051); no
  host or release verification is claimed.
- No commit was created in this pass; only S11b-related files, affected
  tests/benchmark report, and this ledger section were changed.

## B4/S11b verification

- `npx vitest run tests/unit/analysis/consistency tests/unit/taskpane/components/consistencyReview.test.tsx tests/unit/taskpane/pages/ConsistencyReview.test.tsx tests/unit/architecture/moduleBoundaries.test.ts` — passed (33 files, 603 tests).
- `npm run lint` — passed (zero warnings).
- `npm run typecheck` — passed.
- `npm run format` — passed (Prettier check clean after formatting the ledger).
- `npm run docs:validate` — passed (157 Markdown files).
- No full `npm run verify` was run in this pass; no commit was created.

## B4/S11b final re-verification outcome

Final re-verification verdict: **S11b verified — pass (18/18 verified)** —
S11b-F01–S11b-F18 verified/closed; 0 blockers, 0 majors, 0 open minors. S11b
is closed. S11c
(persistence/bridge/indexedEngine/preflight/grouping/issues/benchmark) was
pending separate review at this point and is now verified/closed; S11 is
verified at code level (see "B4/S11 final verification" below). No host or
release verification is claimed.

Follow-up fixes applied for the re-verification residuals:

- S11b-F04: `indexedEngine.ts` now passes `resolution.pairClaimIds` (the
  resolved driving pair) into `runPreModelGates()` and issue construction;
  `issues.ts` builds node IDs/ranges/evidence from that pair. The new
  `engine.test.ts` end-to-end three-claim test gates claims 1–2 out while
  claims 2–3 conflict and asserts a conflict issue is reported (not gated)
  with the driving pair's IDs, ranges, and evidence.
- S11b-F09: `compareValues()` now requires `leftCurrency === rightCurrency`
  before comparing, so currency-only vs unitless and one-sided currency with
  equal units return `incomparable`. `comparison.test.ts` covers both cases.
- S11b-F06: C3/C8/C9/C10 corpus fixtures now use
  `E-TEMPORAL-COMPARABLE`, `E-REFERENCE-SUPPORTS-CLAIM`,
  `E-SECTION-FULFILS-PROMISE`, and `E-SCOPE-EXCEPTION`; `COMPARABLE` carries
  `E-SUBSTANTIVE-CONFLICT: false`; a `C3-temporal-consistent` non-conflict
  fixture restores C3 coverage; the under-eager double answers the negated
  `E-TEMPORAL-COMPARABLE` question in its non-conflict direction.
  `docs/consistency-benchmark.md` was regenerated with
  `WRITE_BENCHMARK=1 npx vitest run tests/unit/analysis/consistency/benchmark/report.test.ts`
  (project benchmark path; no temp script; report byte-for-byte test passes).
  The report now covers 19 fixtures (tokens 2280/760) and changed from oracle
  100/100/100, over-eager 63%/100%/61%, under-eager 0/0/44%,
  definition-blind 100%/80%/89% to oracle 100/100/100, over-eager
  60%/90%/58%, under-eager 0/0/47%, definition-blind 100%/80%/89%.

### B4/S11b optional observations (non-PASS, deferred)

| Observation                                                                                                                     | Classification       | Owner                                                                                         | Tracking location                             | Status                       | Notes                                                                                                                                                                                                               |
| ------------------------------------------------------------------------------------------------------------------------------- | -------------------- | --------------------------------------------------------------------------------------------- | --------------------------------------------- | ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `unresolved-source-evidence` gate is effectively unreachable for schema-valid claims (defensive; no false-gate).                | optional observation | comparison gates (`deterministicEvaluationResolver.ts` / `hardGates.ts`) — S11b-F02 follow-up | This ledger — B4/S11b re-verification outcome | Non-PASS — optional deferred | Schema-valid claims always carry an evidence anchor (or evidence basis), so the gate cannot fire on valid input; retaining it is defensive and produces no false gate.                                              |
| `expandSurroundingParagraphs` reports source `"document"` even when returning fallback/error strings.                           | optional observation | context expansion (`contextExpansion.ts`) — S11b-F12 follow-up                                | This ledger — B4/S11b re-verification outcome | Non-PASS — optional deferred | `expandSingleContext` hardcodes `source: "document"` for `CTX-SURROUNDING-PARAGRAPHS`, including `"Candidate not found"`, `"No evidence anchor"`, and the `anchor.exactText` fallback path.                         |
| Caller-aborted signal still invokes `provider.complete` once with an already-aborted controller in `SystemOneDecisionProvider`. | optional observation | SystemOneDecisionProvider (`SystemOneDecisionProvider.ts`) — S11b-F18 follow-up               | This ledger — B4/S11b re-verification outcome | Non-PASS — optional deferred | `evaluate` aborts the internal controller and rejects the caller-abort promise before the race, but still calls `this.provider.complete(llmRequest)` once; the caller abort itself is non-retryable and propagated. |

Final re-verification commands and outcomes:

- Targeted consistency suite (`npx vitest run tests/unit/analysis/consistency tests/unit/taskpane/components/consistencyReview.test.tsx tests/unit/taskpane/pages/ConsistencyReview.test.tsx tests/unit/architecture/moduleBoundaries.test.ts`) — passed (33 files, 605 tests).
- Profile prompt-gate tests (`tests/unit/ai/prompts/profilePrompts.test.ts`) — passed (1 file, 7 tests).
- `npm run lint` — passed (zero warnings).
- `npm run typecheck` — passed.
- `npm run format` — passed (Prettier check clean).
- `npm run docs:validate` — passed (157 Markdown files).
- `tmp-generate-benchmark.ts` is absent — no temporary or scratch script remains.
- No full `npm run verify` was run in this pass; no commit was created.
- No automated result closes the human Word-host evidence gate (ADR-0051);
  no host or release verification is claimed.

## B4/S11c findings

Review pass: Senior Reviewer B4/S11c (consistency persistence, bridge,
indexedEngine, preflight, grouping, issues, benchmark). Fixes were applied with
minimal diffs and targeted tests. Senior Reviewer re-verification verdict:
**S11c verified — pass (16/16 findings verified/closed)** — S11c-F01–F16 are
**Verified — closed**; 0 blockers, 0 majors, 0 open minors. Two non-blocking
minor observations and three optional nits are deferred and recorded as
non-PASS in the observations table below. With S11a and S11b already verified,
S11 is verified at code level; no Word-host or release verification is claimed
(ADR-0051 remains open). No commit was created.

| Finding  | Status            | Fix summary                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | Verification outcome                                                                                                                                                                                                                                                   |
| -------- | ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| S11c-F01 | Verified — closed | Chose the truthful-block path: `preflight.ts` now states that no class-level redaction exists and nothing is sent without the per-run unredacted opt-out; old false party-name/amount/date/quote disclosure removed. The default redaction path makes no provider call and reports the blocker (`indexedEngine.ts` message updated). README/skill/docs updated.                                                                                                                                                                                                          | `preflight.test.ts` asserts the truthful list and no storage/TTL claim; `engine.test.ts` counting provider asserts zero calls and blocker wording on the redaction-requested path.                                                                                     |
| S11c-F02 | Verified — closed | Minimal truthful path: removed the false "Temporary on this device · 7 days" storage note from `ConsistencyPreflight`, preflight UI, page and `AiReviewSection`; comments explain that no production session store is wired. Ledger/docs record the open limitation.                                                                                                                                                                                                                                                                                                     | `preflight.test.ts` asserts no `storageNote` and no 7-day/Temporary text; page/component tests use the removed field shape.                                                                                                                                            |
| S11c-F03 | Verified — closed | Adjudication loop now creates an issue only when the final/overridden outcome is `D-CONFLICT`; post-model gate rejection maps `overrideState` to the proven outcome via `outcomeForGateOverride` (conflict/consistent/not-comparable), not hardcoded `D-AMBIGUOUS`. Confidence is computed only for conflict outcomes.                                                                                                                                                                                                                                                   | `engine.test.ts` covers model D-CONFLICT, D-CONSISTENT, D-DIFFERENT-SCENARIO and post-model gate override mapping.                                                                                                                                                     |
| S11c-F04 | Verified — closed | Narrowed storage contract to an explicitly ephemeral session-only data key: removed dead `wrapDataKey`/`unwrapDataKey`/`deriveDeviceKey` helpers and exports, made the data key non-extractable, and updated store/encryption comments. Bumped `CONSISTENCY_STORE_VERSION` to 2; session load treats an older version as absent. No wrapped-key/device-key persistence exists.                                                                                                                                                                                           | `encryption.test.ts` (AAD mismatch, non-extractable key), `sessionStore.test.ts` (key mismatch, revision replay, old-version absence), `IndexedDbStore.test.ts`, audit/store tests pass.                                                                               |
| S11c-F05 | Verified — closed | Added `allowUnredacted` to session provenance/audit (`ConsistencySessionProvenanceSchema`, `ProvenanceInput`) and populated it from the run request in `indexedEngine.ts`.                                                                                                                                                                                                                                                                                                                                                                                               | `audit.test.ts` covers both values; `engine.test.ts` persists opted-in and opted-out runs and asserts the stored provenance matches.                                                                                                                                   |
| S11c-F06 | Verified — closed | Rewrote `IndexedDbStore.wipeExpired` to use one transaction and resolve only on `oncomplete`, reject on `onerror`/`onabort`/delete error; uses `getAll` + `getAllKeys` and removes malformed/expired records as queried-safe failures, counting them (old-version records load as absent; `wipeExpired` deletes only expired/malformed records, so an unexpired v1 record remains stored but `ConsistencySessionStore.load` treats it as absent).                                                                                                                        | `IndexedDbStore.test.ts` covers malformed-record wipe plus abort, transaction-error, and delete-error rejection.                                                                                                                                                       |
| S11c-F07 | Verified — closed | Adopted advisory-only policy: bridge always emits `actionable: false` with an advisory reason; engine issue comments/README/skill/report schema/docs/UI copy now state that consistency findings never propose replacement text or enter `ChangePlan`. No replacement machinery added.                                                                                                                                                                                                                                                                                   | `bridge.test.ts` includes an engine-produced issue → advisory finding test with confidence/kind preserved and no `suggestedNodeId`/`suggestedText`; `consistencyReview.test.tsx` asserts high-confidence issues are still advisory; reviewGate test unchanged/passing. |
| S11c-F08 | Verified — closed | Coverage `limitations` now states quarantined claims, per-subject cap skips, budget-exceeded candidates, unresolved residue and decision parse failure; `complete` also requires no parse failure. `decisionAdjudicated`/`modelAdjudicated` increment only when at least one usable model answer exists.                                                                                                                                                                                                                                                                 | `engine.test.ts` covers exact limitations/work counters for cap, quarantine, parse failure, valid-but-unanswered model output, budget exceedance, gated and review-band runs.                                                                                          |
| S11c-F09 | Verified — closed | Added `isCurrent?: () => boolean` supersession guard to `ConsistencyRunOptions`; `assertCurrent` checks it alongside revision, including before return/persist. `ConsistencyReview` page adds a monotonic run id, aborts on unmount, aborts prior runs, ignores stale progress/results/errors and passes `isCurrent`.                                                                                                                                                                                                                                                    | `engine.test.ts` covers superseded start and supersession during decision; `ConsistencyReview.test.tsx` covers unmount abort and a late superseded result not overwriting the fresh report.                                                                            |
| S11c-F10 | Verified — closed | Added focused tests for adjudication outcomes and post-gate mapping, coverage/work accounting, budget cap, review band, gated candidates, decision-stage cancellation/staleness, supersession, expansion rerun, persistence provenance, AAD mismatch/revision replay, key mismatch, and wipe abort/error/malformed records. Bridge/grouping now include engine-produced issue shapes; preflight asserts truthful redaction behavior.                                                                                                                                     | Full targeted consistency + taskpane page/component suite and architecture boundary tests pass (see verification below).                                                                                                                                               |
| S11c-F11 | Verified — closed | Group key now includes sorted `nodeIds` and JSON-encoded evidence, so identical evidence in different statements and evidence containing `                                                                                                                                                                                                                                                                                                                                                                                                                               | ` cannot merge unrelated comparisons.                                                                                                                                                                                                                                  | `grouping.test.ts` covers different statement ids with identical evidence and pipe-containing evidence. |
| S11c-F12 | Verified — closed | `summarizeReport` appends the partial-coverage clause whenever `coverage.complete === false` or limitations exist, regardless of issue count.                                                                                                                                                                                                                                                                                                                                                                                                                            | `bridge.test.ts` asserts issues plus limitations still report partial coverage.                                                                                                                                                                                        |
| S11c-F13 | Verified — closed | `segmentDocument` now parses Markdown heading markers and attributes each statement to its current section; removed the unused `sections` argument. Preflight `previewStatements` shares the same splitter.                                                                                                                                                                                                                                                                                                                                                              | `engine.test.ts` covers stable ids, heading-derived section identity, and multi-section attribution.                                                                                                                                                                   |
| S11c-F14 | Verified — closed | Bridge/grouping reject zero-length or reversed locatable ranges (`end <= start`); fallback range comment made explicit as a non-locatable placeholder. Report-revision comment corrected: revision stays on `ConsistencyReport` because `Finding` has no revision field.                                                                                                                                                                                                                                                                                                 | `bridge.test.ts` covers zero-length/reversed ranges; `grouping.test.ts` covers zero-length locatable rejection; engine-to-bridge test asserts advisory finding shape.                                                                                                  |
| S11c-F15 | Verified — closed | Corrected corpus coverage comment to describe the actual C1–C10 fixtures and noted missing attribution/delay/quantum fixtures. Recorded context-quality measurement as an explicit open R7 gap in `docs/consistency-benchmark.md`, the benchmark renderer and the authoritative plan status note; synthetic/no-live-model disclaimer kept.                                                                                                                                                                                                                               | `benchmark/report.test.ts` byte-for-byte report test passes; `benchmark.test.ts` passes.                                                                                                                                                                               |
| S11c-F16 | Verified — closed | Updated the corrected docs only — `docs/privacy-security.md` consistency section (per-subject cap default 400, request max 2000; provider/redaction-gated extraction; no production session store; no wrapped-key lifecycle), `docs/project-state.md`, `docs/decision-log.md` (ADR-0052), `docs/ux-state-matrix.md`, CHANGELOG consistency sections, README, and consistency skills — so those sections no longer claim consistency issues are actionable or quadratic/400-statement bounded. Residual stale changelog/plan references are tracked in the S17 row below. | `npm run docs:validate` passes (157 Markdown files).                                                                                                                                                                                                                   |

### B4/S11c cross-system observations and documented limitations

| Item                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | Classification                                    | Owner / tracking                                                                               | Status / notes                                                                                                               |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------- | ---------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `PaneRouter.tsx:663` renders `ConsistencyReview` for the no-profile shell with `result={null}` and a no-op `onResult`; a completed report is discarded.                                                                                                                                                                                                                                                                                                                                                                                 | minor-deferred (cross-system)                     | S14; this ledger — B4/S11c observations                                                        | Non-PASS — open for S14 review.                                                                                              |
| `ConsistencyReviewResults.tsx:253` hardcodes the per-subject-cap explanation for every `complete: false` run and reports 0 skipped for budget/unresolved/quarantine reasons.                                                                                                                                                                                                                                                                                                                                                            | minor-deferred (cross-system, amplifies S11c-F08) | S14; this ledger — B4/S11c observations                                                        | Non-PASS — open for S14; engine now supplies truthful limitation strings, but the panel copy still needs S14 reconciliation. |
| Consistency results actionable copy at `ConsistencyReviewResults.tsx:177` was minimally changed under S11c-F07 to "Advisory only"; S14 should confirm no other per-failure copy remains stale.                                                                                                                                                                                                                                                                                                                                          | minor-deferred (cross-system)                     | S14; this ledger — B4/S11c observations                                                        | Non-PASS — residual UI copy review for S14.                                                                                  |
| S17 documentation reconciliation for privacy/benchmark/ADR/UX-matrix wording changed under S11c-F01/F02/F04/F07/F15/F16, plus residual stale changelog/plan references: `docs/CHANGELOG.md:152` still says `unwrapDataKey`/`deriveDeviceKey` use `extractable:false` though they were removed; `docs/CHANGELOG.md:648` still says 400-statement bound; `plans/capability-ux-audit-and-implementation-plan.md:399` and `:514` and `plans/implementation-plan.md:795` still describe the quadratic/400-statement bound/removed constants. | minor-deferred (docs ownership)                   | S17; this ledger — B4/S11c observations                                                        | Non-PASS — S17 should reconcile these residual references; corrected docs link validation passed.                            |
| `ConsistencyReviewPreflight.tsx:64` and the module comment at line 8 say the whole document is sent to `{providerName}` unconditionally, while the default `allowUnredacted=false` sends nothing; qualify the copy as sent only if unredacted evidence is allowed for this run.                                                                                                                                                                                                                                                         | minor observation (non-PASS)                      | S14/S17 copy pass; this ledger — B4/S11c re-verification                                       | Non-PASS — deferred to the S14/S17 copy pass; default redaction path sends nothing.                                          |
| `engine.test.ts:578` tests `runPostModelGates`/`outcomeForGateOverride` directly, but there is no `runConsistencyReview` integration test through `!postGateResult.accept` with a proven-conflict override.                                                                                                                                                                                                                                                                                                                             | optional nit (non-PASS)                           | S16 test-gap close-out; this ledger — B4/S11c re-verification                                  | Non-PASS — accepted optional nit for S16.                                                                                    |
| No component-level negative assertion that rendered preflight copy lacks "Temporary on this device"/"7 days"; the model test and static search cover it.                                                                                                                                                                                                                                                                                                                                                                                | optional nit (non-PASS)                           | S16 test-gap close-out; this ledger — B4/S11c re-verification                                  | Non-PASS — accepted optional nit for S16.                                                                                    |
| `contracts/store.ts:5` comment says logical tables are object stores while `IndexedDbStore` uses one object store keyed by revision.                                                                                                                                                                                                                                                                                                                                                                                                    | optional nit (non-PASS)                           | S14/S17 docs/copy pass; this ledger — B4/S11c re-verification                                  | Non-PASS — accepted optional nit for S14/S17.                                                                                |
| Encrypted per-session persistence and TTL wiring remains unwired in production; no wrapped-key/device-key lifecycle exists.                                                                                                                                                                                                                                                                                                                                                                                                             | accepted-product-limitation (documented)          | S11/S14; `docs/privacy-security.md`, `docs/project-state.md`, `docs/CHANGELOG.md`, this ledger | Open — not implemented; no privacy/storage claim retained.                                                                   |
| Context-quality measurement is not implemented in the benchmark harness; corpus lacks attribution/delay/quantum fixtures.                                                                                                                                                                                                                                                                                                                                                                                                               | accepted-product-limitation (documented)          | S11/S17; `docs/consistency-benchmark.md`, `plans/indexed-consistency-authoritative-plan.md`    | Open — non-PASS R7 gap.                                                                                                      |
| Consistency engine remains uncalibrated against real prose and has never run against a real document/model; confidence is unvalidated.                                                                                                                                                                                                                                                                                                                                                                                                  | external-evidence / accepted-product-limitation   | S11/S17; `docs/project-state.md`, `docs/manual-verification.md`                                | Open — no host or release verification claimed.                                                                              |

## B4/S11c verification

- `npx vitest run tests/unit/analysis/consistency tests/unit/architecture/moduleBoundaries.test.ts tests/unit/taskpane/components/consistencyReview.test.tsx tests/unit/taskpane/pages/ConsistencyReview.test.tsx tests/unit/taskpane/components/AiReviewSection.test.tsx tests/unit/taskpane/reviewGate.test.ts` — passed (35 files, 663 tests).
- `npm run lint` — passed (zero warnings).
- `npm run typecheck` — passed.
- `npm run format` — passed (Prettier check clean after formatting touched files).
- `npm run docs:validate` — passed (157 Markdown files).
- `npm run secrets:scan` — passed.
- No full `npm run verify` was run in the S11c fix pass; no commit was created. No automated result closes the human Word-host evidence gate (ADR-0051). S11c was pending re-review at that point; see the re-verification outcome below.

## B4/S11c re-verification outcome

Senior Reviewer re-verification verdict: **S11c verified — pass (16/16
findings verified/closed)** — S11c-F01–S11c-F16 are **Verified — closed**;
0 blockers, 0 majors, 0 open minors. Two non-blocking minor observations and
three optional nits are recorded above as non-PASS in the S11c observations
table (owners: S14/S17 copy pass, S16 test-gap close-out, S16 test-gap
close-out, S14/S17 docs/copy pass). No mutating review changes were made in the
re-verification pass. Combined with the prior S11a (14/14) and S11b (18/18)
verifications, S11a + S11b + S11c are all verified/closed, so **S11 is verified
at code level**. No Word-host or release verification is claimed (ADR-0051
remains open).

Re-verification commands and outcomes (senior-reviewer re-verification pass):

- Targeted tests — passed (36 files, 665 tests).
- `npm run lint` — passed.
- `npm run typecheck` — passed.
- `npm run format` — passed.
- `npm run docs:validate` — passed (157 Markdown files).
- `npm run secrets:scan` — passed.
- `npm run skills:validate` — passed.
- No mutating review changes were made in the re-verification pass; no commit
  was created.

## B4/S11 final verification

S11 (consistency engine) is verified at code level: S11a 14/14 verified/closed,
S11b 18/18 verified/closed, S11c 16/16 verified/closed; 0 blockers, 0 majors,
0 open minors; two minor observations and three optional nits deferred non-PASS
(recorded above). Cross-system S14 observations remain recorded non-PASS:
`PaneRouter.tsx:663` no-profile shell discards a completed report;
`ConsistencyReviewResults.tsx:253` hardcodes the per-subject-cap explanation.
B4 (S08–S11) code-level review, fix, and verification is complete after the
batch verify outcome below. No Word-host or release verification is claimed
(ADR-0051).

## B4 batch verification outcome (S08–S11)

`npm run verify` (verification graph `toneforge-repository-v1`):

- `typecheck` — passed.
- `lint` — passed (zero warnings).
- `format` — passed (Prettier check clean).
- `secret-scan` — passed.
- `docs` — passed (157 Markdown files).
- `skills` — passed.
- `test` — passed (278 test files passed).
- `coverage` — passed (278 test files passed; all files 92.92% statements,
  83.04% branches, 94.77% functions, 92.92% lines).
- `build-artifacts` — passed (18 hashed JavaScript assets; max budget 737280
  bytes).
- `built-secret-scan` — passed (development and production bundles contain none
  of the 5 sentinel values).
- `manifest` — passed.
- `package` — passed (release staging at `build/release`).
- `package-check` — passed (7 required files and 18 content-hashed JavaScript
  bundles).
- `word-host-evidence` — **pending** (external-evidence owner; satisfied only
  by a human in a real Word host, never automated).
- `build/verification/summary.json` — `graph: toneforge-repository-v1`,
  `ok: true`, `failureOwners: []`, `openExternalGates:
["word-host-evidence"]`. No failing stage; no owner attribution needed.

Other recorded commands:

- `npm run host:matrix` — completed; wrote
  `build/verification/host-matrix.json` and
  `build/verification/host-matrix.md`; result: **4 hosts, 0 fully passing**
  (Word-host gate remains open; automated work never satisfies it).
- `npm run release:check` — failed only for the genuine open gates (not
  repository-code): Stage 27 and Stage 28 must be PASS in the canonical
  roadmap; manual host evidence incomplete — Word on Windows Probe PARTIAL;
  Word on the web (Chrome) and Word on the web (Edge) Sideload, Task pane, and
  Probe PENDING. These are external-evidence/release gates per ADR-0051.

Truthfulness note: the automated graph is green, but a green automated run is
never a release claim. The human Word-host evidence gate remains open and no
Word-host or release verification is claimed. No commit was created.

Post-verify ledger edits: the ledger updates in this finalization pass were
formatted with Prettier and re-checked with `npm run format` and
`npm run docs:validate` (157 Markdown files), both passed; no source or test
files were changed and no temporary files remain.

## B5/S12 findings

Review pass: Senior Reviewer B5/S12 (Word read boundary: acquisition, probes,
readers, observer, selection, navigation). Re-verification verdict: **S12
verified — pass**; all findings S12-F01–S12-F11 are **Verified — closed** (0
blockers, 0 majors, 0 open minors). The two non-blocking minor observations from
the re-review were fixed in the follow-up pass recorded below. S12 is verified
at code level. S13 was pending separate review at S12 verification and is now
verified/closed (see B5/S13 below), so batch B5 (S12 + S13) is closed. No
Word-host or release verification is claimed (ADR-0051).

| Finding | Status            | Fix summary                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | Verification outcome                                                                                                                                         |
| ------- | ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| S12-F01 | Verified — closed | Made node `sourceRange.startOffset`/`endOffset` analysis-view coordinates and added optional `rawStartOffset`/`rawEndOffset` for Word range APIs; acquisition and structured reader translate raw range offsets via `alignRawToReviewed`, and `resolveWholeParagraphIndex` compares selection anchors against the raw pair. Added regression tests for a tracked deleted prefix before a quoted paragraph, deterministic protected-span suppression, `validatePlanBeforeApply` refusal, and structured snapshot coherence. | `analysisAcquisitionCoordinates.test.ts` (4 tests), `protectionApply.test.ts`, deterministic suite and `rangeResolution.test.ts` pass.                       |
| S12-F02 | Verified — closed | Acquisition and formatting reader now request explicit `font/name`, `font/size`, `font/color`, `font/bold`, `font/italic`, `font/underline` child paths on paragraphs and styles and materialise plain DTO values inside `runInWord`; strict acquisition/formatting doubles throw on unrequested `font/*` child reads, and formatting read failures log instead of throwing outside the catch.                                                                                                                             | `analysisAcquisitionDegradedScope.test.ts` (19 tests), `formattingReader.test.ts` (7 tests) and acquisition load tests pass.                                 |
| S12-F03 | Verified — closed | Formatting reader loads `listItem` only for paragraphs with `isListItem === true` in a guarded second sync; unread style is `""` rather than fabricated `"Normal"`; formatting read failures log a warning and preserve the `officeRuntime` coverage marker; `getStructuredSnapshot` no longer defaults unread style to `"Normal"`; reset readback requires character-format provenance to confirm the fields were read.                                                                                                   | Strict list-item/font/missing-style formatting tests, structured snapshot caption tests, and `reformatOrchestrator.test.ts` cleared/unread reset tests pass. |
| S12-F04 | Verified — closed | `sourceLocator` refuses with `navigated: false` / `method: "unsupported"` when alignment cannot justify a position or the expected text is absent from the raw view, and verifies the raw slice equals the expected text before `Range.set`/`select`. Added missing-text and repeated-text tests.                                                                                                                                                                                                                          | `sourceLocator.test.ts` (16 tests) passes.                                                                                                                   |
| S12-F05 | Verified — closed | `readDeletedRanges` loads `type` on each tracked change and `start`/`end` on each range in one batch, awaits `context.sync()`, then reads guarded per item. Added strict tracked-change test asserting a deleted occurrence is skipped.                                                                                                                                                                                                                                                                                    | `sourceLocator.test.ts` tracked-deletion test passes.                                                                                                        |
| S12-F06 | Verified — closed | Header/footer navigation parses the `Primary`/`FirstPage`/`EvenPages` slot from the finding target's `structuralPath`, calls `getHeader(slot)`/`getFooter(slot)`, and refuses when the slot cannot be determined. Added tests for all three slots on both kinds and the refusal path.                                                                                                                                                                                                                                      | `sourceLocator.test.ts` slot matrix and refusal tests pass.                                                                                                  |
| S12-F07 | Verified — closed | `watchDocumentSelection` resolves its promise only from the host callback (`false` on `Failed`), handles promise rejections, and `stopWatchingDocumentSelection` handles callback and promise rejection without rejecting. Semantic Review page/component tests cover synchronous and asynchronous subscription results truthfully.                                                                                                                                                                                        | `selectionWatcher.test.ts`, `SemanticReview.test.tsx` (18 tests) and `SemanticReviewScope.test.tsx` (2 tests) pass.                                          |
| S12-F08 | Verified — closed | Document observer debounces the content-change hash read itself (one bounded body read per burst) and clears the timer on stop; scan coalescing/auto-scan invariants are unchanged. Added burst-read test.                                                                                                                                                                                                                                                                                                                 | `documentObserver.test.ts` (13 tests) and `autoScanInvariants.test.ts` pass.                                                                                 |
| S12-F09 | Verified — closed | Added deferred-acquisition tests proving a superseded in-flight run is discarded with `supersededRuns`, accepted identity unchanged and no extra review; observer emits status on discard; added host-unavailable and `currentRunId`/`lastAcceptedRunId` transition tests.                                                                                                                                                                                                                                                 | `autoScanInvariants.test.ts` (9 tests) passes.                                                                                                               |
| S12-F10 | Verified — closed | Corrected selection-scope comments to state the unconditional one-load offset strategy and refusal/no text-only fallback; aligned `officeLoadContract.test.ts` and `selectionScope.test.ts` comments with the implementation.                                                                                                                                                                                                                                                                                              | `selectionScope.test.ts` (34 tests) and `officeLoadContract.test.ts` (7 tests) pass.                                                                         |
| S12-F11 | Verified — closed | Degraded acquisition plans now report policy-excluded and dependent scopes in `notAttempted`, leaving only policy-wanted host-limited scopes in `skipped`/`unsupported`. Added degraded-plan test with `includeTables: false` and `includeHeadersFooters: false`.                                                                                                                                                                                                                                                          | `analysisAcquisitionLoads.test.ts` (12 tests) passes, including the non-degraded policy-first extension.                                                     |

### B5/S12 affected systems and deferred items

- Cross-system affected systems: **S08** (deterministic protected-span and
  coverage/narrowed-scope offset comparisons now use analysis-view node
  ranges), **S13** (apply-time `validatePlanBeforeApply` overlap and orchestrator
  reset readback truthfulness; see B5/S13 below for its verified/closed status),
  **S14** (Semantic Review subscription state/copy and observer current-run
  status), **S16** (strict host doubles and regression test coverage). The
  `SourceRange` addition is additive/optional (raw offsets), so existing S03/S06
  consumers remain compatible.
- No S12 findings are deferred. S12 is verified/closed; S13 is verified/closed
  (see B5/S13 below), so batch B5 is closed. No Word-host verification is
  claimed (ADR-0051).

### B5/S12 re-verification outcome

Senior Reviewer B5/S12 re-verification passed: **11/11 findings verified**, 0
blockers, 0 majors, 0 minors. Re-verification commands and outcomes: targeted
Word/analysis/architecture/taskpane/integration/reformat suite passed (35 files,
653 tests); `npm run lint`, `npm run typecheck`, `npm run format`, and
`npm run docs:validate` passed. Two non-blocking minor observations were raised
and fixed in this follow-up pass:

- **Non-BMP offset alignment** — `alignRawToReviewed` and
  `alignReviewedToRaw` in `src/shared/utils/text.ts` now walk UTF-16 code units
  via string indexing and `.length` instead of `[...text]` code-point arrays, so
  raw/reviewed offsets stay consistent with `context.text.slice` and rule
  ranges when astral characters are present. Regression tests in
  `tests/unit/shared/utils/text.test.ts` cover astral-prefix mapping in both
  directions (`alignRawToReviewed("ab", "😀ab", …)` and
  `alignReviewedToRaw("ab", "😀ab", 2)`), preserving the ASCII/BMP cases.
- **Policy-first ordering in non-degraded plans** — `planAcquisitionLoads` now
  evaluates policy exclusion (including `includeSections` for dependent header
  scopes) before the capability check, matching the degraded branch, so a scope
  that is both policy-excluded and capability-missing lands in `notAttempted`
  rather than `skipped`/`unsupportedByHost`. The extended test in
  `tests/unit/word/analysisAcquisitionLoads.test.ts` covers a non-degraded plan
  with policy-excluded and missing-capability scopes.

The S12 verified gate is satisfied; S13 followed and is now verified/closed (see
B5/S13 below), so batch B5 is closed.

### B5/S12 verification

- `npx vitest run tests/unit/word tests/unit/analysis/deterministic tests/unit/architecture/moduleBoundaries.test.ts tests/unit/taskpane/pages/SemanticReview.test.tsx tests/unit/taskpane/components/semantic tests/integration/semanticReviewApply.test.ts tests/integration/reformatOrchestrator.test.ts tests/unit/reformat`
  — passed (35 files, 653 tests).
- `npm run lint` — passed (zero warnings).
- `npm run typecheck` — passed.
- `npm run format` — passed (Prettier check clean; touched files formatted).
- `npm run docs:validate` — passed after the ledger update.
- No full `npm run verify` was run in this pass; no commit was created. No
  automated result closes the human Word-host evidence gate (ADR-0051).

### B5/S12 minor-observation follow-up verification

- `npx vitest run tests/unit/shared/utils/text.test.ts tests/unit/word tests/unit/analysis tests/unit/reformat tests/integration/reformatOrchestrator.test.ts`
  — passed (72 files, 1149 tests), including the new non-BMP alignment tests and
  the non-degraded policy-first plan test.
- `npm run lint` — passed (zero warnings).
- `npm run typecheck` — passed.
- `npm run format` — passed (Prettier check clean).
- `npm run docs:validate` — passed after the ledger update.
- No commit was created; only the two source fixes, their tests, and this
  ledger changed. No automated result closes the human Word-host evidence gate
  (ADR-0051).

## B5/S13 findings

Review pass: Senior Reviewer B5/S13 (sole mutation path and reformat
orchestrator: `revisionAdapter`, `revisionInspection`, `revisionOoxml`,
`trackedEditing`, `semanticApply`, `orchestrator`). Fixes are applied with
targeted tests and recorded below. **Status: S13-F01–F15 and S13-R1–R17 are
verified/closed by the final senior verification — READY TO CLOSE (0 Blockers,
0 Majors, 0 Minors, 1 optional Nit).** The first re-review returned NOT READY
(one blocker, one major, four minors, one nit), the second re-review returned
NOT READY (0 Blockers, 2 Majors, 2 Minors, 2 Nits), and the next re-review
returned READY TO CLOSE (0 Blockers, 0 Majors, 2 Minors, 2 Nits), with its
remaining S13-R14–S13-R17 findings fixed and verified/closed by the final senior
verification. The one optional Nit is deferred non-blocking (see the final
verification below). S13 is verified/closed and batch B5 (S12 + S13) is closed
at code level; B6/S14 is next and has not been started. No Word-host or release
verification is claimed (ADR-0051 remains open). This closure pass changed only
this ledger; no commit was created.

| Finding | Status                                               | Fix summary                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | Verification outcome                                                                                                                                                                                                                                                               |
| ------- | ---------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| S13-F01 | Verified/closed by senior re-review — READY TO CLOSE | Marked semantic partial character ranges with `coordinateSpace: "raw"` in `semanticApply` and taught `revisionAdapter.locateLiveTarget()` to verify/select the exact raw span for raw coordinates; collapsed insertions now run through reviewed-to-raw alignment instead of returning unaligned; non-collapsed character ranges with an empty text precondition are refused by validation and never marked verified by construction.                                                                                                                                                                                                                             | New adapter tests cover tracked-deletion prefix collapse alignment, repeated target raw-span selection, and empty-precondition refusal; semantic revision tests assert the raw coordinate contract.                                                                                |
| S13-F02 | Verified/closed by senior re-review — READY TO CLOSE | Added one shared required-capability mapping covering change type, payload sub-capabilities (`supportsListLevel` for paragraph `listLevel`) and character/paragraph range units (`supportsRangedReplacement` / `supportsParagraphResolution`); section units are not mapped to a capability and are refused explicitly as unsupported before arming/apply (see S13-R4). The mapping is used by `prepareTrackedEditing()` and re-checked in `applyChangePlan()` before mutation.                                                                                                                                                                                   | New tests prove false payload and character/paragraph range-unit capabilities refuse the whole plan with zero adapter writes and preparation refuses without arming; S13-R4 adds explicit section and multi-paragraph refusal tests.                                               |
| S13-F03 | Verified/closed by senior re-review — READY TO CLOSE | The previous S13-F03 claim was not accepted by re-review: protected-range resolution mixed raw and analysis coordinate spaces and was not verified. `validatePlanBeforeApply()` now refuses a missing or empty apply-time node set, a degraded body-only snapshot, a section or multi-paragraph range, and any change resolving to no known document node; for `coordinateSpace: "raw"` changes the span fallback reads each node's `rawStartOffset`/`rawEndOffset` and fails closed when raw offsets are absent, zero-width raw containment is checked against raw bounds, and `resolveWholeParagraphIndex()` no longer falls back to analysis offsets (S13-R1). | New tests cover missing node set, missing target node, degraded body-only snapshot, raw protected-range refusal, raw tail non-refusal, zero-width raw boundaries, missing raw offsets, an empty node array, and missing-raw range resolution; existing protected-range tests pass. |
| S13-F04 | Verified/closed by senior re-review — READY TO CLOSE | Treat `deleteRange` as proposing `""` in the preservation-literal backstop so deleting a span containing a date, URL or acronym is refused.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | New `safeApply` regression test asserts the preserved-literal refusal for a date/URL/acronym span.                                                                                                                                                                                 |
| S13-F05 | Verified/closed by senior re-review — READY TO CLOSE | Forwarded `policy` into `applyChangePlan()` from `applyChangePlanWithTracking()`, replaced conditional positional spreads in `applyReviewedPlan()` with explicit arguments in the correct positions, and added an end-to-end protection-override test.                                                                                                                                                                                                                                                                                                                                                                                                            | New reviewed-apply test applies a quoted-text change with `protectQuotedText: false` and succeeds; existing preparation/apply tests pass.                                                                                                                                          |
| S13-F06 | Verified/closed by senior re-review — READY TO CLOSE | Replaced coarse `"font"` paragraph load with explicit `font/name`, `font/size`, `font/color`, `font/bold`, `font/italic`, `font/underline` child paths in `verifyLivePrecondition()`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | New strict-host-double test throws on unrequested `font/*` child reads and asserts the precondition verification succeeds with explicit paths.                                                                                                                                     |
| S13-F07 | Verified/closed by senior re-review — READY TO CLOSE | `applyChangePlanWithTracking()` now restores tracking mode in `finally` even when apply rejects, converts an unexpected rejection into failed results, and records `restoreFailed` truthfully on `TrackingReport`.                                                                                                                                                                                                                                                                                                                                                                                                                                                | New test rejects during apply and asserts the prior tracking mode is restored and reported.                                                                                                                                                                                        |
| S13-F08 | Verified/closed by senior re-review — READY TO CLOSE | Moved `readBodyTextViews(context)` inside the `runInWord` transaction instead of using a context returned after the callback resolved.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | New lifecycle-strict double invalidates context after `runInWord` and asserts apply succeeds; all adapter host use remains inside transactions.                                                                                                                                    |
| S13-F09 | Verified/closed by senior re-review — READY TO CLOSE | Reused shared adapter-refusal and partial-apply outcome helpers in `reformatDocument()` and `applyReviewedPlan()`, preserved per-change adapter reasons instead of overwriting them with the tracking message, and derived `verified` from reconciled entries plus `allApplied`.                                                                                                                                                                                                                                                                                                                                                                                  | New integration tests preserve a protected-range refusal and report a partial adapter failure without claiming verification.                                                                                                                                                       |
| S13-F10 | Verified/closed by senior re-review — READY TO CLOSE | Mixed text+formatting readback now reads the fresh formatting snapshot as well as the text hash, requires stable node identity for mixed formatting entries, and reports unverified formatting changes individually.                                                                                                                                                                                                                                                                                                                                                                                                                                              | New mixed-plan test where `applyStyle` readback fails leaves the text entry verified and the style entry unverified.                                                                                                                                                               |
| S13-F11 | Verified/closed by senior re-review — READY TO CLOSE | Treat `supportsTrackedChangeInspection !== true` as unsupported in both preparation and adapter preflight, refusing before any mutation; test fixtures include the field.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | New preparation and adapter tests cover absent and false inspection refusing without arming or writing.                                                                                                                                                                            |
| S13-F12 | Verified/closed by senior re-review — READY TO CLOSE | Arm `STAGE_01_PASSED` only at the end of successful non-empty preparation; disarm on every preparation error, after apply, and on reviewed-plan stale/conflict refusals; settings probing now uses the non-destructive host probe (`prepareReformatHost`) instead of `prepareTrackedEditing([])`.                                                                                                                                                                                                                                                                                                                                                                 | New tests cover every preparation refusal path, stale/conflict disarm, and updated settings component behavior; `STAGE_01_PASSED` stays false on each refusal.                                                                                                                     |
| S13-F13 | Verified/closed by senior re-review — READY TO CLOSE | Added cycle detection to `validatePlanBeforeApply()` and made `orderChanges()` throw instead of silently falling back when no change is ready.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | New two-node dependency-cycle test asserts validation refusal and zero adapter writes.                                                                                                                                                                                             |
| S13-F14 | Verified/closed by senior re-review — READY TO CLOSE | Removed the hardcoded `index: 0` paragraph target from the semantic character-range fallback; partial selections carry raw character offsets without a bogus target.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | New non-zero-paragraph semantic test asserts the character range has no `target` and preserves raw offsets.                                                                                                                                                                        |
| S13-F15 | Verified/closed by senior re-review — READY TO CLOSE | `escapeXmlText()` now rejects XML 1.0-invalid C0 control characters before OOXML markup is built.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | New OOXML tests reject invalid control characters in escaped text and in a change payload while preserving tab/newline/carriage return.                                                                                                                                            |
| S13-R1  | Verified/closed by senior re-review — READY TO CLOSE | `resolveTargetNodeIds()` span fallback now compares `coordinateSpace: "raw"` changes against node `rawStartOffset`/`rawEndOffset` only and fails closed when raw offsets are missing; zero-width raw points are checked against raw bounds; `resolveWholeParagraphIndex()` no longer falls back to analysis offsets for raw selection anchors.                                                                                                                                                                                                                                                                                                                    | Tests cover raw protected-paragraph refusal before mutation, raw tail acceptance, zero-width boundaries, missing raw offsets, empty node array, and missing-raw range resolution.                                                                                                  |
| S13-R2  | Verified/closed by senior re-review — READY TO CLOSE | `verifyPlanReadback()` now confirms each text change against the fresh post-apply text (exact simulation for reviewed-character plans, per-change local/payload evidence otherwise) instead of applying one global hash boolean; change types with no readback rule (for example `insertBreak`) are reported unverified rather than verified, and `docs/architecture.md` states the same contract.                                                                                                                                                                                                                                                                | New tests cover two text changes where only one lands (one verified, one unverified) and an unhandled change type reported unverified; existing readback tests pass.                                                                                                               |
| S13-R3  | Verified/closed by senior re-review — READY TO CLOSE | Aligned `applied` and `verified` semantics on both paths: `applied` is the adapter mutation outcome and `verified` is fresh post-apply readback; `applyReviewedPlan()` now returns `applied: allApplied, verified: readback.verified`, result interfaces document both fields, and the reformatDocument hash-unchanged refusal branch was removed so readback reports each unverified write.                                                                                                                                                                                                                                                                      | Updated the interface-mismatch test to expect `applied: true, verified: false` with correct counts; added per-change readback and unhandled-type assertions.                                                                                                                       |
| S13-R4  | Verified/closed by senior re-review — READY TO CLOSE | Added shared `getUnsupportedRangeReason()` for section units and multi-paragraph paragraph spans; `prepareTrackedEditing()` refuses both before arming and `validatePlanBeforeApply()` rejects them before any mutation.                                                                                                                                                                                                                                                                                                                                                                                                                                          | New preparation, validation and adapter tests prove section/multi-paragraph refusal with `STAGE_01_PASSED` false and zero adapter writes.                                                                                                                                          |
| S13-R5  | Verified/closed by senior re-review — READY TO CLOSE | `prepareTrackedEditing()` catches probe rejection and disarms (`setStage01Passed(false)`, readiness only marked after a successful probe); `reformatDocument()` and `applyReviewedPlan()` catch post-preparation snapshot-read rejection, disarm, and return a typed refusal with no apply.                                                                                                                                                                                                                                                                                                                                                                       | New preparation and orchestrator rejection tests assert `STAGE_01_PASSED` false and no adapter call.                                                                                                                                                                               |
| S13-R6  | Verified/closed by senior re-review — READY TO CLOSE | Corrected the ledger: S13-F02 no longer claims section coverage, S13-F03 records the blocker found in re-review, the ADR-0088 separation claim is now truthful, the verification count is corrected from 180 files/1037 tests to the actual run, and S13-R1–R7 are recorded.                                                                                                                                                                                                                                                                                                                                                                                      | Ledger updated alongside this pass; automated verification rerun after the corrections.                                                                                                                                                                                            |
| S13-R7  | Verified/closed by senior re-review — READY TO CLOSE | Updated stale comments: `TrackedEditingSettingsSection` now says the preference is persisted before the non-destructive `prepareReformatHost()` probe and that `prepareTrackedEditing()` remains the only arming path; related test and integration-test comments were corrected.                                                                                                                                                                                                                                                                                                                                                                                 | Comment-only change; settings component tests pass.                                                                                                                                                                                                                                |

### B5/S13 second re-review follow-up

Second re-review verdict on the first-pass fixes: **NOT READY — 0 Blockers,
2 Majors, 2 Minors, 2 Nits.** The second-pass fixes below were applied in
response, then verified/closed by the senior re-review (READY TO CLOSE — 0
Blockers, 0 Majors, 2 Minors, 2 Nits), whose remaining S13-R14–S13-R17 findings
were fixed and then verified/closed by the final senior verification (READY TO
CLOSE — 0 Blockers, 0 Majors, 0 Minors, 1 optional Nit). S13 is verified/closed,
batch B5 (S12 + S13) is closed, and B6/S14 has not been started. No Word-host or
release verification is claimed (ADR-0051).

| Finding              | Severity | Status                                               | Second-pass fix summary                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | Verification outcome                                                                                                                                                                                                                                                                                                                                                    |
| -------------------- | -------- | ---------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| S13-R1 residual      | Major    | Verified/closed by senior re-review — READY TO CLOSE | `resolveTargetNodeIds()` never offsets-compares paragraph-unit ranges. It resolves paragraph identity by `target.nodeId`, `target.structuralPath`, or the node whose `sourceRange.paragraphIndex` matches `target.index` (falling back to `range.start` only when no paragraph target is present), includes `precondition.nodeId` as a declared identity, unions every declared identity, and fails closed when an identity is missing or ambiguous. Non-paragraph offset fallback is restricted to character units; section units never reach offset comparison.                                                                                                                                                                                                                                                                                                             | New `protectionApply` validation tests cover protected paragraph index + node precondition, `structuralPath`, `range.start` fallback, unresolvable index, and ambiguous index; new adapter apply test asserts refusal with zero `insertText` writes.                                                                                                                    |
| S13-R2 residual      | Major    | Verified/closed by senior re-review — READY TO CLOSE | Removed whole-document `afterText.includes(payloadText)` as positive verification. Text readback is location-bound: reviewed-character changes simulate the exact expected post-state or verify a bounded prefix/suffix neighbourhood (refusing empty/unbounded context), raw-coordinate changes verify the raw span, and paragraph-unit changes resolve the target paragraph by node identity and compare its exact text. Simulation is disabled for plans containing text-altering non-text changes (`insertBreak`), duplicate change IDs are rejected in plan validation and reported ambiguous in readback, and an incomplete/duplicate baseline returns unverified. `getDocumentSnapshot`/`getStructuredSnapshot` now carry `rawText` and `reviewed`; hosts without `getReviewedText` are reported unverified instead of trusting raw text containing tracked deletions. | New integration tests cover raw and paragraph no-op writes, wrong-location and wrong-content writes, a mixed coordinate-space plan where a landed payload masks an unlanded change, `deleteRange` no-op, duplicate change IDs, `insertBreak` plans, and a host lacking `getReviewedText`; a semantic integration test asserts verified false yields a non-null refusal. |
| S13-R3 docs residual | Minor    | Verified/closed by senior re-review — READY TO CLOSE | Amended ADR-0088 Decision #2 in place (no contradictory duplicate) to record that a change type with no readback rule is reported unverified with the reason. Amended ADR-0037's readback sentence from a single text-hash check to fresh per-change, location-bound readback with fail-closed unverified outcomes.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | Documentation updated; `docs:validate` and targeted tests pass.                                                                                                                                                                                                                                                                                                         |
| S13-R5 residual      | Minor    | Verified/closed by senior re-review — READY TO CLOSE | `applyChangePlanWithTracking()` wraps validation and enablement in typed-refusal catches, disarms `STAGE_01_PASSED` inside the post-enable `finally` before awaiting restore, and catches an unexpected restore rejection without losing the typed result (recording `restoreFailed`). Both orchestrator adapter call sites catch unexpected rejections, call `setStage01Passed(false)`, and return typed refusal outcomes with no success claim.                                                                                                                                                                                                                                                                                                                                                                                                                             | New tests assert disarm and typed refusal when the adapter rejects in `reformatDocument` and `applyReviewedPlan`, and that an unexpected restore rejection leaves `STAGE_01_PASSED` false with `restoreFailed: true`.                                                                                                                                                   |
| S13-R7 residual      | Nit      | Verified/closed by senior re-review — READY TO CLOSE | Reworded the `TrackedEditingSettingsSection` inline comment and its test title/comment to the real reason: persist intent first, then run the non-destructive host probe; refusal reverts and explains; the probe does not read the flag and no gate reads it.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | Comment/title-only change; settings component tests pass.                                                                                                                                                                                                                                                                                                               |
| S13-R4 residual      | Nit      | Verified/closed by senior re-review — READY TO CLOSE | Renamed the `protectionApply` test to state that it covers `validatePlanBeforeApply()` refusal for section-unit and multi-paragraph ranges, matching the assertions; arming/no-write coverage remains in preparation and adapter tests.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | Renamed test passes.                                                                                                                                                                                                                                                                                                                                                    |

### B5/S13 latest re-review verdict and final follow-up (S13-R14–R17)

Senior re-review verdict on the S13 fixes: **READY TO CLOSE — 0 Blockers,
0 Majors, 2 Minors, 2 Nits.** S13-R8–S13-R13 (the second-pass residual fixes:
paragraph-unit protection identity/unit handling, location-bound readback and
`applied`/`verified` separation, ADR-0088/ADR-0037 readback documentation,
arm-then-throw hardening, stale settings comments, and the corrected
validation-test title) are verified/closed by that re-review. The two Minors
and two Nits left open were assigned S13-R14–S13-R17; fixes were applied below
and have now been verified/closed by the final senior verification, whose
verdict is **READY TO CLOSE — 0 Blockers, 0 Majors, 0 Minors, 1 optional Nit**.
S13 is verified/closed and batch B5 (S12 + S13) is closed; B6/S14 is next and
has not been started. The Word-host evidence gate remains pending (ADR-0051).
No host or release verification is claimed.

| Finding | Severity | Status                                                        | Fix summary                                                                                                                                                                                                                                                                                                                                | Verification outcome                                                                                                                                                                                                                                                                                                                                               |
| ------- | -------- | ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| S13-R14 | Minor    | Verified/closed by final senior verification — READY TO CLOSE | `verifyPlanReadback()` now catches post-apply snapshot/readback rejection, disarms `STAGE_01_PASSED`, and returns every change unverified with a verification error while preserving the typed `applied` outcome; `readBodyTextViews()` wraps the `getReviewedText` call/load/sync and degrades to `reviewed: false` rather than throwing. | New integration tests cover post-apply snapshot rejection on both `applyReviewedPlan()` and `reformatDocument()` with `applied: true`, `verified: false`, preserved per-change outcomes, no false verification, and `STAGE_01_PASSED === false`; new `documentReader` tests cover `getReviewedText` and reviewed-range load throws degrading to `reviewed: false`. |
| S13-R15 | Minor    | Verified/closed by final senior verification — READY TO CLOSE | Added an adapter regression test where a paragraph-unit change targets an unprotected index while its `precondition.nodeId` names a protected node at a different index.                                                                                                                                                                   | Test asserts protection refusal (`targets protected range: quoted-text`) and zero adapter writes; it fails if `precondition.nodeId` is ignored.                                                                                                                                                                                                                    |
| S13-R16 | Nit      | Verified/closed by final senior verification — READY TO CLOSE | Added a direct adapter validation test for duplicate change identifiers.                                                                                                                                                                                                                                                                   | Test asserts both changes are refused before mutation with the duplicate-ID validation error and zero `set`/`insertText`/`insertBreak` calls.                                                                                                                                                                                                                      |
| S13-R17 | Nit      | Verified/closed by final senior verification — READY TO CLOSE | Added direct `DocumentSnapshotSchema` round-trip coverage for `rawText` and `reviewed`.                                                                                                                                                                                                                                                    | Tests cover `reviewed: true`, `reviewed: false`, and omitted `rawText`/`reviewed` remaining `undefined`.                                                                                                                                                                                                                                                           |

### B5/S13 affected systems and notes

- Affected systems: **S13** (mutation adapter, tracked editing preparation,
  semantic apply, reformat orchestrator, OOXML builder), **S03** (additive
  optional `ChangeRange.coordinateSpace` contract field; existing consumers
  remain compatible), **S14** (`TrackedEditingSettingsSection` now checks the
  host through the non-destructive probe), and **S16** (safety regression tests
  and strict host doubles).
- S13-F01/F08/F11 keep the Office.js boundary intact: all host reads remain
  inside `runInWord`, probes stay non-destructive, and the adapter remains the
  sole mutation path. No Word-host verification is claimed.
- S13-F05/F09/F10 originally claimed ADR-0088 separation before it held:
  `applyReviewedPlan()` conflated `applied` with readback `verified` and text
  readback used one global hash boolean. S13-R2/R3 now separate the mutation
  outcome (`applied`) from fresh per-change readback verification (`verified`)
  on both paths, and report a change type with no readback rule as unverified.
- S12 ledger correction folded: `analysisAcquisitionLoads.test.ts` has 12 tests
  (not 11) and its S12-F11 record now notes the non-degraded policy-first
  extension.
- Prior follow-up observations — raw-coordinate protection resolution,
  section/multi-paragraph ranges, applied/verified separation and ledger
  corrections — were not applied before re-review and are recorded as
  S13-R1–R7. The first re-review returned NOT READY with one blocker, one major,
  four minors and one nit; all were verified/closed by the subsequent senior
  re-review.
- The second re-review of those first-pass fixes returned NOT READY with 0
  Blockers, 2 Majors, 2 Minors and 2 Nits: S13-R1 paragraph-unit protection
  identity/unit mixing, S13-R2 location-bound readback and false `verified: true`,
  S13-R3 ADR-0088/ADR-0037 contradiction, S13-R5 arm-then-throw hardening,
  S13-R7 stale comments, and S13-R4 mismatched test title. All six were fixed in
  the second-pass follow-up table above and verified/closed by the latest senior
  re-review (READY TO CLOSE; 0 Blockers, 0 Majors, 2 Minors, 2 Nits).
- The final senior verification verdict is **READY TO CLOSE — 0 Blockers,
  0 Majors, 0 Minors, 1 optional Nit**. S13-F01–S13-F15 and S13-R1–S13-R17 are
  verified/closed at code level. S13 is verified/closed and batch B5 (S12 + S13)
  is closed; B6/S14 is next and has not been started. No Word-host or release
  verification is claimed (ADR-0051).
- The one optional Nit is deferred non-blocking:
  `tests/unit/word/documentReader.test.ts` lacks a rejected-second-`context.sync()`
  test for the reviewed-text degrade path; code inspection confirmed the
  behaviour. The S13-R14–S13-R17 follow-up fixes remained confined to
  `src/reformat/orchestrator.ts`, `src/word/documentReader.ts`, the directly
  affected S13 tests, and this ledger; no commit was created in that pass or in
  this ledger-only closure pass.

### B5/S13 verification

- `npx vitest run tests/unit/word tests/unit/reformat tests/integration/safeApply.test.ts tests/integration/reformatOrchestrator.test.ts tests/integration/semanticReviewApply.test.ts tests/unit/changes tests/unit/architecture/moduleBoundaries.test.ts tests/unit/taskpane/components/TrackedEditingSettingsSection.test.tsx tests/unit/rules`
  — passed (54 files, 1052 tests; no failures).
- `npm run typecheck` — passed.
- `npm run lint` — passed (zero warnings).
- `npm run format` — passed after formatting touched files (Prettier check clean).
- `npm run docs:validate` — passed after the ledger update.
- No full `npm run verify` was run in this pass; no commit was created. No
  automated result closes the human Word-host evidence gate (ADR-0051).

### B5/S13 second-pass follow-up verification

- `npx vitest run tests/unit/word tests/unit/reformat tests/integration/safeApply.test.ts tests/integration/reformatOrchestrator.test.ts tests/integration/semanticReviewApply.test.ts tests/unit/changes tests/unit/architecture/moduleBoundaries.test.ts tests/unit/taskpane/components/TrackedEditingSettingsSection.test.tsx tests/unit/rules`
  — passed (54 files, 1071 tests; no failures).
- `npm run lint` — passed (zero warnings).
- `npm run typecheck` — passed.
- `npm run format` — passed (Prettier check clean after `prettier --write` on the
  touched files; the initial check flagged four edited files and was fixed).
- `npm run docs:validate` — passed (157 Markdown files).
- No full `npm run verify` was run in this pass; no commit was created. At that
  point S13 and B5 remained open, B6 was blocked, and S13-F01–F15 and
  S13-R1–R7 remained pending senior re-review; the latest re-review later
  verified/closed them and assigned S13-R14–S13-R17. No Word-host or release
  verification is claimed (ADR-0051).

### B5/S13 final follow-up verification (S13-R14–R17)

Final senior verification verdict: **READY TO CLOSE — 0 Blockers, 0 Majors, 0
Minors, 1 optional Nit.** Reviewer recommendation: "S13 can be marked
verified/closed and batch B5 (S12 + S13) can be closed once the orchestrator
finalizes the ledger; B6 may then proceed." S13-R14–S13-R17 are
**verified/closed (PASS)**, with no regressions in S13-R1–S13-R13:

- **S13-R14 (PASS)** — `verifyPlanReadback()` in `src/reformat/orchestrator.ts`
  wraps post-apply snapshot reads, disarms `STAGE_01_PASSED`, and returns all
  changes unverified with a verification error while preserving the typed
  `applied` outcome; `readBodyTextViews()` in `src/word/documentReader.ts`
  wraps the `getReviewedText` call/load/sync and degrades to `reviewed: false`.
- **S13-R15 (PASS)** — `tests/unit/word/revisionAdapter.apply.test.ts` contains a
  precondition-only identity test that isolates a protected `precondition.nodeId`
  at index 1 while the unprotected paragraph target is at index 0, and proves
  protection refusal with zero adapter writes.
- **S13-R16 (PASS)** — the duplicate change-ID validation test asserts the exact
  duplicate-ID error before mutation and zero adapter writes.
- **S13-R17 (PASS)** — `DocumentSnapshotSchema` `rawText`/`reviewed`
  true/false/omitted round-trip tests pass.
- **Optional Nit (deferred, non-blocking)** — `tests/unit/word/documentReader.test.ts`
  lacks a rejected-second-`context.sync()` test for the reviewed-text degrade
  path; code inspection confirmed the behaviour.

Verification commands and outcomes:

- `npx vitest run tests/unit/word tests/unit/reformat tests/integration/safeApply.test.ts tests/integration/reformatOrchestrator.test.ts tests/integration/semanticReviewApply.test.ts tests/unit/changes tests/unit/architecture/moduleBoundaries.test.ts tests/unit/taskpane/components/TrackedEditingSettingsSection.test.tsx tests/unit/rules tests/unit/core/domain/DocumentSnapshot.test.ts`
  — passed (55 files, 1094 tests; no failures).
- `npm run typecheck` — passed.
- `npm run lint` — passed (zero warnings).
- `npm run format` — passed after formatting this ledger with Prettier (the
  initial `prettier --check .` flagged only
  `plans/systematic-codebase-review-ledger.md`, fixed with `prettier --write`).
- `npm run docs:validate` — passed (157 Markdown files).
- No full `npm run verify` was run in this pass; no commit was created. S13 is
  verified/closed and batch B5 (S12 + S13) is closed at code level; B6/S14 is
  next and has not been started. Word-host evidence gate remains pending
  (ADR-0051); no host or release verification is claimed.

Ledger-only closure pass: only `plans/systematic-codebase-review-ledger.md` was
modified; no source or test files were changed; no commit was created; B6/S14
was not started.

## B6/S14 findings

Review pass: Senior Reviewer B6/S14 (commands, ribbon and taskpane logic,
routing, settings and state). Initial verdict: **NOT READY** — **4 Blockers**
(S14-F01–S14-F04), **6 Majors** (S14-F05–S14-F10), **6 Minors**
(S14-F11–S14-F16). The four Blockers were implemented in the blocker pass. The
six Majors and six Minors were implemented in the follow-up F05–F16 fix pass
recorded below. All sixteen findings are implemented at code level and pending
senior re-review. S14 remains open; batch B6 remains open; the Word-host
evidence gate remains pending (ADR-0051); no release claim is made.

| Finding         | Severity | Status                                 | Summary                                                                                                                                                                                                                                                                                                                                                                                                              | Verification outcome                                                                                                                                                                                          |
| --------------- | -------- | -------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| S14-F01         | Blocker  | Implemented — pending senior re-review | Exposed the XML `ExecuteFunction` aliases on `globalThis` from the commands entry (`ToneForgeScan`, `ToneForgeFindings`, `ToneForgeSemantic`, `ToneForgeReview`, `ToneForgeProfile`, plus the pane-only aliases), matching `manifest.xml`. Added a build-level emitted-bundle assertion in `scripts/check-build-artifacts.mjs` (`findUnexposedXmlFunctions`) alongside the source-export contract test.              | `commands.test.ts` (14 tests), `xmlFunctionGlobals.test.ts` (3 tests), and `npm run build:check` passed; emitted `commands` chunk contains `Object.assign(globalThis,{ToneForgeScan:...})` for the XML names. |
| S14-F02         | Blocker  | Implemented — pending senior re-review | Added a JSON ribbon tab/group/control opening the general taskpane (`ToneForgeTaskpaneControl` with `actionId: "ToneForgeTaskpane"`) and extended `scripts/validate-manifest.mjs` to require exactly one JSON opener control for the general taskpane and to verify its `openPage` action, runtime, and page. JSON/XML parity remains valid.                                                                         | `commandContracts.test.ts` (26 tests) and `npm run validate` passed, including the published v1.30 schema test.                                                                                               |
| S14-F03         | Blocker  | Implemented — pending senior re-review | Moved arrival consumption and live subscription into one shared `useTaskpaneArrival` hook used by both `PaneShellWithoutProfile` and `PaneShellWithProfile`, passing arrival state to no-profile Semantic Review too. Instructions are consumed once and removed so they cannot replay after profile creation or remount.                                                                                            | `PaneRouterNoProfile.test.tsx` (28 tests) passed, including no-profile arrivals for `review`, `findings`, `semantic-review`, and `debugging`, remount non-replay, and live storage delivery.                  |
| S14-F04         | Blocker  | Implemented — pending senior re-review | `buildDeterministicCoverage` now treats a truncated analysis window (`analyzedCharacterCount < completeDocumentCharacterCount` or `identity.analysisTruncated`) as a `body` blocker, making deterministic `complete` false; the banner verdict becomes `Incomplete` and Accept is blocked through the existing `coverageIncomplete` gate. Updated the S08 orchestrator expectation for the deterministic projection. | `coverageTruthfulness.test.ts` (22 tests), `CoverageBanner.test.tsx` (12 tests), `reformatOrchestrator.test.ts`, and `coverageGate.test.ts` passed.                                                           |
| S14-F05–S14-F10 | Major    | Implemented — pending senior re-review | Fixed in the follow-up F05–F16 fix pass recorded below; each finding has an individual row in the "B6/S14 F05–F16 fix pass" table.                                                                                                                                                                                                                                                                                   | See the F05–F16 verification outcome below.                                                                                                                                                                   |
| S14-F11–S14-F16 | Minor    | Implemented — pending senior re-review | Fixed in the follow-up F05–F16 fix pass recorded below; each finding has an individual row in the "B6/S14 F05–F16 fix pass" table.                                                                                                                                                                                                                                                                                   | See the F05–F16 verification outcome below.                                                                                                                                                                   |

Pass notes:

- S08/S14 coverage change: truncation is carried inside the pure deterministic
  coverage projection rather than by weakening the deterministic boundary; the
  shared `CoverageReport` still carries its own truncation `unprocessed` reason.
- S14-F01–F04 and S14-F05–S14-F16 are implemented at code level only and await
  senior re-review. S14 is not closed; batch B6 is not closed.

Verification commands and outcomes:

- `npx vitest run tests/unit/commands tests/unit/taskpane tests/unit/analysis tests/unit/scripts tests/unit/architecture tests/integration/reformatOrchestrator.test.ts tests/integration/coverageGate.test.ts`
  — passed (160 files, 2312 tests; no failures).
- `npm run typecheck` — passed.
- `npm run lint` — passed (zero warnings).
- `npm run validate` — passed (JSON/XML command identity, labels, destinations,
  and the single general-taskpane opener).
- `npm run build:check` — passed (18 hashed JavaScript assets; generated
  `commands` bundle exposes every XML `ExecuteFunction` name; 720 KiB budget).
- `npm run format` — passed after formatting the touched files with Prettier.
- `npm run docs:validate` — passed after this ledger update (Markdown validation).
- No full `npm run verify` was run in this pass; no commit was created; only the
  S14-F01–F04 source, test, manifest, validator, build-check, and ledger files
  were changed. Word-host evidence gate remains pending (ADR-0051); no host or
  release verification is claimed.

## B6/S14 F05–F16 fix pass

Follow-up pass: the six Majors (S14-F05–S14-F10) and six Minors
(S14-F11–S14-F16) from the B6/S14 review verdict are implemented at code level
and pending senior re-review. S14 and batch B6 remain open; the Word-host
evidence gate remains pending (ADR-0051); no release claim is made; no commit
was created in this pass.

| Finding | Severity | Status                                 | Summary                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | Verification outcome                                                                                                                                                                                                                                                                                                              |
| ------- | -------- | -------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| S14-F05 | Major    | Implemented — pending senior re-review | `PaneShellWithoutProfile` now owns `consistencyResult` state and passes `result`/`onResult` to `ConsistencyReview`, so a completed no-profile report survives navigation instead of being discarded.                                                                                                                                                                                                                                                                                                                                                | `PaneRouterNoProfile.test.tsx` "retains and displays a consistency report in the no-profile shell" passed in the 94-file targeted run.                                                                                                                                                                                            |
| S14-F06 | Major    | Implemented — pending senior re-review | Replaced the obsolete ADR-0141 `nothing-reviewed`/approval check with `accept-blocked`, derived from the current `acceptBlockerReason`/`reviewGate`; `DebuggingPanel` receives `acceptBlocker` instead of dead `plannedCount`/`reviewedCount`, and stale pending-change wording was removed.                                                                                                                                                                                                                                                        | `troubleshooting/checks.test.ts` (35 tests) and `DebuggingPanel.test.tsx` passed in the targeted run.                                                                                                                                                                                                                             |
| S14-F07 | Major    | Implemented — pending senior re-review | Added `effectiveRoleConnection`/`effectiveGatewayOrigin` in `providerComposition.ts` and used them from `buildRoleConnectionViews`, `LlmConnectionSettings`, and `RoleConnectionCard` (new `configured` prop), so cards claim Connected only when runtime composition would use the connection: no `connectionRefusal`, valid record, and usable effective gateway origin.                                                                                                                                                                          | New `providerComposition.test.ts` plus `LlmConnectionSettings.test.tsx` cover connected/usable, `policyRejected`, disconnected, invalid record, missing origin, and stored loopback fallback; passed in the targeted run.                                                                                                         |
| S14-F08 | Major    | Implemented — pending senior re-review | Consistency preflight now derives the provider name from the effective general role (`generalProviderNameFromState`) and conditions its copy on `allowUnredacted`: by default nothing is sent to the provider; only with the per-run opt-in does it say exact statement text is sent.                                                                                                                                                                                                                                                               | `components/consistencyReview.test.tsx` and `pages/ConsistencyReview.test.tsx` cover the default vs `allowUnredacted` copy and the OpenRouter general-role default/opt-in paths; passed in the targeted run.                                                                                                                      |
| S14-F09 | Major    | Implemented — pending senior re-review | Added `subscribeToHostMoves` in `selectionWatcher.ts` using the Office document selection-change handler and `removeHandlerAsync`; `PaneRouter` subscribes at the root, calls `reportHostMoved()` on host moves, resets finding navigation on page change and teardown, and preserves the Office.js boundary.                                                                                                                                                                                                                                       | `findingNavigation.test.ts` "invalidates the guard when the host reports a selection move" passed in the targeted run.                                                                                                                                                                                                            |
| S14-F10 | Major    | Implemented — pending senior re-review | Added `announcementContext.tsx` with an `AnnouncementProvider` above both pane shells, `useShellAnnouncement`, and `useRouteStatusAnnouncement`; `AppShell` always renders one persistent `role="status"`/`aria-live="polite"` region, including the no-profile shell, and route changes are announced from both shells.                                                                                                                                                                                                                            | `PaneRouterNoProfile.test.tsx` "keeps a persistent shell live region and announces no-profile route changes" passed in the targeted run.                                                                                                                                                                                          |
| S14-F11 | Minor    | Implemented — pending senior re-review | Centralized on-screen control labels and remedy paths in `src/shared/utils/controlLabels.ts` (moved to shared so the pure troubleshooting scope can import it) and reused them in troubleshooting checks, setup status, settings cards, the OpenRouter button, finding-detail actions, and role titles; copy now names "General LLM", "Consistency decision LLM", "Connect OpenRouter", and "Accept".                                                                                                                                               | `troubleshooting/checks.test.ts` (35 tests), `LlmConnectionSettings.test.tsx`, and `setupStatus.test.ts` (5 tests) passed in the targeted run.                                                                                                                                                                                    |
| S14-F12 | Minor    | Implemented — pending senior re-review | `ConsistencyReviewResults` now shows the per-subject-cap explanation only when `blockOverflowSkipped > 0`; otherwise it shows the first actual limitation or neutral partial-coverage copy instead of a hardcoded cap cause.                                                                                                                                                                                                                                                                                                                        | `components/consistencyReview.test.tsx` incomplete-without-cap and cap cases passed in the targeted run.                                                                                                                                                                                                                          |
| S14-F13 | Minor    | Implemented — pending senior re-review | Removed the obsolete ADR-0141 approval/pending-change machinery and unroutable target: deleted `PendingChanges`, `FindingsList`, `FindingGroupCard`, `FindingCard`, `FindingsToolbar`, `ExportChangesButton`, `batchApproval`, `pendingChangeCards`, and `findingGroups` modules/tests; removed `reviewedPlan`/`pendingChangesFor`/review-decision plumbing from `reviewGate`/`approvalControls`; removed the `ToneForgePendingChanges` command and `pending-changes` target from commands, manifests, registry, handlers, and navigation contract. | `npm run validate` passed (JSON/XML command identity, labels, and destinations match); `commands/commands.test.ts`, `commands/commandContracts.test.ts`, `architecture/oneTaskpane.test.ts`, `reviewGate.test.ts`, `reviewedPlan.test.ts`, `approvalControls.test.ts`, and `shell/PaneRouter.test.ts` passed in the targeted run. |
| S14-F14 | Minor    | Implemented — pending senior re-review | Deleted the dead `src/taskpane/workflow/workflowState.ts` projection and its test. State ownership decision: persisted state plus `ProfileRecord` remains the single source of truth; no separate workflow projection is retained.                                                                                                                                                                                                                                                                                                                  | `tests/unit/taskpane/workflow/workflowState.test.ts` deleted; no production or test imports remain; targeted suites and `npm run lint` passed.                                                                                                                                                                                    |
| S14-F15 | Minor    | Implemented — pending senior re-review | Corrected stale comments in `SemanticReview.tsx` and `analysis/consistency/contracts/store.ts`, and cleaned residual mentions of the removed `PendingChanges`/`FindingCard` in `applyReadiness.ts`, `PaneRouter.tsx`, `deterministicReviewEngine.ts`, and a navigation test.                                                                                                                                                                                                                                                                        | `npm run lint` and `npm run typecheck` passed; `docs:validate` passed.                                                                                                                                                                                                                                                            |
| S14-F16 | Minor    | Implemented — pending senior re-review | `gatewayOrigin.ts` now rejects raw query/fragment markers (`?`/`#`) before URL parsing, and `settingsModel.validateBrokerBaseUrl` reuses the shared `isAllowedGatewayOrigin` validator so settings and the gateway agree on loopback-with-query rejection.                                                                                                                                                                                                                                                                                          | `settings/settingsModel.test.ts` loopback query/bare-marker rejection test and `ai/gateway/gatewayClient.test.ts` (49 tests) passed in the targeted run.                                                                                                                                                                          |

Open-question disposition: the `setupStatus` active-profile readiness check was
misleading — it tested profile existence directly instead of the same
`selectActiveProfile` path the pane uses. `setupStatus.ts` now derives
deterministic and semantic readiness and the provider remedy from
`selectActiveProfile` and `REMEDY_PATH`; `setupStatus.test.ts` covers the
effective active-profile readiness path and its fixtures now include the
profile-record maps.

Key deletion/removal inventory for this pass:

- Source modules deleted: `PendingChanges.tsx`, `FindingsList.tsx`,
  `FindingGroupCard.tsx`, `FindingCard.tsx`, `FindingsToolbar.tsx`,
  `ExportChangesButton.tsx`, `batchApproval.ts`, `pendingChangeCards.ts`,
  `findingGroups.ts`, `workflow/workflowState.ts`.
- Tests deleted: `findingGroupCard.test.tsx`, `findingsListIntegrity.test.tsx`,
  `PhaseCComponents.test.tsx`, `findingsAndPending.test.tsx`,
  `FindingsToolbar.test.tsx`, `batchApproval.test.ts`,
  `pendingChangeCards.test.ts`, `findingGroups.test.ts`,
  `workflow/workflowState.test.ts`; `StaleBanner` coverage moved to
  `components/StaleBanner.test.tsx`.
- Command/target removal: `ToneForgePendingChanges` from
  `commandDefinitions.json`, `commandRegistry.ts`, `commandHandlers.ts`,
  `commands.ts`, and `manifest.json`; `"pending-changes"` from
  `taskpaneNavigation.ts`; registry/architecture/contracts tests updated.
- Documentation links to deleted files were converted to plain references so
  `npm run docs:validate` stays green.

Verification commands and outcomes:

- `npx vitest run tests/unit/taskpane tests/unit/commands tests/unit/architecture tests/unit/ai/gateway/gatewayClient.test.ts`
  — passed (94 files, 1239 tests; no failures).
- `npm run typecheck` — passed.
- `npm run lint` — passed (zero warnings).
- `npm run format` — passed (Prettier check clean after `format:write`).
- `npm run validate` — passed (JSON/XML command identity, labels, and
  destinations match).
- `npm run docs:validate` — passed (157 Markdown files).
- `npm run build:check` — passed (18 hashed JavaScript assets; 720 KiB budget).
- No full `npm run verify` was run in this pass; no commit was created. The
  Word-host evidence gate remains pending (ADR-0051); no host or release
  verification is claimed.

## B6/S14 residual Senior Reviewer pass

Residual pass: the Senior Reviewer re-review of the S14 fixes returned **NOT
READY** — **0 Blockers, 2 Majors, 5 Minors, 4 Nits**. Every residual code
finding was addressed and is implemented at code level, pending senior
re-review. S14-F09 is recorded as an external Word-host limitation and is not
closed. S14 and batch B6 remain open; the `word-host-evidence` gate remains
pending (ADR-0051); no release claim is made; no commit was created in this
pass.

| Finding | Residual severity | Status                                 | Summary                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | Verification outcome                                                                                                                                                                                                                                                                 |
| ------- | ----------------- | -------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| S14-F03 | Major             | Implemented — pending senior re-review | `taskpaneNavigation.ts` now assigns each stored instruction an id; `subscribeToTaskpaneTarget` dedupes by id and shape so a BroadcastChannel message plus its storage event delivers once, and a channel delivery consumes and clears the stored copy. `setTaskpaneTarget`/`consumeTaskpaneTarget` keep the public navigation shape. Addressed arrival replay after profile creation and remount.                                                                                                                                                                                                   | `tests/unit/shared/office/taskpaneNavigation.test.ts` (16 tests) covers duplicate channel+storage delivery once with empty storage and channel-only storage clearing; `tests/unit/taskpane/pages/PaneRouterProfileResolution.test.tsx` covers the profile-transition no-replay case. |
| S14-F10 | Major             | Implemented — pending senior re-review | `AnnouncementProvider` renders the single persistent `role="status"`/`aria-live="polite"` region (`[data-shell-announcement="true"]`) above the shell conditional, so it survives no-profile↔profiled switches. Duplicate polite live regions were removed from `ConsistencyReviewResults`, `ConsistencyReviewProgress`, `CoverageBanner`, `DeterministicReview`, `DebuggingPanel`, `AiReviewSection`, `Home`, `ReviewWithoutProfile`, `FindingDetail`, and `FindingDetailOverlay`; announcements route through the shell controller (optional controller where a component can render standalone). | Updated `consistencyReview.test.tsx`, `DebuggingPanel.test.tsx`, `PaneRouterNoProfile.test.tsx`, and `PaneRouterProfileResolution.test.tsx`; `PaneRouterAutoScan.test.tsx` adds whole-pane Accept/Skip overlay tests asserting one shell region and one live region.                 |
| S14-F05 | Minor             | Implemented — pending senior re-review | Shared `consistencyPanelSummary` now feeds both the profiled shell and the no-profile shell: no-profile header markers derive from the retained `consistencyResult`, and the no-profile Troubleshooting `DebuggingPanel` receives the same consistency projection as the profiled shell.                                                                                                                                                                                                                                                                                                            | `tests/unit/taskpane/pages/PaneRouterNoProfile.test.tsx` asserts Last run/Complete header markers and the consistency limit note after a completed no-profile report.                                                                                                                |
| S14-F07 | Minor             | Implemented — pending senior re-review | `generalProviderNameFromState` now returns `"mock"` unless `effectiveRoleConnection` reports a usable connection; refused, origin-less, disconnected, and invalid records no longer claim the configured general provider.                                                                                                                                                                                                                                                                                                                                                                          | `tests/unit/taskpane/settings/providerComposition.test.ts` covers effective, refused, origin-less, disconnected, and mock cases.                                                                                                                                                     |
| S14-F08 | Minor             | Implemented — pending senior re-review | Removed the dead `isRoleConfigured` helper so `effectiveRoleConnection` is the single effective-connection check used by provider composition and settings.                                                                                                                                                                                                                                                                                                                                                                                                                                         | `providerComposition.test.ts` and `consistencyReview.test.tsx` passed in the targeted runs.                                                                                                                                                                                          |
| S14-F01 | Minor             | Implemented — pending senior re-review | `scripts/check-build-artifacts.mjs` `findUnexposedXmlFunctions` now proves real global exposure using balanced scanning of top-level keys in `Object.assign(globalThis                                                                                                                                                                                                                                                                                                                                                                                                                              | window                                                                                                                                                                                                                                                                               | self | global, { ... })` or a direct global assignment, rejecting bare handler maps and nested values. | `tests/unit/scripts/xmlFunctionGlobals.test.ts` covers direct/bracket assignments, `Object.assign` top-level keys, plain handler-map rejection, and nested-value rejection; `build:check` passed in the full verify. |
| S14-F13 | Minor             | Implemented — pending senior re-review | Removed the dead `FindingDetail` approval plumbing (`onReview`, `onUndo`, `reviewed`, `skipped`, `approveRefusal`) and its `approvalControls` coupling; the manual-correction warning now derives from `unapprovableReason(finding)`; Skip and Ignore remain. `approvalControls.ts` reduced to `unapprovableReason`.                                                                                                                                                                                                                                                                                | `tests/unit/taskpane/approvalControls.test.ts` and `tests/unit/taskpane/components/findingDetailVariants.test.tsx` passed in the targeted runs.                                                                                                                                      |
| S14-F02 | Nit               | Implemented — pending senior re-review | Renamed the duplicate manifest ribbon tab label from `"ToneForge"` to `"ToneForge Home"`. `scripts/validate-manifest.mjs` now validates non-empty unique tab labels, ribbon placement, and exactly one general-taskpane opener in JSON, keeping JSON/XML parity.                                                                                                                                                                                                                                                                                                                                    | `commandContracts.test.ts` (26 tests) plus `npm run validate` passed; `npm run verify` manifest stage passed.                                                                                                                                                                        |
| S14-F04 | Nit               | Implemented — pending senior re-review | Added `truncatedAnalysisWindow` to `CoverageBlockerSchema.cause`; deterministic coverage uses it for truncation, `CoverageBanner` names the shortened analysis window, and `homeState` metadata says the analysis window was shorter than the document instead of a generic missing scope.                                                                                                                                                                                                                                                                                                          | `coverageTruthfulness.test.ts`, `CoverageBanner.test.tsx`, and `homeState.test.ts` passed; full verify coverage stage passed.                                                                                                                                                        |
| S14-F15 | Nit               | Implemented — pending senior re-review | Refreshed stale comments in `reviewGate.ts`, `autoPreview.ts`, `PaneRouter.tsx`, `CoverageBanner.tsx`, `coverageVerdict.ts`, and `occurrenceIdentity.ts` to describe the reviewed-apply flow instead of deleted PendingChanges components. Corrected `docs/project-state.md` and `docs/accessibility.md` for the deleted `ReformatPanel`/`PendingChanges` surfaces and the single persistent overlay live-region behaviour.                                                                                                                                                                         | `npm run lint`, `npm run typecheck`, `npm run format`, `npm run docs:validate` passed; full verify passed.                                                                                                                                                                           |
| S14-F16 | Nit               | Implemented — pending senior re-review | `validateOpenRouterBaseUrl` rejects raw backslash/control characters and raw `?`/`#` markers before URL parsing; `tests/unit/core/config/env.test.ts` was aligned to reject same-origin query and bare-marker values, consistent with `gatewayOrigin`.                                                                                                                                                                                                                                                                                                                                              | `tests/unit/taskpane/settings/settingsModel.test.ts` and `tests/unit/core/config/env.test.ts` passed; full verify passed.                                                                                                                                                            |

External limitation:

- **S14-F09 (not closed — external Word-host gate)**: the residual observation
  is that `src/word/selectionWatcher.ts` registers two independent
  selection-change handlers. Whether Word delivers them independently or
  coalesces them is host semantics that only a real Word host can establish;
  it is recorded as an external Word-host limitation under ADR-0051. Mocked
  tests do not close this, and no host verification is claimed.

Key files changed in this pass: `src/shared/office/taskpaneNavigation.ts`,
`src/taskpane/shell/announcementContext.tsx`, `src/taskpane/shell/AppShell.tsx`,
`src/taskpane/shell/PaneRouter.tsx`, `src/taskpane/components/FindingDetail.tsx`,
`src/taskpane/components/FindingDetailOverlay.tsx`,
`src/taskpane/components/ConsistencyReviewResults.tsx`,
`src/taskpane/components/ConsistencyReviewProgress.tsx`,
`src/taskpane/components/DebuggingPanel.tsx`,
`src/taskpane/components/CoverageBanner.tsx`,
`src/taskpane/pages/DeterministicReview.tsx`,
`src/taskpane/pages/ReviewWithoutProfile.tsx`, `src/taskpane/pages/Home.tsx`,
`src/taskpane/pages/homeState.ts`, `src/taskpane/settings/providerComposition.ts`,
`src/taskpane/settings/settingsModel.ts`, `src/analysis/deterministic/contracts.ts`,
`src/analysis/deterministic/coverage.ts`, `scripts/check-build-artifacts.mjs`,
`scripts/validate-manifest.mjs`, `manifest.json`, `docs/project-state.md`,
`docs/accessibility.md`, and the corresponding unit tests listed above. No
unrelated files were changed.

Verification commands and outcomes:

- Targeted suites (taskpane, commands, architecture, deterministic analysis,
  scripts, shared, settings, and integration orchestrator/coverageGate) —
  passed (122 files, 1660 tests; no failures).
- Focused coverage check after switching the new whole-pane tests to
  `fireEvent`: `npx vitest run tests/unit/taskpane/pages/PaneRouterAutoScan.test.tsx --coverage`
  — 1 file, 11 tests passed (single-file coverage naturally reports global
  threshold errors; the full coverage stage below passed).
- `npm run typecheck` — passed.
- `npm run lint` — passed (zero warnings).
- `npm run format` — passed (Prettier check clean).
- Full `npm run verify` — passed; `[toneforge-repository-v1] all stages passed.`
  - Stages passed in order: typecheck, lint, format, secret-scan, docs, skills,
    test, coverage, build-artifacts, built-secret-scan, manifest, package,
    package-check.
  - `test` stage: 273 test files passed, 4077 tests passed.
  - `coverage` stage: 273 test files passed, 4077 tests passed; all-files
    coverage 93.36% statements, 83.68% branches, 95.1% functions, 93.36% lines
    (above the 80% gate).
  - `build-artifacts`: 18 hashed JavaScript assets; max JavaScript budget
    737280 bytes passed.
  - `manifest`: JSON/XML command identity, labels, and destinations match.
  - Open external gates reported by the graph: `word-host-evidence`.
- No commit was created; the working tree remains uncommitted. S14 and B6
  remain open pending senior re-review; the Word-host evidence gate remains
  pending (ADR-0051); no host or release verification is claimed.

## B6/S14 latest residual re-verification pass

Senior Reviewer re-verification of the prior residual pass returned **NOT
READY** — **0 Blockers, 2 Majors, 6 Minors, 1 Nit**. Every residual was
implemented with minimal diffs and targeted tests, pending senior re-review.
S14 and batch B6 remain open; S14-F09 remains an external Word-host limitation
under ADR-0051; no release claim is made; no commit was created.

| Finding                         | Severity | Status                                 | Summary                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | Verification outcome                                                                                                                                                                              |
| ------------------------------- | -------- | -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| S14-F10 (polite live regions)   | Major    | Implemented — pending senior re-review | Routed page/local announcements through the shell controller (`useShellAnnouncementOnChange` / `useOptionalShellAnnouncement`) and removed per-surface polite regions from Semantic Review, Semantic Style, Profile Record, Terminology bulk-add, Profile Editor, Version Diff, settings sections, Governance Policy, and Model Picker. `LoadingState` renders visual busy text (`aria-busy`) with no live region; intentionally assertive inline errors keep documented `role="alert"`. Added a whole-pane route matrix across every destination with and without a profile counting both `aria-live="polite"` and implicit-polite `role="status"`, plus a Suspense loading-fallback case. | `PaneRouterLiveRegionMatrix.test.tsx` (21 tests), `PaneRouterProfileResolution.test.tsx` (single-region assertion narrowed to both forms), and route/component suites passed; full verify passed. |
| S14-F10 (outcome announcements) | Major    | Implemented — pending senior re-review | Added `announceReviewNote` so every overlay outcome sets the visible note and announces the same copy once through the shell controller: no-plan, no-correction, change refusal, verification error, thrown error, Accept-all refusal, skip success, and skip-save failure. Updated overlay comments and stale skip copy expectation. Added failure-path tests parallel to the existing Accept/Skip tests.                                                                                                                                                                                                                                                                                  | `PaneRouterAutoScan.test.tsx` overlay-outcome suite passed; full verify passed.                                                                                                                   |
| S14-F03 residual                | Minor    | Implemented — pending senior re-review | Split storage read and clear error handling so a clear failure after a valid read keeps the instruction; storage events are parsed from `event.newValue` per subscriber so multiple subscribers all receive them; legacy id-less shape dedupe is scoped to the paired channel/storage delivery window and no longer blocks repeated same-shape commands on one route or after id'd commands. Added tests for removeItem throwing, two subscribers, and repeated legacy instructions.                                                                                                                                                                                                        | `taskpaneNavigation.test.ts` (19 tests) passed; full verify passed.                                                                                                                               |
| S14-F05 residual                | Minor    | Implemented — pending senior re-review | No-profile Home state now receives the retained `consistencyResult` instead of `null`, so the Home consistency card reports the completed report rather than "Not checked"; extended the no-profile router test to assert the Home card after completion.                                                                                                                                                                                                                                                                                                                                                                                                                                   | `PaneRouterNoProfile.test.tsx` passed; full verify passed.                                                                                                                                        |
| S14-F01 residual                | Minor    | Implemented — pending senior re-review | Replaced regex scanning in `check-build-artifacts.mjs` with a tokenizer that ignores comments and unrelated string contents, accepts inline-comment keys and shorthand object properties (`{ ToneForgeScan }`), and still rejects nested values and plain handler maps. Added comment/string/shorthand tests.                                                                                                                                                                                                                                                                                                                                                                               | `xmlFunctionGlobals.test.ts` (8 tests) and `npm run build:check` passed; full verify passed.                                                                                                      |
| S14-F13 residual                | Minor    | Implemented — pending senior re-review | Deleted dead review persistence/session helpers (`loadReviewedFindings`, `saveReviewedFinding`, `clearReviewedFinding`, `pruneStaleReviews`, `clearReviewDecision`) and their stale test/mock references. Persisted schema (`reviewedFindings` and its migration) is unchanged for backward compatibility; retention rationale is documented beside the remaining schema.                                                                                                                                                                                                                                                                                                                   | `reviewSession.test.ts` (20 tests), persistence/state tests, and full verify passed.                                                                                                              |
| S14-F15 residual                | Minor    | Implemented — pending senior re-review | Updated stale current-behaviour claims in `docs/project-state.md`, `docs/accessibility.md`, `docs/architecture.md`, and `docs/ux-state-matrix.md`: deterministic review overlay + single reviewed-plan apply path, single shell live region, LoadingState without a second region, General Settings tracked-editing control, and Accept/Accept all terminology.                                                                                                                                                                                                                                                                                                                             | `npm run docs:validate` passed (157 Markdown files); full verify passed.                                                                                                                          |
| S14-F04 residual                | Minor    | Implemented — pending senior re-review | Truncation is retained as a `body` blocker even alongside another body blocker; `verdictDetail` names a shortened analysis window accurately (and combined truncation + missing mandatory scope); `CoverageBanner` blocker copy uses Accept wording and truncation-aware summaries; Home metadata sees combined blockers. Added truncated-only and combined degraded+truncated tests.                                                                                                                                                                                                                                                                                                       | `coverageVerdict.test.ts`, `CoverageBanner.test.tsx`, `coverageTruthfulness.test.ts`, and `homeState.test.ts` passed; full verify passed.                                                         |
| Stale comments nit              | Nit      | Implemented — pending senior re-review | Refreshed stale comments in `PaneRouter.tsx`, `FindingDetailOverlay.tsx`, `reviewGate.ts`, `llmSettingsModel.ts`, `approvalControls.test.ts`, and `findingDetailVariants.test.tsx` to match the current overlay/controller, removed reviewed-plan/reviewFinding references, and corrected `connectionForRole` to `effectiveRoleConnection`.                                                                                                                                                                                                                                                                                                                                                 | `npm run lint` and full verify passed.                                                                                                                                                            |

Latest verification outcome:

- Targeted Vitest suites: shared/coverage/core set 12 files / 212 tests passed; component/settings/overlay set 8 files / 91 tests passed; router/semantic set 5 files / 100 tests passed (including the 21-test whole-pane route matrix).
- `npm run typecheck`, `npm run lint`, `npm run format`, `npm run validate`, `npm run docs:validate`, and `npm run build:check` all passed.
- Full `npm run verify` passed; `[toneforge-repository-v1] all stages passed.`
  - Stages passed in order: typecheck, lint, format, secret-scan, docs, skills, test, coverage, build-artifacts, built-secret-scan, manifest, package, package-check.
  - `test` stage: 274 test files passed, 4114 tests passed.
  - `coverage` stage: 274 test files passed, 4114 tests passed; all-files coverage 93.44% statements, 83.76% branches, 95.41% functions, 93.44% lines (above the 80% gate).
  - `build-artifacts`: 18 hashed JavaScript assets; max JavaScript budget 737280 bytes passed.
  - Open external gates reported by the graph: `word-host-evidence`.
- No commit was created. S14 and B6 remain open pending senior re-review; S14-F09 remains an external Word-host limitation (ADR-0051); no host or release verification is claimed.

## B6/S14 R01–R08 fix pass

Code fix pass: the ninth Senior Reviewer re-review returned **NOT READY** —
**0 Blockers, 4 Majors, 2 Minors, 2 Nits** (S14-R01–S14-R08). All eight
findings were implemented with minimal diffs and focused tests, pending senior
re-review. S14 and batch B6 remain open; S14-F09 remains an external Word-host
limitation under ADR-0051; no Word-host or release verification is claimed; no
commit was created in this pass.

| Finding | Severity | Status                                 | Summary                                                                                                                                                                                                                                                                                                                                                                                                   | Verification outcome                                                                                                                                                                                  |
| ------- | -------- | -------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| S14-R01 | Major    | Implemented — pending senior re-review | Restored visible `role="alert"` on the assertive semantic error paragraph in `SemanticReview.tsx` and `SemanticStyle.tsx`, and stopped sending assertive errors through `useShellAnnouncementOnChange`; non-assertive status updates still use the pane's one polite shell region.                                                                                                                        | `SemanticReview.test.tsx` and `SemanticStyle.test.tsx` error tests assert exactly one `role="alert"` with the error copy and an empty polite shell region; targeted run passed (16 files, 286 tests). |
| S14-R02 | Major    | Implemented — pending senior re-review | `skipOne` now returns a success boolean and `overlaySkip` advances or closes only on success; a save failure keeps the current finding open with the visible failure note and one shell announcement. Fixed `expectOutcomeAnnounced` to assert the non-live `.tf-finding-overlay-note`, and the skip-save failure test asserts the overlay stays on the current finding.                                  | `PaneRouterAutoScan.test.tsx` (18 tests) passed; the seven outcome tests genuinely assert visible overlay notes and the skip-failure test asserts the overlay remains open.                           |
| S14-R03 | Major    | Implemented — pending senior re-review | Extended the `scripts/check-build-artifacts.mjs` tokenizer with number/keyword context and regex-literal scanning (escapes, character classes, flags) so quote characters inside regexes cannot desynchronise string/comment tracking; documented the template-interpolation ceiling with a `ponytail:` comment. Added the two repro sources plus regex-with-quote exposure and commented-exposure cases. | `xmlFunctionGlobals.test.ts` (12 tests) passed; `npm run build:check` passed against the real bundle (18 hashed JavaScript assets; 720 KiB budget).                                                   |
| S14-R04 | Major    | Implemented — pending senior re-review | Replaced the single last-delivered id with a bounded 256-entry insertion-ordered delivered-id set per subscriber, reset legacy shape-dedupe state on every id'd delivery, and delivered both the channel/storage event instruction and any distinct consumed copy so interleavings cannot replay or drop instructions. Added storage-first, channel-first, mixed and legacy-after-id interleaving tests.  | `taskpaneNavigation.test.ts` (24 tests) passed, including two-instruction interleavings delivered exactly once and in order; targeted router suites passed.                                           |
| S14-R05 | Minor    | Implemented — pending senior re-review | `blockerSummary` now counts distinct blocked scopes for the plural summary and uses single-scope plus additional-cause wording when all blockers share one scope (including truncated body plus another body blocker); updated the combined test and added distinct-scope and single-scope-two-reasons cases.                                                                                             | `CoverageBanner.test.tsx` (14 tests), `coverageTruthfulness.test.ts` (23 tests), `coverageVerdict.test.ts` (17 tests), and `homeState.test.ts` (23 tests) passed.                                     |
| S14-R06 | Minor    | Implemented — pending senior re-review | Corrected stale current-behaviour claims: `docs/ux-state-matrix.md` now points at the pane-level single polite region owned by `AnnouncementProvider` plus assertive `role="alert"` errors; `docs/project-state.md` records that the smoke helpers were removed per ADR-0058 and updates the schema/storage key to version 15 (`ToneForge.State.v15`).                                                    | `npm run docs:validate` passed (157 Markdown files).                                                                                                                                                  |
| S14-R07 | Nit      | Implemented — pending senior re-review | Pointed the `PaneHeader.tsx` accessibility comment and `paneHeader.test.tsx` comment at `src/taskpane/shell/announcementContext.tsx` (`AnnouncementProvider`) instead of the non-existent AppShell live-region claim.                                                                                                                                                                                     | `paneHeader.test.tsx` (10 tests) passed; `npm run lint` and `npm run format` passed.                                                                                                                  |
| S14-R08 | Nit      | Implemented — pending senior re-review | Moved the legacy-retention rationale directly above `reviewedFindings` in `StateSchema`, removed the deleted Pending Changes reference, stated that `ignoreFinding` only prunes matching legacy entries, and corrected the end-of-file note; persisted schema and migration unchanged.                                                                                                                    | `reviewSession.test.ts` (20 tests) passed; `npm run typecheck`, `npm run lint`, and `npm run format` passed.                                                                                          |

Note on S14-R03: the prior pass claimed that scanning regex literals meant quote
characters inside a regex "cannot desynchronise string/comment tracking". That
claim was overstated: the scanner still mis-classified `/` after a
control-statement `)` and after a `}`, so a regex could swallow a quote and
desynchronise the rest of the file. The S14-S01 fix in "B6/S14 S01–S02 fix pass"
below supersedes that claim; S14-R03 remains not verified pending senior
re-review.

Verification commands and outcomes:

- `npx vitest run tests/unit/taskpane/pages/SemanticReview.test.tsx tests/unit/taskpane/pages/SemanticStyle.test.tsx tests/unit/taskpane/pages/PaneRouterAutoScan.test.tsx tests/unit/taskpane/pages/PaneRouterNoProfile.test.tsx tests/unit/taskpane/pages/PaneRouterProfileResolution.test.tsx tests/unit/taskpane/pages/PaneRouterLiveRegionMatrix.test.tsx tests/unit/shared/office/taskpaneNavigation.test.ts tests/unit/scripts/xmlFunctionGlobals.test.ts tests/unit/taskpane/components/CoverageBanner.test.tsx tests/unit/taskpane/coverageVerdict.test.ts tests/unit/analysis/deterministic/coverageTruthfulness.test.ts tests/unit/taskpane/pages/homeState.test.ts tests/unit/taskpane/shell/paneHeader.test.tsx tests/unit/core/state/reviewSession.test.ts tests/unit/taskpane/approvalControls.test.ts tests/unit/taskpane/components/findingDetailVariants.test.tsx`
  — passed (16 files, 286 tests; no failures, no skips).
- `npm run typecheck` — passed.
- `npm run lint` — passed (zero warnings).
- `npm run format` — passed (all matched files use Prettier code style).
- `npm run validate` — passed (JSON/XML command identity, labels, and destinations match).
- `npm run docs:validate` — passed (157 Markdown files).
- `npm run build:check` — passed (webpack production build succeeded; 18 hashed JavaScript assets; max JavaScript budget 737280 bytes).
- No full `npm run verify` was run in this pass; no commit was created. S14 and batch B6 remain open pending senior re-review; S14-F09 remains an external Word-host limitation (ADR-0051); no host or release verification is claimed.

## B6/S14 S01–S02 fix pass

Code fix pass: the senior re-review of the R01–R08 fix pass returned **NOT
READY** — **0 Blockers, 1 Major, 1 Minor**. Seven of the eight R01–R08 fixes
were verified; S14-R03 was not verified, and S14-S01 (Major) and S14-S02
(Minor) were raised. Both are implemented with minimal diffs and focused tests,
**pending senior re-review**. The orchestrator's deferred observation on
best-effort persistence is recorded below as an open, non-PASS observation
(owner S04/S17) with no behaviour change. S14 and batch B6 remain open;
S14-F09 remains an external Word-host limitation under ADR-0051; no Word-host
or release verification is claimed; no commit was created in this pass.

| Finding | Severity | Status                                 | Summary                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | Verification outcome                                                                                                                                                    |
| ------- | -------- | -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| S14-S01 | Major    | Implemented — pending senior re-review | Replaced the flat `)`/`}` heuristic in `scripts/check-build-artifacts.mjs` with paren/brace context stacks: `)` closing an `if`/`while`/`for`/`with` header (including `do ... while`) can precede a regex, while other `)` precede division; `{` after block cues (`)`, `;`, `{`, `}`, `else`, `do`, `try`, `finally`, `catch`) is a block brace whose `}` can precede a regex, while object-literal and arrow (`=>`) braces are expression braces whose `}` precedes division. Corrected the `ponytail:` note to state the remaining heuristic ceilings (template `${...}` interpolations, function-expression and class body braces, reserved-word method names). Added the three adversarial snippets plus `do{}while(x)/re/`, arrow-expression division and call-division cases, each validated with `new Function` as parseable JavaScript. | `xmlFunctionGlobals.test.ts` (16 tests) passed; `npm run build:check` passed against the real bundle (18 hashed JavaScript assets; max JavaScript budget 737280 bytes). |
| S14-S02 | Minor    | Implemented — pending senior re-review | Wrapped the `useAnnouncement` hook with a spy on the controller's `announce` call in `SemanticReview.test.tsx` and `SemanticStyle.test.tsx` so the assertive-error tests observe the polite path before its 400 ms debounce instead of racing it: each asserts exactly one `role="alert"` with the error copy, that `announce` was never called for the assertive error (the review test clears the spy after the earlier selection announcement), and the polite region assertions. The spy fails deterministically if assertive errors are routed back through the polite controller's `announce` (via `useShellAnnouncementOnChange`).                                                                                                                                                                                                         | `SemanticReview.test.tsx` (19 tests) and `SemanticStyle.test.tsx` (27 tests) passed; the targeted 3-file run passed 62 tests total.                                     |

Verification commands and outcomes:

- `npx vitest run tests/unit/scripts/xmlFunctionGlobals.test.ts tests/unit/taskpane/pages/SemanticReview.test.tsx tests/unit/taskpane/pages/SemanticStyle.test.tsx`
  — passed (3 files, 62 tests: `xmlFunctionGlobals.test.ts` 16, `SemanticReview.test.tsx` 19, `SemanticStyle.test.tsx` 27; no failures, no skips).
- `npm run typecheck` — passed (`tsc --noEmit`, no errors).
- `npm run lint` — passed (`eslint src tests --max-warnings 0`, zero warnings).
- `npm run format` — passed (all matched files use Prettier code style).
- `npm run validate` — passed (JSON/XML command identity, labels, and destinations match).
- `npm run docs:validate` — passed (157 Markdown files).
- `npm run build:check` — passed (webpack production build succeeded; 18 hashed JavaScript assets; max JavaScript budget 737280 bytes).
- No full `npm run verify` was run in this pass; no commit was created. S14 and batch B6 remain open pending senior re-review; S14-F09 remains an external Word-host limitation under ADR-0051; no host or release verification is claimed.

### B6/S14 deferred observation (S04 / S17)

| Observation                                                                                                                                                                                                                                                                                                                                                         | Classification | Owner     | Tracking location                            | Status                                                                                                                                                | Notes                                                                                                                 |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- | --------- | -------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| Best-effort persistence does not make review-decision storage failures observable: `setLocalStorage` catches and logs, `writeState` documents that failures are logged but never thrown, and Office `saveAsync` logs only. The S14-R02 overlay refusal therefore covers synchronous `saveReviewDecision` throws (missing session or schema), not storage rejection. | minor-deferred | S04 / S17 | `plans/systematic-codebase-review-ledger.md` | Closed by S17-F12 — docs/privacy-security.md Storage and docs/architecture.md now document the best-effort persistence contract; no behaviour change. | Confirmed in S17-F12; failures are logged, never thrown, and the asynchronous saveAsync write is awaited best-effort. |

## B6/S14 T01–T03 fix pass

Code fix pass: the senior re-review of the S01–S02 fix pass verified S14-S01
and S14-S02 and confirmed R01–R08 remain intact, returning **NOT READY** — **0
Blockers, 0 Majors, 2 Minors, 1 Nit**: S14-T01 and S14-T02 (Minors) and S14-T03
(Nit). All three are implemented with minimal diffs and focused tests,
**pending senior re-review**. S14 and batch B6 remain open; S14-F09 remains an
external Word-host limitation under ADR-0051; no Word-host or release
verification is claimed; no commit was created in this pass.

| Finding | Severity | Status                                 | Summary                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | Verification outcome                                                                                                                                                                                                                   |
| ------- | -------- | -------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| S14-T01 | Minor    | Implemented — pending senior re-review | Corrected the `ponytail:` note beside the tokenizer in `scripts/check-build-artifacts.mjs` to state the actual ceilings: template `${...}` interpolations are not tokenised; a keyword used as a method name (`obj.if(...)`) still reads as a control header; function-expression bodies are block-side (division after one can be misread as regex); class body braces are expression-side (a regex after a class declaration is misread as division); and a `/` after a keyword outside `REGEX_PRECEDING_KEYWORDS` (for example `extends` or `export default`) reads as division. Added focused tests in `tests/unit/scripts/xmlFunctionGlobals.test.ts` pinning each ceiling: script snippets are validated with `new Function`, and the `export default` repro is module-only syntax pinned without `new Function`. Tokenizer logic unchanged. | `xmlFunctionGlobals.test.ts` (22 tests) passed; read-only `node scripts/check-build-artifacts.mjs` passed (18 hashed JavaScript assets; max JavaScript budget 737280 bytes); comment-only change so `npm run build:check` was not run. |
| S14-T02 | Minor    | Implemented — pending senior re-review | Added owner-scoped `cancelPending(owner)` and optional owner tracking to `useAnnouncement`, and memoized the controller value so provider re-renders do not churn surfaces' effects. `useShellAnnouncementOnChange` passes its hook-instance owner to `announce` and its effect cleanup calls `cancelPending(owner)`, so a transition to `null` (such as an assertive error replacing polite copy) or surface unmount cancels a pending polite timer owned by that hook. `cancelPending` clears only a matching pending timer and never clears the settled message or another surface's pending announcement. Test mocks now pass the owner through. Added `announcementContext.test.tsx` and an ownership/cancel test in `useAnnouncement.test.tsx`.                                                                                              | `announcementContext.test.tsx` (4 tests), `useAnnouncement.test.tsx` (4 tests), and the targeted 5-file run (5 files, 76 tests) passed.                                                                                                |
| S14-T03 | Nit      | Implemented — pending senior re-review | Reworded the S14-S02 row in `## B6/S14 S01–S02 fix pass` to name the actual path — routed back through the polite controller's `announce` (via `useShellAnnouncementOnChange`) — instead of the non-existent `announcement.message`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | `npm run docs:validate` passed (157 Markdown files); `npm run format` passed after formatting.                                                                                                                                         |

Verification commands and outcomes:

- `npx vitest run tests/unit/scripts/xmlFunctionGlobals.test.ts tests/unit/taskpane/pages/SemanticReview.test.tsx tests/unit/taskpane/pages/SemanticStyle.test.tsx tests/unit/taskpane/settings/useAnnouncement.test.tsx tests/unit/taskpane/shell/announcementContext.test.tsx`
  — passed (5 files, 76 tests: `xmlFunctionGlobals.test.ts` 22, `SemanticReview.test.tsx` 19, `SemanticStyle.test.tsx` 27, `useAnnouncement.test.tsx` 4, `announcementContext.test.tsx` 4; no failures, no skips).
- `npx vitest run tests/unit/taskpane/pages/PaneRouterLiveRegionMatrix.test.tsx tests/unit/taskpane/pages/PaneRouterAutoScan.test.tsx tests/unit/taskpane/pages/PaneRouterNoProfile.test.tsx tests/unit/taskpane/pages/PaneRouterProfileResolution.test.tsx tests/unit/taskpane/components/ProfileRecordSection.test.tsx tests/unit/taskpane/components/DebuggingPanel.test.tsx tests/unit/taskpane/components/consistencyReview.test.tsx tests/unit/taskpane/components/TrackedEditingSettingsSection.test.tsx tests/unit/taskpane/components/terminologyBulkAdd.test.tsx`
  — passed (9 files, 149 tests; no failures, no skips) as the related announcement-consumer regression check.
- `npm run typecheck` — passed (`tsc --noEmit`, no errors).
- `npm run lint` — passed (`eslint src tests --max-warnings 0`, zero warnings).
- `npm run format` — passed (all matched files use Prettier code style).
- `npm run validate` — passed (JSON/XML command identity, labels, and destinations match).
- `npm run docs:validate` — passed (157 Markdown files).
- `node scripts/check-build-artifacts.mjs` — passed (read-only guard; 18 hashed JavaScript assets; max JavaScript budget 737280 bytes). `scripts/check-build-artifacts.mjs` changed in its `ponytail:` comment only, so no webpack build (`npm run build:check`) was run in this pass.
- No new deferred observation was created; the S04/S17 best-effort persistence observation recorded above remains open and unchanged.
- No full `npm run verify` was run in this pass; no commit was created. S14 and batch B6 remain open pending senior re-review; S14-F09 remains an external Word-host limitation (ADR-0051); no host or release verification is claimed.

## B6/S14 close-out — senior re-verification verdict and closure

Final senior re-review verdict: **READY TO CLOSE — 0 Blockers, 0 Majors, 0
Minors, 3 optional Nits** (S14-U01, S14-U02, S14-U03). The re-review verified
S14-T01, S14-T02, and S14-T03, and confirmed S14-R01–R08 and S14-S01/S14-S02
remain intact.

S14 is **verified — closed at code level**. Batch B6 is **open**: the S14 half
is closed and S15 has not started. Next slice: S15 (taskpane UI/UX, theme and
accessibility).

### B6/S14 close-out disposition

| Finding | Severity | Status          | Summary                                                                                                                                                                                                                                                             | Verification outcome                                                                                         |
| ------- | -------- | --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| S14-U01 | Nit      | Fixed           | Extended the `ponytail:` note beside the tokenizer in `scripts/check-build-artifacts.mjs` to state that `{` is a block brace also when there is no preceding token (start of input), matching `startsBlockBrace()`. Comment-only change; tokenizer logic unchanged. | `npx vitest run tests/unit/scripts/xmlFunctionGlobals.test.ts` passed (22 tests).                            |
| S14-U02 | Nit      | Fixed           | Deleted the stray zero-byte untracked file named `'` at the repository root.                                                                                                                                                                                        | Before: `git status --porcelain` listed `?? '`; after: no `?? '` line remains and the file no longer exists. |
| S14-U03 | Nit      | Deferred to S16 | Test-strength observation: `useAnnouncement` test mocks drop controller identity stability, memoization is not directly pinned, and `announcementContext.test.tsx` has no rerender-without-message-change test.                                                     | Accepted optional nit — S16 (orchestrator decision; not implemented in this pass).                           |

### B6/S14 deferred observation and accepted optional nit

| Observation                                                                                                                                                                                                                                                                                                                                                         | Classification | Owner     | Tracking location                            | Status                                                                                                                                                | Notes                                                                                                                                                   |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- | --------- | -------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Best-effort persistence does not make review-decision storage failures observable: `setLocalStorage` catches and logs, `writeState` documents that failures are logged but never thrown, and Office `saveAsync` logs only. The S14-R02 overlay refusal therefore covers synchronous `saveReviewDecision` throws (missing session or schema), not storage rejection. | minor-deferred | S04 / S17 | `plans/systematic-codebase-review-ledger.md` | Closed by S17-F12 — docs/privacy-security.md Storage and docs/architecture.md now document the best-effort persistence contract; no behaviour change. | Confirmed in S17-F12; failures are logged, never thrown, and the asynchronous saveAsync write is awaited best-effort.                                   |
| `useAnnouncement` test mocks drop controller identity stability; memoization is not directly pinned; `announcementContext.test.tsx` has no rerender-without-message-change test.                                                                                                                                                                                    | optional nit   | S16       | `plans/systematic-codebase-review-ledger.md` | Accepted optional nit — S16                                                                                                                           | Non-PASS; orchestrator decision: accept and defer to S16; code inspection confirms the memoized controller behaviour and the test gap is not a blocker. |

External limitation and open observations:

- **S14-F09 (not closed — external Word-host gate)**: remains an external
  Word-host limitation under ADR-0051; not touched in this close-out and not
  closed.
- The S04/S17 best-effort persistence deferred observation recorded above
  remains open and unchanged.
- No host or release verification is claimed; the `word-host-evidence` gate
  remains open (ADR-0051).

Verification commands and outcomes:

- `npx vitest run tests/unit/scripts/xmlFunctionGlobals.test.ts` — passed
  (1 file, 22 tests; no failures, no skips).
- `npm run verify` — passed; `[toneforge-repository-v1] all stages passed.`
  - Stages passed in order: `typecheck`, `lint`, `format`, `secret-scan`,
    `docs`, `skills`, `test`, `coverage`, `build-artifacts`,
    `built-secret-scan`, `manifest`, `package`, `package-check`.
  - `typecheck`: `tsc --noEmit` passed.
  - `lint`: `eslint src tests --max-warnings 0` passed (zero warnings).
  - `format`: `prettier --check .` passed — all matched files use Prettier code
    style.
  - `secret-scan`: `Secret scan passed.`
  - `docs`: `Documentation link validation passed for 157 Markdown files.`
  - `skills`: all skill checks passed — 2 skill root(s) validated.
  - `test`: 275 test files passed, 4141 tests passed.
  - `coverage`: 275 test files passed, 4141 tests passed; all-files coverage
    93.42% statements, 83.76% branches, 95.42% functions, 93.42% lines (above
    the 80% gate).
  - `build-artifacts`: webpack production build succeeded;
    `Build artifact check passed: 18 hashed JavaScript assets; max JavaScript budget 737280 bytes.`
  - `built-secret-scan`: development and production bundles contain none of 5
    sentinel values.
  - `manifest`:
    `Manifest validation passed: JSON/XML command identity, labels, and destinations match.`
  - `package`:
    `Release staging created at build/release with local manifests.`
  - `package-check`:
    `Release package check passed: 7 required files and 18 content-hashed JavaScript bundles.`
  - Summary written to `build\verification\summary.json`; open external gates:
    `word-host-evidence`.
  - `npm run verify` includes build and manifest validation after the close-out
    edits.
- No commit was created; the working tree remains uncommitted.

## B6/S15 fix pass

Code fix pass: the first senior review of S15 (taskpane UI/UX, theme and
accessibility) returned **NOT READY** — **1 Blocker** (S15-F01), **2 Majors**
(S15-F02, S15-F03), **11 Minors** (S15-F04–S15-F14), and **2 Nits** (S15-U01,
S15-U02). All seventeen findings are implemented with minimal diffs, focused
tests, guard mutations, and docs/skills updates, **pending senior re-review**.
S15 is **not verified** and batch B6 remains open. No Word-host, visual, or
assistive-technology verification is claimed; the `word-host-evidence` gate
remains pending (ADR-0051). The pass is recorded in a conventional commit; no
existing commit was amended.

| Finding | Severity | Status                                 | Summary                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | Verification outcome                                                                                                                                                                                                                                                                                                       |
| ------- | -------- | -------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| S15-F01 | Blocker  | Implemented — pending senior re-review | `useToaster` now passes the shell owner-scoped `announce` callback as Fluent `Toaster`'s `announce` prop via `useShellAnnouncer`, so Fluent renders no second `AriaLive` region; `GovernancePolicySection` no longer calls `useShellAnnouncementOnChange(savedAt)`, so saving announces once through the toast/shell controller. ADR-0133 and `docs/accessibility.md` amended. `PaneRouterLiveRegionMatrix.test.tsx` now seeds a real governance policy and mounts the Governance editor, asserting exactly one `[aria-live="polite"]` (the shell region) and zero extra/assertive regions; `commonPrimitives.test.tsx` mounts the toaster without adding a live region; `GovernancePolicySection.test.tsx` and the matrix guard cover the editor. | `PaneRouterLiveRegionMatrix.test.tsx`, `commonPrimitives.test.tsx`, and `GovernancePolicySection.test.tsx` passed. Mutation probe: removing the `announce` prop made the matrix test fail with three `[aria-live]` regions (Fluent's assertive + polite plus shell); restored. `npm run docs:validate` passed.             |
| S15-F02 | Major    | Implemented — pending senior re-review | Added `useShellAnnouncer` in `src/taskpane/shell/announcementContext.tsx` with an owner-scoped pending announcement and unmount-only cleanup via a stable `controllerRef` (avoiding cancellation when controller identity changes). Switched direct `announce()` sites in `ConsistencyReviewProgress`, `ConsistencyReviewResults`, `ProfileRecordSection`, `DebuggingPanel`, and `PaneRouter` to it; `useRouteStatusAnnouncement` is owner-scoped too. Regression tests prove a pending progress announcement is cancelled on unmount/completion and the stale message never settles, and that late calls after unmount are ignored.                                                                                                               | `tests/unit/taskpane/shell/announcementContext.test.tsx`, `ConsistencyReview` component/page tests, `DebuggingPanel`, `ProfileRecordSection`, and `PaneRouter` tests passed. Mutation probe: restoring the old direct progress announcement pattern made the progress-unmount test fail (stale message settled); restored. |
| S15-F03 | Major    | Implemented — pending senior re-review | Rewrote the stale/overstated claims in `docs/accessibility.md` to match the current code: mixed Fluent/native controls, one polite shell live region, Toaster without a second region, `role="alert"` only on documented assertive states, heading levels h1–h4 with `ReviewModeCard` h2 titles, honest Form label/error caveats, and removal of the R12 diagnostics disclosure/focus-order claim. The document makes no AT, visual, or host verification claim.                                                                                                                                                                                                                                                                                   | `npm run docs:validate` and `npm run format` passed; document read against current components.                                                                                                                                                                                                                             |
| S15-F04 | Minor    | Implemented — pending senior re-review | Fixed heading-order skips: `ProfileSection` now renders its `DisclosurePanel` as an h2, `LlmConnectionSettings` adds an h2 "Role connections", `RedactionSettingsSection` promotes its h3 to h2, and `ReviewModeCard` titles render as `<Text as="h2">`. Added `tests/unit/taskpane/headingOrder.test.tsx` asserting no skipped heading levels for Home, LLM Settings, and Deterministic Style with no saved record.                                                                                                                                                                                                                                                                                                                               | `headingOrder.test.tsx`, `Home.test.tsx`, `LlmSettings.test.tsx`, and `DeterministicStyle.test.tsx` passed.                                                                                                                                                                                                                |
| S15-F05 | Minor    | Implemented — pending senior re-review | Reconciled `docs/ux-state-matrix.md`: the loading row now states visual busy text with no separate live region; provider rows describe the current role-aware connections, OpenRouter component, model picker, and gateway error states; the cancellation row states the settled page notice; orphaned rows gained a `## Apply, settings and shell states` heading and table header.                                                                                                                                                                                                                                                                                                                                                               | `npm run docs:validate` and `npm run format` passed.                                                                                                                                                                                                                                                                       |
| S15-F06 | Minor    | Implemented — pending senior re-review | Updated `docs/ui-copy-audit.md`: Approve → Accept, and removed the non-existent `FindingsList` reachability limitation.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | `npm run docs:validate` and `npm run format` passed.                                                                                                                                                                                                                                                                       |
| S15-F07 | Minor    | Implemented — pending senior re-review | Fixed `var(--tf-text-muted)` to `var(--tf-muted)` in `src/taskpane/taskpane.css`; extended `theme.test.ts` to parse the shared `:root` plus both theme blocks and assert every used `var(--tf-*)` is declared in each effective theme, and to scan taskpane TSX for colour literals (comments stripped).                                                                                                                                                                                                                                                                                                                                                                                                                                           | `theme.test.ts` passed. Mutation probes: an undeclared CSS variable and a TSX colour literal each failed the guard; restored.                                                                                                                                                                                              |
| S15-F08 | Minor    | Implemented — pending senior re-review | Deleted 33 unreferenced `.tf-*` legacy CSS classes; made the `noNewLegacyCss` extractor strip comments; regenerated `legacyCssAllowlist.json` from 116 to 83 entries while keeping the guard assertions valid.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | `noNewLegacyCss.test.ts` and `theme.test.ts` passed; `npm run format`, `lint`, and `typecheck` passed.                                                                                                                                                                                                                     |
| S15-F09 | Minor    | Implemented — pending senior re-review | Replaced hard-coded font sizes and heading overrides with the type-ramp tokens (`.tf-nav-panel-header h2`, `.tf-settings-section h2`, `.tf-button`, `.tf-input`, `.tf-sub`), and tokenized `Home.tsx`'s numeric `fontWeight: 600`. Extended `headingRamp.test.ts` and `inlineType.test.ts` to reject CSS font-size literals and heading font-size overrides; added `flex-wrap` to the nav panel header.                                                                                                                                                                                                                                                                                                                                            | `headingRamp.test.ts` and `inlineType.test.ts` passed. Mutation probes: a CSS font-size literal and a heading ramp override each failed the guards; restored.                                                                                                                                                              |
| S15-F10 | Minor    | Implemented — pending senior re-review | Deleted the unused `src/taskpane/shell/Section.tsx` and `src/taskpane/components/common/EmptyState.tsx` primitives, their tests, and their barrel exports. Repaired broken references in both skill roots, their references, and two historical plans, noting the removal as unused under S15-F10.                                                                                                                                                                                                                                                                                                                                                                                                                                                 | `shellPrimitives.test.tsx` and `commonPrimitives.test.tsx` passed; `npm run docs:validate` (157 Markdown files) and `npm run skills:validate` passed.                                                                                                                                                                      |
| S15-F11 | Minor    | Implemented — pending senior re-review | Moved the consistency-review cancellation partial-results message to page-level state in `ConsistencyReview.tsx` and passed it as `notice` to `AiReviewSection`, so it remains visible outside the unmounting progress component; cleared on a new preflight/start. Added a page-level cancellation notice test.                                                                                                                                                                                                                                                                                                                                                                                                                                   | `ConsistencyReview` page and component tests passed. Mutation probe: removing the page notice update made the cancellation notice test fail; restored.                                                                                                                                                                     |
| S15-F12 | Minor    | Implemented — pending senior re-review | Removed copy/route drift: "Deterministic Style Profile" → "Deterministic Style" in `ReviewWithoutProfile.tsx` and `setupStatus.ts`, updating the Home and no-profile tests.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | `Home.test.tsx`, `PaneRouterNoProfile.test.tsx`, and `setupStatus.test.ts` passed.                                                                                                                                                                                                                                         |
| S15-F13 | Minor    | Implemented — pending senior re-review | Tightened and mutation-verified the guards: `theme.test.ts` source colour scan, `accessibleNames.test.ts` now flags icon-delivered buttons without readable text, `responsive.test.ts` rejects `justify-content: space-between` selectors without wrapping, the live-region matrix covers the real Governance policy editor, and consistency cancellation has component and page tests. Each guard was deliberately broken with a temporary probe, observed to fail, and the probe removed.                                                                                                                                                                                                                                                        | Guard mutation checks confirmed failures for theme colour literal, undeclared CSS variable, responsive CSS/TSX, inline type, heading-ramp override, live-region matrix, progress cancellation, and page cancellation; all probes removed and the suite restored green.                                                     |
| S15-F14 | Minor    | Implemented — pending senior re-review | Removed overused `role="alert"` from the informational coverage-limitations text in `ConsistencyReviewResults.tsx` and the progress cancellation warning in `ConsistencyReviewProgress.tsx`; both are ordinary visible text (the settled page cancellation notice is spoken through the shell polite controller via S15-F15). Updated the affected tests to assert ordinary text and no alert role.                                                                                                                                                                                                                                                                                                                                                | `tests/unit/taskpane/components/consistencyReview.test.tsx` passed.                                                                                                                                                                                                                                                        |
| S15-U01 | Nit      | Implemented — pending senior re-review | Corrected the stale comment in `ConsistencyReviewResults.tsx` about the position span versus the shell announcement.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | `npm run lint` and `npm run typecheck` passed.                                                                                                                                                                                                                                                                             |
| S15-U02 | Nit      | Implemented — pending senior re-review | Made the `bootstrap.tsx` ErrorBoundary fallback actionable: it now gives a precise reload instruction ("close this task pane, then reopen ToneForge from the ribbon to reload the add-in."), uses an `alert` main region with a `<strong>` title, adds no native button (preserving `nativeFieldMarkers.test.ts`), and relies on no unthemed heading.                                                                                                                                                                                                                                                                                                                                                                                              | `nativeFieldMarkers.test.ts` passed.                                                                                                                                                                                                                                                                                       |

Verification commands and outcomes:

- `npx vitest run tests/unit/taskpane tests/unit/architecture` — passed (92
  files, 1192 tests; no failures, no skips).
- `npm run lint` — passed (`eslint src tests --max-warnings 0`, zero warnings).
- `npm run typecheck` — passed (`tsc --noEmit`, no errors).
- `npm run format` — passed (all matched files use Prettier code style).
- `npm run validate` — passed (JSON/XML command identity, labels, and
  destinations match).
- `npm run docs:validate` — passed (157 Markdown files).
- `npm run skills:validate` — passed (both skill roots validated; content
  matches across roots).
- `npm run build:check` — passed (webpack production build succeeded; 18 hashed
  JavaScript assets; max JavaScript budget 737280 bytes).
- Guard mutation checks were run with temporary probes and reverted; no probe
  or backup files remain in the working tree.
- `npm run host:matrix` was not run. S15 remains **open** pending senior
  re-review; batch B6 remains open. No Word-host, visual,
  assistive-technology, or release verification is claimed; the
  `word-host-evidence` gate remains pending (ADR-0051).

## B6/S15 second fix pass (S15-F15–F17, S15-U03)

Senior re-review of commit `6c4dd399` returned **NOT READY** — **0 Blockers**,
**1 Major** (S15-F15), **2 Minors** (S15-F16, S15-F17), and **1 Nit**
(S15-U03). All four are implemented minimally with focused tests and docs
updates, **pending senior re-review**. S15 is **not verified** and batch B6
remains open. No Word-host, visual, or assistive-technology verification is
claimed; the `word-host-evidence` gate remains pending (ADR-0051). The pass is
recorded in a new conventional commit; no existing commit was amended.

| Finding | Severity | Status                                 | Summary                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | Verification outcome                                                                                                                                                                                                                                                                   |
| ------- | -------- | -------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| S15-F15 | Major    | Implemented — pending senior re-review | `ConsistencyReview.tsx` now routes the settled cancellation `notice` through the shell polite controller with `useShellAnnouncementOnChange(notice)`, so the visible plain-text notice in `AiReviewSection` is announced once without a `role="alert"`. `ConsistencyReviewProgress` still announces only its progress message; its pending announcement is cancelled on unmount, so the settled notice is the single cancellation announcement. Added a test under `AnnouncementProvider` asserting the one shell region receives the cancellation notice while the visible notice has no alert role, plus an `AiReviewSection` test that a settled notice is plain text with no alert role. Corrected the S15-F14 ledger wording to name the settled page notice as the announced path. | `tests/unit/taskpane/pages/ConsistencyReview.test.tsx`, `tests/unit/taskpane/components/AiReviewSection.test.tsx`, and `tests/unit/taskpane/components/consistencyReview.test.tsx` passed; `npx vitest run tests/unit/taskpane tests/unit/architecture` passed (92 files, 1193 tests). |
| S15-F16 | Minor    | Implemented — pending senior re-review | Rewrote the verification passages in `docs/accessibility.md` and `docs/manual-verification.md` to describe the actual gates — component/unit tests plus source-scanning guard tests — and state that no `jsx-a11y` plugin is installed and lint does not check JSX accessibility. Manual screen-reader and Word-host evidence remains open. Corrected the remaining historical `jsx-a11y` mentions in `plans/stages-07-11-plan.md`. No dependency added.                                                                                                                                                                                                                                                                                                                                 | `npm run docs:validate` and `npm run format` passed; repository grep confirms no remaining `jsx-a11y` claim outside generated/dependency content.                                                                                                                                      |
| S15-F17 | Minor    | Implemented — pending senior re-review | Removed the dead `Section` branch from `tests/unit/taskpane/copy/sectionCopy.test.ts` so the AST scan resolves `SettingsSectionCard` descriptions only while registry budget/reference checks remain intact; updated `docs/ui-copy-audit.md` to reference `SettingsSectionCard` rather than the deleted `Section` primitive; corrected `docs/manual-verification.md` to say "Deterministic Style" instead of "Deterministic Style Profile".                                                                                                                                                                                                                                                                                                                                              | `sectionCopy.test.ts` and the full `tests/unit/taskpane` + `tests/unit/architecture` run passed; `npm run docs:validate` passed.                                                                                                                                                       |
| S15-U03 | Nit      | Implemented — pending senior re-review | Corrected the S15-F08 ledger row to record 33 deleted unreferenced `.tf-*` legacy CSS classes (116 → 83 allowlist entries), matching the allowlist diff.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | Ledger-only wording correction; no code change.                                                                                                                                                                                                                                        |

Verification commands and outcomes:

- `npx vitest run tests/unit/taskpane tests/unit/architecture` — passed (92
  files, 1193 tests; no failures, no skips).
- `npm run lint` — passed (`eslint src tests --max-warnings 0`, zero warnings).
- `npm run typecheck` — passed (`tsc --noEmit`, no errors).
- `npm run format` — passed (all matched files use Prettier code style).
- `npm run validate` — passed (JSON/XML command identity, labels, and
  destinations match).
- `npm run docs:validate` — passed.
- `npm run skills:validate` — passed (both skill roots validated; content
  matches across roots).
- `npm run host:matrix` was not run. S15 remains **open** pending senior
  re-review; batch B6 remains open. No Word-host, visual,
  assistive-technology, or release verification is claimed; the
  `word-host-evidence` gate remains pending (ADR-0051).

## B6/S15 close-out — senior re-verification verdict and closure

Final read-only senior re-review verdict on commit
`26783846e6a83e358d5a21a8d95aa80ebe847c9e` (`fix(ui): apply s15 second
accessibility and docs fix pass`): **READY TO CLOSE for S15 at code level** —
**0 Blockers, 0 Majors, 1 new docs-only Minor (S15-F18), 0 Nits**.

Verified in that re-review: S15-F15, S15-F16, S15-F17 and S15-U03 are fixed;
S15-F01–S15-F14 and S15-U01–S15-U02 remain verified. No regressions to the S14
concerns were found (single polite live region, Toaster with no internal
`AriaLive`, owner-scoped announcements, assertive errors not routed through the
polite region, `LoadingState` visual-only, `CoverageBanner`/`PaneHeader`
unchanged, module boundaries intact, docs truthful).

S15-F18 (Minor, docs-only, non-blocking) was fixed in this close-out pass, so
S15 open-finding counts are now **0 Blockers, 0 Majors, 0 Minors, 0 Nits**.
S15 is **verified — closed at code level**; batch B6 (S14 + S15) is **closed at
code level**. External gates remain open: `word-host-evidence` remains pending
(ADR-0051); the host matrix recorded state remains 4 hosts, 0 fully passing (not
re-run in this close-out); visual, assistive-technology and real Word-host
evidence remain external and are never recorded as PASS. S14-F09 remains an
external Word-host limitation under ADR-0051 (not closed). The full
`npm run verify` graph passed all automated stages with `word-host-evidence`
still open; a green automated run is not a release.

### B6/S15 close-out finding S15-F18 (plan §6 format)

```text
Finding ID: S15-F18
Title: Stale Section primitive references remain after its S15-F10 removal
Severity: minor
System: S15 — Taskpane UI/UX, theme and accessibility
Owner system / affected systems: S15 / S15, S17
Evidence:
  - plans/taskpane-modern-ux-refactor-plan.md — §2 landed-copy wording (~line 514) and §6 regression-protection wording (~line 883) still named `Section`/`SettingsSectionCard`
  - ROADMAP.md — P2 shared-primitives row (~line 249) still listed `Section`
  - docs/project-state.md — Unified Fluent v9 UX migration row (~line 42) still listed `Section` among shared primitives
  - src/taskpane/shell/Section.tsx was deleted under S15-F10; the Section AST branch in tests/unit/taskpane/copy/sectionCopy.test.ts was removed under S15-F17
Violated invariant: docs alignment and truthfulness of claims; stale primitive references contradict the recorded S15-F10 removal
Impact: documentation and status drift only; no runtime, safety, privacy, or accessibility behaviour affected
Recommendation: remove `Section` from the scan wording and current shared-primitive lists
Fix class: docs
Verification after fix: npm run docs:validate and npm run format pass; the named plan/ROADMAP/project-state locations no longer name `Section` as a current primitive or scan target
Re-review required: no (docs-only minor; senior re-review returned READY TO CLOSE with this fix non-blocking)
```

### B6/S15 close-out disposition

| Finding | Severity | Status                                             | Summary                                                                                                                                                                               | Verification outcome                                                                   |
| ------- | -------- | -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| S15-F15 | Major    | Verified — fixed by senior re-review on `26783846` | Cancellation notice routed through the shell polite controller with `useShellAnnouncementOnChange(notice)`; visible notice is plain text with no `role="alert"`.                      | Read-only senior re-review verified the fix; S15-F15 is closed.                        |
| S15-F16 | Minor    | Verified — fixed by senior re-review on `26783846` | Verification passages in `docs/accessibility.md` and `docs/manual-verification.md` now describe actual gates; no `jsx-a11y` claim; no dependency added.                               | Read-only senior re-review verified the fix; S15-F16 is closed.                        |
| S15-F17 | Minor    | Verified — fixed by senior re-review on `26783846` | Dead `Section` AST branch removed from `sectionCopy.test.ts`; `docs/ui-copy-audit.md` and `docs/manual-verification.md` corrected.                                                    | Read-only senior re-review verified the fix; S15-F17 is closed.                        |
| S15-U03 | Nit      | Verified — fixed by senior re-review on `26783846` | S15-F08 ledger row corrected to 33 deleted unreferenced `.tf-*` legacy classes (116 → 83 allowlist entries).                                                                          | Read-only senior re-review verified the ledger-only correction; S15-U03 is closed.     |
| S15-F18 | Minor    | Fixed in this close-out                            | Removed stale `Section` primitive references from `plans/taskpane-modern-ux-refactor-plan.md` (~lines 514 and 883), `ROADMAP.md` (~line 249), and `docs/project-state.md` (~line 42). | `npm run docs:validate`, `npm run format`, and the full `npm run verify` graph passed. |

S15-F01–S15-F14 and S15-U01–S15-U02 remain verified; no S15 findings remain
open. The close-out is recorded in a single conventional commit; commit
`26783846` was not amended and nothing was pushed.

Verification commands and outcomes:

- `npm run verify` — passed the `toneforge-repository-v1` graph in order:
  `typecheck`, `lint`, `format`, `secret-scan`, `docs`, `skills`, `test`,
  `coverage`, `build-artifacts`, `built-secret-scan`, `manifest`, `package`,
  `package-check`.
- Open external gates reported by the graph: `word-host-evidence` — **pending**
  (satisfied only by a human in a real Word host, never automated).
- `npm run host:matrix` was not run in this close-out; the recorded state
  remains 4 hosts, 0 fully passing.
- Truthfulness note: automated stages passed, but a green automated run is not
  a release claim. Visual, assistive-technology, and real Word-host evidence
  remain external and are not recorded as PASS.

### B6/S15 close-out follow-up — S15-U04

Senior re-verification of the `c4bfd889` close-out returned **READY TO CLOSE
for S15 / batch B6 at code level** with **0 Blockers, 0 Majors, 0 Minors, and
1 optional docs-only Nit (S15-U04)**, explicitly non-blocking; re-review was
not required. S15-U04 is fixed in this follow-up, so S15 open-finding counts
remain **0 Blockers, 0 Majors, 0 Minors, 0 Nits**.

#### B6/S15 close-out follow-up finding S15-U04 (plan §6 format)

```text
Finding ID: S15-U04
Title: Plan §3 still names the removed Section primitive in the present tense
Severity: nit (optional, docs-only, non-blocking)
System: S15 — Taskpane UI/UX, theme and accessibility
Owner system / affected systems: S15 / S15
Evidence:
  - plans/taskpane-modern-ux-refactor-plan.md — §3 "Design language to adopt" (~line 194) read "Every page is a `PageContainer` of `Section`s. A `Section` owns an optional divider..." as present primitives
  - src/taskpane/shell/Section.tsx was deleted under S15-F10; plan lines ~52 and ~543 already annotate that removal
  - Senior re-review of c4bfd889 returned READY TO CLOSE with 0 Blockers / 0 Majors / 0 Minors / 1 optional docs-only Nit (S15-U04), non-blocking, re-review not required
Violated invariant: docs alignment and truthfulness of claims; the design-language section named a removed primitive as if it still existed
Impact: documentation drift only; no runtime, safety, privacy, or accessibility behaviour affected
Recommendation: add a past-tense or removal parenthetical at line ~194 matching the S15-F10 treatment at lines 52 and 543
Fix class: docs
Verification after fix: npm run docs:validate and npm run format pass; plan §3 no longer names `Section` as a present primitive
Re-review required: no (optional docs-only nit; senior re-review explicitly did not require it)
```

#### B6/S15 close-out follow-up disposition

| Finding | Severity | Status                  | Summary                                                                                                                         | Verification outcome                                                                   |
| ------- | -------- | ----------------------- | ------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| S15-U04 | Nit      | Fixed in this follow-up | Updated plan §3 to record that the shared `Section` primitive was later removed as unused (S15-F10), matching lines 52 and 543. | `npm run docs:validate`, `npm run format`, and the full `npm run verify` graph passed. |

S15-U04 was docs-only and non-blocking; no re-review was required. The
`26783846` verified-fix commit and the `c4bfd889` close-out commit were not
amended, and nothing was pushed.

External gates remain unchanged: `word-host-evidence` remains **pending**
(ADR-0051); the host matrix recorded state remains 4 hosts, 0 fully passing
(`npm run host:matrix` was not run); visual, assistive-technology, and real
Word-host evidence remain external and are never recorded as PASS. No visual,
AT, or host PASS is claimed. Automated verification passed, but a green
automated run is not a release.

Verification commands and outcomes:

- `npm run verify` — passed the `toneforge-repository-v1` graph in order:
  `typecheck`, `lint`, `format`, `secret-scan`, `docs`, `skills`, `test`,
  `coverage`, `build-artifacts`, `built-secret-scan`, `manifest`, `package`,
  `package-check`.
- `npm run host:matrix` was not run.

## B7/S16 close-out — senior re-verification verdict and closure

S16 (test infrastructure, coverage, fixtures, guards) had a senior-reviewer
discovery pass producing 17 findings (S16-F01–S16-F17: 4 Major, 13 Minor; 0
Blocker). The fix pass was committed as
`6df9973fe5da8ea113cd526f337416fb16700717` (`test: close test infrastructure and
coverage findings`; parent `d441e00`). A read-only senior re-review of that
commit returned **Approve with changes (documentation/truthfulness nits only) —
0 Blockers, 0 Majors; all S16-F01–S16-F17 closed**, raising two new minor
documentation nits (S16-F18, S16-F19) and hygiene nits. S16 is **closed at code
level** by `6df9973`; batch B7 is **in progress** with S17 next.

### B7/S16 findings S16-F01–S16-F17 (original discovery IDs)

| Finding | Severity | Status                         | Location / fix summary                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | Verification after fix                                                                                                                   |
| ------- | -------- | ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| S16-F01 | Major    | Closed                         | `src/analysis/consistency/decision/systemOne/SystemOneResponseMapper.ts:78-126` — malformed-answer and confidence-clamp validation branches (and malformed response handling) were untested. Added tests in `tests/unit/analysis/consistency/decision/systemOne/SystemOneResponseMapper.test.ts`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | 10 tests; mapper measured 100/100/100/100 (statements/branches/functions/lines). Verified by senior re-review; closed.                   |
| S16-F02 | Major    | Closed                         | `src/core/domain/ReviewRequest.ts:10-31` — schema defaults and the `superRefine` reserved-operation gate were untested. Added `tests/unit/core/domain/ReviewRequest.test.ts` (11 tests incl. `it.each` invalid rows and rejection of `"future_document_consistency_review"`).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | File measured 100/100/100/100. Verified by senior re-review; closed.                                                                     |
| S16-F03 | Major    | Closed                         | `tests/unit/architecture/variadicLoadGuard.test.ts` had a weak line-regex scan, the vacuous `expect(permissive.length).toBeGreaterThan(0)`, and permissive `tests/setup.ts` doubles. Replaced with a TypeScript Compiler API AST scan (`variadicLoads`, `isLoadCallee`, `bareLoadDoubleFiles`), probe tests (multi-line, spread, element access, commented-out, array literal, benign cases), an `src` scan, and an explicit sorted 14-entry `PERMISSIVE_DOUBLE_ALLOWLIST` with an exact-equality assertion; `PaneRouterProfileResolution.test.tsx` is correctly excluded from the allowlist. (See S16-F19 for the corrected narrative of the allowlist change.)                                                                                                                                                                                                                                                                                                                                                                                                                                            | 4 tests. Verified by senior re-review; closed.                                                                                           |
| S16-F04 | Major    | Closed (documented limitation) | `src/analysis/consistency/decision/deterministicEvaluationResolver.ts:996-1004, 1006-1020, 1050-1100` — gates and consistent-scope classification were insufficiently tested. Added `tests/unit/analysis/consistency/comparison.test.ts` (34 tests: focused gate/classify cases, C10 `all-questions-answered-no-conflict`, documented that gate 8 `insufficient-evidence` at :996 shadows gate 9 `unresolved-source-evidence` at :1006 in C2, the only profile listing it at `src/analysis/consistency/comparison/evaluationProfiles.ts:122`). **Documented limitation:** the file still measures 78.04% lines / 60.14% branches / 100% functions / 78.04% statements because the remaining uncovered lines are the shadowed/unreachable gate 9; the intended file-level target (≥85% lines / ≥75% branches) was **NOT reached** and the re-reviewer accepted the explanation. Recorded as a documented limitation (shadowed gate), not as target met.                                                                                                                                                      | 34 tests; remaining uncovered lines are the shadowed gate 9; re-reviewer accepted the explanation. Verified by senior re-review; closed. |
| S16-F05 | Minor    | Closed                         | `terminologyText.ts:52-89` was untested. Added `tests/unit/taskpane/settings/terminologyText.test.ts` (18 tests). The file is outside the coverage `include` list by design (`src/taskpane/**` excluded, consistent with `toneforge-testing` and `ROADMAP.md:164`).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | 18 tests. Verified by senior re-review; closed.                                                                                          |
| S16-F06 | Minor    | Closed                         | `tests/fixtures/sampleDocs.ts` had stale fields/message and an unused `SAMPLE_PARAGRAPHS`. `SAMPLE_PROFILE` now parses through `StyleProfileSchema.parse`, stale `preferredTerminology`/`bannedTerms` removed, and em-dash wording aligned with `src/core/domain/StyleProfile.ts:56`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | Fixture tests pass. Verified by senior re-review; closed (hygiene nit on `SAMPLE_PARAGRAPHS` handled in this close-out).                 |
| S16-F07 | Minor    | Closed                         | `tests/helpers/homePage.ts` hard-coded a 5000 ms `HOME_TIMEOUT`. Removed; `waitFor` now uses the configured timeout.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | Query-timeout tests pass. Verified by senior re-review; closed.                                                                          |
| S16-F08 | Minor    | Closed                         | `tests/setup.ts` lacked cross-test isolation (localStorage, `Office`, `Word`). `tests/setup.ts` now clears `ToneForge.` localStorage keys and restores `Office`/`Word` in `afterEach`; added `tests/unit/setupIsolation.test.ts` (2 tests proving isolation and default fetch rejection); `tests/integration/semanticReviewApply.test.ts` and `tests/unit/word/officeLoadContract.test.ts` capture/restore doubles.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | 2 new isolation tests plus affected files pass. Verified by senior re-review; closed.                                                    |
| S16-F09 | Minor    | Closed                         | `tests/setup.ts` fetch mock passed unmatched URLs through to the real network. The default fetch mock now rejects unmatched URLs ("Unexpected network request in tests"); opt-in `__toneforgeAllowRealFetch` is cleared per test.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | Isolation test covers default fetch rejection. Verified by senior re-review; closed.                                                     |
| S16-F10 | Minor    | Closed                         | `scripts/check-secrets.mjs` patterns were untested. Added `tests/unit/scripts/checkSecrets.test.ts` (9 tests spawning the real script against a temp fixture root: clean fixture plus eight secret patterns); script unchanged.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | 9 tests. Verified by senior re-review; closed.                                                                                           |
| S16-F11 | Minor    | Closed                         | The explicit-normalised assertion was missing. Added coverage in `tests/unit/analysis/consistency/normalisation.test.ts` (35 tests: explicit normalised quantity, `quantityKey` equivalence/inequivalence).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | 35 tests. Verified by senior re-review; closed.                                                                                          |
| S16-F12 | Minor    | Closed                         | Post-gate conflict override integration was untested. Covered via the alternative deterministic path: `tests/unit/analysis/consistency/engine.test.ts` "deterministic conflict resolution" block (new test at line 451 proving a C2 conflict resolves as `D-CONFLICT` / `substantive-conflict-proven` with `gated: 0`, `decisionAdjudicated: 0`, `modelAdjudicated: 0`; existing `outcomeForGateOverride` mapping test retained at line 638; 35 tests). **Benign-unreachability ruling recorded:** `src/analysis/consistency/decision/DecisionPlanCompiler.ts:308` filters `state === "unresolved"`, :348–:360 compile plan questions only from `state.unresolvedQuestions`, `answerEQuestions` asserts answers and unresolved partition the E-questions disjointly, and the mismatch loop in `src/analysis/consistency/comparison/hardGates.ts:72` builds both sides in failure-then-reversal order, so it finds no common question; therefore `postGateResult.accept === false` at `src/analysis/consistency/indexedEngine.ts:828` is production-unreachable. Ruled benign defensive code, no new defect. | 35 tests. Verified by senior re-review; closed.                                                                                          |
| S16-F13 | Minor    | Closed                         | Preflight negative assertions were missing. Added negative copy assertions `/Temporary on this device/i` and `/7 days/i` in `tests/unit/taskpane/components/consistencyReview.test.tsx`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | 31 tests. Verified by senior re-review; closed.                                                                                          |
| S16-F14 | Minor    | Closed                         | Announcement identity/stability and rerender-unchanged-message behaviour were untested. Added tests in `tests/unit/taskpane/settings/useAnnouncement.test.tsx` (6 tests) and `tests/unit/taskpane/shell/announcementContext.test.tsx` (8 tests).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | 6 + 8 tests. Verified by senior re-review; closed.                                                                                       |
| S16-F15 | Minor    | Closed                         | Narrowed formatting findings were not pinned to the examined table. Added examined-table narrowing in `tests/unit/analysis/deterministic/deterministicReviewEngine.test.ts` — only `table-1` findings, none for `table-2`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | 34 tests. Verified by senior re-review; closed.                                                                                          |
| S16-F16 | Minor    | Closed                         | Gateway adapter timeout-retryable and `AbortSignal.any` fallback were untested. Added `tests/unit/ai/providers/providerAdapters.test.ts` (29 tests: timeout-retry, caller-abort non-retryable, `AbortSignal.any` fallback with fake timers).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | 29 tests. Verified by senior re-review; closed.                                                                                          |
| S16-F17 | Minor    | Closed                         | The `documentReader` second-sync rejection fallback was untested. Added `tests/unit/word/documentReader.test.ts` coverage.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | 22 tests. Verified by senior re-review; closed.                                                                                          |

### B7/S16 re-review findings S16-F18 and S16-F19 (plan §6 format)

```text
Finding ID: S16-F18
Title: Fix-pass narrative understated the test count and quoted a stale baseline
Severity: minor (documentation/truthfulness, non-blocking)
System: S16 — Test infrastructure, coverage, fixtures, guards
Owner system / affected systems: S16 / S16, S17
Scope: the S16 fix-pass narrative baseline and test-count figures; the stale `toneforge-testing` skill baseline is S17-owned and is not edited here
Evidence:
  - The fix-pass narrative quoted "3500+" tests and a "255 files / 3473 tests / 92.44% lines" baseline that belonged to the stale `toneforge-testing` skill doc, not to d441e00
  - The re-reviewer's fresh `npm run test:coverage` (exit 0) measured 279 test files, 4209 tests, 93.72% statements, 84.14% branches, 95.67% functions, 93.72% lines
  - `vitest.config.ts` thresholds remain 80/80/80/80 with no per-directory overrides and `src/taskpane/**` outside `include` by design
Violated invariant: recorded verification and baseline figures must match the command that produced them (docs truthfulness)
Impact: documentation truthfulness only; no runtime, test, or coverage behaviour affected
Recommendation: record the measured 279 test files / 4209 tests / 93.72% statements / 84.14% branches / 95.67% functions / 93.72% lines baseline
Fix class: docs
Fix commit: this close-out commit (parent 6df9973)
Verification after fix: figures match the re-reviewer's fresh `npm run test:coverage` (exit 0) and the full close-out `npm run verify`
Re-review verdict: corrected in this close-out; documentation nit only, re-review not required
```

```text
Finding ID: S16-F19
Title: Narrative inaccurately described the architecture-guard allowlist change as "15→14 dropping a stale entry"
Severity: minor (documentation/truthfulness, non-blocking)
System: S16 — Test infrastructure, coverage, fixtures, guards
Owner system / affected systems: S16 / S16
Scope: the S16-F03 narrative describing the `tests/unit/architecture/variadicLoadGuard.test.ts` allowlist change
Evidence:
  - The prior guard at d441e00 had NO `PERMISSIVE_DOUBLE_ALLOWLIST` and NO count assertion; it used the regex `/load: vi\.fn\(\)/` with `expect(permissive.length).toBeGreaterThan(0)`
  - That regex matched `reload: vi.fn()` (Ful) at `tests/unit/taskpane/pages/PaneRouterProfileResolution.test.tsx:17`
  - HEAD introduces an explicit sorted 14-file `PERMISSIVE_DOUBLE_ALLOWLIST` with an exact-equality assertion (strictly stronger); `PaneRouterProfileResolution.test.tsx` is correctly excluded
Violated invariant: recorded change narrative must match the diff between the parent and the fix commit (docs truthfulness)
Impact: documentation truthfulness only; no guard or test behaviour affected
Recommendation: record the allowlist as a new strict 14-file exact-equality guard introduced in 6df9973, not a 15→14 drop
Fix class: docs
Fix commit: this close-out commit (parent 6df9973)
Verification after fix: `tests/unit/architecture/variadicLoadGuard.test.ts` passes with the sorted 14-entry allowlist and exact-equality assertion; narrative matches the guard
Re-review verdict: corrected in this close-out; documentation nit only, re-review not required
```

### B7/S16 close-out disposition

| Finding | Severity     | Status                  | Summary                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | Verification outcome                                                                                                             |
| ------- | ------------ | ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------- |
| S16-F18 | Minor (docs) | Fixed in this close-out | Replaced the "3500+" count and the stale skill-doc baseline (255 files / 3473 tests / 92.44% lines) with the re-reviewer's measured **279 test files, 4209 tests, 93.72% statements, 84.14% branches, 95.67% functions, 93.72% lines**; thresholds remain 80/80/80/80 with no per-directory overrides and `src/taskpane/**` outside `include` by design.                                                                                                                                                                             | Figures match the re-reviewer's fresh `npm run test:coverage` (exit 0) and the close-out `npm run verify`; docs validate passes. |
| S16-F19 | Minor (docs) | Fixed in this close-out | Corrected the allowlist narrative: the prior guard at `d441e00` had no `PERMISSIVE_DOUBLE_ALLOWLIST` and no count assertion; it used the regex `/load: vi\.fn\(\)/` with `expect(permissive.length).toBeGreaterThan(0)`, which matched `reload: vi.fn()` (Ful) at `tests/unit/taskpane/pages/PaneRouterProfileResolution.test.tsx:17`. HEAD introduces the explicit sorted 14-file `PERMISSIVE_DOUBLE_ALLOWLIST` with an exact-equality assertion (strictly stronger); `PaneRouterProfileResolution.test.tsx` is correctly excluded. | `tests/unit/architecture/variadicLoadGuard.test.ts` passes; narrative matches the guard.                                         |

S16-F01–S16-F17 remain closed; no S16 findings remain open.

Test-hygiene nits fixed in this close-out (no test-logic change; test counts
unchanged):

- `tests/unit/analysis/consistency/comparison.test.ts`: removed the `ponytail:`
  prefix from the `evidenceLess` helper comment. The repository reserves
  `ponytail:` for deliberate simplifications with a named ceiling and upgrade
  path, so the comment is now an ordinary comment.
- `tests/fixtures/sampleDocs.ts`: `SAMPLE_PARAGRAPHS` had no external consumer
  (`git grep SAMPLE_PARAGRAPHS` matched only its own declaration and the
  `SAMPLE_TEXT` join in the same file), so the `export` keyword was dropped.
  `SAMPLE_TEXT` remains exported.
- Prettier was run only on the files changed in this close-out.

Verification of S16-F01–S16-F17 on `6df9973` (read-only senior re-review):

- `6df9973` changed 20 files (1036 insertions, 98 deletions), all under
  `tests/`; no `src/`, `scripts/`, `package.json`, `package-lock.json`,
  `vitest.config.ts`, or `commitlint.config.cjs` changes; no deleted files; no
  `.only`/`.skip`/`.todo`; no new dependencies.
- Re-reviewer ran the 17 changed/new test files (301 tests, 8.00 s pass),
  `npx tsc --noEmit`, ESLint `--max-warnings 0`, and Prettier check — all pass.
- Pre-existing sub-80% files (`deterministicEvaluationResolver.ts`,
  `commands.ts`, `diagnostics.ts`, `sourceLocator.ts`) are outside this
  test-only pass and were not changed.
- Re-reviewer's fresh `npm run test:coverage` (exit 0): **279 test files, 4209
  tests, 93.72% statements, 84.14% branches, 95.67% functions, 93.72% lines**;
  thresholds in `vitest.config.ts` remain 80/80/80/80 with no per-directory
  overrides and `src/taskpane/**` outside `include` by design.

### B7/S16 deferred / S17-owned observations

| Observation                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | Classification | Owner | Tracking location                            | Status           | Notes                                                                                                                                       |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- | ----- | -------------------------------------------- | ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Timeout and baseline reconciliation: the `toneforge-testing` skill's `tests/setup.ts:15` "to 20 s" claim was **correct** (`tests/setup.ts:15` is `asyncUtilTimeout: 20_000`); the stale items were the skill's `vitest.config.ts:43` citation (now `:49`) and the `vitest.config.ts` comment `asyncUtilTimeout (10s)` (now 20s), plus the baseline (255 files / 3 473 tests / 92.44% lines -> 279 files / 4 209 tests / 93.72% lines, 84.14% branches, 95.67% functions), in both `.roo/skills/toneforge-testing/SKILL.md` and `.cline/skills/toneforge-testing/SKILL.md`. This row originally inverted the claim and the config state. | minor-deferred | S17   | `plans/systematic-codebase-review-ledger.md` | Fixed in S17-F05 | Corrected the baseline and `vitest.config.ts` citation in both skill roots, the config/setup comments, and this row's inverted disposition. |

Verification commands and outcomes (close-out):

- `npm run verify` — passed the `toneforge-repository-v1` graph in order:
  `typecheck`, `lint`, `format`, `secret-scan`, `docs`, `skills`, `test`,
  `coverage`, `build-artifacts`, `built-secret-scan`, `manifest`, `package`,
  `package-check`.
- Open external gates reported by the graph: `word-host-evidence` — **pending**
  (satisfied only by a human in a real Word host, never automated; ADR-0051).
- `npm run host:matrix` and `npm run release:check` were not run in this
  close-out; the recorded state remains 4 hosts, 0 fully passing
  (`build/verification/host-matrix.md`), and `release:check` remains blocked.
- Truthfulness note: automated stages passed, but a green automated run is not
  a release claim. Visual, assistive-technology, and real Word-host evidence
  remain external and are not recorded as PASS.
- The close-out is recorded in a single conventional commit with parent
  `6df9973`; `6df9973` was not amended and nothing was pushed.

## B7/S17 close-out — senior re-verification verdict and closure

S17 (documentation, ADR, privacy and status truth reconciliation; scope defined
in `plans/systematic-codebase-review-plan.md` — `ROADMAP.md` status, supporting
docs, ADRs, plans, README, both skill roots, and the docs/skills validators) had
a read-only senior-reviewer discovery pass producing 12 findings (S17-F01–S17-F12:
1 Major, 11 Minor; 0 Blocker). The docs-only fix pass was committed as
`deaca8e4d5f819267709c79d97554dbae2cd5db9` (`docs: reconcile s17 documentation,
adr and status truth`; parent `9d7e4b4`, 28 files changed); `npm run verify`
passed on that commit. A read-only senior re-verification of `deaca8e` returned
**ACCEPT WITH MINOR NOTES — 0 Blockers, 0 Majors; all S17-F01–S17-F12 closed**,
raising four non-blocking residuals (S17-F13, S17-F14, S17-F15 Minor; S17-F16
Nit). All four are fixed in this close-out pass, so S17 open-finding counts are
now **0 Blockers, 0 Majors, 0 Minors, 0 Nits**. S17 is **closed at code level**
by `deaca8e` and the S17 close-out commit; batch B7 is **closed at code level**.

### B7/S17 findings S17-F01–S17-F12 (original discovery IDs)

| Finding | Severity | Status           | Title and location / fix summary                                                                                                                                                                                                                                                     | Verification after fix                                                                                                          |
| ------- | -------- | ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------- |
| S17-F01 | Major    | Fixed in deaca8e | Privacy doc says API keys are "not accepted by the Settings form" and omits the OpenRouter transient key path. Corrected the credentials wording and added the ADR-0050 OpenRouter transient-key bullet in `docs/privacy-security.md`.                                               | Verified closed by the read-only senior re-verification of `deaca8e`.                                                           |
| S17-F02 | Minor    | Fixed in deaca8e | ROADMAP and project-state quote superseded test counts and coverage figures. Updated to 279 files / 4209 tests / 93.72% lines and statements / 84.14% branches / 95.67% functions, keeping the dated earlier measurement as history.                                                 | Verified closed by the read-only senior re-verification of `deaca8e`.                                                           |
| S17-F03 | Minor    | Fixed in deaca8e | ROADMAP still claims spot/full-document consent settings exist and counts six skills. Privacy gate now states the two independent consents with retired flags migration-only; Stage 03 evidence now states 11 canonical skills in both roots.                                        | Verified closed by the read-only senior re-verification of `deaca8e`; the residual Data handling bullets were filed as S17-F13. |
| S17-F04 | Minor    | Fixed in deaca8e | Architecture still calls provider/C1-C10 planned and spot/full review active; project-state says "Fluent v8 dashboard". Architecture now marks Phases 1–5 delivered, Phase 6 HELD, the semantic review engine consumer, and the two-consent model; project-state says Fluent v9.     | Verified closed by the read-only senior re-verification of `deaca8e`.                                                           |
| S17-F05 | Minor    | Fixed in deaca8e | toneforge-testing baseline is stale; vitest.config.ts line citation stale; "20 s" timeout claim is correct. Both skill roots updated to the measured baseline, citation corrected to `vitest.config.ts:49`, and the `vitest.config.ts:46` and `tests/setup.ts:8` comments corrected. | Verified closed by the read-only senior re-verification of `deaca8e`.                                                           |
| S17-F06 | Minor    | Fixed in deaca8e | Skill and project-state line anchors drifted after B1–B6 edits; validators do not detect it. Refreshed the anchors in both skill roots and `docs/project-state.md`.                                                                                                                  | Verified closed by the read-only senior re-verification of `deaca8e`.                                                           |
| S17-F07 | Minor    | Fixed in deaca8e | CHANGELOG and active plans still describe removed consistency helpers and the quadratic 400-statement bound. Added `_Correction (S17-F07)` notes and marked the superseded plans historical.                                                                                         | Verified closed by the read-only senior re-verification of `deaca8e`; the residual stale comment was filed as S17-F15.          |
| S17-F08 | Minor    | Fixed in deaca8e | navigation-and-tab-restructure-plan is "ready to implement" but references removed rewrite() and ANTHROPIC_OAUTH_ENABLED. Marked the plan historical/superseded and removed the stale instructions.                                                                                  | Verified closed by the read-only senior re-verification of `deaca8e`.                                                           |
| S17-F09 | Minor    | Fixed in deaca8e | ADR-0057 status remains Accepted though ADR-0130 explicitly supersedes it. Set ADR-0057 status to Superseded by ADR-0130 (2026-10-09) in `docs/decision-log.md`.                                                                                                                     | Verified closed by the read-only senior re-verification of `deaca8e`.                                                           |
| S17-F10 | Minor    | Fixed in deaca8e | Several plans cite line numbers past EOF; check-docs strips :line and only checks existence. Corrected the past-EOF anchors across the plans; `scripts/check-docs.mjs` was left unchanged.                                                                                           | Verified closed by the read-only senior re-verification of `deaca8e`.                                                           |
| S17-F11 | Minor    | Fixed in deaca8e | Onboarding lists six skills and calls .cline the "fuller set" though both roots hold the same eleven. Onboarding now lists all 11 canonical skills and states parity is enforced by `skills:validate`.                                                                               | Verified closed by the read-only senior re-verification of `deaca8e`.                                                           |
| S17-F12 | Minor    | Fixed in deaca8e | Storage docs do not state that state writes are best-effort (logged, never thrown). Documented the best-effort persistence contract in `docs/privacy-security.md` and `docs/architecture.md`; ledger rows updated to Closed by S17-F12.                                              | Verified closed by the read-only senior re-verification of `deaca8e`.                                                           |

Corrected truth notes (S17-F05):

- The `toneforge-testing` skill's 20 s claim is **TRUE**: `tests/setup.ts:15`
  configures `asyncUtilTimeout: 20_000`.
- The stale items were the skill's `vitest.config.ts:43` citation (now `:49`),
  the `vitest.config.ts:46` comment `asyncUtilTimeout (10s)` (now 20 s), the
  skill baseline, and the inverted framing at ledger line ~2257.
- Measured truth baseline: 279 test files, 4209 tests, 93.72% statements,
  93.72% lines, 84.14% branches, 95.67% functions.

### B7/S17 re-verification residuals S17-F13–S17-F16

| Finding | Severity | Status                            | Title and summary                                                                                                                                                                                                                                                                                                                                                                                       | Verification outcome                                                                   |
| ------- | -------- | --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| S17-F13 | Minor    | Fixed in the S17 close-out commit | Privacy Data handling still lists retired spot/full-document consents as current (`docs/privacy-security.md:46–50`). Replaced with the two current independent consents (`semanticOptIn`, `consistencyReviewConsent`), both defaulting to `false` and never derived from another flag, with the retired flags tagged migration-only; also corrected the stale "Three consents" paragraph at `:109–116`. | `npm run docs:validate`, `npm run format`, and the full `npm run verify` graph passed. |
| S17-F14 | Minor    | Fixed in the S17 close-out commit | Phase 5 consistency row still calls `consistencyReviewConsent` a "third consent" (`docs/project-state.md:37`). Qualified the wording as historical and stated the current two-consent model, leaving the row's historical facts (state v9 and the rest) unchanged.                                                                                                                                      | `npm run docs:validate`, `npm run format`, and the full `npm run verify` graph passed. |
| S17-F15 | Minor    | Fixed in the S17 close-out commit | `sampleQuality.ts` comment cites removed `CONSISTENCY_DEFAULT_MAX_STATEMENTS` (`src/style/sampleQuality.ts:17`). Changed only the stale symbol in the comment to `CONSISTENCY_DEFAULT_MAX_PER_SUBJECT`; no behavioural change.                                                                                                                                                                          | `npm run lint`, `npm run format`, and the full `npm run verify` graph passed.          |
| S17-F16 | Nit      | Fixed in the S17 close-out commit | OpenRouter channel wording reads as same-origin AND session-nonce (`docs/privacy-security.md:28–29`). Changed to "loopback same-origin (or session-nonce) channel", matching `scripts/dev-gateway.mjs:261–262` and ADR-0050 at `docs/decision-log.md:609`.                                                                                                                                              | `npm run docs:validate`, `npm run format`, and the full `npm run verify` graph passed. |

No other ledger rows referenced S17-F13–S17-F16.

### B7/S17 close-out verification

- `npm run docs:validate` — passed (157 Markdown files).
- `npm run skills:validate` — passed (2 skill roots validated; 11 skills per
  root with content parity; 9 rule files per root).
- `npm run format` — passed (Prettier check only).
- `npm run verify` — passed the `toneforge-repository-v1` graph in order:
  `typecheck`, `lint`, `format`, `secret-scan`, `docs`, `skills`, `test`,
  `coverage`, `build-artifacts`, `built-secret-scan`, `manifest`, `package`,
  `package-check`. Open external gate reported by the graph: `word-host-evidence`
  — **pending**.
- `npm run release:check` — **blocked** as expected (non-zero exit; the hard
  human Word-host evidence gate is open). It was not made to pass.
- `npm run host:matrix` — recorded state remains 4 hosts, **0 fully passing**
  (`ROADMAP.md:417`; `build/verification/host-matrix.md`).
- External gates, stated truthfully: `word-host-evidence` pending (ADR-0051); a
  green automated run is not a release claim; no real Word host, visual, or
  assistive-technology evidence was produced by this close-out;
  `release:check` remains blocked.
- Batch B7 status: S16 is closed at code level by `6df9973` (fix) and `9d7e4b4`
  (close-out); S17 is closed at code level by `deaca8e` (fix) and the S17
  close-out commit. Batch B7 is closed at code level; B7 is the final batch in
  the review plan.
- `deaca8e` was not amended, nothing was pushed, ROADMAP stage statuses were
  unchanged by this close-out, and no `scripts/**` or other `src/**` files were
  touched (only the comment-only change in `src/style/sampleQuality.ts`);
  `.cline/skills` and `.roo/skills` remain identical.
