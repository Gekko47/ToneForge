---
name: toneforge-tone-review
description: Work on ToneForge's Tone review engine, dimensions T1-T16. Use when changing src/analysis/tone, adding or adjusting a tone dimension, threshold, baseline or prompt, or debugging a wrong or missing tone finding.
---

# Tone engine

It finds passages that sound different from the rest of the document, or from the
author's profile, and explains why. It never rewrites, plans a change or touches Word.
Overview: `docs/tone-engine.md`. Details: `src/analysis/tone/README.md`.

## Map

| Folder in `src/analysis/tone/`      | Holds                                                                |
| ----------------------------------- | -------------------------------------------------------------------- |
| `contracts/`                        | Dimensions, observed fields, issue and report schemas                |
| `sections/`, `segment/`             | Section purpose; segments, sampling and batches                      |
| `measure/`                          | Local measurement. Pure, with no model                               |
| `model/`                            | Prompts, vocabulary, parsing, cache, adjudication                    |
| `baseline/`, `compare/`             | What is normal here; departures and severity                         |
| `engine/`, `toneEngine.ts`          | Orchestration, issues and coverage                                   |
| `local/`                            | Checks with no AI or consent (ADR-0188); the author's own words only |
| `presentation/`, `bridge.ts`        | Plain wording and the advisory findings                              |
| `recheck.ts`, `checkReplacement.ts` | Cheap re-check, and the local check of new wording                   |

In the pane: `src/taskpane/workspace/presenters/toneItems.ts`,
`src/taskpane/workspace/useWorkspaceToneRun.ts` and
`src/taskpane/workspace/components/ToneSheetBody.tsx`.

## Rules

- **The document is the baseline.** The profile is an overlay (ADR-0167). Sections
  with different jobs are allowed to sound different.
- **Measure before asking.** T2, T3, T5, T6, T8, T10–T13 and T15 are measured, some
  with model help; only T1, T4, T7, T9, T14 and T16 rely on the model alone.
- **One AI reading is not enough.** `src/analysis/tone/engine/secondReading.ts` asks again about a difference that rests on one passage.
- **A decision model reads Tone when there is one** (ADR-0199). It answers set questions in
  `src/analysis/tone/model/decisionReading.ts`, and the opposite question is its second check.
- **Two gates** before any prompt is built: `toneReviewConsent` and the per-run
  confirmation. Results and caches live in memory and are cleared when consent is
  withdrawn, the document changes or closes. Closing the pane only hides it (ADR-0193).
- **`local/` stays local.** No provider, prompt or `model/` import. Findings are questions,
  and `voice.ts` decides whose words they are.
- **Quotations are not the author's voice.** Keep them marked and out of the baseline.
- **Wording comes from templates**, with evidence quoted from the document. Text
  written by the model is not stored in a finding's message.
- **Quick mode samples.** Coverage must say so.

## Add or change a dimension

1. The entry in `src/analysis/tone/contracts/dimensions.ts`, and its fields in
   `src/analysis/tone/contracts/observedFields.ts`.
2. Local values in `measure/`, or terms in `src/analysis/tone/model/vocabulary.ts`. Prefer measuring.
3. Comparison in `src/analysis/tone/compare/fieldRules.ts`, and names and templates in `presentation/`.
4. A fixture in `tests/fixtures/tone/` marked `provenance: "synthetic-authored"`, with
   one passage that departs and one that must not be flagged.
5. Regenerate `docs/tone-benchmark.md`:
   `WRITE_BENCHMARK=1 npx vitest run tests/unit/analysis/tone/dimensions/benchmark.test.ts`.

Limits and thresholds live in `src/analysis/tone/constants.ts` and
`src/analysis/tone/measure/bands.ts`. They are uncalibrated. Change one because of a
documented case, not to make a single example pass.

## Test

`npx vitest run tests/unit/analysis/tone tests/integration/toneEngine.test.ts tests/unit/workspace`,
scripting the model with `tests/helpers/scriptedToneProvider.ts`.
