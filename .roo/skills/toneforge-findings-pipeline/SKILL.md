---
name: toneforge-findings-pipeline
description: Turn findings into reviewed changes and apply them through ToneForge's single mutation path. Use when changing planning, conflict, staleness, protection or approval gates, finding labels and ranges, coverage truthfulness, or the Apply and Reject workflow.
---

# Findings, Planning, and Apply

The product's core promise is that a finding becomes a reviewed change, or it
does not become one. Every gate below exists because something failed open once.

## When to use

- Changing `src/changes/` or `src/analysis/unifiedFindings.ts`.
- Changing conflict, staleness, protection, preservation, or approval checks.
- Changing finding labels, offsets, grouping, coverage, or the review gate.
- Changing preview, Apply, Reject, pending changes, or post-apply verification.

Trigger phrases: "change plan", "apply", "conflict", "stale plan", "coverage incomplete", "finding label", "offset off by one", "actionable false".

## When NOT to use

- Reading or mutating Word: use `toneforge-officejs`.
- Producing semantic or consistency findings: use `toneforge-llm` or `toneforge-consistency`.
- Pane layout, copy, or review presentation: use `toneforge-fluent9-ux`.

## The pipeline

```text
Findings (deterministic, formatting, semantic, consistency)
    -> labels and grouping
    -> coverage gate
    -> planChanges / planDeterministicChange   (pure)
    -> conflicts, preconditions, staleness     (pure)
    -> approval policy
    -> preview and explicit review
    -> applyReviewedPlan
    -> revisionAdapter                         (sole Word writer)
    -> readback verification
```

## Invariants

1. **Ranges are half-open.** A `Finding` and a `Change` carry `[start, end)`. Word's `Range.set` treats `end` as the last character, so every crossing goes through [`toWordRangeBounds`](../../../src/shared/office/officeHelpers.ts:74). A one-character finding once selected and replaced two characters (ADR-0156).
2. **Planning is pure.** [`planChanges`](../../../src/changes/planner.ts:212) and [`planDeterministicChange`](../../../src/changes/deterministicChanges.ts:423) take findings and return a plan. No Office, no store, no model.
3. **`actionable: false` produces no change.** A finding may be reported without being correctable. Do not invent a change to make the count look better.
4. **A refusal is a refusal.** A conflict, stale plan, failed precondition, or protected range produces an explicit refusal for that change — never a silent skip, and never an apply of the remainder presented as success.
5. **Partial coverage is not compliance.** A run that did not see the whole document must say so and must not claim it. The coverage verdict drives the gate; do not re-derive it in a second place.
6. **Preview is not Apply.** Preview renders the plan. Only explicit approval reaches the adapter, and the plan-level Apply is the single commit action.
7. **A name comes from a declaration.** Finding groups take their names from [`findingLabels.ts`](../../../src/taskpane/findingLabels.ts:1), keyed by the key the projection groups by. Do not fall back to a category string or camelCase leaf (ADR-0155).
8. **Applied is verified, not assumed.** [`applyReviewedPlan`](../../../src/reformat/orchestrator.ts:1332) reports mutation and verification separately; readback confirms every change rather than stopping at the first mismatch.
9. **Rule variants stay report-only; resolution findings are the only variant changes.** `language/variant*` rule findings carry `correctionAvailable: false` and produce no change. A decision-card resolution built by [`buildResolution`](../../../src/rules/variants/resolutions.ts:1) emits ordinary `Finding`s with `correctionAvailable: true`, `deterministic.groupKey` and a `language/variant*` rule id; `planDeterministicChange` admits only those through a guarded branch and still refuses rule findings. Serial comma (`language.variant.punctuation.serialComma`) has no planner or resolution path — `unspecified` is a `possible_inconsistency`, an explicit `serial`/`nonSerial` preference is a `policy_violation`, and neither gets a correction.

## Gate map

