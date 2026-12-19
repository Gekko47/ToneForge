---
name: toneforge-architecture
description: Keep ToneForge's module boundaries and deterministic-first rule intact. Use when adding an import, deciding where a function belongs, or when a boundary lint error fires.
---

# Architecture and Boundaries

ToneForge is deterministic-first: code decides what can be measured, and a model
is consulted only where interpretation is genuinely required. This skill covers
where code is allowed to reach, and which exceptions exist and why each is
narrow.

## When to use

- Adding or changing any import.
- Deciding whether a function belongs in a pure engine, `src/analysis/`,
  `src/ai/`, or `src/word/`.
- Debugging a `no-restricted-imports` failure.
- Reviewing whether a proposed change makes a module impure.

Trigger phrases: "where should this live", "import boundary", "deterministic",
"can this module call the LLM", "why is eslint blocking this import".

## When NOT to use

- Running tests or coverage: use `toneforge-testing`.
- Creating files, configs, or checking stage gates: use `toneforge-scaffold`.
- Word access or document mutation: use `toneforge-officejs`.

## The seven canonical rules

1. **Deterministic first.** Anything measurable or safely enumerable is code:
   typography, quotes, whitespace, terminology, capitalization, spelling
   variants, formatting, structure, coverage, protection, preservation.
2. **AI only where interpretation is necessary.** A model is for tone, voice,
   rhetorical style, semantic flow, register, grammar ambiguity, and
   meaning-preserving rewrites. AI is optional and must never be required for
   deterministic governance.
3. **One canonical profile.** `StyleProfile` is learned from samples;
   `GovernanceProfile` is an additive envelope for scope, protection,
   terminology, policy, and provenance. It does not replace the style contract.
   `ResolvedPolicy` resolves the two for analysis and planning.
4. **One mutation path.** Everything flows through `ChangePlan` to
   `word/revisionAdapter`. Rules and UI never mutate Word.
5. **Coverage is measurable.** Analysis records a `CoverageReport`. Incomplete
   coverage blocks full-document review, and a partial run is never presented as
   complete.
6. **Preserve source identity.** Nodes and findings keep identifiers, paths, or
   character ranges so a finding can be navigated back to real text.
7. **Privacy gate.** Raw text leaves the add-in only through explicit opt-in.

## Module boundaries

The authoritative table is in
[`docs/architecture.md`](../../../docs/architecture.md). The shape of it:

