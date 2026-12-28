# Tone review analysis

Tone review is the bounded model-assisted engine that compares how a document
communicates against the document's own dominant behaviour and, when populated,
the resolved style profile. Batches 6–7 established the contracts, registry and
consent; Batches 33–40 added section classification, measurement, segmentation,
model profiling, document-first baselines, departure detection, adjudication and
the engine (`toneEngine.ts`). Batches 41–45 added presentation, the workspace
lens and actions, and synthetic fixtures ([engine overview](../../../docs/tone-engine.md)).

## Purpose

- Define the closed T1–T16 dimension registry, subcategory vocabulary and the
  issue, report, baseline, observation and request contracts.
- Classify section function from headings and measure local tone features and
  dimensions: T2, T3, T5, T6, T8, T10, T11, T12, T13 and T15 emit measured
  observations (T5/T6/T8/T10/T12 are hybrid); T1, T4, T7, T9, T14 and T16 are
  model-only.
- Keep the engine's qualitative vocabulary separate from the persisted semantic
  profile: `ObservedStance` maps to canonical `ToneTrait` values through a
  compatibility table, and observed values use the closed `ObservedFieldId`
  vocabulary in [`contracts/observedFields.ts`](contracts/observedFields.ts).
- Cut eligible section text into segments with provable document offsets,
  batch them and estimate a run locally (`segment/` and `preflight.ts`).
- Make the document the default baseline and the populated profile an explicit
  overlay, with no per-run baseline-mode choice.

## Without AI

[`local/`](local/localTone.ts) needs no provider or consent (ADR-0188). `reviewToneLocally` takes the shared structure
and returns findings and counts; `voice.ts` decides which words are the author's own, and every other file there goes
through it. `possibleOpinions` and `possibleSwaps` there only pick sentences; `engine/statementChecks.ts` asks a decision
model about them (ADR-0202). Of the measured dimensions it raises only T3 and T15 (ADR-0191). Nothing in `local/` may import a provider or `model/`.

## Boundaries

- `analysis/tone` consumes `core/domain`, `shared/utils`, `analysis/structure`,
  and provider types through the sanctioned boundary recorded by ADR-0160.
- Tone is advisory: it never builds a `ChangePlan`, never mutates Word and
  never calls `revisionAdapter`.
- Issue explanations reject replacement-quote phrasing; Tone never presents a
  model sentence as an executable replacement.
- `analysis/structure/types.ts` holds the shared section-function vocabulary;
  the shared structure module and sentence scanner exist from Batch 14.
- The measured layer is pure and synchronous: `measure/bands.ts` owns the
  uncalibrated mapping thresholds plus `HEDGE_MODALS`/`HEDGE_EXCLUDED`,
  `measure/features.ts` runs the single token pass, `measure/measuredFields.ts`,
  `measure/measuredEvidence.ts` and `measure/measuredDimensions.ts` map features
  to `ObservedDimension`s and exact-slice evidence windows. No provider, Word,
  store or UI module is imported by this layer.

## Data flow

Document snapshot and formatting → shared structure → measured observations →
bounded model observations → aggregation and baseline resolution → departures
and adjudication → `ToneReport` → presentation and workspace items.

## Privacy

- Both consent gates are required before any provider call: the persisted
  `toneReviewConsent` and the transient per-run confirmation
  (`allowUnredacted: true`, never persisted).
- Model caches, observations and request text are session-only; they are never
  persisted or logged and are cleared on consent revoke, document switch and
  disposal.
- Prompt builders require `includeRawText: true` and treat document text as
  delimited data, not instructions.
