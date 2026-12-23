# ToneForge: Batch 35 decisions and remaining blockers (revision 3)

**Basis.** Batch 35 is the measured tone dimensions batch. Checked against the pushed code at `9eb1901`. The consolidated plan and findings UX spec are not in git, so later-batch items are checked against `…-reviewed.md`; where the consolidated plan differs, confirm before applying. This file replaces revisions 1 and 2 in full.

**Authority.** Where this file and the consolidated plan differ, this file wins. The agent is authorised to make every edit listed here, including the plan amendment.

**Status of numbers.** Every threshold is an initial, **UNCALIBRATED** engineering choice.

---

## Part A: Batch 35

### A0. Do first, as a separate docs commit

1. Stray root file `spell.has(w))`: confirm it is untracked and is only stray command output, then delete it. If it holds anything else, stop and report.
2. Add `plans/toneforge-batch35-decisions-and-blockers.md` and `plans/toneforge-findings-ux-spec.md` to `.prettierignore`, with the same rationale as the other plan inputs. Commit both, together with the untracked consolidated plan.
3. Add a "Plan amendments" section to the consolidated plan that lists A1 to A9 by heading and links here. Correct the superseded Batch 35 text in place (T9 measured, `MIN_WORDS_FOR_OBSERVATION` and agency in `bands.ts`, assertion-strength rule, disjointness test).

### A1. Which dimensions are measured

| Emits a local observation                   | Model only               |
| ------------------------------------------- | ------------------------ |
| T2, T3, T5, T6, T8, T10, T11, T12, T13, T15 | T1, T4, T7, T9, T14, T16 |

Registry: set T1 and T9 to `measured: false` (T6 is already `true`). Update `dimensions.test.ts`. Add a test that the emitted dimension IDs equal the registry's `measured: true` entries, in order. `agency.construction` does not exist; the passive share maps to `voice.construction`.

### A2. Batch 34 changes

**Modify:** `features.ts`, `markers.ts`, `markerWords.ts`, `markerPhrases.ts`, `featureScans.ts`, `passive.ts` (expose passive hit spans from the existing detection pass), `tokenise.ts` (only if sentence spans are not already exposed), and their tests (including passive-span assertions). If a file would pass the 400-line cap, split the new sentence counting into `featureSentenceCounts.ts`.

**Two new marker classes.** Do not alias them to `hedges` or `probabilityPhrases`. Single words go in `markerWords.ts`, phrases in `markerPhrases.ts`. Both are closed lists:

- `confidencePhrases`: high confidence, medium confidence, moderate confidence, low confidence, degree of confidence, level of confidence, confidence level, i am confident, we are confident, i am satisfied, we are satisfied, i am certain, we are certain, balance of probabilities, beyond reasonable doubt, with certainty, reasonable certainty, cannot be certain, not certain
- `limitationMarkers`: limitation, limitations, limited information, limited evidence, limited data, insufficient information, insufficient evidence, insufficient data, cannot confirm, unable to confirm, cannot determine, unable to determine, not been verified, have not verified, not independently verified, outside the scope, beyond the scope, in the absence of, has not been provided, have not been provided, relied upon, relying on

Overlap with other classes is allowed; sentence counts count a sentence once.

**Modal words.** Leave the existing `modalWeak`/`modalStrong` word lists and the existing assertions in `markers.test.ts` unchanged. Adding two marker classes to `MARKER_CLASS_IDS`/`MARKER_CLASSES` breaks the class-coverage assertion at `tests/unit/analysis/tone/measure/markers.test.ts:47` unless `CLASS_SAMPLES` gains a sample for each new class, so add samples for `confidencePhrases` and `limitationMarkers` there and keep that assertion unchanged. The measured layer builds a **hedge signal**: `hedges` hits, plus `modalWeak` hits whose word is in `HEDGE_MODALS = may, might, could`, deduplicated by span. `can` is never a hedge.

**Three lexicon faults, confirmed by running `computeFeatures` on plain factual prose.** Fix all three in the Batch 34 token pass where the masks and tokens are already available — in `markers.ts` or the corrected `FeatureVector` evaluative count — not by rescanning raw `text` in `measuredDimensions`, which receives only `{ segmentId, text, features }` and no masks. The pass exposes the adjusted counts the measured layer reads:

- `hedges` contains `about` and `above`, so "the section above" counts as hedging. Exclude both from the hedge signal (`HEDGE_EXCLUDED`) in the token pass, before the per-class span cap.
- `evaluative` contains `critical`, so "critical path" counts as evaluative language. Do not count `critical` when the next word is `path` in the token pass, so the exposed evaluative count is adjusted.
- `contractions` lacks `can't`. Add it to the lexicon; this changes `computeFeatures` output for existing inputs.

**Hit spans.**

```ts
type HitClass =
  | MarkerClassId
  | "acronym"
  | "passive"
  | "toneAvoid"
  | "hedgeSignal"
  | "connectiveOpening";
hits: Partial<Record<HitClass, readonly { start: number; end: number }[]>>; // first TONE_HIT_SPAN_CAP (3) per class, document order
```

`featureScans.ts` exposes acronym spans next to `countAcronyms()`. `passive.ts` `summarisePassive()` exposes passive hit spans (`auxiliary.start` to `participle.end` for each candidate) from its existing detection pass, and `hits.passive` is capped from them. Masked text produces no hits. `hits` is a `FeatureVector` field: a capped derived view computed once in the Batch 34 token pass, not a second scan. The two derived classes `hedgeSignal` and `connectiveOpening` are filtered from the full hit lists **before** the per-class cap, so three excluded or mid-sentence hits can never hide qualifying evidence; `toneAvoid` spans are derived from the existing `toneAvoidHits`. The hedge signal needs full counts and per-sentence membership, so compute it where all hits are available, not from the capped spans.

**New `FeatureVector` fields.** `paragraphWordCounts`, `sentenceWordMedian`, `toneAvoidHits` and `connectiveCount` already exist; do not duplicate them. Add `hits` (above), `sentenceLengths: number[]`, `hedgeSignalCount`, `passiveSentences` (sentences with a passive candidate), `conditionalSentences`, `hedgeSentences` (hedge signal), `qualifiedSentences` (hedge signal, conditional or limitation marker), `questionSentences` and `connectiveOpeningSentences` (sentences whose first word or phrase is a connective). Paragraphs already split on newlines, so Batch 36 must join merged paragraphs with a newline.

### A3. Contract and observed fields

```ts
type ObservedValue = { field: ObservedFieldId; value: string | number | boolean };
export function measuredDimensions(input: {
  segmentId: string;
  text: string;
  features: FeatureVector;
}): readonly ObservedDimension[]; // pure, synchronous, always 10 entries in dimension order
```

Put the closed field list in `contracts/observedFields.ts`, each entry marked `profile` or `synthetic`. Tighten `ObservedDimension.values` to `ObservedValue` and update the string fixtures at `schemas.test.ts:163`. That tightening also binds the Batch 37 model observations, so confirm `contracts/observedFields.ts` is extended additively with the Part B Table C model fields when Batch 37 lands. `measuredDimensions` gets sentence spans from the shared `scanSentences(text)` helper (allowed in the tone ESLint scope); it reads the Batch 34 token pass and does not rescan masking, tokens or lexicon lists.

| Dim | `field` strings (kind `profile` unless marked)                                                                         |
| --- | ---------------------------------------------------------------------------------------------------------------------- |
| T2  | `voice.person`, `voice.construction`, `voice.authorialPresence`                                                        |
| T3  | `formality.score`, `formality.label`                                                                                   |
| T5  | `assertionStyle.strength`                                                                                              |
| T6  | `qualificationStyle.frequency`, `qualificationStyle.conditionals`                                                      |
| T8  | `uncertaintyStyle.modality`, `uncertaintyStyle.confidenceLanguage`                                                     |
| T10 | `technicality.density`                                                                                                 |
| T11 | `sentenceArchitecture.complexity`, `sentenceArchitecture.targetWords`, `sentenceArchitecture.sentenceVariability`      |
| T12 | `paragraphArchitecture.targetWords`                                                                                    |
| T13 | `transitions` (a scalar enum, so no sub-field)                                                                         |
| T15 | `lexicalPreferences.evaluativeLanguage`, `lexicalPreferences.toneAvoidHits` (**synthetic**, integer ≥ 1, compare-only) |

