---
paths:
  - "src/core/**/*.ts"
  - "src/rules/**/*.ts"
  - "src/formatting/**/*.ts"
  - "src/style/**/*.ts"
  - "src/changes/**/*.ts"
  - "src/analysis/consistency/**/*.ts"
  - "src/analysis/semantic/**/*.ts"
  - "src/analysis/tone/**/*.ts"
  - "src/analysis/structure/**/*.ts"
  - "src/analysis/combined/**/*.ts"
  - "src/taskpane/workspace/**/*.ts"
  - "src/taskpane/workspace/**/*.tsx"
  - "src/reformat/**/*.ts"
  - "src/word/**/*.ts"
  - "src/ai/**/*.ts"
  - "src/taskpane/**/*.ts"
  - "src/taskpane/**/*.tsx"
  - "src/commands/**/*.ts"
---

# Deterministic Purity and Module Boundaries

ToneForge is deterministic-first. These boundaries are enforced by ESLint
`no-restricted-imports` and `no-restricted-globals` scopes, not merely documented
— a violation fails `npm run lint`, including bare directory imports and the
`Office` global.

## Rules

### 1. Deterministic modules import only `core/domain` and `shared/utils`

`src/rules/`, `src/formatting/`, and `src/style/` (except the narrow semantic
profiler exception in ADR-0158) may not import `ai`, `word`, `analysis`,
`reformat`, `changes`, `shared/office`, or UI, and may not use the `Office`
global. A function that needs a Word DTO receives it as a **parameter**; it must
not import a Word reader to obtain one.

- Pure helpers belong in
  [`src/shared/utils/text.ts`](../../src/shared/utils/text.ts). Do not duplicate one
  inside a rule module.
- If a purity test needs the Office mock, the function is not pure.
- `src/rules/variants/` is pure deterministic code, including the report-only
  `language/variantSerialComma` variant under the ADR-0154 R4 amendment. It
  has no planner entry and never mutates Word.

### 2. Deterministic engines never call the LLM

No `LlmProvider`, `LlmRegistry`, or any `src/ai/` import in a rule. If you want
a model inside a rule, the logic is not a rule — move it to
`src/analysis/`.

### 3. The sanctioned non-deterministic set is `consistency`, `semantic` and `tone`

ADR-0096 (amended by ADR-0160) makes `src/analysis/consistency/`,
`src/analysis/semantic/` and `src/analysis/tone/` the sanctioned set. Each may
import `ai/providers` where its scope allows; each has a narrow ESLint scope
forbidding `word`, `taskpane`, `commands`, `reformat`, `changes`,
`shared/office`, and `Office`. None is reached from the typing path. Tone is
advisory, creates no `ChangePlan`, and requires both `toneReviewConsent` and a
transient per-run confirmation. `src/analysis/structure/` is pure and may
import `core/domain`, `shared/utils`, `rules/protection` and
`formatting/formattingSnapshot` types only. `src/analysis/combined/` is a pure
contract-only/type-only coordinator: its explicit allowlist is
`analysis/structure/types`, `analysis/tone/contracts/{dimensions,observation,baseline,issue,report,request,stance}`,
`analysis/consistency/contracts/{report,checkIds,evaluation,verdict,coverageCategories}`
and `analysis/deterministic/contracts`; it never imports an engine
implementation, barrel/index or any runtime `analysis/` module, and the
architecture source scan treats that allowlist as authoritative. A fourth
non-deterministic engine needs its own ADR, not a precedent.

### 4. `core/domain` is Office-free, AI-free, and UI-free

It imports only `zod` and `shared/utils`. `ProviderConnection` has no
secret-capable field and a test reflects over the schema to keep it that way.

### 5. `taskpane/troubleshooting` is pure

State in, notes out: no store reads, no Office, no `ai`, no analysis, no React.
Its ESLint scope allows only `core/domain` types and pure shared constants. So
two surfaces cannot disagree about the same blocker. Gather state at the call
site.

### 6. UI never imports the revision adapter directly

`taskpane/` and `commands/` reach Word only through the orchestrator. A component
that needs a mutation calls a service, not `word/revisionAdapter`, and the word
barrel re-exports no mutation functions.

### 7. Workspace boundaries (D14)

- `taskpane/workspace/presenters` and `components` never import runtime
  `analysis/` or `reformat/`. Presenters take analysis report **types** only
  (`import type`, enforced by an architecture source scan), pure `rules/variants`
  resolution helpers and injected callbacks; components take injected callbacks.
- `taskpane/workspace/recheck` may import `core/domain`, `shared/utils`, pure
  `analysis/structure` and read-only `word/documentReader`; it never reaches
  `ai`, `reformat`, `changes`, `word/revisionAdapter`, `word/index`, bare
  `word`, `shared/office`, `core/state` or `Office`.
- `taskpane/workspace/services` is the narrow action layer: common imports are
  `core/domain` types, `shared/utils` and read-only
  `word/analysisAcquisition`, `word/capabilityProbe`, `word/selectionScope` and
  `word/documentReader`. Each service file has an exact per-file
  `analysis/`/`reformat/` allowlist enforced by `no-restricted-syntax`; those
  blocks repeat the base `ForStatement` and UI colour/size selectors and omit
  `toneforge/canonical-import-specifier`, so the services-scope canonical rule
  with copied patterns stays in force. Services never import
  `word/revisionAdapter`, `word/index`, bare `word`, another `word/*` subpath,
  `shared/office`, `changes`, `core/state`, `ai`, `rules`, `formatting`, `style`
  or `commands`.

## Referenced resources

- [docs/architecture.md](../../docs/architecture.md) — authoritative boundary table
- [eslint.config.mjs](../../eslint.config.mjs) — the enforced scopes
- [docs/decision-log.md](../../docs/decision-log.md) — ADR-0031, ADR-0052, ADR-0096, ADR-0158, ADR-0160
- [docs/three-engine-ownership.md](../../docs/three-engine-ownership.md) — engine ownership and resolution paths
- [.claude/skills/toneforge-architecture/SKILL.md](../skills/toneforge-architecture/SKILL.md)