| Module                                          | May import                                                                                                           | Must never import                                                                                                                                                                                                                                                                                                                                                                                                              |
| ----------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `core/domain`                                   | `zod`, `shared/utils`                                                                                                | `word`, `ai`, analysis, reformat, changes, style, rules, formatting, `shared/office`, `core/state`, UI, `Office`                                                                                                                                                                                                                                                                                                               |
| `rules`, `formatting`                           | `core/domain`, `shared/utils`                                                                                        | `ai`, `word`, analysis, reformat, changes, style, rules/formatting (each other), `shared/office`, `core/state`, UI, `Office`                                                                                                                                                                                                                                                                                                   |
| `style` (deterministic)                         | `core/domain`, `shared/utils`                                                                                        | `ai`, `word`, analysis, reformat, changes, rules, formatting, `shared/office`, `core/state`, UI, `Office`                                                                                                                                                                                                                                                                                                                      |
| `style/profiler`, `style/learnStyle` (ADR-0158) | `core/domain`, `shared/utils`, `ai/prompts`, `ai/providers`, `analysis/semantic` (profiler only)                     | `word`, `taskpane`, `commands`, `reformat`, `changes`, `shared/office`, rules, formatting, `core/state`, `ai/gateway`, the analysis barrel and non-semantic engines (profiler), all analysis (learnStyle), `Office`                                                                                                                                                                                                            |
| `analysis`                                      | `core/domain`, `rules`, `formatting`, `ai/providers`, `shared/utils`, local `analysis/` subpaths                     | `taskpane`, `commands`, `core/state`, `word/revisionAdapter`, `word/index`, bare `word`/`word/`, `Office`                                                                                                                                                                                                                                                                                                                      |
| `analysis/coverage`, `analysis/deterministic`   | `core/domain`, `shared/utils` (deterministic also rules/formatting)                                                  | `ai`, `word`, `taskpane`, `commands`, `reformat`, `changes`, `shared/office`, `core/state`, `Office`                                                                                                                                                                                                                                                                                                                           |
| `analysis/consistency`                          | `core/domain`, `ai/providers`, `shared/utils`, local `analysis/consistency/` subpaths                                | `word`, `taskpane`, `commands`, `reformat`, `changes`, rules, `analysis/semantic`, `analysis/deterministic`, `analysis/tone`, `analysis/combined`, `shared/office`, `core/state`, the analysis barrel/directory (including relative `..`/`../index`), `Office`                                                                                                                                                                 |
| `analysis/semantic`                             | `core/domain`, `ai/providers`, `shared/utils`, local `analysis/semantic/` subpaths                                   | `word`, `taskpane`, `commands`, `reformat`, `changes`, rules, `analysis/consistency`, `analysis/deterministic`, `analysis/tone`, `analysis/combined`, `shared/office`, `core/state`, the analysis barrel/directory (including relative `..`/`../index`), `Office`                                                                                                                                                              |
| `analysis/tone` (planned, ADR-0160)             | `core/domain`, `shared/utils`, `ai/providers`, planned `analysis/structure`                                          | `word`, `taskpane`, `commands`, `reformat`, `changes`, rules, formatting, `analysis/consistency`, `analysis/semantic`, `analysis/deterministic`, `analysis/combined`, `ai/gateway`, `ai/prompts`, the analysis barrel/directory, `shared/office`, `core/state`, `Office`                                                                                                                                                       |
| `analysis/structure` (planned, pure)            | `core/domain`, `shared/utils`, `rules/protection` (for `detectQuotedRanges`), formatting DTO types                   | `ai`, `word`, `taskpane`, `commands`, `reformat`, `changes`, `shared/office`, `core/state`, sibling analysis engines (`tone`, `consistency`, `semantic`, `deterministic`, `combined`), `Office`                                                                                                                                                                                                                                |
| `analysis/combined` (planned, pure coordinator) | `core/domain` types, `shared/utils`, local modules, and **type-only** imports of explicit pure contract files only   | every engine implementation and barrel (`tone/*` engines/model/measure/compare/segment/baseline/presentation, `consistency/*` engine/extraction/candidates/comparison/decision/verification/presentation, `structure/build*`, `deterministic/*` implementation), `**/analysis/**/index*`, any runtime `analysis/` import, `ai`, `word`, `taskpane`, `commands`, `reformat`, `changes`, `shared/office`, `core/state`, `Office` |
| `changes`                                       | `core/domain`, `shared/utils`                                                                                        | analysis, rules, formatting, style, ai, word, reformat, `shared/office`, `core/state`, UI, `Office`                                                                                                                                                                                                                                                                                                                            |
| `reformat`                                      | core, analysis, changes, formatting DTOs, word boundary, AI providers, shared                                        | `taskpane`, `commands`, `Office` global                                                                                                                                                                                                                                                                                                                                                                                        |
| `word`                                          | shared Office helpers, `core/domain`, permitted readers                                                              | `ai`, `taskpane`, `commands`, `analysis/consistency`, `analysis/semantic`                                                                                                                                                                                                                                                                                                                                                      |
| `ai/gateway`, `ai/providers`                    | gateway: `core/config`, `core/domain`, `shared/utils`, retry; providers: core config, shared utils, gateway types    | `word`, `taskpane`, `commands`, analysis, reformat, changes, rules, formatting, style, `shared/office`, `core/state`, `Office`                                                                                                                                                                                                                                                                                                 |
| `taskpane/troubleshooting`                      | `core/domain` (types only), pure shared constants                                                                    | store reads, `word`, `ai`, analysis, reformat, changes, rules, formatting, style, `core/state`, `core/config`, `shared/office`, `commands`, taskpane siblings (`components`, `pages`, `shell`, `state`, `semantic`, `settings`, `copy`, `theme`, `workflow`, root helpers), React/Fluent UI, `Office`                                                                                                                          |
| `taskpane`, `commands`                          | core, shared, approved service boundaries, analysis engine public APIs (`analysis/consistency`, `analysis/semantic`) | direct `word/revisionAdapter` import (including `word/index`, bare `word`/`word/`) and direct mutation                                                                                                                                                                                                                                                                                                                         |

Import restrictions and the `Office` global are enforced by
`no-restricted-imports` and `no-restricted-globals` scopes in
[`eslint.config.mjs`](../../../eslint.config.mjs), not merely documented. ESLint
does not restrict a `Word` global; direct host access outside `word/` is a
convention enforced by review and tests. If a new module needs a scope, add the
scope and the architecture table row together.

`analysis/semantic` is the AI review path, not a deterministic engine. It may
call a model, but it must not build a `ChangePlan`; an approved revision becomes
one `Change` through
[`semanticApply.ts`](../../../src/reformat/semanticApply.ts:1), which owns that
crossing.

## Rules

### 1. Deterministic modules stay pure

`src/rules/`, `src/formatting/`, and the deterministic `src/style/` files import
only `core/domain` and `shared/utils`. No Office, no LLM, no UI.

- The only exception is the narrow semantic profiler/learn-style pair in
  ADR-0158, described below. No other style file may import `ai/` or
  `analysis/`.
- Put pure helpers in [`src/shared/utils/text.ts`](../../../src/shared/utils/text.ts)
  rather than duplicating them inside a rule.
- If a deterministic function needs document data, pass the DTO in as a
  parameter. Do not import a Word reader to obtain it.
- If you want to call a model from inside a rule, stop. That is not a rule.