**Two tests replace "every value accepted by the profile schema":** `profile` fields validate against the matching `SemanticStyleProfile` sub-schema (`formality.label` against the four `formalityLabel` results); `synthetic` fields validate against their own schema.

### A4. Confidence, short segments, evidence

| Words in segment          | `applicable`                           | `confidence` |
| ------------------------- | -------------------------------------- | ------------ |
| Under 40, or no sentences | `false`, empty `values` and `evidence` | `low`        |
| 40–79                     | `true`                                 | `low`        |
| 80–179                    | `true`                                 | `moderate`   |
| 180 or more               | `true`                                 | `high`       |

- An inapplicable entry keeps the dimension's normal `origin`.
- T5 is `low` when booster hits + hedge-signal hits + conditional sentences < 2 (hits for the first two, sentences for the third).
- T10 measured is always `low`. `low` never creates a departure.
- **Evidence:** take the union of the dimension's hit classes, order by position, drop duplicate excerpts, keep `TONE_MAX_MEASURED_EVIDENCE` (3).
- **Excerpt:** the trimmed sentence if it fits `TONE_MAX_EXCERPT_CHARS` (`MAX`). Otherwise start at `hit.start − floor((MAX − hitLength) / 2)`, clamp to `[sentenceStart, sentenceEnd − MAX]`, and take `MAX` characters. When the hit is longer than `MAX`, `start = hit.start` overrides the centring formula and `end = min(start + MAX, text.length)`, which may truncate the hit end. `start` and `end` are the excerpt's offsets and `excerpt === text.slice(start, end)`.

### A5. Mapping table

`per100(x) = 100 × x / words`. `share(x) = x / sentences`. Hedge means the hedge signal of A2.

**Evidence classes.** Each named label in the Evidence classes column resolves to the table below; `none` means the dimension emits no evidence classes:

| Evidence label                       | Exact `HitClass` entries and filters                                                                                                                                                                    |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| first                                | `firstPersonSingular` + `firstPersonPlural` hits, unioned and deduplicated by span                                                                                                                       |
| third                                | `thirdPersonAuthor` hits                                                                                                                                                                                 |
| passive                              | `passive` hit spans from `passive.ts` `summarisePassive()` — auxiliary start through participle end for each candidate, from the same detection pass                                                        |
| those four, same                     | `contractions`, `secondPerson`, `colloquialisms` and `legalistic` hits, the same union for `formality.score` and `formality.label`                                                                        |
| boosters                             | `boosters` hits                                                                                                                                                                                          |
| hedge                                | `hedgeSignal` hits — `hedges` excluding `HEDGE_EXCLUDED` (`about`, `above`) plus `modalWeak` hits whose word is `may`, `might` or `could`, deduplicated by span                                         |
| conditionals                         | `conditionals` hits; `conditionalSentences` for sentence-share rules                                                                                                                                     |
| limitationMarkers                    | `limitationMarkers` hits                                                                                                                                                                                 |
| probabilityPhrases                   | `probabilityPhrases` hits                                                                                                                                                                                |
| confidencePhrases                    | `confidencePhrases` hits                                                                                                                                                                                 |
| acronym                              | `acronym` hits                                                                                                                                                                                           |
| opening connectives                  | `connectiveOpening` hits — connective hits that are sentence-initial, filtered before the cap                                                                                                            |
| evaluative, intensifiers             | `evaluative` hits excluding `critical` before `path`, plus `intensifiers` hits                                                                                                                            |
| toneAvoid                            | `toneAvoid` spans derived from `toneAvoidHits`                                                                                                                                                           |

The ≤3 span cap and document ordering are properties of `hits` (`TONE_HIT_SPAN_CAP`): per class, the first 3 spans in document order, **after** any filter. `hedgeSignal` and `connectiveOpening` are filtered from the full hit lists before that cap, so three `above` hits or three mid-sentence connectives cannot hide qualifying evidence. Per-sentence counts (`passiveSentences`, `conditionalSentences`, `hedgeSentences`, `qualifiedSentences`, `questionSentences`, `connectiveOpeningSentences`) are counted from tokens, not from the capped spans.

