# Indexed Content Consistency Review (Phase 5, v3)

Replacement engine per `plans/indexed-consistency-authoritative-plan.md`.
The windowed pairwise engine is gone; retrieval is indexed by subject.

## What is here

- [`contracts/`](contracts/) — every shape the engine produces or consumes.
  Full claim, entity, event, programme, quantum, delay, evidence, candidate,
  subject, evaluation, plan, report schemas plus the store interface.
  Replaces the old `contracts.ts`.
- [`indexedEngine.ts`](indexedEngine.ts:1) — orchestration. Replaces the old
  `engine.ts`. Consent gate first, cancellation and staleness guards
  throughout, report tied to its revision.
- [`bridge.ts`](bridge.ts:1) — the only boundary into the rest of ToneForge.
  Maps a report to ordinary `Finding` objects with `kind: "consistency"`.
- [`grouping.ts`](grouping.ts:1) — collapses repeats of one disagreement for
  the results surface. Replaces the old grouping.
- [`contracts/registry.ts`](contracts/registry.ts:7) — the ten check identities
  with their deterministic-first flags.
- [`checks/`](checks/) — the shared pure primitives (`checks/primitives.ts`).

## What R1–R7 delivered

- `extraction/` — prompt, schema, batch extractor, global resolver, evidence
  validator (R2).
- `normalisation/` — dates, quantities, currencies, durations, units,
  terminology, aliases (R3).
- `indices/` — nine blocking indices with add, remove, replace (R3).
- `candidates/` — `c1` through `c10` plus registry (R3).
- `comparison/` — diff, deterministic resolver, profiles, 16-outcome
  derivation, hard gates, confidence engine with intervals (R4, R6).
- `decision/` — provider interface, plan compiler, context expansion,
  question registry, `systemOne/` adapter triple (R5).
- `argument/` — questions, reasons, firmness, denials, assumptions, delay analyses,
  disputed facts, explanatory notes, and two values given for one thing
  (`argument/statedValues.ts`, reported as C2 or C3; ADR-0198). Code picks the sentences; AI answers one kind
  of question (`argument/relations.ts`). See ADR-0189. With a decision model, `argument/clashes.ts` also looks for any
  two places that cannot both be right, and the other maker's model must agree (ADR-0199).
- `persistence/` — `ConsistencyStore` interface, `IndexedDbStore`,
  `MemoryStore`, schema versioning, WebCrypto field encryption with an ephemeral
  session-only data key, TTL wipe helpers (R7). The store is not wired into the
  production page, and no wrapped-key/device-key lifecycle exists.
- `benchmark/` — expert-labelled corpus and the decision-model benchmark (R7).

## Properties this engine holds to

1. **Consent first.** `consistencyConsent: z.literal(true)` or the run
   refuses. A stored `"yes"` is not permission.
2. **Certain stays local.** Only `ambiguous` candidates reach the model, and
   only up to the adjudication budget.
3. **Unclear never becomes a finding.** Malformed model output is counted in
   coverage, not silently dropped.
4. **Advisory only.** Every consistency finding is shown, explained, and never
   applied. The engine never names a faulty side or proposes replacement text,
   so the bridge maps every finding to `actionable: false` with an advisory
   reason and the planner produces no change from it. The confidence score is
   unvalidated presentation metadata, not permission to rewrite prose.
5. **Coverage is honest.** `complete` is true only when nothing was skipped.
   Limits are codes with counts; the page holds the sentences (ADR-0183). A
   section that was not read is named and not counted as considered.
6. **Redaction is all-or-nothing.** No class-level redaction is implemented for
   consistency extraction: nothing is sent unless the run opts out of redaction,
   in which case exact statement text is sent to the provider.

## Module boundary

Per ADR-0052, as amended by ADR-0096, this engine is one of the two
sanctioned non-deterministic engines: `analysis/consistency/` and
`analysis/semantic/`. The consistency engine may import from
`core/domain`, `ai/providers`, and `shared/utils`; it may not import from
`word`, `taskpane`, `commands`, `reformat`, `changes`, `shared/office`, or
`core/state`. It is never reached from the typing path, and its output is
an ordinary `Finding`.
