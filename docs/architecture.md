# ToneForge — Architecture

The canonical implementation status and work plan are in
[`ROADMAP.md`](../ROADMAP.md). This document describes the verified current
module boundaries and data flow; it does not duplicate stage status.

## Product architecture

```text
Style sample
    |
    v
Sample quality
    |
    +-----------------------------+
    |                             |
    v                             v
Measured analysis           Optional semantic analysis
    |                             |
    +-------------+---------------+
                  v
          Editable StyleProfile
                  |
          GovernanceProfile envelope
                  |
        Structured DocumentSnapshot
                  |
    +-------------+----------------+
    |                              |
    v                              v
Deterministic rules/formatting   Consistency review
    |                              |
    +-------------+----------------+
                  v
              Findings[]
                  |
              ChangePlan
                  |
    stale/conflict/protection/preservation checks
                  |
             Preview/confirm
                  |
           Word revisionAdapter
                  |
              Word revisions


Semantic Review is a SECOND path, and it is drawn separately because the two
share only the writer:

    Word selection
        |
        v
  selectionScope            a local read: selection text, offsets, anchor
        |                   no whole-document read, no document hash
        v
  semantic review engine    the only LLM call; bounded by MAX_REVIEW_SELECTION_CHARS
        |                   returns a value, never a ChangePlan
        v
  preservationValidator     local, deterministic: protected facts, qualifiers
        |
        v
  SemanticReviewResult      assessment + proposed revision + preservation report
        |
        v
  reformat/semanticApply    approved as a value -> ONE Change -> ChangePlan
        |
        +------------------> the same stale/conflict/protection/preservation
        |                     checks, then the same adapter. No Finding, so
        |                     nothing can be skipped by omission (ADR-0097).
        v
  Word revisionAdapter
```

**Why the second path is drawn rather than merged.** ADR-0055 removed the semantic
output from the findings list, so the two no longer share a data structure \u2014 only
a writer. Keeping them in one diagram would suggest the semantic review produces
findings, which is exactly the claim the split removed. `analysis/semantic/` is
forbidden from importing `reformat` and `changes`, so the engine cannot build a
plan even if a caller asked it to.

## Module boundaries