Person evidence: `first` is the union of first-person singular and plural hits; `third` is `thirdPersonAuthor`. `VoiceProfileSchema.person` has only `first`, `third`, `mixed` and `impersonal` (`src/core/domain/SemanticStyleProfile.ts:103–108`), so second person never produces person evidence; `voice.person = mixed` reports both `first` and `third` evidence, and `impersonal` reports none.

| Field                                      | Rule                                                                                                                                                                     | Evidence classes                       | Origin   |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------- | -------- |
| `voice.person`                             | f = per100(first), t = per100(third author). Both ≥0.5 `mixed`; else f ≥0.5 `first`; else t ≥0.5 `third`; else `impersonal`                                              | first, third                           | measured |
| `voice.construction`                       | p = share(passiveSentences): <0.25 `active`; ≤0.5 `balanced`; else `passive`                                                                                             | passive                                | measured |
| `voice.authorialPresence`                  | f ≥2 `explicit`; else f+t >0 `restrained`; else `absent`                                                                                                                 | first, third                           | measured |
| `formality.score`                          | round(clamp(60 − 8·per100(contractions) − 6·per100(second) − 10·per100(colloquialisms) + 5·per100(legalistic), 0, 100))                                                  | those four, same                       | measured |
| `formality.label`                          | `formalityLabel(score)`                                                                                                                                                  | those four, same                       | measured |
| `assertionStyle.strength`                  | First match: share(conditional) ≥0.3 `conditional`; share(hedge sentences) ≥0.6 `provisional`; no hedges, no conditionals and ≥1 booster `categorical`; else `qualified` | boosters, hedge, conditionals          | hybrid   |
| `qualificationStyle.frequency`             | q = share(qualified): <0.1 `rare`; ≤0.35 `occasional`; else `frequent`                                                                                                   | hedge, conditionals, limitationMarkers | hybrid   |
| `qualificationStyle.conditionals`          | conditional sentences ≥1                                                                                                                                                 | conditionals                           | hybrid   |
| `uncertaintyStyle.modality`                | m = per100(unique spans of hedge ∪ probabilityPhrases): <0.5 `rare`; ≤2.5 `occasional`; else `frequent`                                                                  | hedge, probabilityPhrases              | hybrid   |
| `uncertaintyStyle.confidenceLanguage`      | `explicit` if any confidence or probability phrase; else omit                                                                                                            | confidencePhrases, probabilityPhrases  | hybrid   |
| `technicality.density`                     | a = per100(acronyms): ≤1 `low`; ≤4 `medium`; else `high`                                                                                                                 | acronym                                | hybrid   |
| `sentenceArchitecture.complexity`          | median words: ≤14 `simple`; ≤24 `moderate`; else `complex`                                                                                                               | none                                   | measured |
| `sentenceArchitecture.targetWords`         | clamp(round(median), 5, 60)                                                                                                                                              | none                                   | measured |
| `sentenceArchitecture.sentenceVariability` | ≥4 sentences, else omit. Population SD ÷ mean: <0.35 `low`; ≤0.65 `medium`; else `high`                                                                                  | none                                   | measured |
| `paragraphArchitecture.targetWords`        | clamp(round(mean paragraph words), 20, 400)                                                                                                                              | none                                   | hybrid   |
| `transitions`                              | share(question) ≥0.15 `rhetorical`; else share(connective-opening sentences) ≥0.2 `explicit`; else `restrained`                                                          | opening connectives                    | measured |
| `lexicalPreferences.evaluativeLanguage`    | e = per100(evaluative + intensifiers): 0 `none`; ≤1.5 `restrained`; else `explicit`                                                                                      | evaluative, intensifiers               | measured |
| `lexicalPreferences.toneAvoidHits`         | hit count; emit only if >0                                                                                                                                               | toneAvoid                              | measured |

**Why `transitions` counts openings only:** `and` is in `connectiveAdditive`, so a rate over all connectives labels ordinary prose `explicit` (10.4 per 100 words on a 48-word factual sample).

**Deferred:** `sentenceArchitecture.coordination` and `.shortClosingSentence`, `lexicalPreferences.prefersNeutralVerbs`, all T9 measured values. Paragraph variability is computed per section in B3.7.

### A6. T15 ownership

