# ToneForge — Authoritative Roadmap and Work Status

> **Status source of truth:** this file is the canonical implementation plan,
> sequencing record, status ledger, and release-gate record for ToneForge.
> `docs/project-state.md` is a compatibility/evidence index that cross-references
> this file; it is not a second plan. Supporting guides are design references or
> historical records and must not override this document.
>
> **Audit baseline:** 2026-09-24. Commit `551667d` records the A–G refactor
> candidate. This audit reconciles that commit against the implementation,
> tests, configuration, manifests, CI, and release scripts.

## Mission

Build ToneForge as a professional document quality review and editorial
governance platform for Microsoft Word — document-centred, profile-aware and
author-controlled. Its five primary functions are to:

- learn and govern the writing standard from suitable samples: one editable
  `StyleProfile` plus a `GovernanceProfile` envelope resolved into one
  `ResolvedPolicy` per run;
- understand the captured document revision, its structure, exclusions and
  source locations;
- review three distinct engines — Style (how it is written), Tone (how it
  sounds) and Substance (what it says) — as separate evidence-bearing reports;
- explain evidence and support author decisions; and
- improve the document under author control through an auditable reviewed
  `ChangePlan`, preview-before-apply and the single native Word mutation path.

ToneForge is not a generic chatbot, ghostwriter, automatic rewriting service,
document-management system, legal or technical decision-maker, or external
fact-checker; document assurance is an evidence-led review process, not
certification or a guarantee of correctness. Its existing foundation includes
editable style learning, deterministic micro-consistency and formatting checks,
the opt-in consistency review, unified findings, provider-agnostic LLM
integration, and explicit privacy, security, accessibility, testing and
host-compatibility discipline. Planned Tone and combined-review capabilities are
tracked in the ledger below and are not claimed as implemented.

## Canonical rules

### Deterministic first

Use code for measurable or safely enumerable behavior, including typography,
quotes, whitespace, terminology, capitalization, spelling variants, formatting,
structure, coverage, protection, and preservation checks.

### AI only where interpretation is necessary

Use an LLM for tone, voice, rhetorical style, semantic flow, nuanced register,
grammar ambiguity, concision, and meaning-preserving editorial suggestions. AI is
optional and must not be required for deterministic governance.

### One canonical profile

The editable [`StyleProfile`](src/core/domain/StyleProfile.ts) remains the
profile learned from samples. The refactor adds an additive
[`GovernanceProfile`](src/core/domain/GovernanceProfile.ts) envelope for scope,
protection, terminology, editorial policy, rules, and provenance. The envelope
does not replace the existing profile contract.

### One mutation path

All proposed changes flow through `ChangePlan` and the
[`revisionAdapter`](src/word/revisionAdapter.ts). UI, rules, analysis, and
orchestration code do not mutate Word directly. The Stage 18 smoke helpers
were removed; the live evidence they produced is retained in
[`docs/manual-verification.md`](docs/manual-verification.md) as a record, not as
a tool (ADR-0058).

### Coverage is measurable

Analysis records a [`CoverageReport`](src/core/domain/DocumentSnapshot.ts) when
structured nodes are available. Incomplete coverage blocks full-document review;
a partial run must not be presented as complete.

### Preserve source identity

Nodes and findings retain node identifiers, source paths, and/or character ranges
where the current Word API exposes them. The current text-offset path remains the
compatibility path until node-based navigation is proven in real Word.

### Privacy gate

Raw document text may leave the add-in only through an explicit raw-text opt-in.
Consent is two independent flags — `semanticOptIn` and
`consistencyReviewConsent` — each defaulting to `false` and never derived from
another; the spot and full-document consents are retired and retained only for
migration (ADR-0055). AI prompts require `includeRawText: true`, and model
responses are parsed with Zod.

## Verified architecture

The current code has two connected but distinct paths:

```text
Style sample
    -> deterministic metrics + optional semantic profile
    -> editable/versioned StyleProfile
    -> GovernanceProfile envelope
    -> structured DocumentSnapshot
    -> deterministic rules/formatting + optional AI review
    -> unified Findings
    -> ChangePlan
    -> stale/conflict/protection/preservation checks
    -> preview/confirmation
    -> revisionAdapter
    -> Word revisions
```

### Current modules and evidence

| Area                | Implemented evidence                                                                                                                                                                                                                                     | Boundary/status                                                                                                                                              |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Core domain         | [`StyleProfile`](src/core/domain/StyleProfile.ts), [`Finding`](src/core/domain/Finding.ts), [`Change`](src/core/domain/Change.ts), [`ChangePlan`](src/core/domain/ChangePlan.ts)                                                                         | Zod-validated, strict TypeScript, additive refactor fields                                                                                                   |
| Refactor domain     | [`DocumentSnapshot`](src/core/domain/DocumentSnapshot.ts), [`GovernanceProfile`](src/core/domain/GovernanceProfile.ts), [`ReviewRequest`](src/core/domain/ReviewRequest.ts)                                                                              | Present in working tree; review/phase gates remain qualified                                                                                                 |
| Persistence         | [`persistence.ts`](src/core/state/persistence.ts), [`migration.ts`](src/core/state/migration.ts)                                                                                                                                                         | Schema v15 with v0→v14 compatibility migration, governance-policy history, dual-role LLM bindings, Office roaming settings plus localStorage fallback        |
| Deterministic rules | [`typography`](src/rules/typography.ts), [`language`](src/rules/language.ts), [`protection`](src/rules/protection.ts)                                                                                                                                    | Pure; no Office, LLM, or UI imports                                                                                                                          |
| Formatting          | [`formatting`](src/formatting/index.ts) and [`formattingReader`](src/word/formattingReader.ts)                                                                                                                                                           | Pure DTO engines; Word reads through `runInWord`                                                                                                             |
| Analysis            | [`unifiedFindings`](src/analysis/unifiedFindings.ts), [`deterministicReviewEngine`](src/analysis/deterministic/deterministicReviewEngine.ts), [`coverage`](src/analysis/coverage.ts), [`incrementalCoordinator`](src/analysis/incrementalCoordinator.ts) | Pure/semantic boundaries; coverage and incremental behavior are qualified                                                                                    |
| AI                  | [`providers`](src/ai/providers/index.ts), [`prompts`](src/ai/prompts/index.ts), [`LlmRole`](src/core/domain/LlmRole.ts), `review`                                                                                                                        | Provider abstraction, retry, redaction, consent-gated structured review; dual-role bindings (general + consistency_decision) over gateway-routed connections |
| Planning            | [`planner`](src/changes/planner.ts), [`conflictDetector`](src/changes/conflictDetector.ts), [`staleGuard`](src/changes/staleGuard.ts), [`exportAdapter`](src/changes/exportAdapter.ts)                                                                   | Pure planning and export; no Word mutation                                                                                                                   |
| Word boundary       | [`documentReader`](src/word/documentReader.ts), [`sourceLocator`](src/word/sourceLocator.ts), [`documentObserver`](src/word/documentObserver.ts), [`revisionAdapter`](src/word/revisionAdapter.ts)                                                       | Host access uses `runInWord`; adapter is the only mutation owner                                                                                             |
| UI                  | [`Dashboard`](src/taskpane/shell/PaneRouter.tsx), Phase C/F components, `ReformatPanel`                                                                                                                                                                  | Task pane; no direct adapter import; host UX evidence incomplete                                                                                             |
| Verification        | [`package.json`](package.json), [`vitest.config.ts`](vitest.config.ts), [`eslint.config.mjs`](eslint.config.mjs), [`validate-manifest.mjs`](scripts/validate-manifest.mjs), [`stage-verify.mjs`](scripts/stage-verify.mjs)                               | Automated chain and the 80% exercised-core coverage gate pass; UI entry points and generated bundles remain separately verified by build/component tests     |

## Git and repository evidence

- The only local branch is `main`; `origin/main` is the sole remote branch.
- Local `main` is 44 commits ahead of `origin/main` at the audit baseline.
- Git history contains the original Stage 00–22 implementation, Stage 18 live
  smoke evidence, Stage 20–22 implementation, and the committed Phase B
  observer commit `d9a7dbf`.
