# ToneForge — Systematic Codebase Review Plan

Status: planning artifact. This file defines **how** the codebase is reviewed and corrected;
it does not record review findings or fixes.

Authoritative status remains [`ROADMAP.md`](../ROADMAP.md). Module boundaries remain
[`docs/architecture.md`](../docs/architecture.md). Architectural decisions remain
[`docs/decision-log.md`](../docs/decision-log.md).

## 1. Purpose and scope

Review every production system in the repository, system by system, in dependency and
risk order; verify the implementation against its own contracts, boundaries, invariants,
tests, and documentation; correct defects through Code mode; re-verify material findings
through Senior Reviewer mode; and reconcile documentation and status truthfully.

Non-negotiables for the whole effort:

- **Review is read-only.** Senior Reviewer reports findings with evidence; it does not edit.
- **Fixes go through Code mode** and respect the `.roo/rules/` invariants and ESLint scopes.
- **A green automated run is not a release** (ADR-0051). `npm run verify` proves the
  repository graph, not Word behaviour.
- **A mocked host never closes the Word-host gate.** `npm run host:matrix` currently
  reports hosts with 0 fully passing; Stage 27 remains PARTIAL and Stage 28 remains
  BLOCKED in [`ROADMAP.md`](../ROADMAP.md:136).
- **Findings require evidence.** Exact file and line references, or a command output, or a
  missing-test argument tied to a real code path. No speculative findings.
- **Ponytail applies to fixes.** YAGNI, reuse existing primitives, minimal diff, no new
  abstractions or dependencies unless justified and recorded as an ADR.
- **Decisions change ADRs; they do not silently contradict them.** ADR-0052 authorises one
  non-deterministic engine; a second requires its own ADR. ADR-0096 sanctions
  `analysis/consistency/` plus `analysis/semantic/` as the non-deterministic set.

## 2. Reference baseline the reviewer must hold in context

These are verified in the repository at planning time:

- Canonical rules in [`ROADMAP.md`](../ROADMAP.md:26): deterministic first; AI only where
  interpretation is necessary; one canonical profile; one mutation path; measurable
  coverage; preserved source identity; privacy gate.
- Module boundary table in [`docs/architecture.md`](../docs/architecture.md:82) and the
  enforcement scopes in [`eslint.config.mjs`](../eslint.config.mjs:140).
- Governance rules in `.roo/rules/`:
  [`zoo-rules-deterministic-purity.md`](../.roo/rules/zoo-rules-deterministic-purity.md),
  [`zoo-rules-officejs-boundary.md`](../.roo/rules/zoo-rules-officejs-boundary.md),
  [`zoo-rules-persistence-state.md`](../.roo/rules/zoo-rules-persistence-state.md),
  [`zoo-rules-llm-privacy.md`](../.roo/rules/zoo-rules-llm-privacy.md),
  [`zoo-rules-typescript-contracts.md`](../.roo/rules/zoo-rules-typescript-contracts.md),
  [`zoo-rules-test-coverage.md`](../.roo/rules/zoo-rules-test-coverage.md),
  [`zoo-rules-build-manifest.md`](../.roo/rules/zoo-rules-build-manifest.md),
  [`zoo-rules-commit-docs.md`](../.roo/rules/zoo-rules-commit-docs.md),
  [`zoo-rules-ponytail-first.md`](../.roo/rules/zoo-rules-ponytail-first.md).
- Repository skills in `.roo/skills/` (`ponytail`, `toneforge-architecture`,
  `toneforge-consistency`, `toneforge-domain-state`, `toneforge-findings-pipeline`,
  `toneforge-fluent9-ux`, `toneforge-llm`, `toneforge-officejs`, `toneforge-scaffold`,
  `toneforge-style-profile`, `toneforge-testing`), mirrored/synced against `.cline/` and
  validated by `npm run skills:validate`.
- Verification graph in [`scripts/verification-graph.mjs`](../scripts/verification-graph.mjs:32):
  `typecheck -> lint -> format -> secret-scan -> docs -> skills -> test -> coverage ->
build-artifacts -> built-secret-scan -> manifest -> package -> package-check`, plus the
  recorded `word-host-evidence` external gate that is always `pending`.
- Coverage gate in [`vitest.config.ts`](../vitest.config.ts:13): 80% lines/statements/functions/branches,
  `all: false`, include list covering selected `src/` modules.
- State version at planning time: state schema v15 (`ToneForge.State.v15`), migrated from
  v0–v14; verify against the constant rather than trusting this sentence.
- ADR index in [`docs/decision-log.md`](../docs/decision-log.md) runs from ADR-0031 through
  ADR-0157 (with gaps in numbering that are historical, not missing references to fix).

## 3. Universal review checklist (applies to every system)

Each slice review must answer these before any system-specific questions:

1. **Contract correctness:** does the implementation match the domain schema, ADR, and
   documented behaviour? Are all runtime boundaries parsed with Zod?
2. **Type discipline:** strict flags respected (`exactOptionalPropertyTypes`,
   `noUncheckedIndexedAccess`, `noImplicitReturns`); no `any`; type-only imports; no
   weakened compiler options.
3. **Boundary integrity:** imports match the architecture table and ESLint scope; no
   module reaches a forbidden layer; no boundary hole from directory-index imports.
4. **Failure handling:** failures fail closed, are typed, carry codes the surface can turn
   into copy, and do not crash startup or lose state. No swallowed errors.
5. **Privacy and security:** no persisted credential; raw text only behind explicit consent
   and `includeRawText: true`; redaction at log/telemetry boundaries; no document content
   in errors, logs, or benchmark/report artifacts unless explicitly designed and documented.
6. **Determinism:** deterministic modules stay pure and deterministic (stable ordering, no
   ambient time/randomness unless injected); the sanctioned non-deterministic set remains
   exactly `analysis/consistency/` and `analysis/semantic/`.
7. **Persistence safety:** migrations additive and versioned; existing values preserved;
   consent flags never derived; corrupt state falls back to defaults; legacy keys purged.
8. **UX and accessibility where applicable:** correct Fluent 9 primitives, tokens, type
   ramp, accessible names, single live region, disclosure and dialog primitives, truthful
   empty/loading/error states, remedy names the control that resolves it (ADR-0069).
9. **Tests and evidence:** focused tests exist for the behaviour, mirror the source tree,
   test behaviour rather than implementation shape, use the right mocks (no Office mock for
   pure functions; `MockAdapter` for semantic/consistency), and do not assert a false claim.
10. **Docs alignment:** the system's behaviour matches `docs/architecture.md`,
    `docs/privacy-security.md`, relevant ADRs, and `ROADMAP.md` status; stale references are
    recorded as findings.
11. **Dead code, duplication, ownership:** one owner per behaviour and per profile field;
    no retired surface still reachable; no duplicate helpers; no unused exports or
    speculative abstractions (Ponytail).
12. **Truthfulness of claims:** no comment, test name, or doc line implies mocked-host
    verification, live-provider verification, or release readiness.

## 4. Ordering rationale

Ordering follows two axes: **dependency** (a lower layer's contract findings change what
every upper layer must do) and **risk** (mutation, privacy, persistence, and verification
truthfulness are reviewed before surfaces that consume them).

```mermaid
flowchart TD
  S01[S01 Verification build manifests release] --> S02[S02 Architecture guards and governance]
  S02 --> S03[S03 Core domain contracts]
  S03 --> S04[S04 State persistence migrations selectors]
  S03 --> S05[S05 Shared utilities and Office helpers]
  S04 --> S06[S06 Deterministic rules formatting style]
  S05 --> S06
  S06 --> S07[S07 Change planning and export]
  S03 --> S08[S08 Analysis core deterministic review coverage]
  S06 --> S08
  S07 --> S08
  S03 --> S09[S09 AI providers prompts gateway]
  S05 --> S09
  S08 --> S10[S10 Semantic review and preservation]
  S09 --> S10
  S08 --> S11[S11 Consistency engine]
  S09 --> S11
  S05 --> S12[S12 Word read boundary]
  S03 --> S12
  S07 --> S13[S13 Mutation path and reformat orchestrator]
  S10 --> S13
  S12 --> S13
  S13 --> S14[S14 Commands ribbon and taskpane logic]
  S14 --> S15[S15 Taskpane UI theme accessibility]
  S15 --> S16[S16 Test infrastructure coverage fixtures]
  S16 --> S17[S17 Docs ADR status reconciliation]
```

Rationale by phase:

| Phase                               | Systems | Why here                                                                                                                                                                                          |
| ----------------------------------- | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A — Gate truth                      | S01–S02 | Every later slice relies on the verification graph and lint/architecture guards. A guard that does not actually enforce its claim invalidates all "green" evidence.                               |
| B — Contracts and state             | S03–S05 | Domain, persistence, and shared helpers are imported everywhere. Fixing a schema or boundary here prevents reviewing downstream code against a wrong contract.                                    |
| C — Deterministic core and planning | S06–S07 | Rules, formatting, style metrics, and change planning are pure and are the deterministic-first baseline the AI paths sit beside.                                                                  |
| D — Analysis and AI                 | S08–S11 | Deterministic review/coverage, then the provider/gateway layer, then the two sanctioned non-deterministic systems (semantic, consistency), which depend on both analysis contracts and providers. |
| E — Word read and write             | S12–S13 | The Word boundary and the sole mutation path are the highest-risk code. Reviewed after their dependencies, with mandatory deep re-review.                                                         |
| F — Surfaces                        | S14–S15 | Commands, routing, settings models, and UI consume every lower layer; they are reviewed last so findings about their inputs are already known.                                                    |
| G — Cross-cutting and close-out     | S16–S17 | Test integrity and then documentation/status reconciliation confirm that fixes are evidenced and claims are truthful.                                                                             |

Highest-risk systems regardless of order (require blocker-default triage): **S13**
(mutation path), **S04** (state/migrations), **S09** (credentials/gateway), **S12**
(Word read and coverage truthfulness), **S11** (widest data egress), **S01** (verification
truthfulness).

## 5. System slices

### S01 — Verification graph, build, manifests, CI and release automation

**Scope (verified paths)**

- `scripts/verification-graph.mjs`, `scripts/verification-graph.d.mts`,
  `scripts/stage-verify.mjs`, `scripts/clean-install-check.mjs`, `scripts/release-check.mjs`
- `scripts/check-build-artifacts.mjs`, `scripts/check-docs.mjs`, `scripts/check-secrets.mjs`,
  `scripts/check-release-package.mjs`, `scripts/check-release-package.d.mts`
- `scripts/validate-manifest.mjs` (+ `.d.mts`), `scripts/validate-skills.mjs` (+ `.d.mts`),
  `scripts/verify-bundle-secrets.mjs` (+ `.d.mts`)
- `scripts/package-release.mjs`, `scripts/production-manifest.mjs` (+ `.d.mts`),
  `scripts/host-matrix.mjs` / `scripts/generate-host-matrix.mjs` (+ `.d.mts`),
  `scripts/dev-broker.mjs` / `scripts/dev-gateway.mjs` (+ `.d.mts`) and `scripts/llm-smoke.mjs`
  (security behaviour jointly with S09)
- `webpack.common.js`, `webpack.dev.js`, `webpack.prod.js`, `tsconfig.json`,
  `tsconfig.build.json`, `package.json`, `package-lock.json`
- `manifest.json`, `manifest.xml`, `assets/`
- `.github/workflows/ci.yml`, `.github/workflows/release.yml`
- `.prettierrc.json`, `.prettierignore`, `.eslintrc` equivalents in `eslint.config.mjs` handled
  in S02, `.lintstagedrc.cjs`, `commitlint.config.cjs`, `.nvmrc`, `.husky/`, `.env.example`,
  `.gitignore`, `.editorconfig`

**Review questions**

- Does each graph stage actually test what its name claims? Does a failing stage abort the
  commit/release path? Does `buildVerificationSummary` keep `word-host-evidence` pending
  regardless of caller input? Is `ok` false when an automated stage never ran?
