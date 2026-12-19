# Tone review analysis

Tone review is the bounded model-assisted engine that compares how a document
communicates against the document's own dominant behaviour and, when populated,
the resolved style profile. This module currently contains contracts only; the
measurement, segmentation, baseline, model and presentation stages arrive in
later batches.

## Purpose

- Define the closed T1–T16 dimension registry, subcategory vocabulary and the
  issue, report, baseline, observation and request contracts.
- Keep the engine's qualitative vocabulary separate from the persisted semantic
  profile: `ObservedStance` maps to canonical `ToneTrait` values through a
  compatibility table.
- Make the document the default baseline and the populated profile an explicit
  overlay, with no per-run baseline-mode choice.

## Boundaries

- `analysis/tone` consumes `core/domain`, `shared/utils`, `analysis/structure`,
  and provider types through the sanctioned boundary recorded by ADR-0160.
- Tone is advisory: it never builds a `ChangePlan`, never mutates Word and
  never calls `revisionAdapter`.
- Issue explanations reject replacement-quote phrasing; Tone never presents a
  model sentence as an executable replacement.
- `analysis/structure/types.ts` holds the shared section-function vocabulary;
  `buildStructure` arrives in Batch 14.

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