- Commit `551667d` integrates the A–G refactor candidate as current source and
  documentation; its automated verification passed before commit.
- No merge commit is used as implementation evidence; commit messages, source,
  tests, and CI are the audit basis.

## Original stages: verified status

The original 00–28 stage map remains preserved. Status meanings:

- **PASS** — implementation and automated gate evidence are present and green.
- **PASS WITH DOCUMENTED LIMITATION** — implementation and relevant tests exist,
  but a known limitation remains.
- **IMPLEMENTED** — code and focused tests are committed, but live host or other
  named acceptance evidence remains open.
- **PARTIAL** — some implementation exists, but a required behavior or gate is
  unverified.
- **BLOCKED** — a prerequisite or hard gate prevents a PASS claim.
- **NOT STARTED** — no implementation was verified.

| Stage | Scope                      | Status                          | Evidence and qualification                                                                                                                                                                                                                                                                                                                                                                                    |
| ----- | -------------------------- | ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 00    | Repository discovery       | PASS                            | Baseline files and repository inventory exist.                                                                                                                                                                                                                                                                                                                                                                |
| 01    | Office.js capability spike | PASS WITH DOCUMENTED LIMITATION | Desktop Word probe and live tracked text smoke with the add-in-only manifest are recorded in [`manual-verification`](docs/manual-verification.md). Unified-manifest evidence is required and pending; web Chrome, web Edge, and Mac remain untested; styles and breaks remain false on the tested host.                                                                                                       |
| 02    | Scaffold                   | PASS                            | Build, manifest JSON/XML fallback, assets, tests, CI, and hooks exist.                                                                                                                                                                                                                                                                                                                                        |
| 03    | Cline governance           | PASS                            | `.cline` rules and 11 canonical skills in both `.cline/skills` and the synced `.roo/skills` root exist, and `npm run skills:validate` enforces parity.                                                                                                                                                                                                                                                        |
| 04    | Domain model               | PASS                            | Core Zod contracts and tests exist.                                                                                                                                                                                                                                                                                                                                                                           |
| 05    | Storage/state              | PASS                            | Persistence, v5 migration, governance-policy history, and corruption fallback exist.                                                                                                                                                                                                                                                                                                                          |
| 06    | LLM provider layer         | PASS                            | Gateway-routed adapters (OpenAI, Anthropic, OpenRouter) and the offline mock, registry, retry, redaction, and tests exist. Two roles — `general` and `consistency_decision` — bind separately over opaque connections (ADR-0127).                                                                                                                                                                             |
| 07    | Settings UI                | PASS                            | Settings is two pages (ADR-0129): **LLM Settings** (`llm-settings`) mounts the provider connections, redaction, and consent dashboard; **General Settings** (`general-settings`) mounts the project-wide scanning, tracked-editing, and styling sections. Provider, consent, scanning, tracked-editing, and theme settings persist; telemetry is retired (ADR-0059).                                          |
| 08    | Style sample               | PASS                            | Selection-preferred capture, clipboard fallback, and quality gate exist.                                                                                                                                                                                                                                                                                                                                      |
| 09    | Deterministic metrics      | PASS                            | Pure metrics and tests exist.                                                                                                                                                                                                                                                                                                                                                                                 |
| 10    | Style profiler             | PASS                            | Mock-driven semantic profiling and opt-in tests exist.                                                                                                                                                                                                                                                                                                                                                        |
| 11    | Editable Style Profile UI  | PASS                            | Editor, validation, save/reset, and version controls exist.                                                                                                                                                                                                                                                                                                                                                   |
| 12    | Profile versioning         | PASS                            | v2 history, diff, changelog, and migration exist.                                                                                                                                                                                                                                                                                                                                                             |
| 13    | Typography rules           | PASS                            | Pure rule engine and tests exist.                                                                                                                                                                                                                                                                                                                                                                             |
| 14    | House-style rules          | PASS                            | Pure terminology/spelling/capitalization engine and tests exist; full spellcheck remains out of scope.                                                                                                                                                                                                                                                                                                        |
| 15    | Formatting engine          | PASS WITH DOCUMENTED LIMITATION | Pure analyzer/normalizer plus the Word DTO reader and tests exist. Formatting provenance and optional property support are repository-tested; live host behavior remains external.                                                                                                                                                                                                                            |
| 16    | Unified findings           | PASS                            | Deterministic/formatting/semantic merge and tests exist.                                                                                                                                                                                                                                                                                                                                                      |
| 17    | Change planning            | PASS                            | Planner, conflict detector, stale guard, and tests exist.                                                                                                                                                                                                                                                                                                                                                     |
| 18    | Revision adapter           | PASS WITH DOCUMENTED LIMITATION | Desktop text insert/replace smoke and mock coverage exist; break/style/list/format paths remain mock-only; the mutation gate remains explicit.                                                                                                                                                                                                                                                                |
| 19    | Semantic deviation         | PASS WITH DOCUMENTED LIMITATION | The mock-only deviation engine and the separate rewrite engine were both **deleted** in P7: ADR-0055 had already retired the surface that reached them. What replaced them is the semantic review — a selected passage, one bounded model call, a local preservation check, and an approved revision written through the sole mutation path. Bounded, validated, retried, abortable, and **host-unverified**. | Preservation false positives on real expert prose are unmeasured, and the selection-change question (ADR-0094) is open. Neither is a claim this row makes. |
| 20    | Consistency checker        | PASS                            | Findings-only checker and mock-only tests exist.                                                                                                                                                                                                                                                                                                                                                              |
| 21    | Reformat orchestrator      | PASS                            | Snapshot→analysis→plan→preview/apply path and integration tests exist.                                                                                                                                                                                                                                                                                                                                        |
| 22    | Safe application           | PASS                            | Live re-hash, conflict refusal, adapter defense, and confirmation UI exist.                                                                                                                                                                                                                                                                                                                                   |
| 23    | Accessibility/UX           | PASS WITH DOCUMENTED LIMITATION | Phase C task-pane components and [`ux-state-matrix`](docs/ux-state-matrix.md) exist in the worktree; real keyboard, screen-reader, ribbon, navigation, and host checks remain.                                                                                                                                                                                                                                |
| 24    | Performance                | PASS WITH DOCUMENTED LIMITATION | Debounce, bounded batches, cancellation, and finding-list pagination exist; live 50k-word and edit-to-finding measurements remain pending.                                                                                                                                                                                                                                                                    |
| 25    | Security/privacy           | PASS WITH DOCUMENTED LIMITATION | Separate consent, minimization, response validation, protection checks, and privacy documentation exist; key encryption and formal security review remain limitations.                                                                                                                                                                                                                                        |
| 26    | Test/review                | PASS                            | `npm run test` and `npm run test:coverage` pass. The V8 gate is 80% across the configured exercised-core modules with `all: false`, avoiding Windows path-case duplicates; the taskpane layer and entrypoint TSX files are excluded from the V8 coverage gate and are verified by component tests and the production build.                                                                                   |
| 27    | Manual Word verification   | PARTIAL                         | Desktop add-in-only manifest evidence exists; unified-manifest evidence (required for Word on Windows, Word on the web (Chrome), and Word on the web (Edge)) is pending; web add-in-only paths, Mac (out of scope), and new Phase C/E paths are incomplete.                                                                                                                                                   |
| 28    | Release candidate          | BLOCKED                         | Version/manifests/build, coverage, staging, and package checks are prepared, but Stage 27 and release acceptance gates are not complete.                                                                                                                                                                                                                                                                      |

## Semantic review ledger (added 2026-10-02)

One row per implemented phase of
[`plans/semantic-review-systematic-implementation-plan.md`](plans/semantic-review-systematic-implementation-plan.md).
Every row is **repository-verified only**: `npm run verify` is green and the host
evidence named in the last column does not exist. Per ADR-0051, a green automated
run is never a release claim, and `npm run release:check` stays blocked.

