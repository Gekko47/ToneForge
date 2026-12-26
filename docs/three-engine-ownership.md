# ToneForge — Three-Engine Ownership and Product Identity

This document is the implementation-facing contract for ToneForge's product
identity, engine ownership and resolution paths. [`ROADMAP.md`](../ROADMAP.md)
remains the canonical mission, status ledger and release-gate record; this file
records the design contract the implementation must satisfy.

## Product identity

ToneForge is a **professional document quality review and editorial governance
platform for Microsoft Word**. It is document-centred, profile-aware and
author-controlled: the captured document revision is the primary subject, one
learned/editable `StyleProfile` plus its `GovernanceProfile` envelope (resolved
once into one `ResolvedPolicy`) describes the standard, and the author remains
responsible for every applied change.

"Document assurance" describes the evidence-led review process. It does not
mean certification, a guarantee of correctness, or external verification of the
document's truth. ToneForge is not a generic chatbot, ghostwriter, automatic
rewriting service, document-management system, legal or technical
decision-maker, or external fact-checking platform. A combined run never
creates a universal quality score, a single pass/fail certification, or a
cross-engine confidence number.

### Five primary functions

| #   | Function                         | Product responsibility                                                                                                                                                                                                                | Foundation / status                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| --- | -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Learn and govern the standard    | Learn measurable and semantic characteristics from suitable samples; let the author edit and version the result; express scope, protection, editorial pins and governance rules separately.                                           | Existing `learnStyleDraft()`, editable `StyleProfile`, `ProfileRecord` revision history and `GovernanceProfile` envelope; `resolveResolvedPolicy()` produces the run's immutable `ResolvedPolicy`. The plan reuses this foundation, never a second profile system.                                                                                                                                                                                                                                                                  |
| 2   | Understand the document          | Capture one Word document revision, its structure, formatting, source locations, eligible content and exclusions, and bind the run to that revision and the applicable profile/governance provenance.                                 | Existing `DocumentSnapshot`, `FormattingSnapshot`, `AnalysisContext` and acquisition path; shared structure (`src/analysis/structure/`, planned) becomes the one pure structural source.                                                                                                                                                                                                                                                                                                                                            |
| 3   | Review Style, Tone and Substance | Style checks conventions and presentation; Tone assesses how the document communicates; Substance checks internal coherence among claims, evidence, assumptions and conclusions. The three engines and their reports remain distinct. | Existing deterministic Style checks and the indexed C1–C10 Substance engine; Style variant families and internal-reference checks are implemented (Phase W3 closed by Batch 32); Tone section classification, measured features and measured dimensions landed in Batches 33–35 (T2, T3, T5, T6, T8, T10, T11, T12, T13 and T15 measured or hybrid; T1, T4, T7, T9, T14 and T16 model-only); Tone model, baseline, comparison, presentation, value alignment and combined review remain planned and tracked in the coverage matrix. |
| 4   | Explain evidence and decisions   | Show what was examined, what was found, where the evidence is, what it was compared with, why it matters, what remains uncertain and which decision belongs to the author. Related findings link across engines without merging them. | Existing `Finding` contracts, coverage reports and evidence anchors; the shared review workspace, presenters and related links are planned (ADR-0162, ADR-0164).                                                                                                                                                                                                                                                                                                                                                                    |
| 5   | Improve under author control     | Offer exact corrections where safe, manual decisions where not, and a reviewed, previewed, traceable path to Word changes. No engine mutates Word outside `ChangePlan` → `revisionAdapter`.                                           | Existing `ChangePlan` → revision adapter → `applyReviewedPlan` path. Style variant adapters may propose exact corrections; Tone is advisory only; Substance decisions can request value alignment after the author decides.                                                                                                                                                                                                                                                                                                         |

### Lens one-liners

**Style — how it is written · Tone — how it sounds · Substance — what it says.**

The three lenses stay individual entries in the side navigation as well as
lenses inside the shared workspace (ADR-0162).

### Implementation status (Batch 35 / W4.3)

- **Style**: Phase W3 is closed by Batch 32. S1–S9 internal-consistency
  families, formatting-peer checks and internal-reference checks have landed
  (Batches 18–32) with the exclusions recorded in
  [`three-engine-coverage-matrix.md`](three-engine-coverage-matrix.md). Style is
  deterministic only and calls no model. Final S1–S9 statuses remain `partial`
  because of the documented exclusions, not missing work.
- **Tone**: contracts, dimension registry and consent exist from Batches 6–7.
  The measured layer under `src/analysis/tone/{sections,measure}/` landed in
  Batches 33–35: section-function classification, the single measured feature
  pass and measured dimensions for T2, T3, T5, T6, T8, T10, T11, T12, T13 and
  T15 (T5/T6/T8/T10/T12 hybrid; T1, T4, T7, T9, T14 and T16 model-only).
  Segmentation, model profiling, baseline, comparison, adjudication and
  presentation remain unbuilt.
