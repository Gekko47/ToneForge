---
paths:
  - "src/word/**"
  - "src/shared/office/**"
  - "src/taskpane/**/*.ts"
  - "src/taskpane/**/*.tsx"
  - "src/commands/**"
  - "src/reformat/**"
  - "src/types/office.d.ts"
---

# Office.js Boundary and Safe Mutation

All Word access goes through `runInWord`. Only the revision adapter writes.

## Rules

### 1. Always use `runInWord`, never `Word.run` directly

[`src/shared/office/officeHelpers.ts`](../../src/shared/office/officeHelpers.ts) is
the single entry point for host access. It wraps `Word.run` with readiness
checks. Never call `Word.run` inline in a component, command, or rule. If you
need `Word.RequestContext`, narrow inside the callback rather than importing Word
types. Always `await context.sync()` after `load()`.

Use [`analysisAcquisition.ts`](../../src/word/analysisAcquisition.ts) for the
production analysis read; report its unsupported scope explicitly rather than
dropping it silently.

### 2. Only `revisionAdapter.ts` mutates Word

Every change flows through `ChangePlan` to the adapter. `taskpane` and
`commands` are forbidden by ESLint from importing it directly.

The apply chain: `prepareTrackedEditing()` runs a fresh non-destructive probe and
arms the adapter only when the **complete** plan is supported; `applyReviewedPlan()`
re-checks freshness by hash, refuses conflicts and protected ranges, establishes
managed Track Changes, applies in reverse offset order, then reads back — and
reports mutation and verification outcomes separately.

**Taking a group back.** `src/word/takeBack.ts` rejects the tracked changes that the last
group change made, and only while Word's list is exactly as that change left it (ADR-0204).
Nothing else rejects, accepts or undoes a change.

**Changing a figure.** Only `valueAlignmentApply.ts` sets `Change.replacesValue`.
It lets the preservation check accept a changed number when the author chose it
(`src/word/authorisedValueChange.ts`); never widen it or set it from model output.

### 3. Do not reintroduce a mutation bypass

The Stage 18 smoke helpers were deleted because they made the user-facing claim
"Track Changes can never be bypassed" untrue (ADR-0058).
`setStage01Passed()` is called from `prepareTrackedEditing` only. It stays false
until a real host has been probed; reporting "Enabled" before a probe has run
states something untrue. Probes are non-destructive and stay that way.

### 4. Use the local Office.js types

Declarations live in [`src/types/office.d.ts`](../../src/types/office.d.ts), already
included by `tsconfig.json`. Do not add `@types/office.js`.

### 5. A mocked host never closes the host gate

The Word-host evidence gate is human, recorded in
[`docs/manual-verification.md`](../../docs/manual-verification.md). `npm run host:matrix`
currently reports hosts with **0 fully passing**. Unit mocks do not change that,
and no comment or test should imply otherwise.

### 6. Workspace services and recheck read only through allowlisted readers

`src/taskpane/workspace/services/**` and `src/taskpane/workspace/recheck/**`
never import `shared/office` or `word/revisionAdapter` directly. Services may
reach only read-only [`analysisAcquisition.ts`](../../src/word/analysisAcquisition.ts),
`capabilityProbe.ts`, `selectionScope.ts` and
[`documentReader.ts`](../../src/word/documentReader.ts) (each calls `runInWord`
inside `src/word/`); recheck may reach only read-only `word/documentReader`.
Every other `word/*` subpath, `word/index` and bare `word` are forbidden by the
ESLint scopes. Workspace components and presenters never import `word/`.
Mutations still flow only through `ChangePlan` → `revisionAdapter`.

**Evidence:** [`eslint.config.mjs`](../../eslint.config.mjs) workspace scopes;
[`tests/unit/architecture/workspaceServices.test.ts`](../../tests/unit/architecture/workspaceServices.test.ts).

## Referenced resources

- [src/word/revisionAdapter.ts](../../src/word/revisionAdapter.ts) — sole mutation path
- [src/reformat/orchestrator.ts](../../src/reformat/orchestrator.ts) — `applyReviewedPlan`
- [src/reformat/trackedEditing.ts](../../src/reformat/trackedEditing.ts) — `prepareTrackedEditing`
- [docs/decision-log.md](../../docs/decision-log.md) — ADR-0005, ADR-0012, ADR-0058
- [.claude/skills/toneforge-officejs/SKILL.md](../skills/toneforge-officejs/SKILL.md)