| Phase | What landed                                                                                                                   | Status           | Open                                                                                                   |
| ----- | ----------------------------------------------------------------------------------------------------------------------------- | ---------------- | ------------------------------------------------------------------------------------------------------ |
| P0    | Expert-prose corpus and a characterisation test, so the later phases had something to refuse                                  | PASS             | None                                                                                                   |
| P1    | Semantic Style V2, state v14, `semanticReviewOutcomes`, `semanticSampleEvidence`                                              | PASS             | State v14 is not exercised by a live install                                                           |
| P2    | Learning prompt V2, run after P3 so local preservation could run against the learned style                                    | PASS             | False negatives on real prose unmeasured                                                               |
| P3    | Local preservation: protected facts, qualifiers, two-tier severity (D6)                                                       | PASS             | False-positive rate is unmeasured                                                                      |
| P4    | One `SemanticReviewResult`, no merge into the findings list (D4)                                                              | PASS             | None                                                                                                   |
| P5    | Selection read at the size of the selection; ADR-0094 records selection events as an **open question** with a named procedure | PASS             | ADR-0094: per-host selection-event behaviour unverified                                                |
| P6    | Semantic apply as an approved value; the merge point's two checks now read the `Change` (ADR-0095, ADR-0097)                  | PASS             | Whole-paragraph vs partial-range write is host-dependent; `supportsRangedReplacement` unprobed in Word |
| P7    | Semantic Review and Semantic Style split; rewrite engine, rewrite prompts and the merged page deleted                         | PASS             | None                                                                                                   |
| P8    | Learning produces a draft; sample quality bands; `.txt` import; `ProfileRecordSection` wired (ADR-0098, ADR-0099)             | PASS             | None                                                                                                   |
| P9    | Two named destinations, one ribbon command, both manifests relabelled                                                         | PASS             | `npm run stop` → close Word → `npm run sideload` is manual; labels unverified in a host                |
| P10   | Three new troubleshooting checks, `supportsRangedReplacement`, `semanticStyleLearning`/`semanticReview` capability split      | PASS             | None                                                                                                   |
| P11   | ADR amendments 0096–0099, this ledger, architecture/privacy/accessibility/CHANGELOG                                           | PASS             | None                                                                                                   |
| P12   | Host verification                                                                                                             | **OPEN — human** | Nothing in this table is host-verified. Procedures are in `docs/manual-verification.md`.               |

| P13 | variadic `Range.load` | ADR-0100 | selection offsets read as the host takes them | PASS |
| P14 | one add-in, one task pane | ADR-0101 | eight controls, one pane identity, checked both ways | PASS |
| P15 | every destination renders its own page | ADR-0102 | no fall-through to Home with no profile | PASS |
| P16 | caret reviews its paragraph; pane follows the cursor | ADR-0103 | `source: "caret-paragraph"`, debounced event | PASS |

## Three-engine implementation ledger (TF-3E, added 2026-12-19)

The three-engine implementation plan is registered in `plans/` (reviewed and
v2 inputs, with verbatim archive copies under `plans/archive/`). Owner
decisions are in [`plans/decisions.md`](plans/decisions.md), per-batch
operator progress in [`plans/three-engine-progress.md`](plans/three-engine-progress.md),
and code-vs-plan differences in [`plans/three-engine-deviations.md`](plans/three-engine-deviations.md).
This row is the canonical status; the supporting documents record evidence
only.

| Plan  | Scope                                                                                                | Status    | Evidence and qualification                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| ----- | ---------------------------------------------------------------------------------------------------- | --------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| TF-3E | Three-engine implementation (Style internal consistency, Tone, Substance workspace and verification) | `PARTIAL` | Batches 1–35 complete. Phase W0 baseline/guard/decisions, Phase W1 contracts and consent, Phase W2 workspace friction fixes and Phase W3 Style (S1–S9 families, formatting peers, internal references, J4 journey, budgets and v17 snapshot refs) closed by Batch 32. Tone section classification, measured features and measured dimensions landed in Batches 33–35: T2, T3, T5, T6, T8, T10, T11, T12, T13 and T15 emit measured/hybrid local observations, while T1, T4, T7, T9, T14 and T16 are model-only. Final S1–S9 statuses (all `partial` due to documented exclusions) and Tone row statuses are in [`docs/three-engine-coverage-matrix.md`](docs/three-engine-coverage-matrix.md); baseline evidence is in [`docs/three-engine-baseline.md`](docs/three-engine-baseline.md); decisions in ADR-0169 and ADR-0160. Tone segmentation/model/baseline/comparison/presentation (remaining W4), Substance workspace (W5), combined review (W6) and verification/release (W7) remain. The Word-host evidence gate remains pending (ADR-0051); no automated run is a release claim. |

## Refactor status and sequencing

The incoming `ToneForge_Refactor_Implementation` proposal used incompatible
stage numbers. Its implementation is intentionally mapped here to additive
phases rather than renumbered as a replacement roadmap. The approved modern UX,
provider, and consistency execution overlay is recorded in
[`plans/toneforge-modern-ux-provider-consistency-implementation-plan.md`](plans/toneforge-modern-ux-provider-consistency-implementation-plan.md);
it does not replace the historical A–H evidence map below.

| Refactor work                                                                    | Canonical phase           | Status                              | Verified implementation                                                                                                                                                                                                                                                                                                                                                                                                                                               | Remaining work / gate                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| -------------------------------------------------------------------------------- | ------------------------- | ----------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Document snapshot, governance envelope, coverage, protection, registry, state v5 | A — Foundation            | PASS WITH DOCUMENTED LIMITATION     | Domain schemas, state-v5 migration, governance history, single-pass Word paragraph/style acquisition, coverage, protection, registry, adapter validation, and tests are present.                                                                                                                                                                                                                                                                                      | Tables, headers, footers, sections, fields, controls, shapes, and other unsupported Word containers remain outside the acquired structure and keep coverage qualified.                                                                                                                                                                                                                                                                                                                                                                          |
| Incremental observer                                                             | B — Observer              | PARTIAL                             | Coordinator, observer, debounce, stale state, status UI, and tests exist; commit `d9a7dbf` records the initial implementation.                                                                                                                                                                                                                                                                                                                                        | Observer currently has no verified Word change-range source and conservatively scans all structured nodes; the original Phase B “small edit avoids full scan” goal is not proven.                                                                                                                                                                                                                                                                                                                                                               |
| Ribbon, task pane, navigation, pending changes, UX states                        | C — Word-native UX        | PASS WITH DOCUMENTED LIMITATION     | Office action registration, task-pane components, source locator, navigation bridge, fail-closed Apply readiness, per-change preview availability, and accessibility-focused component tests are present.                                                                                                                                                                                                                                                             | Real Word ribbon/navigation/accessibility behavior remains part of the external Stage 27 matrix.                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| Spot selection/paragraph AI review                                               | D — AI spot review        | ENGINE RETAINED, SURFACE RETIRED    | Prompt gate, minimizer, validator, selection/paragraph paths, absolute offset translation, provider configuration, and MockAdapter tests are committed. The engine and its consent are unchanged.                                                                                                                                                                                                                                                                     | **Not reachable from the add-in.** Per ADR-0055 the task-pane entry point and the `ai-review-selection`/`ai-review-paragraph` navigation targets are retired; the AI Review page is the consistency review only. Reintroducing a surface reopens ADR-0055.                                                                                                                                                                                                                                                                                      |
| Full-document editorial review                                                   | E — AI full document      | ENGINE RETAINED, SURFACE RETIRED    | Coverage gate, oversized-node splitting, absolute batch offsets, per-batch freshness re-checks, preflight/progress/results, consolidation, and export are committed. The engine and its consent are unchanged.                                                                                                                                                                                                                                                        | **Not reachable from the add-in.** Per ADR-0055 the task-pane entry point and the `ai-review-document` navigation target are retired. Reintroducing a surface reopens ADR-0055.                                                                                                                                                                                                                                                                                                                                                                 |
| Safe apply, performance, security, regression                                    | F — Hardening             | PASS WITH DOCUMENTED LIMITATION     | Dependency ordering, preservation/protection checks, post-apply hash verification, bounded AI paths, privacy checks, and 80% core coverage exist.                                                                                                                                                                                                                                                                                                                     | Live performance, long-document measurements, and formal security review remain qualified.                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| Host matrix, release acceptance, consistency seam                                | G - Verification/release  | BLOCKED                             | Release check, secret/docs scans, deterministic staging, CI gates, and the consistency module boundary exist.                                                                                                                                                                                                                                                                                                                                                         | The external Word host matrix and release acceptance evidence remain incomplete.                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| Content Consistency Review C1-C10                                                | H - Superseded by Phase 5 | IMPLEMENTED IN PHASE 5              | C1-C10 are **cross-report, non-deterministic** checkers in a separate engine with its own pipeline, its own third consent, and its own opt-in toggle - not a build-stage sequence and not part of the deterministic engine. Implemented as the indexed engine (R1–R7) in [`src/analysis/consistency/`](src/analysis/consistency/README.md).                                                                                                                           | The single sanctioned exception to deterministic-first (ADR-0052). Verified by unit tests and `MockAdapter` only; never run against a real document or a real model. The checks are uncalibrated heuristics.                                                                                                                                                                                                                                                                                                                                    |
| Deterministic profile page consistency and UI audit                              | Phase 6 + 7               | **PASS WITH DOCUMENTED LIMITATION** | Six page defects (D-1...D-6) and three found while fixing them are closed with tests: eight typography fields that had a rule and no control, a sentence-case toggle whose findings the registry discarded (ADR-0125), a `spellingVariant` field listed in no audit list, ~25 bare `<h2>`s falling back to the browser default, 14 inline type/layout objects, and a dangling selector welded to a scoped rule. Guards now exist for each class (ADR-0122, ADR-0124). | **The visual result is unverified.** jsdom computes no styles, so the heading ramp, the type scale and the section structure are asserted as rules and never as pixels; a manual gate for both themes at 329px is open in [`docs/manual-verification.md`](docs/manual-verification.md). The profile page also still uses native controls rather than Fluent's - deliberately, because converting one section alone would make it the odd one out. Every finding in the deviation audit now carries an explicit disposition in its §30 register. |