- **Batch 35:** T15 membership is spelling-invariant. For every counterpart pair `(a, b)` in `SPELLING_SURFACES` (`src/rules/variants/spelling/findSpellingVariants.ts:64`), where each `SpellingMapEntry` exposes `counterpart` (`src/rules/variants/spelling/families.ts:34–39`), `isEvaluativeOrIntensifier(a) === isEvaluativeOrIntensifier(b)`; add any missing spelling to the T15 list in the tone lexicon (`markerWords.ts` `evaluative`/`intensifiers`), not to `rules/variants`. Keep `rules/variants` vocabularies unchanged. `ToneIssueSchema` is `.strict()` and therefore rejects `expected` and `correctionAvailable`; add a test for both rejections.
- **Batch 41:** assert that no `Finding` from the tone bridge carries `expected` or `correctionAvailable`.

### A7. Constants and performance

- `measure/bands.ts` owns the A5 thresholds, `HEDGE_MODALS` and `HEDGE_EXCLUDED`. `constants.ts` owns pipeline limits: `MIN_WORDS_FOR_OBSERVATION` (40) already exists; add the 80 and 180 word bands there, and name the caps `TONE_HIT_SPAN_CAP = 3` (spans kept per class in `hits`) and `TONE_MAX_MEASURED_EVIDENCE = 3` (evidence kept per dimension), distinct from the existing `TONE_MAX_EVIDENCE_SPANS = 4` (`src/analysis/tone/constants.ts:62`). In `ToneReport.limits` every entry is scalar (lists as comma-joined strings).
- Use the repository tolerance of **2**, not 5. This applies to every later perf guard in the plan too.
  - `expectWithinBudget(measuredMedian, 50, 2, "tone measured dimensions")`
  - `expectWithinBudget(combinedMedian, 400, 2, "tone features + measured")`
- Inputs: `buildSyntheticDocument({ words: 50_000, seed: 1 })`, as `toneFeatures.test.ts` uses, with `analysisText` split into one input per paragraph. Compute features outside the timer for the first call and inside it for the second. No segmenter work is pulled forward.
- Record both medians in the progress ledger. If a budget fails, optimise or report it; do not widen the tolerance.

### A8. Tests and files

- **Tests:** the three lexicon faults above; ordinary `and`-joined prose is `restrained`; below, at and above each band edge; empty, one-sentence, 39-word and 40-word inputs; each confidence tier; exact-substring evidence, long-sentence window, long-hit window (`start = hit.start`, `end = min(start + MAX, text.length)`) and the `TONE_MAX_MEASURED_EVIDENCE` cap; more than three excluded hits (`above`) do not hide a qualifying hedge; a sentence-initial connective after more than three mid-sentence connective hits still surfaces evidence; a `toneAvoid` term inside a masked quote gives no hit; a `CLASS_SAMPLES` entry for each of `confidencePhrases` and `limitationMarkers`; `may`/`might`/`could` counted once and `can` not counted; determinism; A1 registry agreement; both A3 schema tests; both A6 Batch 35 tests; both perf guards.
- **Pre-authorised split:** `measuredDimensions.ts` (assembly, ≤200), `measuredFields.ts` (≤300), `measuredEvidence.ts` (≤150), `bands.ts` (≤250).

### A9. Docs and governance (same commit as the code)

- Tone README, coverage matrix, `docs/project-state.md`, ROADMAP `TF-3E` row.
- `docs/three-engine-ownership.md`: line 31 ("Tone, value alignment and combined review remain planned"), the heading at line 42 ("Implementation status (Batch 32 / W3.12)") and line 51 ("engine not built yet") — replace with the current state.
- `ROADMAP.md`: the `TF-3E` row (line 226, "Batches 1–32 complete") — update to the current batch status.
- `docs/three-engine-coverage-matrix.md`: the Tone intro (lines 78–84, `src/analysis/tone/` does not exist yet) and the T1–T16 rows (lines 88–103, `missing` / "No `src/analysis/tone/` module") — update to the current state.
- `docs/decision-log.md`: revise ADR-0160 in place (measured dimensions as in A1; T9 is model only).
- `plans/three-engine-progress.md`: backfill `9eb1901` for Batch 34 and add the Batch 35 row.
- Deviations ledger: registry flags (A1); two new lexicon classes and extended hit spans, including the derived `hedgeSignal` and `connectiveOpening` classes and the `markers.test.ts` `CLASS_SAMPLES` additions (A2); three lexicon corrections that change existing `computeFeatures` output — `about`/`above` excluded from the hedge signal, `critical` before `path` excluded from evaluative, `can't` added to contractions (A2); modal words filtered in the measured layer (A2); synthetic field (A3); named caps `TONE_HIT_SPAN_CAP` and `TONE_MAX_MEASURED_EVIDENCE` (A7); T15 assertion replaced and split across Batches 35 and 41 (A6); perf tolerance 2 (A7).

