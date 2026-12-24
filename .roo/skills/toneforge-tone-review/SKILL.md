---
name: toneforge-tone-review
description: Work with ToneForge's whole-document Tone engine (T1-T16). Use when editing src/analysis/tone, the Tone lens or its services, adding or changing a tone dimension, or changing what a tone review sends.
---

# Tone review engine

The engine in [`src/analysis/tone/`](../../../src/analysis/tone/) is one of the sanctioned
non-deterministic engines (ADR-0160). It is advisory: it writes nothing to the document.

## When to use

Before changing the engine, the Tone lens, its services, a dimension, or anything a tone review sends.

## Module map

| Path                                | Holds                                                            |
| ----------------------------------- | ---------------------------------------------------------------- |
| `contracts/`                        | zod schemas: dimensions, observed fields, issue, report, request |
| `sections/`, `segment/`             | section purpose, segmentation, sampling, batching                |
| `measure/`                          | local markers and measured dimensions (no model)                 |
| `model/`                            | prompts, tolerant parsing, cache, profiling, adjudication        |
| `baseline/`, `compare/`             | document-first baseline, departures, severity                    |
| `engine/`, `toneEngine.ts`          | orchestration, issues, coverage                                  |
| `presentation/`, `bridge.ts`        | plain wording, view model, advisory findings                     |
| `recheck.ts`, `checkReplacement.ts` | cheap re-check, local wording movement                           |

Pane side: `taskpane/workspace/{pages/ToneLens.tsx,useWorkspaceToneRun.ts,presenters/toneItems.ts}` and the
action services in `taskpane/workspace/services/`. Limits and thresholds live in
[`constants.ts`](../../../src/analysis/tone/constants.ts); they are uncalibrated.

## Add or change a dimension

1. Registry entry in [the dimensions](../../../src/analysis/tone/contracts/dimensions.ts), fields in
   [the observed fields](../../../src/analysis/tone/contracts/observedFields.ts).
2. Measured values in `measure/`, or vocabulary in
   [the model vocabulary](../../../src/analysis/tone/model/vocabulary.ts).
3. Comparison rules in `compare/`; names and templates in `presentation/`.
4. A fixture in `tests/fixtures/tone/` with `provenance: "synthetic-authored"`, then regenerate
   `docs/tone-benchmark.md`.

## Privacy and safety rules

- Both gates (`toneReviewConsent`, the per-run confirmation) are checked before any prompt is built.
- Document text is data: encode it, never concatenate it into instructions.
- Results, caches and excerpts stay in memory and are cleared on consent withdrawal.
- A finding's `message` is template wording; model wording is never persisted.
- The planner refuses any `tone:` finding. Author text goes through `semanticApply` and its gates.

## Tests

`npx vitest run tests/unit/analysis/tone tests/integration/toneEngine.test.ts tests/unit/workspace tests/journeys`

## Referenced resources

- [docs/tone-engine.md](../../../docs/tone-engine.md)
- [docs/tone-benchmark.md](../../../docs/tone-benchmark.md)