## Approved modern UX and provider consistency execution plan

The implementation-ready plan in
[`plans/toneforge-modern-ux-provider-consistency-implementation-plan.md`](plans/toneforge-modern-ux-provider-consistency-implementation-plan.md)
is the execution sequence for the mandatory modern UX, provider, and C1–C10 work.
Phases 0 through 3 are repository-verified; the remaining phases are not complete
release claims.

| Plan phase | Scope                                                                                                                                      | Status   | Evidence and remaining gate                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------ | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0          | Correctness, trust, truthful coverage, first-run state, and one reviewed-plan Apply/Reject workflow                                        | COMPLETE | Phase 0 regression tests and the ordered repository verification graph pass; live Word accessibility and host behavior remain external evidence.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| 1          | Learned-style versus normative-governance ownership, resolved policy, and Learn Style                                                      | COMPLETE | [`ResolvedPolicy`](src/core/domain/ResolvedPolicy.ts) resolves learned style and normative governance for analysis and planning; [`learnStyleDraft()`](src/style/learnStyle.ts) and the Profile Learn Style entry point capture, quality-gate, measure, optionally interpret with consent, and persist an editable draft. Live sample capture and provider evidence remain external.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| 2          | Capability evidence tiers, verified Word paragraph events, and B23 workflow projection                                                     | COMPLETE | `capabilityEvidence.ts` defined evidence tiers, `wordParagraphEvents.ts` registered and removed WordApi 1.6 paragraph handlers with identifier normalization and conservative fallback, `workflowState.ts` is the B23 projection store, and `navigationController.ts` serializes navigation. Live host event evidence remains external. Both source files were later deleted in the revision-aware apply plan.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| 3          | Focused view decomposition, visual history, policy editing, responsive/accessibility behavior, and the single profile record               | COMPLETE | [`ProfileRecord.ts`](src/core/domain/ProfileRecord.ts) is the single source of truth for a profile: one mutable draft, immutable published versions with explicit activation and restore-as-draft, and an append-only revision audit trail capped at the newest 20 plus every published revision. State version 7 replaces `profiles`, `profileHistory`, and `profileLifecycles` with one `profileRecords` map and migrates v6 by folding both trails into non-colliding integer revisions; [`profileSelectors.ts`](src/core/state/profileSelectors.ts) replaces the old field reads with pure projections. [`ProfileRecordSection.tsx`](src/taskpane/components/ProfileRecordSection.tsx) exposes publish, activate, restore, and discard with a single polite status region and renders [`ProfileHistoryCompare.tsx`](src/taskpane/components/ProfileHistoryCompare.tsx) side-by-side. Settings is split into [`StylingSettingsSection.tsx`](src/taskpane/components/StylingSettingsSection.tsx), [`RedactionSettingsSection.tsx`](src/taskpane/components/RedactionSettingsSection.tsx), and `TelemetrySettingsSection.tsx` over the pure [`settingsModel.ts`](src/taskpane/settings/settingsModel.ts) and the reduced-noise [`useAnnouncement()`](src/taskpane/settings/useAnnouncement.ts) hook. Narrow-width and reduced-motion rules are in [`taskpane.css`](src/taskpane/taskpane.css). Live host and assistive-technology behavior remain external evidence.                                                                                                                                                                                                                                                                                                     |
| 4          | Provider-neutral gateway, OAuth/PKCE, OpenRouter, dynamic model catalogs, verification summaries, host dashboard, and production packaging | COMPLETE | [`ProviderConnection.ts`](src/core/domain/ProviderConnection.ts) defines a connection record with **no field capable of holding a secret**; [`gatewayClient.ts`](src/ai/gateway/gatewayClient.ts) holds the session token in memory only and accepts a same-origin path or loopback origin, so no Settings field can name an arbitrary host; [`oauthState.ts`](src/ai/gateway/oauthState.ts) enforces single-use attempts with per-attempt state, nonce, origin, and expiry validation, with OpenAI OAuth feature-gated. The `apiKey` credential mode is **removed**; [`gatewayAdapter.ts`](src/ai/providers/gatewayAdapter.ts) backs OpenAI, Anthropic, and OpenRouter. State version 15 adds `providerConnections` keyed by `connectionId` and `llmRoleBindings` for the two roles (`general`, `consistency_decision`), migrating v7→v14 without discarding consent; the decision role may reuse the general connection's credential with a different model via the `reuseGeneral` toggle (ADR-0127). [`modelCatalog.ts`](src/ai/gateway/modelCatalog.ts) normalizes catalogs and prefers the _enforced_ `top_provider` context limit over the advertised one. [`dev-gateway.mjs`](scripts/dev-gateway.mjs) proxies OpenRouter over the existing loopback nonce-protected channel, so a key reaches the provider without entering browser state or a bundle. Every automated run emits `build/verification/summary.json` with four-way stage ownership, and `npm run host:matrix` reports 4 hosts and **0 fully passing**. Sentinel builds prove none of 5 credential shapes reach either bundle. **Production credential custody, the real gateway, and live provider flows remain external security and release gates**, and Phase 6 is HELD pending further testing. |
| 5          | Cross-report non-deterministic C1-C10 consistency engine and task-pane integration                                                         | COMPLETE | [`src/analysis/consistency/`](src/analysis/consistency/README.md) implements the **indexed** engine (R1–R7 of [`plans/indexed-consistency-authoritative-plan.md`](plans/indexed-consistency-authoritative-plan.md)): the full claim schema and evidence validation (R1), two-pass extraction with canonical resolution (R2), normalisation, nine blocking indices, and C1–C10 retrieval (R3), the claim-pair diff, deterministic E-resolver, and pre-model gates (R4), the `DecisionPlan` compiler, decision adapter, and bounded expansion (R5), 16-outcome D-derivation, post-model gates, and confidence with intervals (R6), and the encrypted `ConsistencyStore`, coverage V3, results UI, and decision-model benchmark (R7). A bridge maps a report to the unified `Finding` model. The engine is the single sanctioned exception to deterministic-first (ADR-0052): it runs separately, never in the typing loop or observer, and reuses the already-configured provider and model under its own opt-in. `settings.consistencyReviewConsent` (state v9) is a third flag that is never inherited from the other two. A 2026-10-08 code-review pass over ~47 findings fixed still-valid issues across Groups A-P: confidence-engine facet weighting, C8/C9 profile gaps, currency-code regex tightening, IndexedDB transaction completion, AES-GCM key extractability, AAD binding, provenance fallback, aria-label cleanup, and test hygiene. `npm run verify` is green.                                                                                                                                                                                                                                                                                            | Repository-complete. Never run against a real document or a real model: all evidence is unit tests and `MockAdapter`. The ten checks are uncalibrated heuristics and will produce false positives on real prose. Coverage `complete` is a discovery claim (ADR-0066): true only when nothing was skipped and nothing was left unreviewed. The encrypted store is not yet wired into the production run path; the device-key strategy is an open decision. |
| 6          | Production deployment, rollback, security, accessibility, performance, and final host evidence                                             | **HELD** | Held by release authority pending further testing. Full scope preserved and resumable. Two prerequisites: Phases 0–5 complete, and the deferred dependency-upgrade decision recorded in [`docs/privacy-security.md`](docs/privacy-security.md) is taken.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |

### Unified Fluent v9 UX migration — 2026-10-10

Recorded under ADR-0130 through ADR-0138. The execution sequence is
[`plans/unified-fluent-v9-ux-implementation-plan.md`](plans/unified-fluent-v9-ux-implementation-plan.md),
the authoritative specification for the migration. Status is
**repository-complete**: `npm run verify` passes and the visual result is
unverified in a real Word host. Per ADR-0051, a green automated run is never a
release claim.

| Phase | Scope                                    | Status   | Evidence and remaining gate                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| ----- | ---------------------------------------- | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| P0    | Baseline screenshots and §1 audit        | COMPLETE | Baseline captured. Screenshots are the manual comparison set (§11.3).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| P1    | Fluent v9 foundation, additive           | COMPLETE | v9 deps, [`FluentV9Provider.tsx`](src/taskpane/theme/FluentV9Provider.tsx), themes, tokens, icons; pane unchanged. ADR-0130.                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| P2    | Shared primitives                        | COMPLETE | CoverageSummary, ProfileIndicator, StickyActionBar, PageHeader, ReviewModeCard, MetadataRow. With tests and a11y assertions. ADR-0131.                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| P3    | Shell + navigation                       | COMPLETE | ROUTES single source, AppShell, AppHeader, AppNavigation, route renames. Nav keyboard test; destination enumeration guard; labels match spec. Breadcrumbs link to their parent page via one pure parent map; settings pages return to the page they were opened from. ADR-0131, ADR-0137.                                                                                                                                                                                                                                                                                                       |
| P4    | Home command centre                      | COMPLETE | Home reads workflow state, owns none. State-matrix test; no auto-start. ADR-0132.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| P5    | Controls migration                       | COMPLETE | Every native `button`/`select`/`textarea` → Fluent. `.tf-native` marker module gone; guard asserts _absence_. ADR-0130 amendment.                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| P6    | Cards/banners/status/empty/error/loading | COMPLETE | `.tf-card` deleted; eager-entry barrel split; bundle ceiling 720 KiB. Status vocabulary test; no colour-only states. ADR-0133.                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| P7    | Tables → responsive card lists           | COMPLETE | Both comparisons render through one shared DiffCardList primitive; dead table CSS rule removed. No horizontal tables; no horizontal scroll at 320 px. ADR-0133.                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| P8    | ConfirmDialog + Toaster                  | COMPLETE | Three destructive sites confirm through shared useConfirmDialog; outcomes announce through useToaster. No native alert/confirm. ADR-0133.                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| P9    | Settings/support reorganisation          | COMPLETE | LLM + General under Settings group; Troubleshooting Accordion; Governance. Both settings pages reachable; technical detail only in Troubleshooting. ADR-0129.                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| P10   | Ribbon + manifest alignment              | COMPLETE | Ribbon relabelled to Home vocabulary; groups reorganised (Deterministic Review, Semantic Review, Consistency Check, Styles); pane-only commands (Governance, Pending Changes, Troubleshooting). ADR-0134.                                                                                                                                                                                                                                                                                                                                                                                       |
| P11   | Responsive pass (320/360/420/480/wide)   | COMPLETE | flexWrap + overflowWrap on Home's attention/setupCard/styleRow and MetadataRow. Guard test enforces flexWrap on every space-between row. ADR-0135. Criterion 18.                                                                                                                                                                                                                                                                                                                                                                                                                                |
| P12   | Accessibility pass                       | COMPLETE | Keyboard nav, focus-visible, screen-reader labels, dialog focus trap/restore, live regions all verified or guarded. Icon-only Button accessible-name guard added. ADR-0135. axe remains manual evidence (no dependency added per Ponytail).                                                                                                                                                                                                                                                                                                                                                     |
| P13   | Dark + high-contrast pass                | COMPLETE | Fluent v9 components honour forced-colors natively; the hand-authored `--tf-*` variables are redefined to system colours in one `@media (forced-colors: active)` block. Guard test added. ADR-0135. Criteria 28–29.                                                                                                                                                                                                                                                                                                                                                                             |
| P14   | Regression + docs                        | COMPLETE | Full verification graph green; ROADMAP/project-state/decision-log updated; CHANGELOG entries for P10–P13. ADR-0134 and ADR-0135 recorded. Per ADR-0051, the human Word-host gate remains open.                                                                                                                                                                                                                                                                                                                                                                                                  |
| P15   | Disclosure unification (plan §11.4)      | COMPLETE | `DisclosurePanel` extended to a controlled `open`/`onToggle` contract; Groups A, A′, B and C migrated onto it; six native `<details>` retired; residual disclosure CSS deleted; guard test asserts no `<details>`/`<summary>` and no retired class name. ADR-0136. Per ADR-0051, the human Word-host gate remains open.                                                                                                                                                                                                                                                                         |
| P16   | Pane-specific header system              | COMPLETE | One [`PaneHeader.tsx`](src/taskpane/shell/PaneHeader.tsx) for every pane: the page title as the pane's single h1, a marker strip of pane-specific metadata, and an optional warning. The redundant brand title is gone, and the duplicated per-page titles with it. Four levels (`landing`, `review`, `workspace`, `utility`) share one layout and differ only in icon; styling is Fluent v9 `makeStyles` over design tokens. Marker data comes from the pure [`headerMarkers.ts`](src/taskpane/shell/headerMarkers.ts) mappers. ADR-0138. Per ADR-0051, the human Word-host gate remains open. |

**Deferred (flagged, not faked):** none remaining for disclosures — the `.tf-collapsible`/`.tf-profile-section*`/`.tf-bulk-add` → `DisclosurePanel` conversion deferred in plan §11.4 is now complete (P15, ADR-0136).

### Deterministic review pass — 2026-10-01

Recorded under ADR-0086 through ADR-0091. Full suite: **2121 tests pass**,
global function coverage **80.42%**. Status: **PASS WITH DOCUMENTED LIMITATION**
— repository-complete, host-unverified.