- Do CI and release workflows invoke the same named graph rather than a parallel script list?
- Does `release-check` refuse release while the human host gate is open and read statuses
  from the canonical roadmap rather than duplicating status logic?
- Does `validate-manifest` validate `manifest.json` against Microsoft's published schema and
  verify referenced files, command IDs, labels, and pane destinations against `manifest.xml`
  while preserving the recorded action-mechanism deviation (ADR-0053, ADR-0070, ADR-0073,
  ADR-0080, ADR-0082)?
- Does the production build emit allowlisted non-secret env only; are content-hashed bundles,
  asset budgets (600 KiB), and sentinel scanning real and non-bypassable? Do sentinel tests
  prove the scanner detects all sentinel shapes rather than trusting the scanner?
- Do `dev-gateway.mjs` / `dev-broker.mjs` keep credentials Node-side, enforce loopback and
  nonce/same-origin rules, validate payload bounds, and avoid logging prompts, bodies, or
  headers? (Joint review with S09.)
- Does `host:matrix` report 0 fully passing truthfully from `docs/manual-verification.md`, and
  never infer passing from absent rows?
- Are `package.json` engines/toolchain, cleanup of stray root logs (`.env`, `requests.log`,
  `verify*.log`, `vitest-full.log` were present in the working tree at planning time), and
  `npm run verify` summary ownership mapping consistent and safe from secret leakage?
- Are `.d.mts` type declarations for scripts accurate rather than rubber stamps?

**Governing invariants**

- ADR-0033, ADR-0034, ADR-0041, ADR-0051, ADR-0053, ADR-0070, ADR-0073, ADR-0080,
  ADR-0082, ADR-0128; `.roo/rules/zoo-rules-build-manifest.md`,
  `zoo-rules-commit-docs.md`.
- A green automated graph is never a release claim; `word-host-evidence` is owned by
  `external-evidence`.

**Evidence and exit criteria**

- Reviewer walks every graph stage to its implementation and identifies any stage that is a
  no-op, can pass with skipped work, or reports a false claim.
- Findings report exact commands and outputs used to confirm behaviour (do not run destructive
  release steps).
- Exit: each stage's claim is either verified with code-path evidence or filed as a finding;
  manifest validation, packaging, sentinel scanning, and host-gate honesty confirmed; no
  blocker findings; verification commands below run.

**Likely verification commands**

- `npm run typecheck`, `npm run lint`, `npm run format`
- `npm run verify` (full graph; note this stages `dist/` and `build/` but does not release)
- `npm run validate`, `npm run secrets:scan`, `npm run host:matrix`, `npm run release:check`
  (expect blocked while Stage 27 is incomplete)
- Targeted tests: `npx vitest run tests/unit/scripts tests/unit/architecture`

---

### S02 — Architecture guards, ESLint boundaries and agent governance

**Scope (verified paths)**

- `eslint.config.mjs` (all `no-restricted-imports` scopes, ordering, non-boundary rules)
- `tests/unit/architecture/moduleBoundaries.test.ts`,
  `tests/unit/architecture/variadicLoadGuard.test.ts`,
  `tests/unit/architecture/oneTaskpane.test.ts`,
  `tests/unit/architecture/disclosureGuards.test.ts`,
  `tests/unit/architecture/noNewLegacyCss.test.ts`,
  `tests/unit/architecture/legacyCssAllowlist.json`
- `.roo/rules/*.md`, `.roo/skills/**/SKILL.md`, `.cline/` equivalents, `.roomodes`,
  `.roo/mcp.json`
- `scripts/validate-skills.mjs`, `tests/unit/scripts/validateSkills.test.ts`
- `tests/setup.ts`, `vitest.config.ts` (as guard infrastructure; coverage accounting in S16)
- `tsconfig.json` strict flags

**Review questions**

- For every row in `docs/architecture.md` module table, is there an ESLint scope enforcing
  it, and does that scope cover both bare directory imports and subpath imports? Are any
  scopes ordered incorrectly in flat config so a broader later block overrides a narrower
  one (the consistency/deterministic/preservation scopes rely on order)?
- Does `moduleBoundaries.test.ts` actually lint fixture violations and assert failure, or
  does it weaken the rules? Are all claimed boundaries covered (e.g. `ai/gateway`, `style`,
  `taskpane/troubleshooting`, `reformat` vs `word`)?
- Are deterministic exit rules (`no-alert`, `no-restricted-globals`, `ForStatement`,
  colour/font literal rules, inline style rules) enforced where intended and not silently
  excluded? Is the `toneForgeTheme.ts` exemption the only palette exemption?
- Are `.cline` and `.roo` rule/skill sets in sync and validated in both roots (ADR-0083)?
  Do rules cite ADRs accurately?
- Do architecture tests test real production files (no stale allowlist entries that mask
  retired classes)? Does the variadic-load guard cover all production call sites?
- Is `Office` declared only through `src/types/office.d.ts` with no `@types/office.js`?

**Governing invariants**

- ADR-0006, ADR-0012, ADR-0013, ADR-0031, ADR-0052, ADR-0083, ADR-0096, ADR-0122,
  ADR-0126, ADR-0130, ADR-0155; all `.roo/rules/` boundary and TypeScript rules.

**Evidence and exit criteria**

- Reviewer maps each invariant to an enforcement mechanism and evidence test or lint scope.
  Any documented boundary with no enforcement is a finding (major unless it grants
  non-deterministic/Office/credential reach, then blocker).
- Exit: guard coverage table complete; gap findings recorded; test cleanliness confirmed.

**Likely verification commands**

- `npm run lint`
- `npm run typecheck`
- `npm run skills:validate`
- `npx vitest run tests/unit/architecture tests/unit/scripts/validateSkills.test.ts`
- Spot lint probe (read-only, temporary file not committed) may be used if needed to confirm
  a boundary actually fails; orchestrator must ensure cleanup.

---

### S03 — Core domain contracts and schemas

**Scope (verified paths)**

- `src/core/domain/`: `Change.ts`, `ChangePlan.ts`, `DocumentSnapshot.ts`, `Finding.ts`,
  `GovernanceProfile.ts`, `LlmRole.ts`, `ProfileRecord.ts`, `ProviderConnection.ts`,
  `ResolvedPolicy.ts`, `ReviewRequest.ts`, `ReviewSession.ts`,
  `SemanticReviewSession.ts`, `SemanticStyleProfile.ts`, `StyleProfile.ts`,
  `TrackedRevision.ts`, `index.ts`
- `src/core/config/env.ts`, `src/core/config/index.ts`, `src/core/index.ts`
- `tests/unit/core/domain/*.test.ts` (including `ProviderConnection.test.ts`,
  `LlmRole.test.ts`, `StyleProfile.test.ts`, `SemanticStyleProfile.test.ts`,
  `ProfileRecord.test.ts`, `profileRecordRecall.test.ts`, `GovernanceProfile.test.ts`,
  `ResolvedPolicy.test.ts`, `Change.test.ts`, `ChangePlan.test.ts`, `Finding.test.ts`,
  `DocumentSnapshot.test.ts`, `SemanticReviewSession.test.ts`)

**Review questions**

- Does any schema in `core/domain` have a field capable of holding a credential? Do the
  reflection tests over `ProviderConnection` and `LlmRole` fail on a new arbitrary string
  field, and are the known-safe allowlists explicit and minimal?
- Are Zod schemas `.strict()` where unknown persisted/external input must not pass? Are
  defaults meaningful and not hiding "not read" as a value (ADR-0090)?
- Do `Finding` kinds, categories, ranges, and evidence shapes support navigation, planning,
  and grouping without privileged paths? Is `FindingKind` exhaustive with labels declared
  downstream (ADR-0155)?
- Does `Change` / `ChangePlan` encode dependencies, preconditions, protection, preservation,
  governance revision, profile revision, and source snapshot identity correctly and fail
  closed when missing? Are discriminated unions exhaustive (ADR-0009)?
- Does `DocumentSnapshot` preserve source identity, distinguish complete document identity
  from bounded analysis text, and model coverage truthfully (ADR-0066, ADR-0114)?
- Does `ProfileRecord` enforce draft vs immutable published versions, integer revisions,
  activation/restore-as-draft, and audit caps as documented (ADR-0046, ADR-0048)?
- Does `ResolvedPolicy` resolve learned style and normative governance with governance taking
  precedence where required and without collapsing one into the other (ADR-0045, ADR-0061)?
- Does `SemanticStyleProfile`/`StoredSemanticStyleSchema` upgrade old shapes where read, per
  ADR-0092/ADR-0093, rather than depending on state migration alone?
- Does `env.ts` expose only allowlisted non-secret config and reject unsafe values?
- Strict optional property handling: no `undefined` assigned to optional fields; absence
  means absent.

**Governing invariants**

- `.roo/rules/zoo-rules-typescript-contracts.md`,
  `zoo-rules-persistence-state.md`, `zoo-rules-llm-privacy.md`; canonical rules 3, 5, 6, 7.
- ADR-0009, ADR-0013, ADR-0014, ADR-0045, ADR-0046, ADR-0048, ADR-0049, ADR-0061,
  ADR-0090, ADR-0092, ADR-0093, ADR-0099, ADR-0127.

**Evidence and exit criteria**

- Schema-by-schema table mapping each persisted/contract field to consumer and owner.
- Reflection and strictness tests inspected; any unprotected credential-capable shape is a
  blocker finding.
- Exit: every domain schema verified against its consumers/ADRs; no boundary or privacy gap.

**Likely verification commands**

- `npm run typecheck`
- `npx vitest run tests/unit/core/domain`
- `npm run lint`

---

### S04 — State persistence, migrations and selectors

**Scope (verified paths)**

- `src/core/state/`: `persistence.ts`, `migration.ts`, `profileSelectors.ts`,
  `reviewSession.ts`, `index.ts`
- `tests/unit/core/state/*.test.ts`: `persistence*.test.ts`, `migration*.test.ts`
  (`migration-v3`, `v8`, `v9`, `v10`, `v11`, `v14`, `migration-ignored-findings`),
  `terminologyPersistence.test.ts`, `profileRecordPersistence.test.ts`,
  `profileMigration.test.ts`, `profileSelectors.test.ts`, `profileStateBudget.test.ts`,
  `reviewSession.test.ts`, `semanticRecords.test.ts`

**Review questions**

- Is `CURRENT_STATE_VERSION` actually 15 and `STORAGE_KEY` `ToneForge.State.v15`, with v14
  and earlier in `LEGACY_STORAGE_KEYS`? Are legacy keys read, migrated, then purged?
- Does `loadState()` wrap parse and migration so corrupt data returns defaults with
  `logger.warn` and never throws? Does a migration failure behave the same way? Is there a
  test for corrupt JSON, wrong shape, and unsupported future version?
- Are all migrations additive and never edited retroactively? Does each step preserve
  existing values, fill missing fields with defaults, and set new consent flags to `false`
  rather than deriving them (ADR-0052, persistence rule)?
- Does `normalizeSettings` re-derive each consent flag from a strict boolean, so `"yes"`/`1`
  reads as refusal? Are semantic opt-in, consistency consent, and retired spot/full consents
  independent and never inferred from one another?
- Are retired consent fields retained for compatibility but unreachable from controls, and
  are retired legacy credential fields stripped while consent survives?
- Does `saveState()` write both `Office.roamingSettings` and `localStorage` where available,
  call `saveAsync()`, omit cleared optional settings rather than storing `""`, and stay
  within any state-size budget test?
- Do migrations cover profile record consolidation (v6→v7), review session (v12→v13),
  semantic records (v13→v14), and provider connections/role bindings (v14→v15) with tests
  proving non-loss and non-collision?
- Do `profileSelectors` derive every read view purely from `ProfileRecord`, with no second
  state structure that can disagree (ADR-0048)?
- Does `reviewSession` preserve review/accept/ignore semantics and not promote pre-session
  findings on migration?

**Governing invariants**