| Gate             | Module                                                                                    | Refuses when                                    |
| ---------------- | ----------------------------------------------------------------------------------------- | ----------------------------------------------- |
| Coverage         | [`coverageVerdict.ts`](../../../src/taskpane/coverageVerdict.ts:1)                        | a mandatory scope was not read                  |
| Preconditions    | [`preconditions.ts`](../../../src/changes/preconditions.ts:16)                            | the expected text is no longer at the target    |
| Conflicts        | [`conflictDetector.ts`](../../../src/changes/conflictDetector.ts:45)                      | two changes overlap                             |
| Staleness        | [`staleGuard.ts`](../../../src/changes/staleGuard.ts:11)                                  | the document hash moved since planning          |
| Revision overlap | [`revisionOverlap.ts`](../../../src/changes/revisionOverlap.ts:84)                        | a tracked revision already owns the range       |
| Approval         | [`approvalPolicy.ts`](../../../src/changes/approvalPolicy.ts:20)                          | the change needs explicit approval before Apply |
| Protection       | [`protection.ts`](../../../src/rules/protection.ts:1) and the orchestrator                | the range is protected                          |
| Preservation     | [`preservationValidator.ts`](../../../src/analysis/semantic/preservationValidator.ts:266) | a protected fact or qualifier would be lost     |

## Changing a gate

1. Decide whether the check belongs before planning, inside planning, or at apply. A check that must see the current document belongs at apply.
2. Keep it pure unless it must read the host. If it reads the host, it goes through `runInWord` in `src/word/`.
3. Make failure explicit in the returned plan/result; do not throw away the reason.
4. Add a test that fails if the gate is removed. The defect this protects against is fail-open by omission, so assert the refusal, not just the happy path.
5. If the change alters what "reviewed" means, update the wording in [`docs/ux-state-matrix.md`](../../../docs/ux-state-matrix.md:1) and the review gate.

## Value alignment (no finding)

"Make this match" in the Substance lens builds one approved character change in
[`valueAlignmentApply.ts`](../../../src/reformat/valueAlignmentApply.ts:1) and
sends it through `applyReviewedPlan`. It creates no finding, and proposals are
pure (`src/analysis/consistency/alignment/`).

## Testing

Deterministic planning and gates are pure: test directly under `tests/unit/changes/`
and `tests/unit/analysis/`. Use the fixtures in [`tests/fixtures/changePlans.ts`](../../../tests/fixtures/changePlans.ts:1)
and [`tests/fixtures/sampleDocs.ts`](../../../tests/fixtures/sampleDocs.ts:1) rather
than building plans inline. Integration tests that cross the adapter belong in
`tests/integration/` and must not hit a live Word host.

## Verification

Run the mirrored tests for the changed module plus `npx tsc --noEmit`; then
`npm run verify` once.

## Referenced resources

- [`planner.ts`](../../../src/changes/planner.ts:1) — findings to `ChangePlan`
- [`deterministicChanges.ts`](../../../src/changes/deterministicChanges.ts:1) — correctable vs report-only categories
- [`staleGuard.ts`](../../../src/changes/staleGuard.ts:1), [`preconditions.ts`](../../../src/changes/preconditions.ts:1), [`conflictDetector.ts`](../../../src/changes/conflictDetector.ts:1)
- [`orchestrator.ts`](../../../src/reformat/orchestrator.ts:1) — reviewed apply and readback
- [`resolutions.ts`](../../../src/rules/variants/resolutions.ts:1) and [`styleResolutionApply.ts`](../../../src/reformat/styleResolutionApply.ts:1) — variant group decisions to findings to a reviewed plan
- [`findingLabels.ts`](../../../src/taskpane/findingLabels.ts:1), [`coverageVerdict.ts`](../../../src/taskpane/coverageVerdict.ts:1), [`reviewGate.ts`](../../../src/taskpane/reviewGate.ts:1)
- [`docs/ux-state-matrix.md`](../../../docs/ux-state-matrix.md:1) — review states and consequences
- [`docs/decision-log.md`](../../../docs/decision-log.md:1) — ADR-0097, ADR-0155, ADR-0156