| Area                                                      | Status                       | What changed, and what is still external                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| --------------------------------------------------------- | ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tables, sections, headers/footers, page setup (§8.3–§8.5) | IMPLEMENTED, HOST-UNVERIFIED | Acquisition read these scopes and discarded them: the load plan tracked both, `buildFormatting` produced neither DTO, and the analyzer's three structural checks compared empty arrays while `unsupported` named all four from a constant. Acquisition now builds them, gives each a document node so coverage counts what it read, and derives `unsupported` from the plan. Three defects fixed underneath: the scope policy was never passed to the plan, the `footers` entry lacked the flag and dependency its sibling carried, and the header slots were iterated interleaved.                  |
| Coverage truthfulness (§9, §20, gate 12)                  | COMPLETE                     | `complete` was "every requested scope was examined", so a document with no tables on a host that cannot read them refused Apply — the exact false-compliance claim the mechanism was meant to prevent. It is now "no mandatory scope is missing and this run saw the whole document", `ScopePolicySchema.mandatoryScopes` is the author's choice, and the banner reads the deterministic projection rather than the shared report.                                                                                                                                                                   |
| Post-apply report (§19)                                   | COMPLETE                     | `verifyPlanReadback` returned on the first mismatch. It now confirms every change, derives the counts from those entries, and refreshes the review so remaining deviations are a fresh scan rather than a subtraction.                                                                                                                                                                                                                                                                                                                                                                               |
| Deterministic Style and Review UI (§21, §22)              | COMPLETE, HOST-UNVERIFIED    | Four collapsible profile sections with per-section unsupported markings in the summary, and a review header counting by review group as well as by severity.                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| The structural standards a user must be able to set       | FIXED                        | `formatting.lists`, `formatting.tables`, `formatting.headersFooters` and `formatting.page` were declared in the schema, read by the analyzer and wired to registered rules — so the §11 audit reported all four as covered — while no control in the pane could set them. At runtime they sat at `supported: false`, and the analyzer returns nothing for an unset standard, so those checks could never fire. Each now has an editor with an explicit compare switch, and a partly-readable section names which standards went unchecked rather than claiming the whole section is dead (ADR-0091). |
| Auto-scan invariants (§23)                                | COMPLETE                     | Pinned: updates findings, never approves, never applies, and never claims whole-document compliance from a narrowed scan. The "never applies" case is also asserted against the module graph.                                                                                                                                                                                                                                                                                                                                                                                                        |
| Structural scopes against a real Word host                | **OPEN GATE**                | Every property name came from Microsoft's published reference, not an observed host response. `npm run host:matrix` reports 0 fully passing. The named procedure is in [`docs/manual-verification.md`](docs/manual-verification.md).                                                                                                                                                                                                                                                                                                                                                                 |

Phase 0 changed the production contract in a deliberately additive way. The
current task pane now has a first-run profile setup state, preserves findings
from conservative observer rescans, distinguishes declared scope limitations
from unexpected coverage gaps, keeps technical acquisition diagnostics in
Troubleshooting, provides navigation feedback, clears blank optional settings,
and uses versioned finding fingerprints for ignored findings. Reformat preview
is separate from the single plan-level Apply and Reject workflow in Pending
Changes. The existing mutation path remains fail-closed through
[`applyReviewedPlan()`](src/reformat/orchestrator.ts) and
[`revisionAdapter.ts`](src/word/revisionAdapter.ts).

### ADR-0159 Phase 4 — Office testing toolkit (2026-12-18)

Recorded under ADR-0159 in [`docs/decision-log.md`](docs/decision-log.md).
Status: **IMPLEMENTED, HOST-UNVERIFIED**.

- **Toolchain:** the latest published Microsoft testing-toolkit releases are
  installed: `office-addin-debugging@^7.0.1`, `office-addin-dev-certs@^3.0.1`,
  `office-addin-dev-settings@^4.0.1`, `office-addin-manifest@^3.0.1`,
  `office-addin-mock@^4.0.1`, `office-addin-test-helpers@^3.0.1`, and
  `office-addin-test-server@^3.0.1`, with the required
  `@microsoft/m365agentstoolkit-cli` peer accepted as a dev-only registration
  dependency. `npm audit --json` is unchanged at 42 findings (24 moderate,
  11 high, 7 critical) and `npm audit --omit=dev` remains 1 high (`zod`).
- **Office boundary mock:** `office-addin-mock` (`OfficeMockObject`) is adopted
  through [`tests/helpers/wordHost.ts`](tests/helpers/wordHost.ts) for the
  default setup host and migrated boundary sets (`tests/setup.ts`,
  `protectionApply`, `rangeResolution`). Suites updated only to `Word.run` and
  still using custom doubles remain incremental and are listed in ADR-0159.
- **Manifest CLI:** `office-addin-manifest@3.0.1` with
  `@microsoft/app-manifest@1.1.4` is integrated into the `npm run validate`
  executable path for both manifests. JSON validation is local, XML validation
  uses Microsoft's remote gateway, and `--offline` skips only the remote XML
  check with a loud warning; the published-schema check runs on every platform.
- **Unified-manifest evidence:** the host matrix and `npm run release:check`
  require all six host + manifest pairs, including the unified `manifest.json`
  rows. Every unified row is pending and blocked by the personal-account
  limitation recorded in the ADR-0159 2026-12-18 amendment: every supported
  unified sideload/install route uses `atk` or a Microsoft 365 tenant catalog
  and requires a Microsoft 365 work/school account, and there is no supported
  non-`atk` route. The requirement and the six required pairs are retained
  unchanged, `word-host-evidence` remains pending, and the release check remains
  **BLOCKED**. The three add-in-only XML rows can still be collected with a
  personal account (Windows desktop `manifest.xml` and Word web **Upload My
  Add-in**).
- **Unified-manifest debug prerequisite (2026-12-18 amendment):** the Windows
  unified debug/sideload scripts (`start:desktop:json`, `sideload:json`,
  `start:web:json`, `stop:json`) run through `scripts/unified-debug.mjs`. For
  registering runs it preflights `atk auth list m365` and the `manifest.xml`
  registration mapping (including legacy path-keyed entries) before starting a
  dev server or touching the registry; no-registration modes (`--no-sideload`,
  `--local`, `start:web:json`) skip that preflight. It fails non-zero instead of
  the previous silent CLI exit 0 after HTTP 401 (explicit process exit on error
  even with in-process Node-debugger timers alive), and cleans up only the dev
  server it started. Every successful `startDebugging` rewrites a ToneForge
  session marker (`registered`, `mode`, `owned`) alongside compatible
  `devServer.processId`, replacing any pre-existing legacy or registered marker.
  `stop:json` for registering sessions calls `stopDebugging` (unregister/clear
  dev settings and stop the recorded dev server PID, including a pre-existing or
  earlier-session server); non-registering sessions never unregister or call
  `atk`, stop only a PID they own, and when reusing a pre-existing server leave
  it and its PID record intact with a non-destructive unowned marker so repeated
  stops are no-ops. Marker-only sessions clear safely; legacy marker-less files
  keep prior behavior. The platform argument is normalized case-insensitively
  to `desktop` or `web` before mode/preflight decisions. One-shot
  SIGINT/SIGTERM cleanup is installed immediately after PID save and held
  through readiness polling, `startDebugging`, and proxy verification, removed
  only after all readiness checks succeed; a failed kill retains the PID record,
  and missing PID state is reported distinctly from mismatch/clear failure.
  `start:web:json` runs the launcher's web dev-server-only mode
  (`appType: "web"`, `enableSideload: false`) and leaves its owned dev server
  running for the browser session until `npm run stop:json`. Proxy runs verify
  `http://localhost:8081/status` after `startDebugging` with a bounded timeout
  and fail non-zero when unreachable; blank packager host/port values (CLI or
  empty npm config env) normalize to `localhost:8081` before forwarding, custom
  non-default packager host/port values are rejected before the dev server starts
  because installed `office-addin-debugging` always dials its Node debugger at
  localhost:8081, and Node-debugger readiness is inferred from that endpoint
  rather than probed separately. Sign in with
  `npx -p @microsoft/m365agentstoolkit-cli atk auth login m365` and verify
  before unified registration debugging; `atk auth login m365` requires a
  Microsoft 365 work/school account (personal Microsoft accounts are not
  supported). Switch from `manifest.xml` by running `npm run stop` and closing
  Word first. This is tooling prerequisite context only:
  `word-host-evidence` remains **pending**, unified host rows remain pending and
  blocked by the work/school account requirement, and no unified host PASS is
  claimed.