- **Substance**: the existing C1–C10 consistency engine and workspace surface
  exist; the X1–X8 reachable-conflict work remains Phase 5–6.
- **Host evidence**: `word-host-evidence` remains pending (ADR-0051); no green
  automated run is a host PASS or a release claim.

## Engine ownership matrix

| Engine        | Owns                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | Does not own / must not do                                                                                                                                                                                                       |
| ------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Style**     | Deterministic conventions and presentation: typography, punctuation, numbers/dates/units, capitalisation, abbreviations, terminology, citations, usage, formatting peers, internal references, and internal-consistency variant families (`S1`–`S9`). Policy compliance only where the profile declares a preference.                                                                                                                                                | Does not interpret meaning, does not call a model, and never invents a correction the family adapter cannot render exactly. Report-only internal variants have no planner entry.                                                 |
| **Tone**      | Interpretive communication observations: the 16 `T1`–`T16` dimensions, measured locally where measurable and model-assisted only for interpretation, compared against the document's own dominant baseline and additive profile/governance overlays (ADR-0160, ADR-0167). It is advisory: it explains and suggests review prompts, never a change.                                                                                                                   | Does not write Word, does not create a `ChangePlan` or Tone-originated change, does not persist document text or model output, and does not call a provider without both consent gates.                                          |
| **Substance** | Internal coherence among supplied material: the existing `C1`–`C10` checks and `X1`–`X8` coverage requirements, including claim relationships, qualifications, values, scope and conclusions; dates and sums worked out again on this computer (ADR-0187); and how questions, opinions, reasons and assumptions fit together (ADR-0189). The engine states what was compared and asks the author to decide; confidence is labelled separately from class (ADR-0165). | Does not claim external fact-checking, source authentication, professional advice or verified arithmetic beyond explicitly implemented value re-parses. Unresolved conflicts remain author decisions, never a synthetic verdict. |

### Worked ownership examples

| Example                                                                           | Owner                       | Rule                                                                                                                                                                                                                  |
| --------------------------------------------------------------------------------- | --------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `organisation` / `organization`; `analyse` / `analyze`; `email` / `e-mail`        | Style (S1)                  | A closed spelling/hyphenation variant family, under the ADR-0154 narrow revision (D2). Internal inconsistency is report-only; locale policy applies only when `variants.spelling.enforceLocale` is explicitly `true`. |
| `10 km` / `10 kilometres`                                                         | Style (S6)                  | Unit presentation mixing: symbol vs spelled-out, spacing and case. A preference for consistency is not a claim that either form is wrong.                                                                             |
| "the expert is certain" vs "the report may indicate"                              | Tone (T5/T6/T8)             | Interpretive certainty and qualification language; Tone explains how the tone differs and is advisory. Substance only owns a conflict when two supplied statements contradict each other.                             |
| Two sections give different completion dates or quantities                        | Substance (C6/C2)           | Internal contradiction between supplied statements. The author decides which statement is correct; an exact value-alignment proposal is a separate reviewed crossing after that decision.                             |
| "Monday 5 March 2024", which was a Tuesday; a table total that does not add up    | Substance, on this computer | Found with the Style scan and no AI, and shown under Substance because it concerns what the report says (ADR-0187). It never says which figure is right.                                                              |
| "May have caused" in the body, "caused" in the summary; a question with no answer | Substance (ADR-0189)        | One opinion compared across sections. Tone owns levels of certainty inside one section (TN-16). It says what was not found, never that the expert is wrong.                                                           |
| "The delay was egregious"; an opinion in the chronology                           | Tone, on this computer      | Found with no AI, only in the author's own words, and always a question (ADR-0188).                                                                                                                                   |
| Style findings and Tone findings on the same passage                              | Combined (links)            | Related links/chips connect distinct engine reports without merging, suppressing or averaging them.                                                                                                                   |

### Finding classification and grouping (ADR-0161)

- Occurrence findings carry only `policy_violation`, `internal_inconsistency`
  or `possible_inconsistency`; a missing classification reads as
  `policy_violation`.
- Group status (`consistent`, `mixed`, `profile_conflict`, `no_dominant`) is a
  summary of the group, never an occurrence classification.
- A strict plurality is the dominant form; a tie has no dominant. A profile
  expectation is explicit and typed: `silent`, `single(formId)` or
  `one_of(formIds)` (only where the resolved policy expressly allows that closed
  set). Internal inconsistency is report-only where no profile preference exists;
  only exact-render adapters may propose a correction, and never for a
  `possible_inconsistency`.
- No new `FindingKind` is introduced. Tone compatibility findings (if a reference
  `Finding` is ever needed) are advisory `semantic` findings and never enter
  `unifiedFindings` or the planner.

## Resolution-path matrix (ADR-0164)