A purity test needs no Office mock. If a "pure" test needs the Office mock, the
function is not pure.

### 2. The sanctioned non-deterministic set is narrow (ADR-0096 as amended by ADR-0160, ADR-0158)

[`src/analysis/consistency/`](../../../src/analysis/consistency/README.md),
[`src/analysis/semantic/`](../../../src/analysis/semantic/) and the planned
`src/analysis/tone/` are the sanctioned non-deterministic engines (ADR-0052,
amended by ADR-0096 and ADR-0160). Three boundaries keep them from becoming a
precedent:

1. They are never reached from the typing path. No module in `word/`, no
   observer, and no incremental scan may import either engine: the `word/`
   ESLint scope restricts `analysis/consistency` and `analysis/semantic`. Each
   engine's own scope stops it reaching `word`, `taskpane`, `commands`,
   `reformat`, `changes`, `rules`, `shared/office`, or `core/state`, and blocks
   the analysis barrel/directory escape. The task pane may import their public
   APIs (`ConsistencyReview.tsx`, `SemanticReview.tsx`).
2. `ai/providers` is allowed there deliberately and narrowly, and the eslint
   scopes say so in comments. An undocumented exception is indistinguishable
   from a mistake.
3. The consistency engine's output is an ordinary `Finding`; `bridge.ts` is the
   only crossing point, so it is planned, gated, and applied like every other
   finding. The semantic engine returns a review value and never a `ChangePlan`;
   [`semanticApply.ts`](../../../src/reformat/semanticApply.ts:1) owns the
   crossing when a revision is approved.

ADR-0096 (amended by ADR-0160) defines the sanctioned shape as `consistency/`,
`semantic/` and `tone/`, not an open list. Tone has local deterministic stages
and is advisory: it never creates a `ChangePlan`, needs both `toneReviewConsent`
and a transient per-run confirmation before any provider call, keeps the
`includeRawText` prompt gate, and caches only in memory for the session.
`src/analysis/structure/` is pure shared structure; `src/analysis/combined/` is
a pure contract-only/type-only coordinator — it imports only explicit pure
contract files as types, never an engine implementation, barrel or runtime
`analysis/` module, and never merges or scores reports. `src/style/profiler.ts`
and `src/style/learnStyle.ts` have their own narrow exception under ADR-0158 for
semantic style learning only; they may reach `ai/prompts`, `ai/providers`, and
(profiler only) `analysis/semantic`, and nothing else. Any further
non-deterministic engine is an amendment to those ADRs, recorded as an ADR, not
an addition to a list.

### 3. Troubleshooting diagnostics are pure

[`src/taskpane/troubleshooting/checks.ts`](../../../src/taskpane/troubleshooting/checks.ts)
is state in, notes out. It reads no store, calls no Office API, and imports no
React, so any surface that can read state can call `diagnoseSituation` and two
surfaces cannot disagree about why something is blocked. Gather state at the
call site.

Every remedy carries a `remedyTarget` naming the control by its on-screen label.
A remedy that does not say where to go is not advice. A test pins every label.

### 4. Adding a deterministic rule

A rule is a pure function over a DTO. It does not read Word, call a model, or
render.

1. Put it in `src/rules/` (or `src/formatting/` for a formatting standard) with a
   stable rule id and category.
2. Register the category where findings are declared, and add a name in
   [`findingLabels.ts`](../../../src/taskpane/findingLabels.ts:1) if it can reach
   the pane. A group with no declared label is a defect (ADR-0155).
3. Decide whether it is correctable. A correctable category needs a planner entry
   in `src/changes/deterministicChanges.ts`; a report-only category must not
   produce a change.
4. If the check is configurable, add the setting, its registry path, and its
   editor control together. The finding should name the setting that silences it.
5. Use the range the DTO carries. Never invent offsets.
6. Test the rule directly, without the Office mock. If it needs a mock, it is not
   a rule.

### 5. `core/domain` is Office-free, AI-free, and UI-free

[`ProviderConnection.ts`](../../../src/core/domain/ProviderConnection.ts) is
the sharpest case: it describes which connection is in use and how it was
authenticated, and has **no field capable of holding a secret**. A test reflects
over the schema so a future field cannot quietly reintroduce one. If your change
adds a credential-shaped field there, the architecture is wrong, not the test.

## Referenced resources

- [`docs/architecture.md`](../../../docs/architecture.md) — authoritative boundary table
- [`eslint.config.mjs`](../../../eslint.config.mjs) — enforced scopes
- [`docs/three-engine-ownership.md`](../../../docs/three-engine-ownership.md) — engine ownership, lens vocabulary and resolution paths
- [`docs/decision-log.md`](../../../docs/decision-log.md) — ADR-0031, ADR-0052,
  ADR-0096, ADR-0158, ADR-0160, ADR-0161
- [`ROADMAP.md`](../../../ROADMAP.md) — canonical rules and status