- **Test-only host smoke harness:** `npm run host:smoke`
  ([`scripts/host-smoke.mjs`](scripts/host-smoke.mjs)) is implemented as an
  opt-in, test-only harness with fixed ports (dev server 3000, Microsoft
  TestServer 4201), an owned dev-server child, narrow ownership-aware cleanup,
  abort handling, and a test-only manifest/page. It is not wired into
  `npm run verify`, CI, or release and has not been executed in a real Word
  host; passing it would not satisfy `word-host-evidence`.
- **Live-host probe/diagnostics shape correction and review fixes (agent-assisted, 2026-12-18):**
  live CDP diagnostics on Word 16.0.20625.20232 (Edge WebView2/Chromium
  159.0.4402.55) found the request context omits `host`/`requirements`,
  `Office.context.host` is the string `"Word"`,
  `Office.context.requirements.isSetSupported("WordApiDesktop", "1.4") ===
true`, `Office.context.diagnostics.version` is `"16.0.20625.20232"`, and break
  enums use lowercase keys. `capabilityProbe` and `diagnostics` now read those
  grounded signals. Break enum resolution is shared between the probe and
  `revisionAdapter` (`src/word/breakEnums.ts`), accepts live lowercase and
  PascalCase keys, requires `next`/`line`/`page` plus `After`, and refuses a
  missing member instead of passing `undefined` to `range.insertBreak`.
  WordApiDesktop 1.4 queries share `src/shared/office/requirements.ts`
  (request context first, global `Office.context.requirements` fallback) across
  the probe, the write-time `rangeResolution` guard, and the
  `documentReader`/`analysisAcquisition` offset gates; empty host/version
  strings normalize to null so fallbacks and `(null)` rendering apply. Recheck
  fixes made the read-gate fallback tests branch-distinguishing, removed an
  unused probe return field, and moved requirement property reads inside
  `try`/`catch` so throwing getters return null/false.
  `supportsStyles`/`supportsParagraphFormat` remain unclassified (live ad-hoc
  inspection threw property-not-loaded/GeneralException), and the dirty-close
  prompt after read-only checks is unclassified. This is agent-assisted
  diagnostic observation only, not host-gate evidence: `word-host-evidence`
  stays **pending**, unified host rows stay pending, all six required host +
  manifest pairs remain required, and unified-manifest debug remains blocked on
  human Microsoft 365 sign-in.
- **Post-fix live retest (agent-assisted, 2026-12-18):** on the same Word
  16.0.20625.20232 / WebView2 `Edg/159.0.4402.55` host, the task pane loaded
  from `manifest.xml` and the probe returned `supportsInsertBreak: true`,
  `supportsRangedReplacement: true`, `supportsParagraphResolution: true`,
  `hostName: "Word"`, and `hostVersion: "16.0.20625.20232"`; runtime
  diagnostics reported `Office.context.host` present with `Word` and the same
  version and no error lines. Read-only navigation worked with no uncaught
  exceptions or console errors from the fix; the blank-document
  `selectionScope` warning persists and the Office.js `unload is not allowed`
  log remains. `supportsStyles`/`supportsParagraphFormat` still report `false`
  and remain unclassified, with no blocker check. The session was cleaned up
  (Word closed Don't Save, `npm run stop`, registry mapping/flags restored, no
  Word process or debug listeners, no temporary debug info, repository
  unchanged). Unified-manifest desktop debug remains blocked on a human
  Microsoft 365 work/school sign-in for `atk auth login m365` (a personal
  Microsoft account cannot complete unified sideload, and there is no supported
  non-`atk` route); the launcher preflights/fails non-zero with instructions and
  leaves no dev server, and the registry currently maps the production Id to
  `manifest.xml`. This confirms the fix on the live host but is **not** a human
  host-gate PASS: `word-host-evidence` remains **pending**, unified host rows
  stay pending and blocked by the work/school account requirement, all six
  required host + manifest pairs remain required, and the unified manifest
  still requires a Microsoft 365 work/school account.
- **Gate:** `word-host-evidence` remains **pending** and release remains
  **blocked**; a green automated run is not a release claim (ADR-0051).

### Findings labels, range bounds, and reviewed/raw relocation — 2026-10-19

Recorded under ADR-0155 and ADR-0156. Current baseline: **4447 tests pass**
across **286 files**, global coverage **93.83% lines/statements**, **84.45%
branches**, and **95.80% functions**; all thirteen stages of `npm run verify`
are green, build and manifest included.

- **A findings group is named from a declared label, not its category string**
  (ADR-0155). [`findingLabels.ts`](src/taskpane/findingLabels.ts) declares the
  name for every registered rule and every category it emits, keyed by the key
  the projection groups by, so a rule with several categories has one name and a
  camelCase leaf renders as a sentence rather than a run-together word. A test
  requires a name for every rule and category and refuses an entry for one that
  does not exist.
- **A half-open range is made inclusive at the `Range.set` boundary** (ADR-0156).
  Findings and `Change` ranges are `[start, end)`; Word's `range.set` reads `end`
  as the position of the last character. Both `Range.set` sites now route through
  [`toWordRangeBounds()`](src/shared/office/officeHelpers.ts), so a one-character
  finding no longer selects two.
- **A reviewed offset is reconciled into the raw view before relocation.** The
  accept-all view omits tracked deletions the raw view still holds, so a repeated
  needle (`"`) could drift onto an earlier live quote and the intended one was
  never reached. [`alignReviewedToRaw()`](src/shared/utils/text.ts) walks both
  views the host does agree on; the tracked-changes route stays as a fallback.
  Shared by navigation and apply.
- **Delimiter pairing is its own setting, on by default.** The check was always
  on and unconfigurable; it now has a Zod field, a registry path and an editor
  control, and every finding names the setting that would silence it (ADR-0111).
- **The semantic review schema accepts `null`.** `proposedRevision` and
  `meaningPreservation` were `.optional()`, which rejects the `null` a model
  returns in place of an omitted key. A valid response was refused, the repair
  path ran, and a review cost three model calls. `.nullish()` accepts both.

Open: the Word-host gate remains open per ADR-0051. The `Range.set` inclusive
reading is evidenced on the reporting host and pinned by a unit test; the
`word-host-evidence` gate is the human step in
[`docs/manual-verification.md`](docs/manual-verification.md).

### Phase dependency graph

```mermaid
flowchart TD
  A[Phase A Foundation] --> B[Phase B Observer]
  B --> C[Phase C Word-native UX]
  C --> D[Phase D Spot AI review]
  D --> E[Phase E Full-document review]
  E --> F[Phase F Hardening]
  F --> G[Phase G Host verification and release]
  G --> H[Phase H Content consistency review]
  H -.-> P5[Phase 5 Delivered as the consistency engine]
```

The sequence is retained because later phases consume earlier contracts, but a
phase marked partial or implemented in the worktree must not be treated as a
passed gate merely because its files exist.

## Refactor before/after architecture

### Before

The pre-refactor path had text snapshots, a `StyleProfile`, deterministic rule
and formatting findings, semantic deviation findings, a findings-only checker,
a planner, and the Word revision adapter. It had a small task pane, limited UX
states, and no structured node/coverage/protection/AI-review contracts.

### After as currently implemented

The refactor adds structured node DTOs, a governance profile envelope with policy
history and diff, additive finding/change/plan metadata, state schema v5,
single-pass Word paragraph/style acquisition with explicit unsupported scope,
coverage, protection, rule IDs, an observer, source navigation,
ribbon/commands, consent-gated AI review, bounded full-document review, export
adapters, and a reserved consistency seam.
The original `StyleProfile`, text snapshot, checker, orchestrator, and adapter
paths remain available for compatibility.

### Transitional and compatibility code

- The compatibility text reader and structured DTO remain available, while the
  production reformat/observer path uses
  [`analysisAcquisition.ts`](src/word/analysisAcquisition.ts) for one shared Word
  paragraph/style acquisition transaction.
- `resolveSourceRange()` is additive; current navigation still uses character
  offsets because real Word node-path navigation is not proven.