No issue class ships until it appears in this table with a working resolution
and a re-check. Any resolution in which a model writes wording is the **last
rung** of the wording ladder: why it differs first; then the author can fix it,
write a replacement, acknowledge and skip, or write their own replacement; only
then may a model suggestion be requested. The Tone engine itself never writes.

| Engine · class                                   | Primary resolution                                                                                       | Other resolutions                                                                                                                                                                       | Re-check                                          | Safeguards                                                                                                                                                                            |
| ------------------------------------------------ | -------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Style · variant group, profile requires one form | **Change N to match the profile** (preview; one click when exact and safe)                               | Change to match the document; Update profile; Acknowledge and skip; Not an issue                                                                                                        | live (observer)                                   | Exact-render adapter or manual list; reviewed-apply; tracked changes                                                                                                                  |
| Style · profile conflict / no dominant           | **Choose the form** (nothing preselected), preview, Apply                                                | Update profile; Acknowledge and skip                                                                                                                                                    | live                                              | Same                                                                                                                                                                                  |
| Style · possible inconsistency                   | **Go to** and edit                                                                                       | Not an issue (persisted ignore)                                                                                                                                                         | live                                              | Never batch-applied                                                                                                                                                                   |
| Style · internal reference (S10)                 | **Go to** and edit; one-candidate hint when exactly one near match exists                                | Not an issue                                                                                                                                                                            | live                                              | No auto-fix                                                                                                                                                                           |
| Tone · departure from document or profile        | **Why it differs** first; then **I'll fix it myself**, **Write a replacement**, **Acknowledge and skip** | Not an issue; Update standard (profile departures only); Ask for a suggested rewrite inside _Write a replacement_                                                                       | re-profile changed segments; local measure first  | Explanation before any action; author's own text checked locally and previewed; model wording only on request through semantic rewrite rails under `semanticOptIn`; Tone never writes |
| Tone · summary stronger than detail (T5/T6/T16)  | Same ladder, with the _summary_ passage as target and the supporting passage as reference                | Acknowledge and skip (brevity intended)                                                                                                                                                 | as above                                          | Same rails; related Substance chip where applicable                                                                                                                                   |
| Substance · conflict between typed values        | **Decide which is correct → Make this match** (value alignment, preview, Apply)                          | Edit by hand; _Neither: investigate_ (stays open with a note); _Not a conflict_                                                                                                         | **local**: re-resolve both spans, re-parse values | Exact value substitution only; dependants not recalculated and the preview says so                                                                                                    |
| Substance · conflict, non-value (qualitative)    | **Decide which is correct → Go to the other statement**                                                  | _Write a replacement_ for the other statement (own text, previewed); _Ask for a suggested rewrite_ only inside that panel with the chosen statement as protected fact; _Not a conflict_ | re-extract changed statements (cache)             | Same ladder and rails                                                                                                                                                                 |
| Substance · differs from the rest                | **Align to the majority** (typed values: proposal; else Go to)                                           | Mark reviewed; Not a conflict                                                                                                                                                           | local / cache                                     | Same                                                                                                                                                                                  |
| Substance · possible conflict                    | **Go to both**                                                                                           | Promote to decision; Not a conflict                                                                                                                                                     | local / cache                                     | Collapsed list, lower prominence                                                                                                                                                      |

## Standing invariants

- **One learned standard:** `StyleProfile` is the one canonical learned/editable
  profile; `GovernanceProfile` is the additive scope/protection/editorial/rule
  envelope; `ResolvedPolicy` is resolved once per captured run and carries both
  provenance identities. No second profile, governance or resolved-policy store
  exists.
- **One mutation path:** all edits require the reviewed `ChangePlan` flow and
  the single Word revision adapter. Tone never creates a change; Substance
  unresolved conflicts require an author decision; only exact-render Style
  adapters may propose deterministic replacements.
- **Consent is separate:** `semanticOptIn`, `consistencyReviewConsent` and
  `toneReviewConsent` are independent flags, each defaulting to `false`; Tone
  additionally requires a transient per-run confirmation before any provider
  call. The consent record is metadata only and never a gate.
- **Honest coverage:** sampling, skipped segments/rules, unparseable responses,
  exclusions and unsupported scopes are reported in each engine's coverage and
  never presented as completeness the run does not have.
- **No overclaiming:** automated fixtures and scripted providers are tests of
  code behaviour, not model quality or host evidence. The Word-host release
  gate remains pending human evidence (ADR-0051).

## Related records

- [Architecture and module boundaries](architecture.md)
- [Privacy and security](privacy-security.md)
- [Decision log](decision-log.md) — ADR-0096, ADR-0154, ADR-0158, ADR-0160
  through ADR-0168
- [Three-engine coverage matrix](three-engine-coverage-matrix.md)
- [Three-engine baseline](three-engine-baseline.md)
- [Owner decisions](../plans/decisions.md)