---

## Part B: blockers in the remaining batches

Fix B1 to B4 first: they are faults in the plan that would stop or break later work.

### B1. Circular dependency: B3.9, B3.10, B3.11

`ToneIssue.presentation` needs templates in B3.9, the bridge (B3.10) uses the headline, and B3.11 depends on B3.10.

**Decision.** Split B3.11. Run **B3.11a** (`labels.ts`, `templates.ts`) before B3.9, then B3.9, B3.10, and **B3.11b** (`viewModel.ts`).

Template direction: ordinal fields give `more_<field>` or `less_<field>`; other fields give `<field>_differs`; each dimension has one fallback.

### B2. Tone model calls would be truncated (B3.5, B3.6)

`150 + 110 × 12` tokens is far too small for multi-dimension results with quotes.

**Decision.** Change the existing `TONE_BATCH_MAX_SEGMENTS` from 12 to 6; add `TONE_MAX_OUTPUT_TOKENS = 3000` (no token ceiling constant exists yet); `maxTokens = min(maxTokensCeiling, 200 + 420 × n)`; at most 2 quotes per segment, 80 characters each. On truncation, split the batch in half and retry once.

### B3. Ignoring a tone finding would persist model text (B3.10, B3.12, B6.4)

`IgnoredFindingSchema` stores `message`.

**Decision.** The reviewed plan sets `message` to the headline, which may be model-written. Make `Finding.message` the **template** headline: no document excerpt, no model wording. Model wording stays in the in-memory report.

B6.4's "no document text persisted" assertion covers tone and combined review only. Record that existing ignored consistency findings may store document-derived messages.

### B4. Withdrawn

Revisions 1 and 2 proposed a swapped left/right replay for the confirmation pass. **Do not do this.** Follow the plan's B4.3 rule: confirm only through a genuinely different role and model, otherwise demote to _Possible conflict_ and count `confirmationUnavailable`.

### B5. Missing information, by batch

| Batch      | Gap                                                                                              | Decision                                                                                                                                                                                                                |
| ---------- | ------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| B3.5       | Quoted text and model excerpts                                                                   | Send the exact source text, as the plan requires. Tell the model which ranges are quotations, and drop any returned excerpt that overlaps one                                                                           |
| B3.5       | Merged segments lose node positions                                                              | `Segment.parts: {nodeId, segmentStart, nodeStart, length}[]`                                                                                                                                                            |
| B3.6       | No field vocabulary for the model                                                                | Table C below                                                                                                                                                                                                           |
| B3.7       | Active semantic profile                                                                          | `selectActiveProfile(state, "semantic")` (it falls back to the first record). Compare only fields actually observed. If the plan in the repo sets a document-first default, that wins                                   |
| B3.8       | Field comparison rules                                                                           | Table D below                                                                                                                                                                                                           |
| B3.8       | `EXPECTED_DEPARTURES` never defined                                                              | executive_summary: T11, T12, T16. conclusions: T5, T16. recommendations: T1, T5. chronology: T7, T14. appendices, tables_data, references: T10–T13. limitations_assumptions: T6, T8. instructions: T2, T14. opinion: T2 |
| B3.9       | Adjudication batch size                                                                          | 4 candidates per call; `maxTokens = min(ceiling, 200 + 250 × n)`                                                                                                                                                        |
| B3.14      | A user-approved rewrite versus the `tone:` planner guard (only if the findings UX spec adds one) | Keep the guard. Apply only user-typed or user-approved text through the existing Semantic Review apply path, never from a tone finding                                                                                  |
| B4.3 G2    | Normalisers parse values, not sentences                                                          | Add a bounded extractor (numbers, adjacent unit, currency, ISO and day-month-year dates). It may only **demote** to Possible conflict, never upgrade. No comparable value means no change                               |
| B4.3 G2    | "Within stated rounding" undefined                                                               | Agree only if one value is worded as approximate and both match when rounded to its precision                                                                                                                           |
| B4.4       | Cluster lookup key                                                                               | Use existing indices if they give subject + predicate + scenario + basis; otherwise build one `Map` over the claims (linear)                                                                                            |
| B5.1, B5.3 | The consistency request is built inside `ConsistencyReview.tsx`                                  | Authorise extracting it to `src/analysis/consistency/buildRequest.ts` with no behaviour change. Reuse the same preflight and consent step                                                                               |
| B5.3       | Where Style results are held                                                                     | Check `DeterministicReview.tsx` and `PaneRouter.tsx`; if page-local, lift to a session store like `toneSession`                                                                                                         |

