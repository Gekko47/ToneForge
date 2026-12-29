---
paths:
  - "tests/**"
  - "vitest.config.ts"
  - "src/**/*.test.ts"
  - "src/**/*.test.tsx"
---

# Test Coverage

Tests mirror the source tree, use the right double per engine type, and meet the
coverage floor.

## Rules

### 1. Mirror the source tree

`src/word/documentReader.ts` becomes `tests/unit/word/documentReader.test.ts`.
Pure functions go in `tests/unit/`, cross-module tests in `tests/integration/`,
shared data in `tests/fixtures/`.

### 2. Mock per engine type

- **Deterministic** (`rules`, `formatting`, `style`) — test directly. If a purity
  test needs the Office mock, the function is not pure.
- **Semantic and consistency** — `MockAdapter` with `{ provider: "mock" }`. Never
  hit the live network.
- **Word boundary** — the shared Word host in
  [`tests/setup.ts`](../../tests/setup.ts) or
  [`tests/helpers/wordHost.ts`](../../tests/helpers/wordHost.ts): `Word.run`
  backed by `OfficeMockObject`, with `Office` supplying `roamingSettings` and
  enums and no `run`. `OfficeMockObject` treats arrays as raw values, so scalar
  fields inside collection items are not independently load-gated; a per-item
  `load` spy can still be permissive and stays on the variadic-load allowlist.

`.ts` tests run in Node and `.tsx` tests in jsdom. A `.ts` test that needs a page
starts with `// @vitest-environment jsdom`.

`mockReset`, `clearMocks`, and `restoreMocks` are all true. Re-establish
`vi.fn()` behaviour per test.

### 3. Meet the threshold, or document the gap

80% lines, statements, functions, and branches across the configured `src/`
include list. There are no per-directory overrides, and you should not add one.
If a module legitimately cannot reach 80%, record **PASS WITH DOCUMENTED
LIMITATION** in [`docs/project-state.md`](../../docs/project-state.md) — do not
lower the threshold.

Coverage collapsed unexpectedly? Check for case-duplicated paths first; that
defect previously halved the global figure (ADR-0034).

### 4. Reuse fixtures

Import from [`tests/fixtures/`](../../tests/fixtures/) rather than duplicating data
inline.

### 5. Guard the variant snapshot budget

`tests/unit/core/state/variantSnapshotBudget.test.ts` asserts default
`StyleProfile.variants` add zero bytes per retained snapshot, the three-profile
retention-cap payload stays under half the roaming budget, and the all-sections
worst case (200 exceptions, nine preferred keys) fits the same bound (109,547
bytes measured at Batch 32; state v17 snapshot deltas, ADR-0169). Every variants
family batch adds its non-default section case; never raise the bound (D18).
`tests/unit/core/domain/profileSnapshot.test.ts` and
`tests/unit/core/state/profileSnapshotMigration.test.ts` cover the codec and
migrations. `tests/unit/rules/variants/serialComma.test.ts` covers the
report-only classification split (`unspecified` → `possible_inconsistency`;
explicit `serial`/`nonSerial` → `policy_violation`) and the absent
planner/correction entry.

### 6. Tests do not close the host gate

A green suite is a typed contract, not an integration or a host verification. The
Word-host gate is human, in
[`docs/manual-verification.md`](../../docs/manual-verification.md), and remains open.
Do not write a test or comment implying otherwise — and do not report a mocked
result as a verified one.

## Referenced resources

- [vitest.config.ts](../../vitest.config.ts) — runner, coverage, aliases
- [tests/setup.ts](../../tests/setup.ts) — default Word host (`Word.run` + `OfficeMockObject`) + fetch/localStorage mocks
- [tests/fixtures/](../../tests/fixtures/) — shared data
- [docs/project-state.md](../../docs/project-state.md) — gate evidence
- [.claude/skills/toneforge-testing/SKILL.md](../skills/toneforge-testing/SKILL.md)