- `.roo/rules/zoo-rules-persistence-state.md`; ADR-0007, ADR-0010, ADR-0015, ADR-0046,
  ADR-0048, ADR-0049, ADR-0052, ADR-0092, ADR-0093; state version and storage key constants.
- Persisted state never holds a credential.

**Evidence and exit criteria**

- Reviewer verifies the full migration chain v0→v15 by reading each step and its tests; lists
  any version pair without a test.
- Exit: corrupt-state fallback tested and verified; every migration additive/preserving;
  consent handling verified; selector purity verified.

**Likely verification commands**

- `npx vitest run tests/unit/core/state`
- `npm run typecheck`
- Grep/read checks of `migration.ts` version steps (via reviewer tools)

---

### S05 — Shared utilities and Office helper boundary

**Scope (verified paths)**

- `src/shared/utils/`: `text.ts`, `caseConversion.ts`, `debounce.ts`, `logger.ts`,
  `redaction.ts`, `index.ts`
- `src/shared/office/`: `officeHelpers.ts`, `diagnostics.ts`, `hostInfo.ts`,
  `taskpaneNavigation.ts`, `taskpaneVisibility.ts`, `index.ts`
- `src/shared/index.ts`
- `src/types/office.d.ts`
- `tests/unit/shared/utils/`: `text.test.ts`, `redaction.test.ts`, `errorDiagnostics.test.ts`
- `tests/unit/shared/office/`: `officeHelpers.test.ts`, `taskpaneNavigation.test.ts`,
  `taskpaneVisibility.test.ts`

**Review questions**

- Is `runInWord` the single Office entry point? Are `ensureOfficeReady`, context narrowing,
  error propagation, and `Office` absence handling correct? Search for direct `Office.run` or
  direct host mutation outside `word/revisionAdapter.ts`.
- Do we avoid `@types/office.js` and keep `src/types/office.d.ts` accurate to the screen
  (no fabricated properties per ADR-0084, no variadic `Range.load` misuse per ADR-0100)?
- Is redaction recursive, covers credential-shaped values and prompt/document-content keys,
  and implements the documented diagnostics exemption (`errorName`, `errorCode`,
  `errorMessage` still credential-redacted and truncated) without turning other errors into
  redaction or leaking paragraphs? Verify the ADR citation in `docs/privacy-security.md`
  (line ~115 cites ADR-0056; confirm the intended ADR).
- Does `logger` avoid console output other than `warn`/`error` and never log raw document
  text or credentials?
- Are `text.ts` helpers pure, single-owner, and not duplicated inside rules/components? Is
  offset math (reviewed-to-raw alignment, paragraph marks) exact at boundaries?
- Are `caseConversion`, `debounce`, host info, and taskpane navigation pure/minimal and
  free of hidden global state?

**Governing invariants**

- `.roo/rules/zoo-rules-officejs-boundary.md`, `zoo-rules-deterministic-purity.md`,
  `zoo-rules-llm-privacy.md`; ADR-0005, ADR-0012, ADR-0084, ADR-0100, ADR-0145, ADR-0148.
- Shared utilities are pure unless they are the Office boundary wrapper.

**Evidence and exit criteria**

- Cross-repo check that `runInWord` is the only Office call wrapper and `src/shared/office` has
  no mutation helpers.
- Exit: helper contracts verified; no boundary leaks; redaction tests cover the documented
  exemptions.

**Likely verification commands**

- `npx vitest run tests/unit/shared`
- `npm run lint`
- `npm run typecheck`

---

### S06 — Deterministic rules, formatting and style pipeline

**Scope (verified paths)**

- `src/rules/`: `index.ts`, `language.ts`, `protection.ts`, `typography.ts`
- `src/formatting/`: `analyzer.ts`, `formattingSnapshot.ts`, `structuralStandards.ts`,
  `wordStyles.ts`, `index.ts`
- `src/style/`: `metrics.ts`, `sampleCapture.ts`, `sampleQuality.ts`, `profiler.ts`,
  `learnStyle.ts`, `textFileImport.ts`, `versioning.ts`
- `tests/unit/rules/*.test.ts` (typography, language, protection, headingCase, delimiterPairing,
  currencyMagnitude, negativeNumber, listPunctuation, localeEnforcement, preferredExpanded,
  requiredTerms, separatorDiscrimination, time, unitPreferredSymbol, correctionCoverage,
  correctionReason)
- `tests/unit/formatting/*.test.ts`
- `tests/unit/style/*.test.ts`
- `tests/unit/analysis/deterministic/ruleRegistry.test.ts`,
  `profileBehaviour.test.ts`, `taxonomyConvergence.test.ts`
- `tests/fixtures/sampleDocs.ts`, `tests/fixtures/deterministicReview.ts`

**Review questions**

- Do `rules/`, `formatting/`, and `style/metrics` import only `core/domain` and
  `shared/utils`? Does any deterministic rule call a model or read Word? (`style/profiler.ts`
  is the optional semantic path; confirm it is consent-gated and not deterministic.)
- Is every profile field either read by a rule or explicitly listed as metadata-only, with
  tests enforcing the list (ADR-0111, ADR-0112, ADR-0124)? Are there fields with a control and
  no rule, or a rule and no control?
- Does every finding category map to a declared label (ADR-0155) and to exactly one owning
  section/category (ADR-0118)? Does the taxonomy convergence test protect this?
- Is every correctable category backed by a planner entry in `src/changes/deterministicChanges.ts`
  and every report-only category proven not to produce a change? Do correction-coverage tests
  assert actual text changes and no no-op corrections?
- Does each rule use only offsets supplied in the DTO, preserve source identity, and avoid
  inventing ranges? Are offset conventions (half-open/inclusive) consistent with S13?
- Does `typography.ts` own em/en dash, quotes, apostrophes, separators, ellipsis, and avoid
  ownership collisions with language rules (ADR-0113, ND-1/ND-2 tests)?
- Does `language.ts` emit only report-only/correctable categories it declares, respect locale
  closure, heading convention precedence, first-use expansion, and required terms?
- Does `protection.ts` detect quoted ranges, captions, comments, and protected nodes/ranges
  with no false positives that would block apply?
- Does `formatting/analyzer.ts` read structural scopes and host capabilities truthfully,
  treating unreadable properties as not read (ADR-0089/0090), without claiming style checks on
  hosts that cannot serve style names?
- Does `formattingSnapshot.ts` avoid coercing unreadable values to zero/false, and keep
  schema defaults honest?
- Do `style` functions compute deterministically, apply sample quality bands and eligibility
  axes correctly (ADR-0099), gate semantic profiling by consent and `includeRawText`, create
  drafts rather than auto-activating (ADR-0098), validate `.txt` import, and diff versions
  correctly?
- Are rule modules free of duplicated pure helpers that belong in `shared/utils/text.ts`?

**Governing invariants**

- `.roo/rules/zoo-rules-deterministic-purity.md`, `zoo-rules-typescript-contracts.md`,
  `zoo-rules-test-coverage.md`; canonical rules 1, 3, 6.
- ADR-0006, ADR-0110–ADR-0118, ADR-0124, ADR-0125, ADR-0154, ADR-0155; style ADRs
  ADR-0098, ADR-0099.

**Evidence and exit criteria**

- Purity test evidence without Office mocks; registry audit tests inspected; wiring table of
  profile field → rule → category → label → planner entry.
- Exit: no unpure import, no unwired field or orphan rule, correction/planner agreement proven,
  formatting/versioning verified.

**Likely verification commands**

- `npx vitest run tests/unit/rules tests/unit/formatting tests/unit/style tests/unit/analysis/deterministic`
- `npm run lint`
- `npm run typecheck`

---

### S07 — Change planning, governance binding and export

**Scope (verified paths)**

- `src/changes/`: `planner.ts`, `deterministicChanges.ts`, `conflictDetector.ts`,
  `staleGuard.ts`, `preconditions.ts`, `revisionOverlap.ts`, `approvalPolicy.ts`,
  `exportAdapter.ts`, `index.ts`
- `tests/unit/changes/*.test.ts` (planner, deterministicChanges, governancePlannerBinding,
  conflictDetector, staleGuard, preconditions, revisionOverlap, exportAdapter, hardening,
  index)
- `tests/integration/safeApply.test.ts` (plan validation portion)
- `tests/fixtures/changePlans.ts`
- `tests/unit/core/domain/ChangePlan.test.ts` interplay

**Review questions**

- Does `changes/` import only `core/domain` and `shared/utils`? No analysis/rules/formatting/
  style/ai/word/ui/Office imports?
- Does `planChanges` validate every change, generate deterministic ordering, reject
  missing/invalid findings, and carry the exact profile and governance revisions it was built
  from? Does a governed plan require the current governance revision?
- Does `deterministicChanges.ts` keep exact agreement with rule categories (no planner entry
  for report-only, no missing entry for correctable), produce no-op-free payloads, and avoid
  inventing ranges?
- Are conflicts detected for overlapping changes and dependency ordering enforced? Does
  `staleGuard` treat unavailable current hash as fresh (fail behavior verified), and does it
  refuse on drift?
- Do `preconditions` name every property the rule read (ADR-0117), including indentation and
  flow controls, and compare correctly against fresh snapshots (ADR-0095)?
- Does `revisionOverlap` detect overlap with existing tracked revisions without false
  positives/negatives?
- Does `approvalPolicy` enforce review/approval gates and never auto-approve?
- Does `exportAdapter` refuse export when analysis coverage is incomplete (coverage
  truthfulness) and avoid leaking protected content or secrets?
- Are there dead/duplicate planning paths or retired exports?

**Governing invariants**

- `.roo/rules/zoo-rules-deterministic-purity.md`; canonical rules 4, 5; ADR-0009, ADR-0065,
  ADR-0088, ADR-0095, ADR-0117, ADR-0144; `toneforge-findings-pipeline` skill.

**Evidence and exit criteria**

- Planner entry ↔ rule category and governance binding audited; conflict/stale/precondition
  refusal paths traced to tests.
- Exit: changes layer verified pure and fail-closed; every gate has test evidence.

**Likely verification commands**

- `npx vitest run tests/unit/changes tests/integration/safeApply.test.ts`
- `npm run lint`
- `npm run typecheck`

---

### S08 — Analysis core, deterministic review, coverage and unified findings

**Scope (verified paths)**

- `src/analysis/`: `analysisContext.ts`, `anchorResolution.ts`, `coverage.ts`,
  `incrementalCoordinator.ts`, `unifiedFindings.ts`, `index.ts`
- `src/analysis/deterministic/`: `contracts.ts`, `coverage.ts`,
  `deterministicReviewEngine.ts`, `ruleRegistry.ts`
- `tests/unit/analysis/`: `analysisContext.test.ts`, `anchorResolution.test.ts`,
  `coverage.test.ts`, `incrementalCoordinator.test.ts`, `unifiedFindings.test.ts`
- `tests/unit/analysis/deterministic/*.test.ts` (deterministicReviewEngine, ruleRegistry,
  profileBehaviour, taxonomyConvergence, coverageTruthfulness)
- `tests/unit/word/analysisAcquisition*` interplay for DTO expectations (primary in S12)
- `tests/fixtures/deterministicReview.ts`

**Review questions**

- Does the deterministic engine import no `ai/`, `word/`, `taskpane/`, `commands/`,
  `reformat/`, or `changes/`? Does it consume only `AnalysisContext` and emit findings?
- Is coverage computed truthfully: unsupported scope vs unexamined vs protected vs examined,
  with incomplete coverage blocking full-document review/export and a partial run never
  presented as complete (ADR-0066, ADR-0087)?
- Is `unifiedFindings` merge deterministic, stable, deduplicated appropriately, and free of
  privileged paths? Does it preserve finding identity and ranges?
- Does `anchorResolution` resolve anchors only when verified, refusing fabricated node ids or
  offsets (ADR-0064)?
- Does `incrementalCoordinator` honour single current run identity, discard stale async
  results before committing findings, and never import consistency (ADR-0063, ADR-0067)?
- Does the rule registry map categories to the declared owning rule and reject unknown
  categories (ADR-0118, ADR-0155)? Does deterministic review expose structural standards only
  when probed capabilities exist?
