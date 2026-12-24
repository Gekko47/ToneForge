---
name: toneforge-testing
description: Write and run tests for ToneForge with Vitest and jsdom. Use when implementing features, debugging failures, adding unit or integration tests, or mocking Office and LLM providers. Apply Ponytail first — YAGNI, reuse existing code, minimal diff.
---

# Testing for ToneForge

Use this skill when writing or running tests for ToneForge.

## When to use

- Implementing a new feature and its tests.
- Debugging failing tests.
- Adding integration tests or shared fixtures.

Trigger phrases: "add a test", "failing test", "mock Office", "mock the LLM", "coverage failed", "run the test suite".

## When NOT to use

- Deciding where a module belongs: use `toneforge-architecture`.
- UI behavior, states, or accessibility: use `toneforge-fluent9-ux`.
- Proving a release: the host gate is human; see `toneforge-scaffold`.

## Stack

- **Runner**: Vitest (ESM, fast, native TypeScript).
- **Environment**: jsdom (DOM simulation).
- **Library**: Testing Library (DOM, React).
- **Setup**: `tests/setup.ts` installs the strict default Word host (`Word.run` on Microsoft's `OfficeMockObject`; `Office` has no `run`) and mocks `fetch`.
- **Config**: `vitest.config.ts` (`include: tests/**/*.test.{ts,tsx}`, `setupFiles: ./tests/setup.ts`, path aliases `@` → `src`, `@tests` → `tests`).

## Test structure

```text
tests/
  setup.ts            # strict default Word host (Word.run + OfficeMockObject, no Office.run) + fetch/localStorage
  unit/               # pure function tests, mirrors src/
  integration/        # cross-module tests (e.g. llm-registry.test.ts)
  fixtures/           # shared test data (e.g. sampleDocs.ts)
```

Mirror the source path: `src/word/documentReader.ts` →
`tests/unit/word/documentReader.test.ts`.

## Tone tests

Scripted providers live in `tests/helpers/scriptedToneProvider.ts`; synthetic fixtures in
`tests/fixtures/tone/`. See `toneforge-tone-review`.

## Coverage thresholds

[`vitest.config.ts`](../../../vitest.config.ts) uses the v8 provider and enforces
**80%** lines, statements, functions, and branches. The `include` list is
`src/analysis`, `src/changes`, `src/core`, `src/formatting`, `src/reformat`,
`src/rules`, `src/shared`, `src/style`, `src/word`, `src/ai`, and
`src/commands`.

`all: false` is deliberate: the gate measures modules a test exercised, so a new
source file without a test does not quietly change the denominator. `src/taskpane`
is outside the `include` list by design; pane behaviour is covered by component
tests and the production build. Both facts matter before reading a coverage drop
as a regression. Current baseline: 286 files, 4 447 tests, 93.83% lines and
statements, 84.45% branches, 95.80% functions.

No per-directory overrides are configured, and you should not add one. If a
module legitimately cannot reach 80%, document the gap in
[`docs/project-state.md`](../../../docs/project-state.md) as "PASS WITH
DOCUMENTED LIMITATION" rather than lowering the threshold. If coverage collapses
unexpectedly, check for case-duplicated paths first (ADR-0034).

## Commands — narrow first, full once

```bash
npx vitest run tests/unit/word/documentReader.test.ts   # one mirrored file
npx vitest run tests/unit/word                         # one module directory
npx vitest run -t "reports a stale plan"               # one behaviour
npm run test:watch                                     # while editing
```

Run the tests that mirror what you changed, plus `npx tsc --noEmit` and
`npx eslint <changed paths>`, and fix those failures before anything else. Then,
once the narrow loop is green, run the whole suite: `npm run test`.

`npm run test:coverage` only when the threshold itself is in question — it runs
the same suite again with instrumentation. `npm run verify` is a once-per-change
gate, not an inner loop: it also rebuilds for packaging.

## Timeouts

[`tests/setup.ts`](../../../tests/setup.ts:15) raises Testing Library's async query
timeout to 20 s, and [`vitest.config.ts`](../../../vitest.config.ts:49) sets
`testTimeout: 30_000` so the query timeout fires first. A `findBy*` failing at 5 s
means one of those values was overridden, or the test set its own timeout.

## Component tests

Pane behaviour lives in `tests/unit/taskpane/`, rendering through the real Fluent
provider and asserting roles, accessible names, and state transitions. jsdom
computes no styles, so a layout claim is pinned as a rule (the `controlSizing`
and `responsive` guards), never as a computed value.

## Mocking Office

`tests/setup.ts` installs the strict default host through
`tests/helpers/wordHost.ts`: `Word.run` is backed by Microsoft's
`OfficeMockObject` (`office-addin-mock`), so reading an unloaded client property
returns the mock's load/sync error sentinel until `load(...)` + `sync()`. The
`Office` global supplies `roamingSettings`, `InsertBreakBehavior`, and
`AsyncResultStatus` and never exposes `run`; `Word` supplies `run`, `BreakType`,
and `InsertLocation`. The helper exposes only `context.host` and `document.id`
as plain metadata because production reads them without `load`; `document.id`
is not independently host-verified. For a boundary test with its own seed, use
`createWordHost` / `installWordHost` from the helper and restore prior globals
in `finally`/`afterEach`.

Migration is incremental, not complete: the default setup host,
`tests/unit/word/protectionApply.test.ts`, and
`tests/unit/word/rangeResolution.test.ts` use the helper/`OfficeMockObject`;
many suites updated only to `Word.run` still build custom doubles.
`OfficeMockObject` treats arrays as raw values, so scalar fields inside
collection items (`paragraphs.items[].text`/`.style`) are not load-gated once
the array is loaded; `protectionApply` still uses a permissive
`paragraph.load: vi.fn()` and stays on the variadic-load allowlist. Import
shared data from [`tests/fixtures/`](../../../tests/fixtures/). Note
`vitest.config.ts` sets `mockReset: true, clearMocks: true,
restoreMocks: true` — re-establish `vi.fn()` behavior per test where needed.

## Deterministic vs. semantic

- Deterministic engines (`rules/`, `formatting/`, `style/`) are pure functions —
  test directly.
- Semantic and consistency code depends on `LlmProvider` — always use
  `MockAdapter` in tests (`{ provider: "mock" }`); never hit the live network.
  A mocked result is a typed contract, not an integration.

## Host evidence is not a test

A passing suite never closes the Word-host gate. A real host is verified by a
person, in Word, recorded in
[`docs/manual-verification.md`](../../../docs/manual-verification.md). Do not
write a test, or a comment, that claims it does.

## Referenced resources

- [`vitest.config.ts`](../../../vitest.config.ts) — runner, coverage, aliases
- [`tests/setup.ts`](../../../tests/setup.ts) — default Word host + fetch/localStorage mocks
- [`tests/helpers/wordHost.ts`](../../../tests/helpers/wordHost.ts) — shared `OfficeMockObject` Word host helper
- [`tests/fixtures/`](../../../tests/fixtures/) — shared test data
- [`src/ai/providers/mockAdapter.ts`](../../../src/ai/providers/mockAdapter.ts) — deterministic LLM double
- [`docs/manual-verification.md`](../../../docs/manual-verification.md) — the human host gate
- [`.cline/skills/toneforge-testing/SKILL.md`](../../../.cline/skills/toneforge-testing/SKILL.md) — the Cline equivalent of this skill
