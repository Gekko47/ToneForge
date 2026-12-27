---
name: toneforge-consistency
description: Work on ToneForge's Substance review, the whole-document consistency engine with checks C1-C10. Use when changing src/analysis/consistency, its claims, comparison, confirmation, value alignment or re-check, or debugging a missed or false contradiction.
---

# Substance: the consistency engine

It finds statements in one document that cannot both be right. Users see
**Substance**; the code says `consistency`. The map is
`src/analysis/consistency/README.md`.

Dates and sums shown under Substance do not come from here. They are the rule `figures/workedAgain`
(`src/rules/figures/checkFigures.ts`), run with the Style scan and no model (ADR-0187).

## Flow

```text
document → batches → extraction (model) → resolve and normalise claims
  → indices → candidates per check → local comparison → decision (model, only if ambiguous)
  → evidence gate and confirmation → issues, coverage
  → argument: questions, reasons, assumptions (model, one kind of question) → report
```

| To change                             | Go to                                                                                              |
| ------------------------------------- | -------------------------------------------------------------------------------------------------- |
| What is extracted                     | `extraction/` and `src/analysis/consistency/contracts/claim.ts`                                    |
| How dates, amounts and names are read | `normalisation/`                                                                                   |
| Which claims are compared             | `candidates/`, one file per check, dispatched by `src/analysis/consistency/candidates/registry.ts` |
| Whether they conflict                 | `comparison/`, starting with `hardGates.ts` and `relationGates.ts`                                 |
| What the model is asked               | `decision/`                                                                                        |
| Whether a conflict is confirmed       | `verification/`                                                                                    |
| Wording                               | `presentation/`, then `src/taskpane/workspace/presenters/substanceItems.ts`                        |
| _Make this value match_               | `alignment/`, then `src/reformat/valueAlignmentApply.ts`                                           |
| Re-check after an edit                | `recheck/`                                                                                         |

The `argument/` folder (ADR-0189) is separate from checks C1–C10, except that `statedValues.ts` there supplies C2 and C3. To add a relation, give it a meaning and
an example each way in `src/analysis/consistency/argument/relations.ts` and raise `RELATIONS_VERSION`. Let shared words choose what is asked;
phrase lists only put likely sentences first. Say "not found" only when the whole report was read and
answered. Its fresh wording is in `tests/fixtures/live/argument`: leave the `second-` reports as they are.

## Rules that protect the reader

1. **Certain stays local.** If code can compare it, the model is not asked.
2. **Unclear is not a finding.** Doubtful or malformed output lowers coverage.
3. **Never say who is wrong.** Show both statements; the author chooses.
4. **Evidence is exact.** Every quoted statement is located in the document text, or
   the issue is dropped.
5. **Style is not substance.** `10%` against `10 per cent` belongs to Style; keep
   `src/analysis/consistency/candidates/styleVariantGuard.ts` effective.
6. **Class and confidence are separate** (ADR-0165). Show words, never a percentage.
7. **Caps are reported.** Skipped work, such as `blockOverflowSkipped`, makes coverage
   partial. A clean partial run is not a clean document.
8. **Never align what is not fully understood**, such as an unknown unit suffix.
9. **Advisory.** `bridge.ts` marks every finding `actionable: false`. An aligned value
   is a separate, author-approved change.

The engine imports only `core/domain`, `shared/utils` and `ai/providers`.

## Fix a miss or a false alarm

1. Reproduce it with a small document in a test, and find the stage where the right
   claim or pair is lost, or where the wrong one first survives.
2. Fix that stage. Raising a threshold downstream usually hides the cause.
3. Add the case and its nearest opposite: a true conflict that must still be found, or
   a harmless pair that must stay quiet.
4. Run `npx vitest run tests/unit/analysis/consistency`. If the benchmark output
   moves, regenerate `docs/consistency-benchmark.md` with the command in
   `.prettierignore` and review every changed line.

## What is not known

The engine is uncalibrated and has not been validated on real documents with a live
model. Benchmarks use written cases and scripted answers. Do not present them as
accuracy.