- Are coverage projections in `analysis/coverage.ts` and `analysis/deterministic/coverage.ts`
  consistent and pure?
- Check stale documentation reference: `docs/architecture.md:244` names
  `analysis/consistencyChecker`, which did not appear in the verified `src/analysis/` listing.
  Senior Reviewer must confirm whether this is stale doc text or a missing module and file it
  for S17/Code accordingly.

**Governing invariants**

- `.roo/rules/zoo-rules-deterministic-purity.md`; ADR-0052, ADR-0063, ADR-0064, ADR-0066,
  ADR-0067, ADR-0118, ADR-0155; `toneforge-consistency` and `toneforge-architecture` skills.

**Evidence and exit criteria**

- Purity verified by lint scope and import inspection; coverage truthfulness tests inspected;
  run-identity and anchor refusal paths traced.
- Exit: deterministic analysis verified pure and truthful; stale reference recorded as a
  documentation finding.

**Likely verification commands**

- `npx vitest run tests/unit/analysis/analysisContext.test.ts tests/unit/analysis/anchorResolution.test.ts tests/unit/analysis/coverage.test.ts tests/unit/analysis/incrementalCoordinator.test.ts tests/unit/analysis/unifiedFindings.test.ts tests/unit/analysis/deterministic`
- `npm run lint`
- `npm run typecheck`

---

### S09 — AI providers, prompts, gateway and privacy layer

**Scope (verified paths)**

- `src/ai/index.ts`
- `src/ai/providers/`: `LlmProvider.ts`, `registry.ts`, `gatewayAdapter.ts`,
  `openaiAdapter.ts`, `anthropicAdapter.ts`, `openRouterAdapter.ts`, `mockAdapter.ts`,
  `modelJson.ts`, `retry.ts`, `index.ts`
- `src/ai/prompts/`: `profilePrompts.ts`, `spotPrompts.ts`, `index.ts`
- `src/ai/gateway/`: `gatewayClient.ts`, `modelCatalog.ts`, `oauthState.ts`, `index.ts`
- `src/core/config/env.ts` (joint with S03)
- `tests/unit/ai/**/*.test.ts` (providers, prompts, gateway, oauthState, modelCatalog,
  gatewayClient, promptSchemaSync)
- `tests/integration/llm-registry.test.ts`
- `tests/unit/scripts/devGateway.test.ts`, `tests/unit/scripts/devBroker.test.ts` (security
  contract; S01 owns script integration)
- `scripts/dev-gateway.mjs`, `scripts/dev-broker.mjs`, `scripts/llm-smoke.mjs` (joint)
- `docs/privacy-security.md` AI sections (read-only reference; corrections in S17)

**Review questions**

- Does any adapter hold a credential, token, or key? Is `ai/gateway` the only module that talks
  to a credential service, accepting only same-origin or loopback origins?
- Is `SessionTokenStore` memory-only with no persistence or description leak? Is the token
  cleared on disconnect/settle? Are OAuth state/nonce/origin/expiry single-use and validated
  (ADR-0050, ADR-0127)?
- Does every prompt builder require `includeRawText: true` and throw without it? Are prompts
  bounded/minimized and free of non-consented document text? Does `promptSchemaSync` keep
  prompt lists aligned with schemas?
- Are provider responses parsed as JSON and validated with Zod; are malformed/invented
  responses rejected? Is `parseModelJson` safe against fences/trailing junk?
- Does retry honour `AbortSignal` (caller abort non-retryable, internal timeout retryable),
  use jittered waits, and avoid retrying non-transient errors (ADR-0011, ADR-0146)?
- Are provider failures classified with codes, not untrusted text, and timed per attempt
  (ADR-0147, ADR-0149)?
- Does `modelCatalog` normalize deterministically, prefer enforced context limits, and reject
  entries not belonging to the connection?
- Does `registry`/`providerComposition` fall back to `MockAdapter` only when unconfigured or
  disconnected, never silently to a live network or a browser credential?
- Do redaction and logging keep prompts, bodies, document text, and headers out of logs and
  errors? Are provider failure logs type-only?
- Does the development gateway enforce loopback/same-origin/nonce, JSON-only bounded payloads,
  no secret exposure in the bundle, and no prompt logging?
- Is there any undocumented path where raw text leaves the add-in without consent? Check
  telemetry disabled by default and no analytics endpoint.

**Governing invariants**

- `.roo/rules/zoo-rules-llm-privacy.md`; canonical rule 7; ADR-0011, ADR-0039, ADR-0049,
  ADR-0050, ADR-0060, ADR-0127, ADR-0146, ADR-0147, ADR-0148, ADR-0149; `toneforge-llm` skill.
- `ProviderConnection` and `LlmRole` must remain secret-free by schema.

**Evidence and exit criteria**

- Credential-flow trace from UI submission → gateway → provider confirming key never enters
  persisted state, bundle, logs, or URL.
- Prompt gate and response validation tests inspected; abort/retry semantics tested.
- Exit: no credential or privacy path violation; any egress gap is a blocker finding.

**Likely verification commands**

- `npx vitest run tests/unit/ai tests/integration/llm-registry.test.ts tests/unit/scripts/devGateway.test.ts tests/unit/scripts/devBroker.test.ts`
- `npm run secrets:scan`
- `npm run typecheck`, `npm run lint`

---

### S10 — Semantic review engine and preservation validator

**Scope (verified paths)**

- `src/analysis/semantic/`: `contracts.ts`, `semanticReviewEngine.ts`, `reviewPrompt.ts`,
  `reviewSchema.ts`, `preservationValidator.ts`, `protectedFacts.ts`, `qualifiers.ts`,
  `semanticStyleExtraction.ts`, `session.ts`, `telemetry.ts`, `failures.ts`, `index.ts`
- `tests/unit/analysis/semantic/*.test.ts` (semanticReviewEngine, preservationValidator,
  protectedFacts, qualifiers, semanticStyleExtraction, telemetry, failures)
- `tests/integration/semanticReviewApply.test.ts` (engine-to-apply boundary; apply owned by S13)
- `tests/fixtures/expertProse.ts`
- `docs/architecture.md` semantic path diagram and `docs/privacy-security.md`

**Review questions**

- Does the semantic engine stay within `core/domain`, `ai/providers`, `shared/utils`? Does it
  never import `word`, `reformat`, `changes`, `taskpane`, `commands`, or `Office`? Does it
  return a value and never build a `ChangePlan` (ADR-0096, ADR-0097)?
- Do the preservation validator, protected facts, and qualifiers stay offline and local —
  no `ai`, `word`, `taskpane`, `commands`, or `reformat` imports — so preservation runs before
  any provider and works offline? Is hard-tier failure fatal and soft-tier acknowledgement
  real (ADR-0152)?
- Is the review prompt gated on `includeRawText: true` and explicit scope consent
  (`semanticOptIn`)? Is selection bounded by `MAX_REVIEW_SELECTION_CHARS` and budgets
  configurable safely (ADR-0150)?
- Are model responses schema-validated with fail-closed handling for malformed, invented,
  out-of-range, or protected-content changes (ADR-0064)?
- Does the session check selection/profile/freshness so a stale selection cannot be applied
  (ADR-0094, ADR-0097)?
- Does telemetry emit digests/metadata only, never the prompt, answer, or document content
  (ADR-0148)? Are telemetry calls actually disabled by default?
- Are failures classified into a taxonomy whose stage is derived from the code, and does UI
  copy remain in the surface layer (ADR-0147)?
- Does semantic style extraction produce a valid V2 profile shape and not bypass local
  preservation/prompt gates?
- Is `RewriteComparison`/retired rewrite engine truly gone with no reachable surface
  (ADR-0055)? Check only references are historical.

**Governing invariants**

- `.roo/rules/zoo-rules-deterministic-purity.md` (sanctioned exception), `zoo-rules-llm-privacy.md`;
  ADR-0052, ADR-0055, ADR-0064, ADR-0078, ADR-0081, ADR-0094, ADR-0096, ADR-0097, ADR-0098,
  ADR-0099, ADR-0147, ADR-0148, ADR-0150, ADR-0152; `toneforge-llm` skill.

**Evidence and exit criteria**

- Boundary lint scopes and import inspection; prompt-gate and preservation tests inspected;
  offline guarantee demonstrated by test without provider configuration.
- Exit: semantic engine verified value-only, consent-gated, preservation-gated, and free of
  plan/write access; host/real-prose limitations explicitly left as limitations, not passes.

**Likely verification commands**

- `npx vitest run tests/unit/analysis/semantic tests/integration/semanticReviewApply.test.ts`
- `npm run lint`
- `npm run typecheck`

---

### S11 — Consistency engine C1–C10 (indexed, Phase 5)

**Scope (verified paths)**

- `src/analysis/consistency/`: `README.md`, `indexedEngine.ts`, `bridge.ts`, `preflight.ts`,
  `grouping.ts`, `issues.ts`, `debugLog.ts`, `index.ts`
- `contracts/` (all files), `extraction/` (prompt, batch, batchExtractor, globalResolver,
  evidenceValidator), `normalisation/` (dates, quantities, aliases), `indices/` (nine
  indices + buildIndices), `candidates/` (c1–c10, kit, registry), `checks/primitives.ts`
- `comparison/` (claimPairDiff, deterministicEvaluationResolver, evaluationProfiles,
  dDerivation, hardGates, confidenceEngine), `decision/` (interface, compiler, expansion,
  questionRegistry, `systemOne/*`)
- `persistence/` (contracts, audit, encryption, IndexedDbStore, MemoryStore)
- `benchmark/` (benchmark, corpus)
- `tests/unit/analysis/consistency/**` (retrieval, comparison, dDerivation, normalisation,
  contracts, bridge, preflight, persistence/_, benchmark/_)
- `tests/fixtures/consistencyClaims.ts`, `docs/consistency-benchmark.md`,
  `plans/indexed-consistency-authoritative-plan.md` (reference), `plans/stage-20-consistency-checker.md`
  (historical reference only)

Internal sub-slices for reviewer batching:

- **11a** contracts, extraction, normalisation, indices, candidates, checks/primitives
- **11b** comparison, decision, systemOne
- **11c** persistence, bridge, indexedEngine, preflight, grouping, issues, benchmark

**Review questions**

- Boundary: does the engine import only `core/domain`, `ai/providers`, `shared/utils`? Is it
  never imported from `word/`, `taskpane/`, `commands/`, `reformat/`, `changes/` (ADR-0052)?
- Is `bridge.ts` the only crossing point into ordinary `Finding`s, with no privileged apply
  path and correct kind/confidence preservation?
- Is `consistencyReviewConsent` the only gate for this engine, defaulting false and read as a
  strict boolean, never inherited from other consents?
- Extraction: prompt gate (`includeRawText: true`), bounded batching, schema validation,
  evidence validation, canonical global resolution; rejected claims handled truthfully.
- Normalisation and indices: deterministic equivalence, unit conversion, alias folding,
  blocking caps counted rather than silently dropped, retrieval registry dispatches all ten
  checks, deterministic iteration/stability.
- Comparison and decision: deterministic E-resolver, evaluation profiles for C1–C10, hard
  gates block invalid comparisons, D derivation outcomes exhaustive, confidence intervals
  and facet weighting correct, decision questions typed and bounded, context expansion
  bounded, SystemOne response mapping validated.
- Persistence: `ConsistencyStore` contract honoured by both MemoryStore and IndexedDbStore;
  transactions complete; schema versioning; WebCrypto field encryption with AAD binding and
  non-extractable key where claimed; TTL wipe and audit expiry; evidence hash validation;
  no document content or credentials unencrypted or in logs.
- What leaves the add-in: whole-document text only, no profile/policy/catalog/credential —
  verify preflight description and prompt construction match `docs/privacy-security.md`.
- Is there any debug logging that can emit document text or evidence? Check `debugLog.ts`.
- Does the checked-in benchmark report reproduce from the benchmark, and is the evidence
  honestly limited to a synthetic corpus and mock model (never a real document/model)?
