---
name: toneforge-findings-pipeline
description: Turn ToneForge findings into reviewed changes and apply them safely. Use when changing src/changes, src/reformat, unified findings, finding labels or identity, or any coverage, conflict, staleness, protection, preservation or approval gate.
---

# Findings, planning and apply

A finding becomes a reviewed change, or it becomes no change. Each gate exists
because something once failed open.

```text
findings → labels, grouping → coverage gate
  → planChanges / planDeterministicChange      pure
  → preconditions, conflicts, staleness        pure
  → approval → explicit user action
  → applyReviewedPlan → revisionAdapter → readback
```

## Invariants

1. Ranges are half-open `[start, end)`; only `selectVerifiedRange` turns them into a Word range.
2. Planning is pure: no Office, store or model.
3. `actionable: false` produces no change. Do not invent one to improve a count.
4. A conflict, stale plan, failed precondition or protected range is an explicit
   refusal with a reason: never a silent skip, and never "the rest succeeded".
5. Incomplete coverage is stated, and blocks full-document claims. The wording
   comes from `src/taskpane/workspace/checkedFacts.ts`; do not derive it again elsewhere.
6. Mutation and verification are separate outcomes. Success is announced after
   readback.
7. Group names come from `src/taskpane/findingLabels.ts`, not from a category string.
8. Substance and Tone findings are advisory. The planner makes no change from them.

## Gates

| Gate             | Module                                           | Refuses when                              |
| ---------------- | ------------------------------------------------ | ----------------------------------------- |
| Preconditions    | `src/changes/preconditions.ts`                   | The expected text is not at the target    |
| Conflicts        | `src/changes/conflictDetector.ts`                | Two changes overlap                       |
| Staleness        | `src/changes/staleGuard.ts`                      | The document changed since planning       |
| Revision overlap | `src/changes/revisionOverlap.ts`                 | A tracked revision already owns the range |
| Approval         | `src/changes/approvalPolicy.ts`                  | Explicit approval is missing              |
| Protection       | `src/rules/protection.ts`, `quotationGuard.ts`   | Protected range, or quoted words change   |
| Preservation     | `src/analysis/semantic/preservationValidator.ts` | A protected fact would be lost            |

## The reviewed crossings into apply

| The author chose                    | Module                                 | Notes                                                    |
| ----------------------------------- | -------------------------------------- | -------------------------------------------------------- |
| Fix one or several Style findings   | `src/reformat/findingApply.ts`         | Reached through the workspace's `findingApplyService.ts` |
| One form for a Style group          | `src/reformat/styleResolutionApply.ts` | Findings built by `src/rules/variants/resolutions.ts`    |
| A revision or their own replacement | `src/reformat/semanticApply.ts`        | One change, checked for preservation                     |
| Make this value match               | `src/reformat/valueAlignmentApply.ts`  | The only place that sets `replacesValue`                 |

All four end in `applyReviewedPlan`. A new action uses one of them. If none fits,
that is a design decision for an ADR.

## Change a gate

1. Decide where it belongs: a check on the current document runs at apply; anything
   else stays pure and runs at planning.
2. Return the reason, and make sure the pane shows it with a remedy.
3. Add a test that fails if the gate is removed.
4. After a write, offsets move. Check that later plans, open items and skips survive
   the shift, and that a second decision waits for readback.

Tests: `tests/unit/changes/`, `tests/unit/reformat/` and
`tests/integration/safeApply.test.ts`. Reuse `tests/fixtures/changePlans.ts`.