- `ChangePlan.conflicts` accepts legacy strings and structured conflict entries.
- `Finding`, `Change`, and `ChangePlan` use defaults/additive fields to preserve
  existing fixtures.
- The Stage 18 smoke panel and `smokeApply` were removed in Phase 1. They
  exported `enableSmokeMutations()`, which armed the Stage 01 gate without going
  through `prepareTrackedEditing`, so shipping them made "Track Changes can never
  be bypassed" untrue as a statement about the bundle (ADR-0058).
- The [`consistency`](src/analysis/consistency/README.md) directory is the Phase 5
  engine. It may be imported by the task pane, and must not be imported by
  `word/`, the observer, or any incremental path.

## Verification and release gates

The required named graph is `toneforge-repository-v1`, defined in
[`scripts/verification-graph.mjs`](scripts/verification-graph.mjs). Its ordered
stages are:

```text
typecheck -> lint -> format -> secret scan -> documentation links -> skills validation -> test -> coverage -> build/artifact -> built-secret scan -> manifest validation -> release staging -> release package check
```

`npm run verify` delegates to `npm run stage:verify`, which executes this exact
graph. CI and release workflows invoke the same graph. Clean-install
reproducibility is a separate explicit check, and the human Word-host matrix
remains an explicit release gate.

### Current verification result

| Check               | Result     | Evidence                                                                                                                                                                                                                                                                                                                                                                                                                            |
| ------------------- | ---------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Typecheck           | PASS       | `npm run typecheck`                                                                                                                                                                                                                                                                                                                                                                                                                 |
| Lint                | PASS       | `npm run lint`                                                                                                                                                                                                                                                                                                                                                                                                                      |
| Format              | PASS       | `npm run format`                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Tests               | PASS       | `npm run test`: 286 files, 4447 tests                                                                                                                                                                                                                                                                                                                                                                                               |
| Coverage            | PASS       | `npm run test:coverage`: 93.83% lines, 93.83% statements, 95.80% functions, 84.45% branches; 80% exercised-core gate passes                                                                                                                                                                                                                                                                                                         |
| Bundle secrets      | PASS       | `npm run secrets:verify-build`: both dev and production bundles are clean of all 5 sentinel values (OpenAI key, OAuth client secret, PKCE verifier, OpenRouter key, Anthropic key)                                                                                                                                                                                                                                                  |
| Host matrix         | OPEN       | `npm run host:matrix`: 4 hosts, 7 evidence rows (3 required hosts × 2 manifest variants = 6 required pairs), **0 fully passing**; the human Word-host gate is open and cannot be closed by automation                                                                                                                                                                                                                               |
| Build               | PASS       | `npm run build:check`; Webpack emits no performance warnings                                                                                                                                                                                                                                                                                                                                                                        |
| Artifact budgets    | PASS       | `npm run build:check` enforces the 720 KiB JavaScript/initial-page budget                                                                                                                                                                                                                                                                                                                                                           |
| Manifest validation | PASS       | `npm run validate`                                                                                                                                                                                                                                                                                                                                                                                                                  |
| Stage verification  | PASS       | `npm run stage:verify` runs the ordered chain and release staging                                                                                                                                                                                                                                                                                                                                                                   |
| Manual host matrix  | INCOMPLETE | Add-in-only desktop evidence only — Stage 01 probe, tracked text smoke, and one semantic revision apply (2026-10-16); unified-manifest rows required but blocked by the work/school Microsoft 365 account requirement (personal Microsoft accounts cannot use `atk`; no supported non-`atk` route); web Chrome/Edge add-in-only XML rows collectible now with a personal account via Upload My Add-in and pending; Mac out of scope |
| Release check       | BLOCKED    | Hard human Word-host evidence gate is open: all six required host + manifest pairs are not PASS (unified-manifest rows required and blocked by the work/school account requirement), and Stages 27/28 are incomplete                                                                                                                                                                                                                |

## Prioritized implementation plan

### P0 — correctness and safety (automated) — COMPLETE

Stage 7/8 repository disposition: fail-closed Apply readiness, per-change preview
availability, state v5 policy-history migration, plan policy revisions, and
structured refusal diagnostics are implemented. Live host/accessibility/browser
evidence is not implied by this automated status.

1. Command-runtime registration, completion events, and manifest parity pass.
2. Whole-body `Range.set()` navigation passes with fail-closed host handling.
3. Selection-relative paragraph resolution passes.
4. Structured offsets, AI range translation, and oversized batch splitting pass.
5. Full-review freshness checks fail closed on drift.
6. Structured protection validation and post-apply verification pass through the orchestrator.
7. Pending AI plans apply through `applyReviewedPlan()`; the action is unavailable without a callback.
8. Configured OpenAI credentials are passed to the registry; mock tests remain offline.
9. Phase 0 first-run, observer-retention, coverage-scope, navigation, optional-settings, and stable-fingerprint regressions pass.
10. The task pane has one plan-level Apply and Reject path; preview-only ReformatPanel does not expose a competing mutation action.
11. Technical coverage diagnostics are isolated to Troubleshooting; declared unsupported/protected scope remains visible without claiming a complete document.
12. Focused regression tests and the ordered automated gates pass.

### P1 — release engineering and regression — COMPLETE

1. The 80% exercised-core coverage gate passes; thresholds remain unchanged.
2. Manifest/action parity, documentation links, secret scanning, generated-artifact checks, and release staging pass.
3. Release validation reads canonical statuses and required Word-host evidence; staging includes manifests and static assets.
4. Status/evidence documentation is updated after verification.

### P2 — external evidence and release

1. Run the Windows desktop, Word web Chrome, Word web Edge, and conditionally Mac
   matrix in [`docs/manual-verification.md`](docs/manual-verification.md).
2. Exercise Phase C/D/E navigation, consent, observer, protection, accessibility,
   and safe-apply behavior in each supported host.
3. Run performance baselines, formal security review, release staging, tag, and
   publication only after P0/P1 and the host matrix pass.
4. Phase H consistency review was delivered as Phase 5, not held. Its remaining
   gate is calibration against a real corpus and one real end-to-end run; see the
   Phase 5 row above.

Affected verification: `npm run test:coverage`, `npm run verify`,
`npm run stage:verify`, and `npm run release:check`. P2 items require real Word
hosts and cannot be completed by repository automation alone.

## Human decisions still required

Repository-side P1 remediation now includes state v5 governance initialization
and policy-revision refusal, loopback/session-nonce broker boundaries, scanner-
detectable sentinel coverage, truthful XML navigation-only/default-destination
contracts, coherent staged-package validation, and all-Markdown/.roo-skill link
validation. Production credential custody, live Word hosts, accessibility,
provider, performance, and release evidence remain unresolved.

- Which Word hosts are release-support commitments: web Chrome, web Edge, and
  Windows desktop are named; Mac is “if available” in the refactor materials.
- Whether to retain the currently mandatory 80% exercised-core threshold or,
  in a future policy decision, approve a documented module-scoped alternative.
- Whether Phase G's proposed consistency `types.ts` stub and CI grep guard are
  required before release, or whether the current documentation-only seam is
  sufficient.

## Documentation policy

Supporting documents retain historical or design detail, but status and plan
claims must point here. The following are compatibility evidence and guides,
not competing sources of truth:

- [`docs/project-state.md`](docs/project-state.md) — evidence index and stage-gate
  notes; authoritative statuses are the table in this file.
- [`docs/architecture.md`](docs/architecture.md) — current module boundaries and
  data flow.
- [`docs/decision-log.md`](docs/decision-log.md) — dated architectural decisions.
- [`docs/manual-verification.md`](docs/manual-verification.md) — host evidence.
- [`docs/CHANGELOG.md`](docs/CHANGELOG.md) — release history.
- [`plans/`](plans) — historical execution plans and audit records.
- `ToneForge_Refactor_Implementation/` — incoming proposal/design set; superseded
  for status and sequencing by this file.

When a supporting document conflicts with this file, correct the supporting
document or add a clear cross-reference; do not create another roadmap.