- README and plan documents accurately describe what is implemented; no overclaim.

**Governing invariants**

- `.roo/rules/zoo-rules-deterministic-purity.md`, `zoo-rules-llm-privacy.md`; ADR-0052
  (explicit exception, not precedent), ADR-0096, ADR-0050/0049 credential rules,
  ADR-0148 telemetry/redaction; `toneforge-consistency` skill.

**Evidence and exit criteria**

- Boundary lint and import verification; consent-gate tests; persistence encryption tests;
  benchmark reproducibility test; exhaustive treatment of ten checks.
- Exit: engine verified isolated, consent-gated, encrypted-at-rest, evidence-honest. Any
  reachability from typing path or consent inheritance is a blocker.

**Likely verification commands**

- `npx vitest run tests/unit/analysis/consistency`
- `npm run lint`
- `npm run typecheck`

---

### S12 — Word read boundary: acquisition, probes, readers, observer, selection, navigation

**Scope (verified paths)**

- `src/word/`: `analysisAcquisition.ts`, `capabilityProbe.ts`, `documentReader.ts`,
  `formattingReader.ts`, `documentObserver.ts`, `selectionScope.ts`, `selectionWatcher.ts`,
  `navigationGuard.ts`, `rangeResolution.ts`, `sourceLocator.ts`, `index.ts`
- `src/word/revisionInspection.ts` (read side of tracked revisions; write-side helper in S13)
- `tests/unit/word/`: analysisAcquisition*.test.ts, capabilityProbe, documentReader,
  formattingReader, documentObserver, selectionScope, selectionWatcher, navigationGuard,
  rangeResolution, sourceLocator, structuredSnapshot, officeLoadContract,
  variadicLoadGuard (architecture test), autoScanInvariants
- `tests/fixtures/officeLoad.ts`, `tests/fixtures/trackedRevisions.ts` (as relevant)
- `docs/architecture.md` structured snapshot/observer/safety sections,
  `docs/manual-verification.md` host evidence (read-only reference)

**Review questions**

- Does every Word call route through `runInWord` with readiness checks? Any direct
  `Office.run`, raw host access, or mutation in a reader?
- Does `capabilityProbe` remain non-destructive (object-model inspection only, no inserts),
  with no opt-in mutation path (ADR-0012)? Does `toAnalysisCapabilities` carry every probed
  capability accurately?
- Does `analysisAcquisition` perform the single production read, create stable identity,
  separate complete document identity from bounded analysis text, read structural scopes in
  the same load plan they are reported from (ADR-0086), degrade to text when capabilities are
  missing (ADR-0056), and report unsupported/protected scope explicitly rather than claiming
  complete extraction (tables, headers, footers, sections, fields, controls, shapes)?
- Does `documentReader` remain a compatibility reader and not compete as a second
  authoritative path? Are hashing functions deterministic and consistent?
- Does `formattingReader` default unreadable properties to null / "not read", never zero or
  false, and avoid variadic `Range.load` misuse? Verify `officeLoadContract.test.ts` and
  `variadicLoadGuard.test.ts` cover production call sites.
- Does `documentObserver` coalesce events (debounce), emit one exclusive phase and current
  run identity, discard superseded async results, and avoid importing `analysis/consistency`?
  Does it retain findings conservatively when it cannot narrow scope (ADR-0063)?
- Does `selectionScope` perform only a local read with no whole-document hash, handle bare
  caret as its paragraph (ADR-0103/0105), refuse fabricated anchors when the host cannot
  identify paragraph/offsets, use the host's document id where available, and detect
  whole-paragraph selections including paragraph marks (ADR-0094)?
- Does `selectionWatcher` handle registration/removal safely, normalize identifiers, and
  debounce without leaking handlers?
- Does `navigationGuard` perform jumps fail-closed, report success/failure honestly, and
  respect selection/whole-body range semantics (ADR-0085, ADR-0156)?
- Does `sourceLocator` navigate findings back to real text only when ranges resolve, and
  refuse rather than guess when they do not?
- Does `word/` never import `ai/` or `taskpane/`?
- Are live-host limitations stated honestly: no verified live change-range event, mock tests
  do not close host gate.

**Governing invariants**

- `.roo/rules/zoo-rules-officejs-boundary.md`; canonical rules 5, 6; ADR-0005, ADR-0012,
  ADR-0056, ADR-0063, ADR-0084, ADR-0085, ADR-0086, ADR-0090, ADR-0094, ADR-0100, ADR-0103,
  ADR-0105, ADR-0143, ADR-0144, ADR-0156; `toneforge-officejs` skill.

**Evidence and exit criteria**

- All production Office call sites enumerated and verified through `runInWord`; probe is
  destructive-free; acquisition coverage claims verified against tests and docs.
- Exit: read boundary verified non-mutating and truthful about coverage; host limitations
  remain explicitly open; no blocker findings.

**Likely verification commands**

- `npx vitest run tests/unit/word --exclude tests/unit/word/revisionAdapter*.test.ts` (or
  run the directory and attribute failures per slice)
- `npm run lint`
- `npm run typecheck`

---

### S13 — Sole mutation path and reformat orchestrator

**Highest-risk slice: default triage for any safety finding is blocker; mandatory deep
re-review after fixes.**

**Scope (verified paths)**

- `src/word/`: `revisionAdapter.ts`, `revisionInspection.ts`, `revisionOoxml.ts`
- `src/reformat/`: `orchestrator.ts`, `trackedEditing.ts`, `semanticApply.ts`, `index.ts`
- `tests/unit/word/revisionAdapter.test.ts`, `revisionAdapter.apply.test.ts`,
  `revisionInspection.test.ts`, `revisionOoxml.test.ts`
- `tests/unit/reformat/trackedEditing.test.ts`, `semanticRevisionApply.test.ts`
- `tests/integration/reformatOrchestrator.test.ts`, `safeApply.test.ts`,
  `semanticReviewApply.test.ts`
- `tests/fixtures/changePlans.ts`, `trackedRevisions.ts`
- `docs/architecture.md` safety section; `docs/privacy-security.md` safety boundaries

**Review questions**

- Is `revisionAdapter.ts` the only Word mutation path? Do `taskpane/` and `commands/` never
  import it (ESLint and grep)? Is `setStage01Passed()` called only from
  `prepareTrackedEditing()` and only after a fresh probe?
- Does `prepareTrackedEditing()` run a fresh non-destructive probe, map every planned change
  to its required capability, arm the adapter only when the complete plan is supported, and
  persist/respect the troubleshooting-only tracked-editing preference (ADR-0037, ADR-0038,
  ADR-0058, ADR-0075)?
- Does `applyReviewedPlan()` re-check freshness, refuse conflicts, refuse protected ranges and
  preservation violations, ensure managed Track Changes is established, and refuse when it
  cannot be established? Does it report mutation and verification outcomes separately
  (ADR-0088)?
- Are operation-specific capabilities enforced for text, style, paragraph, character,
  character-reset, and list-level mutations, with non-text plans verified from a fresh
  formatting snapshot rather than inferred from adapter success?
- Does the adapter validate stale state, conflicts, capabilities, ranges, payloads,
  dependencies, protection, and preservation before applying? Are reverse offsets and
  half-open→inclusive range boundary conversions correct (ADR-0156)?
- Does `revisionOoxml` escape XML correctly, and what is `revisionInspection` used for —
  never to mutate outside the adapter? Does revision overlap detection run before apply?
- Does `semanticApply` accept only an approved semantic revision as a value and write exactly
  one `Change` through the shared path, with no `Finding`-skipping bypass, and run the same
  stale/conflict/protection/preservation checks (ADR-0078, ADR-0095, ADR-0097)?
- Does the orchestrator compose snapshot → analysis → planning → preview → tracked apply
  correctly, never mutate on preview, and delegate full-document review without mutating
  Word?
- Are deleted smoke helpers truly absent from production code and UI, with no hidden
  re-entry point (ADR-0058)? Is there any surviving smoke or debug mutation action?
- Are post-apply readback/verification checks actually reading back changes and marking
  verification per-change, not trusting adapter success?
- Does any README/doc/test imply that mock-based verification closes real Word host
  verification? (It must not.)

**Governing invariants**

- `.roo/rules/zoo-rules-officejs-boundary.md`; canonical rule 4; ADR-0005, ADR-0037,
  ADR-0038, ADR-0058, ADR-0065, ADR-0075, ADR-0078, ADR-0088, ADR-0095, ADR-0097, ADR-0151,
  ADR-0156; `toneforge-officejs` and `toneforge-findings-pipeline` skills.

**Evidence and exit criteria**

- Complete apply call graph traced from UI commit action to adapter write; every gate traced
  to code and test; no bypass found.
- Exit: mutation path verified single, fail-closed, capability-armed, and independently
  verified post-apply. Any bypass is a blocker and blocks the batch from advancing to
  surfaces.

**Likely verification commands**

- `npx vitest run tests/unit/word/revisionAdapter.test.ts tests/unit/word/revisionAdapter.apply.test.ts tests/unit/word/revisionInspection.test.ts tests/unit/word/revisionOoxml.test.ts tests/unit/reformat tests/integration/reformatOrchestrator.test.ts tests/integration/safeApply.test.ts tests/integration/semanticReviewApply.test.ts`
- `npm run lint`
- `npm run typecheck`
- `npm run host:matrix` (record status; expect 0 fully passing)

---

### S14 — Commands, ribbon and taskpane logic, routing, settings and state

**Scope (verified paths)**

- `src/commands/`: `commandDefinitions.json`, `commandHandlers.ts`, `commandRegistry.ts`,
  `commands.ts`, `commands.html`, `ribbonState.ts`, `index.ts`
- `src/taskpane/` top-level: `index.ts`, `index.tsx`, `bootstrap.tsx`, `officeInit.ts`,
  `App.tsx`, `semantic.tsx`, `routes.ts`, `usePageNavigation.ts`, `reviewGate.ts`,
  `autoPreview.ts`, `setupStatus.ts`, `activeGovernance.ts`, `approvalControls.ts`,
  `batchApproval.ts`, `coverageVerdict.ts`, `findingFingerprint.ts`, `findingGroups.ts`,
  `findingLabels.ts`, `findingLocation.ts`, `findingNavigation.ts`, `findingsByType.ts`,
  `findingsSummary.ts`, `isIgnoredFinding.ts`, `occurrenceIdentity.ts`,
  `pendingChangeCards.ts`, `terminologyRows.ts`
- Subsystems: `src/taskpane/settings/*`, `src/taskpane/state/*`,
  `src/taskpane/workflow/workflowState.ts`, `src/taskpane/semantic/*`,
  `src/taskpane/troubleshooting/checks.ts`, `src/taskpane/copy/sectionCopy.ts`,
  `src/taskpane/shell/*` (shell logic and markup tests)