| Module                                                                                                                               | Allowed imports                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | Forbidden imports                                                                                                                                                                                                                                                                                                                                                                                                              |
| ------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `core/domain`                                                                                                                        | `zod`, `shared/utils`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | `word`, `ai`, analysis, reformat, changes, style, rules, formatting, `shared/office`, `core/state`, UI, `Office`                                                                                                                                                                                                                                                                                                               |
| `rules`, `formatting`                                                                                                                | `core/domain`, `shared/utils`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | `ai`, `word`, analysis, reformat, changes, style, rules/formatting (each other), `shared/office`, `core/state`, UI, `Office`                                                                                                                                                                                                                                                                                                   |
| `style` (deterministic)                                                                                                              | `core/domain`, `shared/utils`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | `ai`, `word`, analysis, reformat, changes, rules, formatting, `shared/office`, `core/state`, UI, `Office`                                                                                                                                                                                                                                                                                                                      |
| `style/profiler`, `style/learnStyle` (ADR-0158)                                                                                      | `core/domain`, `shared/utils`, `ai/prompts`, `ai/providers`, `analysis/semantic` (profiler only)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | `word`, `taskpane`, `commands`, `reformat`, `changes`, `shared/office`, rules, formatting, `core/state`, `ai/gateway`, the analysis barrel and non-semantic engines (profiler), all analysis (learnStyle), `Office`                                                                                                                                                                                                            |
| `analysis`                                                                                                                           | `core/domain`, `rules`, `formatting`, `ai/providers`, `shared/utils`, local `analysis/` subpaths                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | `taskpane`, `commands`, `core/state`, `word/revisionAdapter`, `word/index`, bare `word`/`word/`, `Office`                                                                                                                                                                                                                                                                                                                      |
| `analysis/coverage`, `analysis/deterministic`                                                                                        | `core/domain`, `shared/utils` (deterministic also rules/formatting)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | `ai`, `word`, `taskpane`, `commands`, `reformat`, `changes`, `shared/office`, `core/state`, `Office`                                                                                                                                                                                                                                                                                                                           |
| `analysis/consistency`                                                                                                               | `core/domain`, `ai/providers`, `shared/utils`, local `analysis/consistency/` subpaths                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | `word`, `taskpane`, `commands`, `reformat`, `changes`, rules, `analysis/semantic`, `analysis/deterministic`, `analysis/tone`, `analysis/combined`, `shared/office`, `core/state`, the analysis barrel/directory (including relative `..`/`../index`), `Office`                                                                                                                                                                 |
| `analysis/semantic`                                                                                                                  | `core/domain`, `ai/providers`, `shared/utils`, local `analysis/semantic/` subpaths                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | `word`, `taskpane`, `commands`, `reformat`, `changes`, rules, `analysis/consistency`, `analysis/deterministic`, `analysis/tone`, `analysis/combined`, `shared/office`, `core/state`, the analysis barrel/directory (including relative `..`/`../index`), `Office`                                                                                                                                                              |
| `analysis/tone` (ADR-0160)                                                                                                           | `core/domain`, `shared/utils`, `ai/providers`, `analysis/structure`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | `word`, `taskpane`, `commands`, `reformat`, `changes`, rules, formatting, sibling engines (`consistency`, `semantic`, `deterministic`, `combined`), `ai/gateway`, `ai/prompts`, the analysis barrel/directory, `shared/office`, `core/state`, `Office`                                                                                                                                                                         |
| `analysis/structure` (pure)                                                                                                          | `core/domain`, `shared/utils`, `rules/protection`, `formatting/formattingSnapshot` types                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | `ai`, `word`, `taskpane`, `commands`, `reformat`, `changes`, `shared/office`, `core/state`, sibling analysis engines (`consistency`, `semantic`, `deterministic`, `tone`, `combined`), the analysis barrel/directory, `Office`                                                                                                                                                                                                 |
| `analysis/requirements`, `analysis/earlier` (pure, ADR-0190, except `earlier/askAboutViews.ts`, which may call a provider, ADR-0203) | `core/domain`, `analysis/structure`, `rules/integrity/notes`; `earlier` also the wording helpers in `analysis/consistency/argument`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | `ai`, `word`, `taskpane`, `reformat`, `changes`, storage, network                                                                                                                                                                                                                                                                                                                                                              |
| `analysis/combined` (pure coordinator, D17)                                                                                          | `core/domain` types, `shared/utils`, local modules, and **type-only** imports of explicit contract files only: `analysis/structure/types`, `analysis/tone/contracts/{dimensions,observation,baseline,issue,report,request,stance}`, `analysis/consistency/contracts/{report,checkIds,evaluation,verdict,coverageCategories}`, `analysis/deterministic/contracts`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | every engine implementation and barrel (`tone/*`, `consistency/*`, `structure/build*`, `structure/exclusions*`, `structure/sentences*`, `structure/index`, `deterministic/deterministicReviewEngine*`, `**/analysis/**/index*`, `tone/contracts/index*`, `consistency/contracts/index*`), any runtime `analysis/` import, `ai`, `word`, `taskpane`, `commands`, `reformat`, `changes`, `shared/office`, `core/state`, `Office` |
| `changes`                                                                                                                            | `core/domain`, `shared/utils`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | analysis, rules, formatting, style, ai, word, reformat, `shared/office`, `core/state`, UI, `Office`                                                                                                                                                                                                                                                                                                                            |
| `reformat`                                                                                                                           | core, analysis, changes, rules, formatting DTOs, word boundary, AI providers, shared utilities; reviewed crossings `semanticApply.ts`, `valueAlignmentApply.ts` and `styleResolutionApply.ts`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | `taskpane`, `commands`, `Office` global                                                                                                                                                                                                                                                                                                                                                                                        |
| `word`                                                                                                                               | shared Office helpers, core domain, and permitted deterministic readers                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | `ai`, `taskpane`, `commands`, `analysis/consistency`, `analysis/semantic`                                                                                                                                                                                                                                                                                                                                                      |
| `ai/gateway`, `ai/providers`                                                                                                         | gateway: `core/config`, `core/domain`, `shared/utils`, retry; providers: core config, shared utils, gateway types                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | `word`, `taskpane`, `commands`, analysis, reformat, changes, rules, formatting, style, `shared/office`, `core/state`, `Office`                                                                                                                                                                                                                                                                                                 |
| `taskpane/troubleshooting`                                                                                                           | `core/domain` types and pure shared constants                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | store reads, `word`, `ai`, analysis, reformat, changes, rules, formatting, style, `core/state`, `core/config`, `shared/office`, `commands`, taskpane siblings (`components`, `pages`, `shell`, `state`, `semantic`, `settings`, `copy`, `theme`, `workflow`, root helpers), React/Fluent UI, `Office`                                                                                                                          |
| `taskpane/workspace/presenters`                                                                                                      | `core/domain` types, `shared/utils`, workspace view-model modules, pure `rules/variants` resolution helpers; analysis report **types only** (architecture source scan requires `import type`); injected callbacks                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | `ai`, `word`, `reformat`, `changes`, `shared/office`, `core/state`, runtime analysis engines, `Office`                                                                                                                                                                                                                                                                                                                         |
| `taskpane/workspace/components`                                                                                                      | `core/domain` types, shared, workspace modules, React/Fluent, injected callbacks                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | `analysis`, `ai`, `word`, `reformat`, `changes`, rules, formatting, style, commands, `shared/office`, `core/state`, `Office`                                                                                                                                                                                                                                                                                                   |
| `taskpane/workspace/recheck`                                                                                                         | `core/domain` types, `shared/utils`, pure `analysis/structure`, injected service callbacks; read-only `word/documentReader`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | `ai`, `reformat`, `changes`, `word/revisionAdapter`, `word/index`, bare `word`, other `word/*` subpaths, `shared/office`, `core/state`, rules, formatting, style, commands, direct mutation, `Office`                                                                                                                                                                                                                          |
| `taskpane/workspace/services` (D14)                                                                                                  | common: `core/domain` types, `shared/utils`, read-only `word/analysisAcquisition`, `word/capabilityProbe`, `word/selectionScope`, `word/documentReader`; per-file only: `documentOnlyReview.ts` — `word/sessionCapabilities`, `analysis/deterministic/{documentOnlyPolicy,deterministicReviewEngine}`; `semanticService.ts` — `analysis/semantic/{semanticReviewEngine,preservationValidator,contracts}`, `analysis/tone/checkReplacement`, `analysis/tone/contracts/issue`, `word/selectionScope`, `reformat/semanticApply`; `recheckService.ts` — `analysis/consistency/recheck/{localRecheck,decisionCache}`, `analysis/consistency/indexedEngine`, `analysis/consistency/contracts/report`, `analysis/tone/recheck`; `valueAlignmentService.ts` — `analysis/consistency/alignment/{valueAlignment,renderValue,locateValueSpan}`, `analysis/consistency/contracts/report`, `reformat/valueAlignmentApply`, `word/selectionScope`; `styleResolutionService.ts` — `reformat/styleResolutionApply` | `word/revisionAdapter`, `word/index`, bare `word`, any other `word/*` subpath, `shared/office`, `changes`, `core/state`, `ai`, `rules`, `formatting`, `style`, `commands`, any `analysis/`/`reformat/` module outside its file's allowlist, direct Word mutation, `Office`                                                                                                                                                     |
| `taskpane/workspace` (store, provider, route, pages)                                                                                 | React/Fluent, workspace view-model modules, `core/domain` types, `shared/utils`, and the taskpane's approved analysis/Word readers through controllers (`useDocumentOnlyReview`, `useWorkspaceSubstanceRun`, `useStyleGroupApply`, `useProfileAdoption`); injected callbacks (profile adoption arrives from `PaneRouter` and applies through `core/state/profileAdoption.ts`). `WorkspaceStoreProvider` owns one store and `useWorkspaceShellState`; `WorkspaceRoute` imports no engine module and is lazy-loaded                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | engine imports in `WorkspaceStoreProvider`, `WorkspaceRoute`, presenters or components; `word/revisionAdapter`; direct mutation; `Office`                                                                                                                                                                                                                                                                                      |
| `taskpane`, `commands`                                                                                                               | core, shared, approved service boundaries, analysis engine public APIs (`analysis/consistency`, `analysis/semantic`, `analysis/deterministic`, `analysis/tone`, `analysis/structure`, `analysis/combined`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | direct `word/revisionAdapter` imports (including `word/index` and bare `word`/`word/`) and direct mutation                                                                                                                                                                                                                                                                                                                     |

Import restrictions and the `Office` global are enforced by
`no-restricted-imports` and `no-restricted-globals` scopes in
[`eslint.config.mjs`](../eslint.config.mjs). ESLint does not restrict a `Word`
global; direct host access outside `word/` is a convention enforced by review
and tests. The new analysis and workspace scopes are declared after the general
`src/analysis/**` and UI blocks. `taskpane/workspace/services` uses
`no-restricted-imports` only for the broad layers no per-file allowlist relaxes
(`changes`, `core/state`, `ai`, `rules`, `formatting`, `style`, `commands`,
`shared/office`, non-reader `word/*`); each service file's exact
`analysis/`/`reformat/` allowlist is enforced by a per-file
`no-restricted-syntax` selector that repeats the base `ForStatement` and UI
colour/size selectors and **omits** `toneforge/canonical-import-specifier`, so
the services-scope canonical rule (with patterns copied from
`no-restricted-imports`) stays in force. `analysis/combined` imports only
explicit pure contract files with `import type`; the architecture source scan
treats that explicit allowlist as authoritative.

### Three-engine boundaries and ownership (ADR-0160, ADR-0161)

See [`three-engine-ownership.md`](three-engine-ownership.md) for the product
identity, engine ownership, lens vocabulary and resolution-path contract.

- **Sanctioned non-deterministic set (ADR-0096 as amended by ADR-0160):**
  `src/analysis/consistency/`, `src/analysis/semantic/` and the planned
  `src/analysis/tone/` are the only model-assisted engines; a fourth needs its
  own ADR. `src/analysis/structure/` is pure shared structure.
  `src/analysis/combined/` is a pure, contract-only/type-only coordinator: it
  may import only explicit contract files and types (never an engine
  implementation, a barrel or any runtime `analysis/` module) and never
  flattens, suppresses or scores three engine reports. Tone stays advisory: no
  `ChangePlan`, two independent consent gates, the `includeRawText` prompt gate,
  in-memory session caches only and no persistence or logging of document text
  or model output.
- **Workspace action layer (ADR-0162, ADR-0164, ADR-0168):** the planned
  `src/taskpane/workspace/{presenters,recheck,components}` stay free of runtime
  `analysis/` and `reformat/` imports and take injected callbacks; runtime
  actions live only in narrow `src/taskpane/workspace/services/**` files with
  exact per-file allowlists. Services reach Word only through read-only
  `word/analysisAcquisition`, `word/capabilityProbe`, `word/selectionScope` and
  `word/documentReader` via `runInWord`; they never import
  `word/revisionAdapter`, `word/index`, bare `word`, `changes`, `core/state`,
  `ai`, `rules`, `formatting`, `style`, `commands` or `shared/office`. Only
  `src/word/revisionAdapter.ts` mutates Word.
- **One workspace store above both shells (D9):** `WorkspaceStoreProvider` is
  mounted once above the `!activeProfile` shell conditional in `PaneRouter`; it
  owns one `createWorkspaceStore()` and one `useWorkspaceShellState()` (the
  lifted consistency report, semantic status and semantic session) through one
  React context. Both shells read that context and render the lazy
  `WorkspaceRoute`; activating a profile swaps the shell without resetting the
  store or the lifted report. The provider and route import no engine module.
- **Reviewed crossings (ADR-0097, ADR-0164):** value alignment is a pure
  proposal from `src/analysis/consistency/alignment/` applied through the
  existing reviewed-apply path via `src/reformat/valueAlignmentApply.ts`;
  Style group decisions build exact findings through
  `src/rules/variants/resolutions.ts` and cross through
  `src/reformat/styleResolutionApply.ts` (`styleResolutionService.ts` in the
  workspace service layer); Tone's author replacement uses the existing
  semantic apply crossing with the additive optional `source: "user"`
  provenance and preservation gates. None adds a `FindingKind` or a write path.
- **Author-decided figures:** the apply-time preservation check refuses any
  write that drops a number. `src/word/authorisedValueChange.ts` excuses digits
  only, for a `replacesValue` change that is user-sourced, approved,
  character-ranged and no longer than one value. Links and acronyms still refuse.

### Troubleshooting registry boundary

`taskpane/troubleshooting/checks.ts` is pure: state in, notes out. It reads no
store, calls no Office API, and imports no React. That is the whole point of it
— the diagnostics were previously a private function inside the troubleshooting
panel, so no other surface could reuse them and two surfaces could state
different reasons for the same blocker. Anything that can read state can call
`diagnoseSituation`; the state gathering happens at the call site, so the
Dashboard passes the plan and review counts it already holds rather than the
registry re-deriving them and possibly disagreeing with the section below it.

Every remedy carries a `remedyTarget` naming the control by its on-screen label.
This is a documentation obligation enforced by a test that pins every label, not
a suggestion: a remedy that does not say where to go is the same non-answer the
panel was already giving, one level of indirection further from the user.

A remedy target is a label and not a navigation destination, deliberately. The
pane's `TaskPaneDestination` and the command layer's `TaskpaneTarget` are
different unions with no mapping between them, and a link landing the user one
screen early — where they must still find the control — is not better advice
than naming it.

### Provider connection boundary (Phase 4)

Two rules carry the credential model, and both are enforced rather than
documented:

1. **`core/domain/ProviderConnection.ts` has no field capable of holding a
   secret.** It describes _which_ connection is in use and how it was
   authenticated, not the credential itself. A test reflects over the schema
   shape so a future field cannot quietly reintroduce one.
2. **`ai/gateway` is the only module that talks to a credential service**, and
   it accepts only a same-origin path or a loopback HTTP(S) origin. A
   production gateway origin is build-time configuration, so there is no
   Settings field that can name an arbitrary host.

`ai/providers` extends `GatewayRoutedAdapter` and holds no credential of any
kind. Every remote provider - OpenAI, Anthropic, OpenRouter - is routed through
the same connection contract; the only difference between them is the request
and response shape. The development gateway keeps each company's address, headers and
routes in `scripts/dev-gateway-providers.mjs` (ADR-0205).

### Dual-role LLM architecture (v15)

The LLM layer supports two independent roles, each bound to its own connection:

- **`general`** — semantic review, style profiling, and consistency extraction.
  This is the primary LLM the user configures.
- **`consistency_decision`** — bounded-ambiguity adjudication for the
  consistency engine. Receives a `DecisionPlan` with typed questions and
  returns structured answers.

The two roles are bound separately in `core/domain/LlmRole.ts`. Each role
resolves to a `ProviderConnection` through `taskpane/settings/llmRoles.ts`,
which reads the persisted `llmRoleBindings` from state v15. The resolution
logic is pure: state in, binding out.

**Reuse toggle.** The decision role can reuse the general connection's
credential with a different model from the same provider. This works for any
auth mode (`oauth`, `deploymentManaged`, `brokerApiKey`) because the model is a
per-request parameter, not a connection-level setting. The toggle is stored as
`reuseGeneral` on the binding and is only visible when both roles are bound to
connections from the same provider.

**Provider composition.** `taskpane/settings/providerComposition.ts` builds an
`LlmRegistry` for each role from the persisted state. `createRegistryForRole`
registers only the adapter for the resolved connection's provider; if no
connection is bound or the connection is not `connected`, the registry falls
back to the offline mock. `generalRegistryFromState` and
`decisionProviderFromState` are the two entry points the task pane uses.

**Gateway-routed credentials.** No adapter holds a credential. Every remote
request carries an opaque `connectionId` and is routed through the external
gateway (`ai/gateway/gatewayClient.ts`). The gateway holds the credential,
validates the request, forwards it to the provider, and returns the response.
The browser never sees the key.

**Connection lifecycle.** Connections are created through the gateway
(`submitBrokerApiKey`, `completeAuthorization`, or deployment-managed),
persisted in `providerConnections` keyed by `connectionId`, and tested on
demand (`testConnection`). Disconnecting clears the local session token and
removes the server-side connection.

**Model catalog.** Each connection has a role-aware model catalog fetched
through the gateway (`fetchModelCatalog`). The catalog is normalized to a
`ModelDescriptor[]` the UI renders, and validated against the connection that
produced it.

### Consistency engine boundary (Phase 5)

`analysis/consistency` is one of the two sanctioned non-deterministic engines
(ADR-0096 amends ADR-0052 to include `analysis/semantic` as well). Three
boundaries keep that exception from becoming a precedent:

1. **It is never reached from the typing path.** No module in `word/`, no
   observer, and no incremental scan may import it: the `word/` ESLint scope
   forbids reaching `analysis/consistency` or `analysis/semantic`. The engine's
   own scope restricts it from importing `word`, `taskpane`, `commands`,
   `reformat`, `changes`, `rules`, `shared/office`, and `core/state`, so it
   imports only `core/domain`, `ai/providers`, `shared/utils`, and its own
   subpaths. The task pane may import the engine's public API
   (`ReviewWorkspace.tsx`); that is a consumer, not a typing-path caller.
2. **`ai/providers` is allowed, deliberately and narrowly.** The engine is the
   one place that may ask a model to judge something. The eslint scope says so
   in a comment rather than leaving the exception implicit, because an
   undocumented exception is indistinguishable from a mistake.
3. **Its output is an ordinary `Finding`.** `bridge.ts` is the only crossing
   point. `consistency` was added to `FindingKind`, so a consistency finding is
   planned, gated, and applied through exactly the same path as every other
   finding. It gains no privileged route to the document.

The engine is the **indexed** replacement described in
[`plans/indexed-consistency-authoritative-plan.md`](../plans/indexed-consistency-authoritative-plan.md),
built in seven phases (R1–R7):

- `contracts/` — every shape the engine produces or consumes, including the
  full claim schema, the ten check IDs, and the consent gate.
- `extraction/` — the extraction prompt, schema, batch extractor, global
  resolver, and evidence validator (R2).
- `normalisation/` and `index/` — dates, quantities, currencies, durations,
  units, terminology, and aliases, plus nine blocking indices (R3).
- `candidates/` — `c1` through `c10` retrieval plus the registry (R3).
- `comparison/` — the claim-pair diff, deterministic E-resolver, evaluation
  profiles, 16-outcome D-derivation, pre- and post-model hard gates, and the
  confidence engine with intervals (R4, R6).
- `decision/` — the provider interface, `DecisionPlan` compiler, context
  expansion, question registry, and the `systemOne/` adapter (R5).
- `persistence/` — the `ConsistencyStore` interface, `IndexedDbStore`,
  `MemoryStore`, schema versioning, WebCrypto field encryption, and TTL wipe
  (R7).
- `benchmark/` — the expert-labelled corpus and the decision-model benchmark
  (R7).
- `indexedEngine.ts` — orchestration; `bridge.ts` — the only boundary into the
  rest of ToneForge.

## Data flow and compatibility

1. `style/sampleCapture` and `style/sampleQuality` produce sample DTOs.
2. `style/metrics` and the optional semantic profiler build the editable
   `StyleProfile`. A `ProfileRecord` owns the persisted draft, the immutable
   published versions, and the integer revision audit trail, so a
   `ChangePlan` can cite the exact revision it was built from.
3. `GovernanceProfile` adds policy and provenance without replacing the style
   contract.
4. `word/analysisAcquisition` performs the production single-pass Word read and
   creates complete identity, bounded analysis text, structured paragraph/style
   nodes, formatting provenance, capability data, and explicit unsupported scope.
   `word/documentReader` remains the compatibility text/structured reader.
5. `analysis/analysisContext` carries the immutable acquisition DTOs;
   `analysis/deterministic/deterministicReviewEngine` composes deterministic
   rules, formatting findings, and coverage from that context, while
   `analysis/consistency/` is the separate opt-in cross-report engine.
6. `analysis/deterministic/deterministicReviewEngine` invokes
   `analysis/unifiedFindings` to merge deterministic and formatting findings
   deterministically.
7. `changes/planner` produces validated `ChangePlan` objects; it never reads Word
   or mutates the document.
8. `reformat/orchestrator` composes snapshot, analysis, planning, preview, and
   tracked apply. Full-document review is delegated to the bounded AI review
   service and does not mutate Word.
9. `word/revisionAdapter` is the only mutation path. It validates stale state,
   conflicts, capabilities, ranges, payloads, dependencies, protection, and
   preservation before applying changes.
10. `taskpane` renders a production governance workflow and a separate
    troubleshooting surface. UI code does not import the adapter directly.
    Capability, runtime, gate, and historical smoke controls never render in the
    normal main view.
11. The observer exposes a single current scan phase and accepted run identity.
    Debounced document events replace scheduled work, and obsolete async results
    are discarded before they can update findings.
12. Safe reformat preview retains one exact `ChangePlan`; apply consumes that
    reviewed plan through `applyReviewedPlan`, re-checks freshness, and reports
    mutation/verification outcomes separately.
13. Apply is operation-specific: text, style, paragraph, character, character-reset,
    and list-level mutations each require their verified Word capability. Each
    text change is confirmed against a fresh post-apply text readback and each
    formatting change against a fresh formatting snapshot rather than inferred
    from adapter success. A change type with no readback rule is reported
    unverified, not assumed verified.

## Phase 0 implementation and approved evolution

The Phase 0 implementation keeps the current service boundaries while making
workflow state and evidence truthful. First run opens Full review, which
offers a profile; the observer retains findings from a conservative full
rescan; coverage reports unexpected processing gaps separately from declared
unsupported or protected scope; Deterministic Review opens findings in the
review overlay and routes Accept, Accept all, Skip, and Ignore outcomes through
the pane's single shell live region (ADR-0062); and `applyReviewedPlan()` owns
the single reviewed-plan apply path for changes previewed from the document.
Technical acquisition diagnostics remain in Troubleshooting. `ReformatPanel` is
not a rendered surface; the exact `ChangePlan` stays in the router and is passed
to `applyReviewedPlan()` only after user review and all existing safety checks.
Ignored findings use a versioned content fingerprint that excludes generated
UUIDs, and optional broker settings are omitted when cleared.

The approved Phase 1–6 implementation sequence delivered the resolved policy
contract, Learn Style, the B23 workflow projection, provider-neutral gateway
and role-bound connections, dynamic model catalogs, and the indexed C1–C10
consistency engine in Phases 1–5. [`resolveResolvedPolicy()`](../src/core/domain/ResolvedPolicy.ts)
is consumed by analysis and the orchestrator always records a policy revision,
and [`learnStyleDraft()`](../src/style/learnStyle.ts) plus the Profile entry
point create an editable, quality-gated draft. Phase 6 — production deployment,
rollback, security, accessibility, performance, and final host evidence — is
**HELD** by release authority pending further testing and the deferred
dependency-upgrade decision; it is not a claim of release capability. Remaining
release work must preserve the same `ChangePlan` and single mutation path. The
implementation sequence is recorded in
[`plans/toneforge-modern-ux-provider-consistency-implementation-plan.md`](../plans/toneforge-modern-ux-provider-consistency-implementation-plan.md:1).

## StyleProfile field enforcement

A `ProfileRecord` in `core/state` is the single persisted source of truth for a
profile; `core/state/profileSelectors` derives every read view from it as a
pure function, so no second structure can disagree. The effective profile —
the active published version, else the draft — is what analysis and planning
consume. Measured
fields are observational evidence from the captured sample; they are deliberately
not converted into unsupported Word formatting commands.

| Profile field                              | Consumer                                                        | Planned change                                 |
| ------------------------------------------ | --------------------------------------------------------------- | ---------------------------------------------- |
| `semantic.*`                               | Consent-gated semantic review engine (`src/analysis/semantic/`) | Validated AI replacement or advisory finding   |
| `typography.emDash`                        | `findTypographyIssues`                                          | `replaceText` or `deleteRange`                 |
| `typography.emDashSpacing`                 | `findTypographyIssues`                                          | `replaceText`                                  |
| `typography.enDashSpacing`                 | `findTypographyIssues`                                          | `replaceText`                                  |
| `typography.doubleQuotes`                  | `findTypographyIssues`                                          | `replaceText`                                  |
| `typography.singleQuotes`                  | `findTypographyIssues`                                          | `replaceText`                                  |
| `typography.apostrophes`                   | `findTypographyIssues`                                          | `replaceText`                                  |
| `typography.decimalSeparator`              | `findTypographyIssues`                                          | `replaceText`                                  |
| `typography.thousandsSeparator`            | `findTypographyIssues`                                          | `replaceText` or `deleteRange`                 |
| `typography.ellipsis`                      | `findTypographyIssues`                                          | `replaceText`                                  |
| `houseStyle.preferredTerminology`          | `findHouseStyleIssues`                                          | `replaceText`                                  |
| `houseStyle.bannedTerms`                   | `findHouseStyleIssues`                                          | `deleteRange`                                  |
| `houseStyle.capitalization.titleCaseWords` | `findHouseStyleIssues`                                          | `replaceText`                                  |
| `houseStyle.spellingVariant`               | `findHouseStyleIssues`                                          | `replaceText`                                  |
| `measured.*`                               | `computeMeasuredProfile` and read-only Profile UI               | No mutation without an explicit normative rule |

Word-format findings (heading hierarchy, unknown/empty styles, direct formatting,
and list level) are governed by the applied document styles and Word object
model. Direct character formatting is cleared with `Font.reset()` so the
profile does not overload terminology records with undocumented formatting keys.

## Current implementation boundaries

### Structured snapshot

The production acquisition path reads Word paragraph items and style metadata
and builds body, paragraph, and style-derived heading nodes with stable local
identities. It records partial or unsupported coverage explicitly. It does not
claim complete extraction of tables, cells, captions, headers, footers, fields,
controls, sections, or shapes; those structures remain outside the current
release scope and must keep coverage qualified. The older text-derived
`getStructuredSnapshot()` path remains a compatibility fallback, not the
authoritative production acquisition path.

### Observer

The observer is debounced and emits one mutually exclusive phase, findings,
coverage, current run identity, and the last accepted run identity. It has no
verified live Word change-range event, so it can conservatively scan all current
nodes. Repeated document events coalesce; a superseded asynchronous scan cannot
commit findings after a newer run is scheduled. The original incremental
performance goal is not yet proven in Word.

### AI review

Review requests are validated, context is minimized, protected nodes are
excluded, and responses become `Finding`/`ChangePlan` objects. Consent is three
independent flags: `semanticOptIn` gates semantic review,
`consistencyReviewConsent` gates cross-report consistency review and
`toneReviewConsent` gates Tone; the retired spot and full-document consents are
retained only for migration. `aiConsentRecord` is metadata only and never a
gate. Consistency review is bounded and coverage-gated, but token-aware limits
and live host behavior remain qualified.

### Safety

The adapter retains the Stage 01 mutation gate and reverse-offset application.
Every strict Apply calls `prepareTrackedEditing()` first: when enabled, it runs a
fresh non-destructive host probe, maps every planned change to its required Word
capability, and arms the adapter only when the complete plan is supported. The
**Tracked editing** control in General Settings persists an operator preference;
disabling it immediately disarms mutation while leaving preview and review
available. The orchestrator still performs live re-hash, conflict and protection
refusal, managed Track Changes, and post-apply readback. It refuses a plan when
managed tracking cannot be established. The UI presents findings and the review
overlay in Deterministic Review and never bypasses these gates. Deprecated smoke
helpers are not rendered in the production taskpane.

## Technology stack

- TypeScript 6.0 strict mode with `exactOptionalPropertyTypes` and
  `noUncheckedIndexedAccess`.
- React 19 and Fluent UI v9 (ADR-0130, ADR-0142).
- Webpack 5 with content-hashed production bundles, a separate runtime chunk,
  vendor/common splitting, and explicit 720 KiB JavaScript asset/initial-page
  budgets.
- Zod runtime contracts and Vitest/jsdom tests.
- ESLint, Prettier, Husky, lint-staged, and commitlint.
- GitHub Actions CI and release use the named `toneforge-repository-v1`
  verification graph in [`scripts/verification-graph.mjs`](../scripts/verification-graph.mjs).
  It includes typecheck, lint, format, source secret scan, documentation links,
  skills validation, tests with coverage, performance budgets, build/artifact checks, built-secret scan,
  manifest validation, release staging, and release package contents.
  `npm run clean-install:check` proves a clean temporary install follows the
  same documented graph without touching the checkout's `dist/` or
  dependencies; the release workflow runs it, and CI, which
  always starts from a fresh checkout, does not. Word-host evidence remains a separate human release gate in
  [`ROADMAP.md`](../ROADMAP.md).

## Security and privacy posture

- Ordinary application state contains provider/model/broker configuration and
  consent, never API keys. State v18 migrates v0-v17 records, removes legacy
  credential fields, and purges legacy storage keys while preserving consent.
  Retained profile snapshots are deltas against one base profile per record
  (`ProfileSnapshotRef`), materialised through hash-verified codec helpers; the
  state version and storage key are `18` / `ToneForge.State.v18`. One map holds every
  profile, with style, tone or both (ADR-0194).
- Persistence writes are best-effort: failures in either `localStorage` or
  Office `roamingSettings`, including the asynchronous `saveAsync` write, are
  logged and never thrown.
- Webpack compiles only an explicit non-secret environment allowlist. Local
  development reads `.env` only in the Node process and exposes a loopback
  same-origin or session-nonce LLM gateway; browser requests do not include an
  authorization header. The gateway validates content type, request schema, and
  bounded body size.
- Prompt builders require explicit raw-text opt-in.
- Provider errors and recursive logger context redact credential fields,
  prompt/document-content fields, and secret-shaped strings.
- Protected content and incomplete coverage fail closed.
- Production broker authentication/custody, the formal threat model, and live
  browser/host evidence remain open. Browser-held production API keys are not a
  supported release decision in this repository.
- The LLM role bindings (`llmRoleBindings`) contain only opaque connection
  identifiers and model names, never credentials. A reflection test
  (`assertRoleSchemasAreSecretFree`) enforces this at the schema level.

## Author replacement and tone re-check (Batch 43)

`taskpane/workspace/services/semanticService.ts` composes the local preservation validator, the local tone
movement check and `applyApprovedSemanticRevision` (with `source: "user"`). It adds no write path: the only
mutator is still `word/revisionAdapter.ts`, and Tone builds no `ChangePlan` of its own. `recheckService.ts`
re-runs the tone engine under a session grant; the answer cache means only changed passages are sent.
