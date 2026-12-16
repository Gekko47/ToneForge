---
name: toneforge-consistency
description: Work with ToneForge's cross-report consistency engine (C1-C10). Use when editing src/analysis/consistency, changing a consistency check, or touching the review that produces consistency findings.
---

# Consistency Review Engine

The cross-report engine in
[`src/analysis/consistency/`](../../../src/analysis/consistency/) is one of the
two sanctioned non-deterministic engines (ADR-0052, amended by ADR-0096 to
include `analysis/semantic/`). Read this skill before changing anything in it,
because the boundaries below are what keep an exception from becoming a
precedent. The style profiler and learn-style path carry a separate, narrower
exception under ADR-0158.

## When to use

- Editing a check, the pipeline, the contracts, or the bridge.
- Changing how consistency findings are produced or presented.
- Deciding whether something belongs in this engine at all.

Trigger phrases: "consistency check", "C1", "contradiction", "consistency
review", "cross-report", "model adjudication".

## When NOT to use

- General module boundaries: use `toneforge-architecture`.
- Provider configuration or prompt gates outside this engine: use `toneforge-llm`.
- Deterministic checks that can be enumerated: they do not belong here.

## Why it is an exception

Deciding whether two statements in different sections _contradict_ is
interpretation. No rule answers it, and a rule that approximated one would be
confidently wrong on precisely the cases that matter. The deterministic engine
still runs while a user types; this engine runs on a whole-document snapshot the
user chose to review, never continuously.

## The three boundaries

1. **It is never reached from the typing path.** No module in `word/`, no
   observer, and no incremental scan may import it. ESLint forbids the engine
   from reaching `word`, `taskpane`, `commands`, `reformat`, `changes`,
   `shared/office`, and `core/state`, and forbids `word/` from importing the
   engine. The engine may import only `core/domain`, `ai/providers`, and
   `shared/utils`.
2. **`ai/providers` is allowed deliberately and narrowly.** This engine and
   `analysis/semantic/` are the sanctioned non-deterministic pair (ADR-0096);
   within consistency, `ai/providers` is the provider boundary it may use. The
   eslint scope carries a comment saying so, because an undocumented exception
   is indistinguishable from a mistake.
3. **Its output is an ordinary `Finding`.**
   [`bridge.ts`](../../../src/analysis/consistency/bridge.ts) is the only crossing
   point. `consistency` was added to `FindingKind`, so a consistency finding is
   planned, gated, and applied through exactly the same path as every other
   finding. It has no privileged route to the document.

ADR-0052 is an exception, **not** a precedent. ADR-0096 later named
`analysis/semantic/` as the other member of the sanctioned pair, and ADR-0158
authorizes only the narrow style-profiler/learn-style exception. A proposal for
another non-deterministic engine is an ADR amendment, not an addition to a
list.

## The pipeline

Segment, extract, normalise, index, retrieve — with its own progress,
cancellation, and stale-run handling. Extraction is two-pass with canonical
resolution; normalisation gives every claim canonical date, quantity, and
alias keys; nine indices map those keys to claims; and each of the ten
checks retrieves only the subjects its rule names — no window scanning, no
pairwise comparison of everything. Comparison, adjudication, and D-derivation
land in R4–R6, so a candidate is never a user-facing issue by itself: it
names a subject and the claims that bear on it, and the comparison stages
decide what, if anything, is wrong.

## Consent and the surface

The engine has **its own opt-in toggle and its own consent flag**,
`consistencyReviewConsent`, distinct from `semanticOptIn` and the two retired
review consents. It defaults to `false`, and migration sets it to `false` rather
than deriving it. A user who agreed to send text for one feature has not agreed
to send it for this one.

It reuses the already-configured provider and model. There is no second
credential, no second settings surface, and no second model selection.

## What this engine does not prove

Be honest about these limits; they are recorded in
[`docs/project-state.md`](../../../docs/project-state.md).

- **It has never run against a real document or a real model.** Everything is
  covered by unit tests with `MockAdapter` and injected `fetch` doubles. That is
  a typed contract, not a verified integration.
- **The ten checks are heuristic.** They will miss real conflicts below their
  subject-overlap thresholds and will produce false positives on real prose.
  They are not calibrated against a corpus.
- **Retrieval is capped, and a capped run says so.** A subject contributes at
  most 400 claims; the rest are counted as `blockOverflowSkipped`, and a
  capped run reports partial coverage rather than silently truncating. Partial
  coverage is not full coverage, and a clean partial result is not a clean
  document.
- **Findings are advisory only.** The engine never names a faulty side or
  suggests replacement text, so the bridge marks every consistency finding
  `actionable: false` with an advisory reason and the planner produces no
  change. Confidence above a threshold is presentation metadata, not permission
  to rewrite prose. The confidence scale itself is unvalidated — no model has
  judged real candidate pairs yet.
- **Redaction is all-or-nothing.** No class-level redaction of names, amounts,
  dates, or quotes is implemented for extraction; a run sends nothing unless
  the user opts out of redaction for that run, in which case exact statement
  text is sent.
- **No production session store is wired.** The encrypted store and TTL wipe
  classes exist but no page supplies a store, and no wrapped-key/device-key
  lifecycle is implemented.

## Changes here

1. Add or change the check in `candidates/` — one retriever per check,
   dispatched by
   [`src/analysis/consistency/candidates/registry.ts`](../../../src/analysis/consistency/candidates/registry.ts) —
   and its contract in `src/analysis/consistency/contracts/`. The shared
   retrieval helpers live in
   [`src/analysis/consistency/candidates/kit.ts`](../../../src/analysis/consistency/candidates/kit.ts),
   apart from the dispatch: the retrievers depend on the kit, and the
   registry depends on the retrievers, so neither side imports the other
   mid-evaluation.
2. If it is structural and deterministic, keep it that way. Escalation must be
   the exception inside the check, not its default.
3. Add tests under `tests/unit/analysis/consistency/`.
4. Report partial coverage as partial, in the panel and the summary line.
5. Update [`docs/decision-log.md`](../../../docs/decision-log.md) if you change a
   boundary.

## Referenced resources

- [`src/analysis/consistency/`](../../../src/analysis/consistency/README.md) — the engine
- [`docs/decision-log.md`](../../../docs/decision-log.md) — ADR-0052, ADR-0096,
  ADR-0158, and the record of the five real defects its tests found
- [`docs/architecture.md`](../../../docs/architecture.md) — the engine boundary
- [`docs/project-state.md`](../../../docs/project-state.md) — what it does not close