- Tests: `tests/unit/commands/*`, logic tests under `tests/unit/taskpane/` (routes,
  reviewGate, autoPreview, setupStatus, activeGovernance, approvalControls, batchApproval,
  coverageVerdict, finding*, occurrenceIdentity, pendingChangeCards, terminologyRows,
  copy/sectionCopy, settings/_, state/_, workflow/_, semantic/_, troubleshooting/checks,
  shell/*), `tests/helpers/homePage.ts`, `tests/fixtures/officeLoad.ts`
- Manifest command entries (manifest ownership in S01; parity checked jointly)

**Review questions**

- Commands: is there one command registry and do command entry points correspond to
  `commandDefinitions.json` and both manifests? Does a ribbon command get delivered whenever
  pressed (ADR-0079), open no pane when it cannot deliver its instruction (ADR-0106), and
  carry the right target/page (ADR-0109)? Is the rectangle/context menu command handled as a
  task pane command (ADR-0107)? Does `ribbonState` enable controls truthfully (no profile →
  disabled semantic action)?
- Routing: is `ROUTES` the single source of route labels and target mapping (ADR-0131)? Does
  every destination resolve to its own page with no silent fall-through to Home (ADR-0102)?
  Do breadcrumbs link to the page named (ADR-0137)? Is there one taskpane identity used
  consistently (ADR-0101, ADR-0108)?
- Navigation: does `usePageNavigation` and `navigationGuard` serialize navigation and handle
  failure without leaving inconsistent pane state? Is the command→page instruction honoured
  (ADR-0109)?
- State projection: is `workflowState` a canonical projection consumed by Home, with Home
  owning no workflow state (ADR-0043, ADR-0132)? Are `setupStatus`, `activeGovernance`,
  `coverageVerdict`, `reviewGate`, and `autoPreview` truthful and free of duplicate state?
- Findings logic: are review and ignore identities separate (ADR-0072), fingerprints exclude
  generated UUIDs, groups are decided by the run that produced them (ADR-0119), every group
  has a declared label (ADR-0155), and filters never hide a mandatory finding or count
  inaccurately?
- Approval/pending changes: are plan-level Apply/Reject the only mutation entry, approval
  controls expose no callback-less action, batch approval records one decision per
  occurrence, and unsafe groups are not auto-approved (ADR-0065, ADR-0141)?
- Settings models: are models pure; do they validate input, omit cleared optional fields,
  enforce role/connection composition fallback to mock, and avoid persisting secrets? Does
  `useAnnouncement` / `announcement` keep one live region with priority (ADR-0062)?
- Semantic surface logic: consent gates before any read/call, failure copy maps taxonomy to
  user words, apply concern requires explicit user action, and diagnostics do not leak
  content (ADR-0147, ADR-0148)?
- Troubleshooting: `checks.ts` is pure — no store reads, no Word, no AI, no React — and every
  remedy carries a `remedyTarget` naming an on-screen label (ADR-0069); tests pin labels.
- Copy: `sectionCopy.ts` matches UI labels and the copy audit; no retired wording.

**Governing invariants**

- `.roo/rules/zoo-rules-officejs-boundary.md`; canonical rules 4, 5; ADR-0043, ADR-0052,
  ADR-0062, ADR-0065, ADR-0069, ADR-0071, ADR-0072, ADR-0079, ADR-0101–ADR-0109, ADR-0119,
  ADR-0120, ADR-0131–ADR-0137, ADR-0141, ADR-0155, ADR-0157; `toneforge-findings-pipeline`
  and `toneforge-fluent9-ux` skills.

**Evidence and exit criteria**

- Command → manifest → handler → route → page trace for every ribbon control and destination.
- Edge-case tests for missing profile, no selection, partial coverage, stale plan, ignored
  finding, and failed host read inspected.
- Exit: command/routing/state logic verified truthful and single-owner; no direct adapter
  reach; no unreachable page branches.

**Likely verification commands**

- `npx vitest run tests/unit/commands tests/unit/taskpane`
- `npm run lint`
- `npm run typecheck`
- `npm run validate` (joint manifest parity)

---

### S15 — Taskpane UI/UX, theme and accessibility

**Scope (verified paths)**

- `src/taskpane/components/**` (common, semantic, settings and feature components — verified
  listing includes `FindingDetailOverlay.tsx`, `PendingChanges.tsx`, `ProfileRecordSection.tsx`,
  `LlmConnectionSettings.tsx`, `OpenRouterConnectionSettings.tsx`, `common/ConfirmDialog.tsx`,
  `common/DisclosurePanel.tsx`, `common/useToast.tsx`, etc.)
- `src/taskpane/pages/**` (Home, DeterministicReview, DeterministicStyle, ReviewWithoutProfile,
  GovernancePolicy, ConsistencyReview, SemanticReview, SemanticStyle, GeneralSettings,
  LlmSettings; `homeState.ts`, `profileStages.ts`)
- `src/taskpane/theme/**` (`FluentV9Provider.tsx`, `tokens.ts`, `toneForgeTheme.ts`, `icons.ts`)
- `src/taskpane/taskpane.css`, `src/taskpane/taskpane.html`, `src/taskpane/semantic.html`
- Entry components `src/taskpane/index.tsx`, `src/taskpane/bootstrap.tsx`,
  `src/taskpane/semantic.tsx`, `src/taskpane/shell/*`
- Component/UI tests under `tests/unit/taskpane/**` (accessibleNames, commonPrimitives,
  controlSizing, fluentV9Foundation, headingRamp, responsive, singleH1, theme, inlineType,
  nativeFieldMarkers, shellPrimitives, components/_, shell/_, pages/*),
  `tests/helpers/fluentV9.tsx`, `tests/unit/architecture/disclosureGuards.test.ts`,
  `noNewLegacyCss.test.ts`, `oneTaskpane.test.ts`
- Reference docs: `docs/accessibility.md`, `docs/ux-state-matrix.md`, `docs/ui-copy-audit.md`,
  `plans/taskpane-modern-ux-refactor-plan.md` (reference)

**Review questions**

- Design system: Fluent 9 provider and tokens used throughout (`toneForgeTheme.ts` is the only
  palette definition); no colour literals, no hard-coded font sizes outside the ramp, no inline
  font-weight/line-height objects (ADR-0077, ADR-0130, ADR-0135)? Are all visible controls
  Fluent 9 or explicitly documented as native (profile page decision in ROADMAP Phase 6/7)?
- Structure and accessibility: exactly one `h1` per pane, heading levels not skipped, sections
  use the single shared `Section`/surface rule (ADR-0140); every icon-only control has an
  accessible name; focus order, keyboard operation, and visible focus are provided; live
  region priority is correct (ADR-0062); dialogs use `ConfirmDialog` and transient outcomes
  `useToast` (no native confirm/alert/prompt, ADR-0133).
- Disclosure: every bespoke disclosure renders through `DisclosurePanel`; no `details`/
  `summary`; no retired class names (ADR-0136, disclosureGuards tests).
- Responsive/high contrast: 329px narrow state, reduced motion, forced-colours support verified
  as stylesheet rules; note jsdom cannot verify computed pixels — visual/host verification is
  an explicit open gate.
- State coverage: every page renders truthful empty, loading, blocked, partial-coverage,
  stale, error, and ready states; no state silently disables action without naming the remedy
  control (ADR-0069); matrix matches `docs/ux-state-matrix.md`.
- Copy and navigation: labels match routes/copy audit; no retired surfaces (smoke, debugging,
  telemetry, old rewrite comparison) render in the normal pane (ADR-0055, ADR-0058, ADR-0059).
- Error boundaries and bootstrap: pane startup failure renders an actionable error rather than
  blank pane; `officeInit` handles host failure; error boundary does not hide contract errors.
- Security/UX: no credential input persisted in ordinary settings draft; OpenRouter key lives
  in its own component/state and is cleared after submission (ADR-0050); redaction settings
  and consent toggles reflect actual defaults and cannot imply consent.
- Performance: no obvious render loop, unbounded list rendering, or heavy sync work on typing.
- Honesty: no UI claim states verification/release readiness that the host gate has not
  established.

**Governing invariants**

- ADR-0057, ADR-0062, ADR-0071, ADR-0077, ADR-0089, ADR-0121, ADR-0122, ADR-0123, ADR-0130,
  ADR-0133, ADR-0135, ADR-0136, ADR-0140, ADR-0142, ADR-0157; `toneforge-fluent9-ux` skill;
  canonical rule 7 for any credential input.

**Evidence and exit criteria**

- Component-by-page map with guard tests; state matrix coverage table; accessibility check
  list (names, headings, live regions, dialogs, disclosures, responsive rules).
- Exit: code-level UX/accessibility invariants verified; visual/AT/host behaviour remains
  documented as open external evidence, never marked PASS.

**Likely verification commands**

- `npx vitest run tests/unit/taskpane tests/unit/architecture`
- `npm run lint`
- `npm run build:check` (only when a Code fix touched styles/components and the orchestrator
  requests it; full graph is the gate)
- `npm run host:matrix` (record status)

---

### S16 — Test infrastructure, coverage, fixtures and guard tests

**Scope (verified paths)**

- `tests/setup.ts`, `tests/helpers/fluentV9.tsx`, `tests/helpers/homePage.ts`
- `tests/fixtures/`: `changePlans.ts`, `consistencyClaims.ts`, `deterministicReview.ts`,
  `expertProse.ts`, `officeLoad.ts`, `sampleDocs.ts`, `trackedRevisions.ts`
- `tests/integration/`: `llm-registry.test.ts`, `reformatOrchestrator.test.ts`,
  `safeApply.test.ts`, `semanticReviewApply.test.ts`
- `vitest.config.ts` thresholds/include/exclude
- `tests/unit/architecture/*`, `tests/unit/scripts/*`, `tests/unit/word/officeLoadContract.test.ts`,
  `autoScanInvariants.test.ts`
- Whole `tests/` inventory for gaps against the verified `src/` listing (newer files such as
  `src/core/domain/ReviewRequest.ts`, `src/taskpane/settings/terminologyText.ts`,
  `src/analysis/deterministic/*` must have corresponding tests or an explained reason)

**Review questions**

- Does `tests/setup.ts` mock only the minimal Office surface and reset state cleanly under
  `mockReset: true`, `clearMocks: true`, `restoreMocks: true`? Does any test leak globals or
  depend on execution order?
- Do deterministic engine tests avoid Office mocks? Do semantic/consistency tests use
  `MockAdapter` and never touch the network? Are provider/gateway tests offline?
- Are coverage thresholds still 80% with no per-module override? Is `all: false` and the
  include list documented; does the include list omit modules whose tests are claimed as
  coverage evidence (e.g. `src/taskpane/**` is not in `coverage.include` at planning time —
  confirm whether that is consistent with ROADMAP Stage 26 wording)? Is any coverage
  collapse explained by path-case duplication (ADR-0034)?
- Are fixtures shared rather than duplicated inline, and do fixtures avoid stale shapes from
  deleted modules?
- Do architecture/guard tests actually fail when invariants are broken (mutation-check by
  reading the assertion, or a temporary untracked probe cleaned up by the orchestrator)? Are
  allowlists minimal and free of retired entries?
- Are there skipped/`.todo` tests, tautological assertions, snapshot-only tests masking
  behaviour, or tests asserting mock behaviour rather than production behaviour?
- Does the test suite verify every contract claimed in docs: migrations v0→v15, manifest
  parity, skills validation, sentinel scanning, rewrite/retired surface absence, single
  mutation path, consent independence, label coverage?
- Is runtime acceptable for the graph stage, with no flaky time-based assertions or
  unhandled async rejections?

**Governing invariants**

- `.roo/rules/zoo-rules-test-coverage.md`; ADR-0034, ADR-0051; `toneforge-testing` skill.

**Evidence and exit criteria**

- Coverage and test-gap report per `src/` module; guard-test mutation evidence; fixture
  freshness list.
- Exit: test suite integrity verified; missing tests filed as findings (usually major when
  they allow a safety/privacy/correctness regression untested); no false coverage claims.

**Likely verification commands**

- `npm run test`
- `npm run test:coverage`
- `npm run lint`, `npm run typecheck`

---

### S17 — Documentation, ADR, privacy and status truth reconciliation

Run this slice last, after all code fixes, except for early reference reading during planning.

**Scope (verified paths)**

- `ROADMAP.md` (canonical status)
- `docs/architecture.md`, `docs/decision-log.md`, `docs/privacy-security.md`,
  `docs/project-state.md`, `docs/manual-verification.md`, `docs/accessibility.md`,
  `docs/ux-state-matrix.md`, `docs/ui-copy-audit.md`, `docs/consistency-benchmark.md`,
  `docs/perf-baselines.md`, `docs/onboarding.md`, `docs/profile-revision-practices.md`,
  `docs/style-identification-comparative-review.md`, `docs/CHANGELOG.md`, `docs/stages/*`
- `plans/*` referenced from ROADMAP/architecture/README (historical plans must stay clearly
  historical; do not delete history)
- `README.md`, `.roo/rules/*`, `.roo/skills/**`, `.cline/**` (sync/parity)
- `scripts/check-docs.mjs`, `scripts/validate-skills.mjs`

**Review questions**

- Does every status claim in `ROADMAP.md` match current code and verification evidence? Are
  host-gate statements still accurate (Stage 27 PARTIAL, Stage 28 BLOCKED, host matrix 0
  passing)? Does `release:check` remain blocked?
- Is `docs/project-state.md` an evidence index that points to ROADMAP, not a competing
  status table? Are conflicts cross-referenced or corrected?
- Does `docs/architecture.md` match verified module boundaries and data flow after fixes? Flag
  and correct verified stale references: technology stack still states React 18 and Fluent UI
  v8 while `package.json` has React 19 and Fluent v9 (ADR-0130, ADR-0142); data flow names
  `analysis/consistencyChecker` absent from the verified `src/analysis/` listing; any other
  reference not resolving.
- Does `docs/privacy-security.md` match actual redaction, consent, gateway, and no-secret
  behaviour after fixes? Verify the diagnostics-exemption ADR citation (file cites ADR-0056
  around line 115; ADR-0056 is analysis acquisition — identify the intended ADR and correct).
  Reconcile statements about credentials being "not accepted by the Settings form" with the
  OpenRouter key component (ADR-0050) if wording is misleading.
- Does `docs/manual-verification.md` record only real human host observations, with dates and
  hosts, and does `host:matrix` parse it truthfully?
- Does `docs/decision-log.md` contain an ADR for every architectural decision made during
  this review/fix pass, appended with the next unused number, no reused numbers, and superseded
  ADRs marked rather than contradicted?
- Are accessibility, UX state matrix, copy audit, and perf baseline documents aligned with
  components/routes after UI changes?
- Do `check-docs` link checks cover every Markdown file and skill root? Are there broken links
  or orphaned plans?
- Are `.cline` and `.roo` rules/skills still in sync and still accurately quoting ADRs and
  state/code facts (e.g. state version constant)?
- Is CHANGELOG updated consistently with actual changes if required by repository convention?

**Governing invariants**

- `.roo/rules/zoo-rules-commit-docs.md`; ADR-0051, ADR-0083; documentation policy in
  `ROADMAP.md:483` (ROADMAP canonical, supporting docs are evidence/guides).
- Never claim verification you did not perform; never describe mocked-host evidence as host
  verification; never describe an automated green run as release-ready.

**Evidence and exit criteria**

- Documentation truth table: claim → code/test/command evidence → verdict, for all status,
  architecture, privacy, accessibility, and ADR statements changed or touched by the review.
- Exit: all docs align with verified code and truthful statuses; ADRs added for decisions;
  no broken docs validation; final ROADMAP/project-state update recorded.

**Likely verification commands**

- `npm run docs:validate`
- `npm run skills:validate`
- `npm run verify` (final full graph after all fixes and docs updates)
- `npm run release:check` (must remain blocked while host evidence is open; record the state)
- `npm run host:matrix` (record state)

## 6. Findings and reporting format

Every finding from Senior Reviewer uses this shape:

```text
Finding ID: S<nn>-F<nn>
Title: <short statement of the defect>
Severity: blocker | major | minor
System: S<nn> — <system name>
Owner system / affected systems: S<nn> / S<nn>, S<nn>
Evidence:
  - file/path.ext:line — what the code does
  - file/path.ext:line — what the contract/ADR/doc requires
  - command output or missing test path if applicable
Violated invariant: <rule/ADR/architecture row/test expectation>
Impact: <what goes wrong for user, data, privacy, or truthfulness>
Recommendation: <concrete code/doc/test fix, minimal per Ponytail>
Fix class: code | test | docs | config | ADR
Verification after fix: <exact test/command and expected outcome>
Re-review required: yes | no (mandatory yes for blocker/major and any cross-system change)
```

Severity definitions:

- **Blocker:** false safety/privacy/release claim; mutation bypass; persisted or logged
  credential; state corruption/data loss; a boundary that grants a non-deterministic engine or
  UI access to Word mutation/AI where forbidden; manifest/build/verification graph genuinely
  broken; a guard silently not enforcing its claimed invariant; a truthfulness claim that
  cannot be evidenced.
- **Major:** implementation contradicts a documented contract/ADR/state schema without
  immediate data-loss/privacy exposure; missing validation or migration; untested safety
  contract; misleading user-facing state; ownership duplication that will drift; missing
  required test/guard for a real invariant; dead reachable retired path.
- **Minor:** YAGNI/dead code, duplicate helper, naming/docs drift without behavioural or safety
  effect, test hygiene, small UX copy mismatch, performance nit.

Triage rules:

- Blocker: always fix in this effort; cannot be deferred; blocks the batch from advancing.
- Major: fix in this effort, or if genuinely external-evidence-only (e.g. real Word host
  behaviour), convert to a truthful limitation/status with owner and evidence, never a PASS.
- Minor: fix when local and low-risk in the same batch, or record in a deferred list with
  rationale; if it touches a shared invariant or boundary, treat as major for re-review.

## 7. Orchestration loop

```mermaid
flowchart TD
  A[Architect plan approved] --> B[Baseline: git status and verification snapshot]
  B --> C[Delegate S01 review to Senior Reviewer]
  C --> D[Triage findings in orchestrator]
  D --> E{Any blocker?}
  E -- yes --> F[Code mode fix with targeted test]
  E -- no --> G[Batch remaining fixes]
  F --> H[Senior Reviewer re-verify finding and diff]
  G --> H
  H --> I{Verified?}
  I -- no --> F
  I -- yes --> J[Run targeted checks then batch verify]
  J --> K{More systems in batch?}
  K -- yes --> C
  K -- no --> L[Next batch]
  L --> M[Final S17 docs and status reconciliation]
  M --> N[Full npm run verify and host matrix record]
  N --> O{Stop conditions met?}
  O -- no --> F
  O -- yes --> P[Report verified corrections and open limitations]
```

Operating rules:

1. **Baseline first.** Orchestrator records `git status`, current branch/HEAD, and the state of
   `npm run verify`, `npm run host:matrix`, `npm run release:check`. If the working tree has
   uncommitted changes, resolve how they are handled (commit/stash/branch) before review so
   findings and fixes are attributable. Do not treat an unverified claim in chat as evidence.
2. **One slice at a time to Senior Reviewer.** Each delegation includes: system ID, scope
   paths, spot-checks, governing invariants, reporting format, and "read-only, do not edit".
   For huge slices (S11, S15) delegate internal sub-slices and merge findings.
3. **Triage centrally.** The orchestrator assigns owner system, checks duplicates/cross-system
   impact, and batches fixes so Code mode handles one system (or tightly coupled pair) per
   change set.
4. **Fix in Code mode.** Each fix must include a focused test or guard for the defect when
   testable; when not testable locally (host-only), the fix must state why and update the
   limitation record. Follow `.roo/rules/` and run `npm run lint`/`typecheck` on touched code.
5. **Re-verify material findings.** Senior Reviewer re-inspects the exact diff and evidence
   for every blocker/major and any cross-system change; minor fixes are re-verified only if
   they touched shared code, guards, docs claims, or a boundary. Re-review returns
   `verified | not verified | regressed` with file/line evidence.
6. **Verification cadence.**
   - After each fix set: targeted tests + `npm run lint` + `npm run typecheck` + relevant
     script (`validate`, `docs:validate`, `skills:validate`, `secrets:scan`, `build:check`).
   - After each batch (and at the end): `npm run verify`; record `build/verification/summary.json`
     outcome. If any stage fails, attribute owner per graph (`repository-code`,
     `dependency-install`, `build-package`, `external-evidence`) and fix before proceeding.
   - Host gate: run/record `npm run host:matrix`; never mark it satisfied from automated work.
7. **Cross-system change protocol.** A fix to a contract, boundary, migration, or shared helper
   triggers mandatory targeted re-run of every listed dependent system's tests and a
   re-review note in each affected system's ledger entry. If the fix changes a documented
   contract, an ADR entry is required (S17 verifies).
8. **Ledger.** Maintain a review ledger (recommended: `plans/systematic-codebase-review-ledger.md`,
   created when execution starts) with per-system status:
   `not started | reviewing | findings open | fixes in progress | re-review | verified`,
   finding IDs, dispositions, verification evidence, and open limitations. This plan file
   remains the method.
9. **Commits.** Conventional commits with roadmap-aligned scopes
   (`.roo/rules/zoo-rules-commit-docs.md`), body explaining why plus finding IDs; no secrets;
   update ROADMAP/project-state/decision-log with the fix or in the close-out commit.

Cross-system findings handling:

- Record `ownerSystem` (where the invariant lives) and `affectedSystems`.
- Fix at the owning boundary; add regression coverage in the owner and, where useful, a
  consumer integration test in the affected system.
- If two systems disagree about ownership (e.g. shared helper duplication, label mapping,
  manifest command parity), Architect decides the single owner, records the decision in an
  ADR if architectural, and updates `docs/architecture.md` if a boundary changes.
- Do not fix the same defect in two copies; delete the duplicate and wire the one owner.

Deferred limitations handling:

- A limitation may be deferred only when it is external-evidence-only (real Word host,
  assistive technology, live provider custody, calibration with real prose, production
  gateway), explicitly out of scope by an approved product decision, or a minor cleanup item
  accepted in writing by the orchestrator.
- Every deferred item records: reason, classification (`external-evidence` /
  `accepted-product-limitation` / `minor-deferred`), owner, where it is tracked
  (`ROADMAP.md`, `docs/project-state.md`, `docs/manual-verification.md`), and the exact status
  label used (never PASS if evidence is missing).
- Blockers and major safety/privacy/mutation/state defects cannot be deferred; they must be
  fixed or the affected claim must be retracted in docs.

Definition of "verified and corrected":

A finding is closed only when all are true:

1. Code/doc/config fix is applied and matches the recommended invariant with no new boundary
   violation.
2. Senior Reviewer re-verified the fix against exact file/line evidence (or a documented
   reason the change is provably equivalent and low-risk for a minor item).
3. A test, guard, or explicit manual-evidence procedure covers the defect; or the finding is
   explicitly an external-evidence limitation recorded truthfully.
4. Targeted checks and the relevant verification stages pass; for final state,
   `npm run verify` passes the automated graph.
5. If a contract changed, the ADR and architecture/privacy docs are updated; if behaviour
   changed, UI copy/state docs are updated.
6. The ledger records evidence and disposition. Automated green does not imply host or
   release verification.

Definition of "documented limitation":

A residual gap with explicit status and owner in ROADMAP/project-state (or manual-verification
for host evidence), no claim of passing, and, for architectural deviations, an ADR. Examples:
real Word host matrix incomplete, production credential custody undecided, visual rendering
unverified in jsdom, consistency engine uncalibrated against real prose.

## 8. Stop conditions

The review is complete only when all of the following hold:

1. Every system S01–S17 has a completed review with a ledger entry; no system is marked
   implicitly skipped.
2. Zero open blockers. Zero open majors, or each remaining major is explicitly classified as
   external-evidence and recorded truthfully, with orchestrator approval.
3. Every fix has a re-review verdict and evidence; no "fixed but unverified" item remains.
4. Cross-system impacts have been re-tested; boundary/contract changes have ADR/doc updates.
5. `npm run verify` has been run after the final change and its result recorded; any failing
   stage has an owner and remediation or is explicitly documented (a green run is still not a
   release).
6. `npm run release:check` and `npm run host:matrix` states are recorded truthfully; the
   Word-host gate remains recorded as open unless a human supplied real host evidence.
7. `ROADMAP.md`, `docs/project-state.md`, `docs/decision-log.md`, `docs/privacy-security.md`,
   `docs/architecture.md`, accessibility/UX docs and README (where affected) reflect the
   final verified state.
8. Deferred limitations list is complete and agreed by the orchestrator.
9. No unpushed/untracked review artifacts, stray logs, or temporary probe files remain.

Escalate and pause the loop if:

- A fix requires a product/security decision (production credential custody, consent model),
- A fix would create a new non-deterministic engine or contradict ADR-0052/ADR-0096,
- A fix requires a new dependency or public manifest contract change,
- Real Word host evidence is needed to decide whether a behaviour is even correct,
- Verification infrastructure itself cannot distinguish failure from absence of work.

## 9. Execution matrix

| System                                            | Order / Batch | Reviewer focus                                                                                                                                                    | Likely verification commands                                                                                                                                                                                                                                                                                                                                        | Depends on             |
| ------------------------------------------------- | ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------- |
| S01 Verification, build, manifests, CI, release   | 1 / B1        | graph stages are real; host gate honesty; manifest/packaging/sentinel; scripts security joint with S09                                                            | `npm run verify`, `npm run validate`, `npm run secrets:scan`, `npm run host:matrix`, `npm run release:check`, `npx vitest run tests/unit/scripts`                                                                                                                                                                                                                   | none                   |
| S02 Architecture guards, ESLint, agent governance | 2 / B1        | each documented boundary enforced; flat-config ordering; guard tests prove failure; .cline/.roo parity                                                            | `npm run lint`, `npm run typecheck`, `npm run skills:validate`, `npx vitest run tests/unit/architecture tests/unit/scripts/validateSkills.test.ts`                                                                                                                                                                                                                  | S01                    |
| S03 Core domain contracts                         | 3 / B2        | Zod strictness, secret-free schemas, revision/identity/coverage contracts, strict optional types                                                                  | `npx vitest run tests/unit/core/domain`, `npm run typecheck`, `npm run lint`                                                                                                                                                                                                                                                                                        | S02                    |
| S04 State persistence, migrations, selectors      | 4 / B2        | v0→v15 additive migrations, corrupt fallback, consent independence, both stores, selectors single source                                                          | `npx vitest run tests/unit/core/state`, `npm run typecheck`                                                                                                                                                                                                                                                                                                         | S03                    |
| S05 Shared utilities and Office helpers           | 5 / B2        | runInWord single entry, redaction/logger/error diagnostics, pure text helpers, no duplicate helpers                                                               | `npx vitest run tests/unit/shared`, `npm run lint`, `npm run typecheck`                                                                                                                                                                                                                                                                                             | S03                    |
| S06 Deterministic rules, formatting, style        | 6 / B3        | purity; profile field wiring; category/label/planner ownership; offsets; formatting not-read defaults; style quality/draft gates                                  | `npx vitest run tests/unit/rules tests/unit/formatting tests/unit/style tests/unit/analysis/deterministic`, `npm run lint`                                                                                                                                                                                                                                          | S04, S05               |
| S07 Change planning, governance binding, export   | 7 / B3        | changes purity; validation; conflicts/stale/preconditions/revision overlap; report-only vs correctable; export coverage gate                                      | `npx vitest run tests/unit/changes tests/integration/safeApply.test.ts`                                                                                                                                                                                                                                                                                             | S06                    |
| S08 Analysis core, deterministic review, coverage | 8 / B4        | deterministic purity; coverage truthfulness; run identity; anchor refusal; stale doc reference                                                                    | `npx vitest run tests/unit/analysis/analysisContext.test.ts tests/unit/analysis/anchorResolution.test.ts tests/unit/analysis/coverage.test.ts tests/unit/analysis/incrementalCoordinator.test.ts tests/unit/analysis/unifiedFindings.test.ts tests/unit/analysis/deterministic`                                                                                     | S03, S06, S07          |
| S09 AI providers, prompts, gateway, privacy       | 9 / B4        | credential-free adapters; gateway origin/token/nonce; prompt gate; response validation; retry/abort; redaction; egress consent                                    | `npx vitest run tests/unit/ai tests/integration/llm-registry.test.ts tests/unit/scripts/devGateway.test.ts tests/unit/scripts/devBroker.test.ts`, `npm run secrets:scan`                                                                                                                                                                                            | S03, S05               |
| S10 Semantic review and preservation              | 10 / B4       | value-not-plan; offline preservation; consent and prompt gate; budgets; telemetry no content; failure taxonomy                                                    | `npx vitest run tests/unit/analysis/semantic tests/integration/semanticReviewApply.test.ts`                                                                                                                                                                                                                                                                         | S08, S09               |
| S11 Consistency engine C1–C10                     | 11 / B4       | sanctioned exception boundary; consent independence; extraction/normalisation/indices determinism; comparison/decision; encryption/TTL; benchmark honesty         | `npx vitest run tests/unit/analysis/consistency`                                                                                                                                                                                                                                                                                                                    | S08, S09               |
| S12 Word read boundary                            | 12 / B5       | runInWord everywhere; probe non-destructive; acquisition coverage honesty; observer identity; selection anchors; no consistency import                            | `npx vitest run tests/unit/word --exclude tests/unit/word/revisionAdapter*.test.ts`, `npm run host:matrix`                                                                                                                                                                                                                                                          | S03, S05               |
| S13 Mutation path and reformat orchestrator       | 13 / B5       | single mutation path; fresh probe arm; managed Track Changes; pre-apply gates; post-apply readback; no bypass/smoke                                               | `npx vitest run tests/unit/word/revisionAdapter.test.ts tests/unit/word/revisionAdapter.apply.test.ts tests/unit/word/revisionInspection.test.ts tests/unit/word/revisionOoxml.test.ts tests/unit/reformat tests/integration/reformatOrchestrator.test.ts tests/integration/safeApply.test.ts tests/integration/semanticReviewApply.test.ts`, `npm run host:matrix` | S07, S10, S12          |
| S14 Commands, ribbon, taskpane logic              | 14 / B6       | manifest parity; command delivery; route destinations; single workflow projection; finding identity/groups; approval gates; pure troubleshooting; settings models | `npx vitest run tests/unit/commands tests/unit/taskpane`, `npm run validate`                                                                                                                                                                                                                                                                                        | S04, S07, S13          |
| S15 Taskpane UI/UX, theme, accessibility          | 15 / B6       | Fluent 9 tokens; heading/accessible names/live regions/dialogs/disclosure; state matrix; responsive rules; no retired surfaces; honest visual limitation          | `npx vitest run tests/unit/taskpane tests/unit/architecture`, `npm run host:matrix`                                                                                                                                                                                                                                                                                 | S14                    |
| S16 Test infrastructure, coverage, fixtures       | 16 / B7       | mock hygiene; shared fixtures; guard tests prove failure; coverage include/threshold truth; missing tests; no tautological tests                                  | `npm run test`, `npm run test:coverage`, `npm run lint`, `npm run typecheck`                                                                                                                                                                                                                                                                                        | all code systems fixed |
| S17 Docs, ADR, privacy, status truth              | 17 / B7       | ROADMAP truth; ADR references/updates; privacy doc accuracy; tech-stack drift; manual-verification; schema/version constants match docs                           | `npm run docs:validate`, `npm run skills:validate`, `npm run verify`, `npm run release:check`, `npm run host:matrix`                                                                                                                                                                                                                                                | all code systems fixed |

## 10. Recommended batch strategy for the orchestrator

| Batch                           | Review scope                         | Fix scope                                                                  | Re-verify                                                                                               | Gate to advance                                                              |
| ------------------------------- | ------------------------------------ | -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| B0 — Baseline                   | none                                 | none                                                                       | none                                                                                                    | git working tree plan agreed; baseline verification and host matrix recorded |
| B1 — Gate truth                 | S01, S02                             | verification scripts/config, manifests, ESLint scopes, guard tests         | reviewer re-check every blocker/major; `npm run verify`                                                 | graph and guards trustworthy; no blocker open                                |
| B2 — Contracts and state        | S03, S04, S05                        | domain schemas, migrations, shared helpers/Office wrapper                  | targeted core/shared tests + re-review; `npm run verify`                                                | contracts stable for downstream slices                                       |
| B3 — Deterministic and planning | S06, S07                             | rules/formatting/style/changes fixes + tests                               | targeted tests + re-review; `npm run verify`                                                            | deterministic purity and plan gates verified                                 |
| B4 — Analysis and AI            | S08 (then S09 then S10, S11)         | analysis core, AI layer, semantic, consistency (S11 may split 11a/11b/11c) | targeted looptests + re-review; `npm run verify`                                                        | no boundary/privacy/consent blockers; AI contracts stable                    |
| B5 — Word and mutation          | S12, then S13 (review S13 after S12) | readers/probes/observer, then mutation/orchestrator                        | deep re-review of S13 blockers; integration tests; `npm run host:matrix` recorded                       | single mutation path verified; no bypass; host limitations remain open       |
| B6 — Surfaces                   | S14, S15                             | commands/routing/logic then components/pages/styles                        | component/logic tests + re-review; `npm run build:check` if styles/components changed; `npm run verify` | no misleading states/claims; accessibility code invariants verified          |
| B7 — Cross-cutting close-out    | S16, then S17                        | test gaps/fixtures, docs/ADRs/status                                       | final `npm run verify`, `docs:validate`, `skills:validate`, record `release:check` and `host:matrix`    | stop conditions in section 8 met                                             |

Delegation tips:

- Keep each Senior Reviewer task to one system or an explicit S11/S15 sub-slice. Returning
  to the same system for re-review after fixes is a separate re-verify task with the
  finding IDs and exact diffs in the prompt.
- Code fixes for a system stay in that system unless a cross-system change is explicitly
  approved by the orchestrator; when crossing, list affected systems and add their targeted
  test re-runs to the same batch.
- Do not let S17 absorb code findings; S17 only reconciles documentation/status/ADR after code
  systems are fixed (plus early reference checks).
- Surface host/visual limitations in the final report exactly as status docs state them.

## 11. Planning observations and unknowns for the orchestrator

Observed during inspection (not asserted findings; Senior Reviewer must verify and file under
the owning system):

1. `docs/architecture.md:378` technology stack says React 18 and Fluent UI v8, while
   `package.json:48-51` lists React 19 and `@fluentui/react-components` v9, and ADR-0130 /
   ADR-0142 record the migrations. Candidate S17 doc drift.
2. `docs/architecture.md:244` names `analysis/consistencyChecker`, which did not appear in the
   verified `src/analysis/` file listing at planning time. Candidate stale reference (S08/S17).
3. `docs/privacy-security.md:115` cites ADR-0056 for the diagnostics redaction exemption, while
   `docs/decision-log.md:1038` ADR-0056 is "Analysis acquisition is gated on probed
   capabilities and degrades to text". Verify the intended ADR reference (S05/S17).
4. `vitest.config.ts:16-28` coverage `include` does not include `src/taskpane/**`; ROADMAP
   Stage 26 wording says taskpane TSX is exercised by component tests and the production build.
   Verify the intended coverage accounting and whether the wording overclaims coverage (S16/S17).
5. Root working tree at planning time contained `.env`, `requests.log`, `verify*.log`, and
   `vitest-full.log`. Verify `.gitignore`, secret-scan scope, and cleanup expectations before
   review begins (S01 baseline).
6. `src/rules/` at planning time contained only `index.ts`, `language.ts`, `protection.ts`,
   `typography.ts`, while `tests/unit/rules/` contains many focused rule test files. Reviewers
   should verify the consolidated module contents and its exports; do not assume a missing rule
   file means a missing rule.
7. The working tree may contain uncommitted changes across many taskpane files (open files
   observed). The orchestrator must establish the baseline/commit policy before starting B0.

Unknowns the orchestrator must resolve before delegating:

- Branch/commit policy for fixes (single branch, per-batch commits, whether to preserve
  existing uncommitted work).
- Whether to create `plans/systematic-codebase-review-ledger.md` as the execution ledger and
  whether review reports live in chat only or are saved per slice.
- Which Word hosts are in-scope release commitments for the final limitation statement
  (desktop only evidenced; web Chrome/Edge and Mac open per ROADMAP).
- Whether any small root-level hygiene items (`*.log`, `.env` handling) are in scope for this
  review or tracked separately.
- Whether the orchestrator wants S15 `build:check` and `npm run verify` run after every UI fix
  batch or only at batch close (plan recommends batch close; build always before final stop).