### C. Model-labelled fields (B3.6)

Every field may also be `unknown`.

| Dim | Fields and values                                                                                                                                                                                                     |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| T1  | `stance`: up to 2 of the 9 `OBSERVED_STANCES`                                                                                                                                                                         |
| T4  | `register.primary`: plain, professional, technical, expert, academic, legal-technical                                                                                                                                 |
| T5  | `strength` (categorical, qualified, conditional, provisional), `ordering` (evidence-first, conclusion-first, interleaved), `directness` (direct, measured, indirect)                                                  |
| T6  | `frequency`, `conditionals`, `strength` (light, moderate, heavy), `exceptions` (none, inline, dedicated)                                                                                                              |
| T7  | `recordFirst` (boolean), `attribution` (none, occasional, systematic), `quotation` (rare, selective, frequent), `explicitReferences` (boolean), `progression` (source-analysis-conclusion, claim-evidence, narrative) |
| T8  | `incompleteEvidence` (stated, implied, suppressed), `confidenceLanguage` (explicit, implicit, absent), `modality`, `avoidsUnsupportedCertainty` (boolean)                                                             |
| T9  | `actorNaming` (named, role, impersonal, mixed), `attributionPrecision` (exact, general, unspecified)                                                                                                                  |
| T10 | `density` (low, medium, high), `explainsTerms` (boolean), `abbreviationTendency` (none, first-use, permissive)                                                                                                        |
| T12 | `function` (topic, evidence, analysis, conclusion, mixed), `ordering` (topic-evidence-conclusion, conclusion-evidence, chronological, comparative), `propositions` (single, multiple)                                 |
| T14 | `style`: direct-analytical, narrative, forensic, comparative, argumentative, explanatory                                                                                                                              |
| T16 | `form` (concise, qualified, recap, opinion, none), `avoidsRepetition` (boolean). Conclusion, recommendation and summary sections only                                                                                 |

**Hybrid merge:** a known model value wins. If it agrees with the measured value, confidence is `high`; if not, the model's own confidence, capped at `moderate`.

### D. Comparison rules (B3.8)

- **Ordered fields** (lowest first; a departure is 1 step, 2 steps marks high candidacy):
  - strength: provisional, conditional, qualified, categorical
  - construction: active, balanced, passive
  - presence: absent, restrained, explicit
  - frequency and modality: rare, occasional, frequent
  - qualification strength: light, moderate, heavy
  - attribution: none, occasional, systematic
  - density: low, medium, high
  - complexity: simple, moderate, complex
  - evaluative language: none, restrained, explicit
  - variability: low, medium, high
- **Numbers:** formality differs by one `formalityLabel` band; sentence `targetWords` by 8 or more; paragraph `targetWords` by a factor of 2 or more.
- **Stance:** `STANCE_TRAITS` and `STANCE_TOLERATED_IN`.
- **Everything else:** mismatch is a departure.
- **`toneAvoidHits`:** any hit is a departure, only against a profile that lists the term.

---

## Part E: needs a person (does not block code)

| Item                                      | Batch                       |
| ----------------------------------------- | --------------------------- |
| Annotated real documents for calibration  | B6.1                        |
| Word-host timing and host checks          | B6.2, B6.5                  |
| Live-model run with your provider and key | B3.13 benchmark, B4.9, B6.1 |
