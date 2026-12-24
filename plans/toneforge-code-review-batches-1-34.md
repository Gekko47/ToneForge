# ToneForge code review: batches 1–34

**Scope (original review snapshot).** `8e5709f..9eb1901` (about 52,000 added lines). The review is targeted, not line by line: all gates, then behaviour probes on the correction, style, tone-measurement and extraction paths. Batch 35 commits were not part of this snapshot and were not reviewed at the time.

**Verdict at review time: Request changes.** The gates passed, but offered corrections could corrupt document content.

**Current status: resolved.** Every finding below is resolved: C1–C5 in `0287570`, H1–H3 in `d1929c9`, M1–M3 and L1 in `c3e3c2a`, and M4 earlier in Batch 35 A2 (`ff3253e`). The original finding evidence is preserved; each section carries a current resolution note with commit and test evidence. See Remediation summary for the commit chain, HEAD state and verification results. `word-host-evidence` remains pending (ADR-0051).

## Checks run (original snapshot)

| Check | Result |
| --- | --- |
| `tsc`, `eslint`, `size:check`, `format`, `docs:validate`, `skills:validate` | Pass |
| `build`, `build:check` | Pass; initial entry 633 KiB |
| Tests, in shards | 5,088 pass, 2 fail: both 30 s timeouts in `tests/unit/scripts/unifiedDebug.test.ts` (host tooling) in this sandbox |
| Coverage gate, Word host, live model | Not run |

At review time the tests passed because no fixture covered the inputs below. Every fix now has a regression test (see the resolution notes).

## Critical: a correction changes the meaning

All reproduced with the default profile.

| # | Input → result | Cause and fix | Where |
| --- | --- | --- | --- |
| C1 | `£5m`, `£2m` beside spaced metres → `£5 m`, `£2 m` (money rewritten as metres). The planned change has `approvalRequired: false`, `risk: "none"` | The unit pattern ignores a preceding currency symbol. Exclude `number+m` after a currency symbol or code | `rules/variants/unitLexicon.ts:162–175` |
| C2 | `6m float` (months) → `6 m float` | Bare `m` is assumed to be metres. Treat unspaced `m` as ambiguous (manual only) without clear length context | same |
| C3 | `BS 8110-2` → `BS 8110–2` when en-dash ranges dominate | `RANGE_PATTERN` accepts standard numbers. Skip after `BS`, `EN`, `ISO` and similar, and for part suffixes | `rules/variants/numberDateText.ts:45` |
| C4 | `BS 5628-1`, `0161 496-0000`, `2024-117`, `2024-08-09` → en dash, **batch-approvable** (ISO date not batch) | Same class of fault in the policy rule. This rule predates these batches | `rules/language.ts:1231` |
| C5 | `Color Matters Ltd` at sentence start → `Colour Matters Ltd` | The proper-name exemption skips sentence-initial words. Also exempt a capitalised run ending in `Ltd`, `LLP`, `Inc`, `plc` | `rules/variants/exemptions.ts:136` |

### Current resolution: critical

All five critical findings were resolved in `0287570` (`fix(rules): stop misreading currency, units, identifiers and names`).

- **C1 — Resolved in `0287570`.** `UNIT_SCANNER` skips a measurement preceded by a currency symbol or code (`£5m`, `GBP 5m`, `USD 2m`), so currency amounts never enter the metre family. Test: `tests/unit/rules/variants/unitVariants.test.ts` — "does not read currency amounts with a trailing m as metre measurements".
- **C2 — Resolved in `0287570`.** Unspaced bare `m` is skipped unless adjacent explicit length context exists (`wall`, `long`, `wide`, an `x` dimension, ...); `6m float` stays silent while `6m wide` still reports `6m` → `6 m` with `groupKey: "units:metre:spacing"`. Tests: `tests/unit/rules/variants/unitVariants.test.ts` — "leaves an ambiguous unspaced bare m out of spacing findings", "still reports an unspaced bare m when length context is explicit".
- **C3 — Resolved in `0287570`.** The numbers variant scanner calls the shared `isIdentifierRangeContext` guard before emitting a range, suppressing standards (`BS 8110-2`), phone numbers (`0161 496-0000`) and part identifiers (`2024-117`) in the variant family. Tests: `tests/unit/rules/variants/numberDateVariants.test.ts` — "skips standard part numbers, phone numbers and part identifiers as ranges"; `tests/unit/shared/utils/rangeContext.test.ts`.
- **C4 — Resolved (fully) in `0287570`.** The policy range rule (`findNumberIssues` in `src/rules/language.ts`) uses the same `isIdentifierRangeContext` guard: standards (`BS 5628-1`), phone numbers (`0161 496-0000`) and part identifiers (`2024-117`) are suppressed as non-ranges (decision recorded in `0287570`: suppress non-ranges rather than report them uncorrectable). `2024-08-09` keeps the existing `partOfChain` behaviour — two range findings, `correctionAvailable: false`, no `safeBatchKey`. An ordinary range beside guarded identifiers still corrects. Tests: `tests/unit/rules/rangeIdentifiers.test.ts`.
- **C5 — Resolved in `0287570`.** The proper-name context check now exempts a sentence-initial capitalised organisation run ending in a company suffix (`Ltd`, `LLP`, `Inc`, `plc`, ...), so `Color Matters Ltd` emits no spelling finding and no safe batch key; a genuine `color`/`colour` mix still reports and keeps its `safeBatchKey`. Tests: `tests/unit/rules/variants/exemptions.test.ts`, `tests/unit/rules/variants/spelling/findSpellingVariants.test.ts`.

## High

| # | Problem | Fix |
| --- | --- | --- |
| H1 | `10 per cent` → `10 %` (stray space) when the document writes `5%` | `renderPercent` keeps the word form's space. For `%`, use the dominant spacing (`numberDateVariants.ts:114`) |
| H2 | The range family ignores the profile. `10–12` is told to become `10-12` as an "internal inconsistency" while the profile mandates en dash. Reviewed-plan D5 (`plans/toneforge-three-engine-implementation-plan-reviewed.md:348`) requires `profile_conflict` | Give the adapter the profile's mandated form |
| H3 | Rules give opposing advice on dashes: hyphen → en dash (policy), en dash → hyphen (variant), and `enDashSpacing` targets the same dash the variant rule rewrites | Fix H2, then keep one finding per range, with policy first |

### Current resolution: high

All three high findings were resolved in `d1929c9` (`fix(rules): align range and percent variants with the profile`), which also added this document to `.prettierignore`.

- **H1 — Resolved in `d1929c9`.** `renderPercent` renders `%` with the document's strict dominant percentage-symbol spacing (`numberRenderContext` supplies `VariantRenderContext.percentSpacing` to both findings and resolutions; `VariantFamilyAdapter.render` / `renderContext` carry it). `10 per cent` becomes `10%` when `%` is unspaced-dominant and `10 %` when it is spaced-dominant. Existing-test nuance: `tests/unit/rules/variants/numberDateVariants.test.ts` previously asserted the buggy `70 %` and was corrected to `70%`; it now covers the `5%, 6% and 10 per cent` regression (`expected: "10%"`), the spaced-dominant case (`expected: "10 %"`) and a resolution rendered with dominant spacing (`buildResolution(..., "follow_document", ...)`).
- **H2 — Resolved in `d1929c9`.** `numbersExpectation` is wired to `NUMBER_DATE_ADAPTER.profileExpectation` and maps the resolved `language.numbers.rangeStyle` (`enDash` / `hyphen` / `to`) to a single profile expectation. Rule-body scope is included: `findNumberVariantIssues` / `internalFindings` skip any group whose expectation is `single`, so the policy rule owns off-profile occurrences and no internal-inconsistency finding opposes the profile, per reviewed-plan D5 (`plans/toneforge-three-engine-implementation-plan-reviewed.md:348`). A hyphen-dominant document under an en-dash profile groups as `profile_conflict`, emits no `language/variantNumbers` finding, and plans only the two policy range changes. Profile-free runs and non-range groups stay `silent` (profile-free silence follows `115f2da`). Tests: `tests/unit/rules/variants/numberDateVariants.test.ts` — "exposes the profile's range form as a single expectation and stays silent for documents", "groups hyphen-dominant ranges as profile_conflict and leaves range findings to policy", "reports minority range notation when the document is the only owner".
- **H3 — Resolved in `d1929c9`.** Numeric range dashes are owned by the range rules: `isNumericRangeDash` (shared `src/shared/utils/rangeContext.ts`) makes `checkEnDashSpacing` skip digit–digit en dashes with optional horizontal spaces, so `typography.enDashSpacing` no longer targets a range dash the variant or policy rules rewrite. Combined with the H2 rule-body gate there is one finding per range, with policy first; the profile-conflict test asserts `plan.conflicts` is empty and every planned change belongs to the policy range findings. Tests: `tests/unit/rules/typography.test.ts` (en-dash spacing cases moved to non-numeric `a – b` / `a–b`), `tests/unit/shared/utils/rangeContext.test.ts`, `tests/unit/rules/variants/numberDateVariants.test.ts`.

## Medium: tone measurement (feeds later batches)

| # | Problem | Where |
| --- | --- | --- |
| M1 | `Mr. A. Smith of J. Bloggs Ltd. visited St. Mary's on 3 Jan. 2024.` counts as 4 sentences. Add `St`, `Ltd`, `Jan`–`Dec` and similar | `analysis/structure/sentences.ts:28` |
| M2 | `Part I` and `Appendix I` count as first person | `tone/measure/markerWords.ts:54` |
| M3 | `He is tired` counts as passive (an adjectival `-ed` word after "is"). A heuristic limit: exclude common adjectives or label the count approximate | `tone/measure/passive.ts:33` |
| M4 | `about` and `above` count as hedges; `critical path` counts as evaluative; `can't` is not a contraction; `and` is a connective | Tone lexicons. Addressed in the Batch 35 decisions, revision 3 |

### Current resolution: medium

M1–M3 were resolved in `c3e3c2a` (`fix(analysis): correct sentence, tone and provenance minors`); M4 was resolved earlier by Batch 35 A2 (`ff3253e`, `feat(analysis): map measured features to tone dimensions`).

- **M1 — Resolved in `c3e3c2a`.** `src/analysis/structure/sentences.ts` extends `PROTECTED_ABBREVIATIONS` with `St`, `Ltd`, `Inc`, `LLP`, `plc`, `Prof` and similar, and protects month abbreviations (`Jan`–`Dec`) only in date context (preceded by a day number or followed by a digit). `Mr. A. Smith of J. Bloggs Ltd. visited St. Mary's on 3 Jan. 2024.` is one sentence, while `The hearing was on 3 Feb. 2024. Next.`, `The report may. Next.` and `The report was issued in Jan. Next.` still split correctly. Tests: `tests/unit/analysis/structure/sentences.test.ts`; `tests/unit/analysis/tone/measure/features.test.ts` — "keeps titles, companies and dates inside one sentence" (`sentenceCount: 1`, `sentenceLengths: [14]`).
- **M2 — Resolved in `c3e3c2a`.** `ROMAN_NUMERAL_LABELS` in `src/analysis/tone/measure/markerWords.ts` and `isRomanNumeralI` in `src/analysis/tone/measure/markers.ts` exclude `I` directly after a label (`Part I`, `Appendix I`) from first-person-singular counts and hits, while a genuine `I wrote the report.` still counts. Tests: `tests/unit/analysis/tone/measure/markers.test.ts`, `tests/unit/analysis/tone/measure/features.test.ts` — "excludes Roman-numeral I labels but counts a genuine first-person I".
- **M3 — Resolved in `c3e3c2a`.** The closed `NON_PARTICIPLE_ED` adjective list in `src/analysis/tone/measure/featureLexicons.ts` was extended (`tired`, `interested`, `bored`, `worried`, `married`, `retired`, ...), so adjectival `-ed` words after `is` are not counted as passive candidates. Tests: `tests/unit/analysis/tone/measure/features.test.ts` — "does not treat adjectival -ed words as passive participles".
- **M4 — Resolved earlier in Batch 35 A2 (`ff3253e`).** `HEDGE_EXCLUDED` (`about`, `above`) in `src/analysis/tone/measure/bands.ts` filters the hedge signal and measured dimensions; `isCriticalPath` excludes `critical` before `path` from evaluative counts and hits; `can't` was added to contractions; sentence-initial connectives are filtered before the hit-span cap. Raw `markers.hedges` still counts `about`/`above` by design (it is the closed-lexicon tally); `hedgeSignalCount` and the measured dimensions exclude them. Tests: `tests/unit/analysis/tone/measure/features.test.ts` — "excludes about/above, critical path and adds can't in the token pass", "counts may/might/could once as hedge signal and never can", "filters excluded hedges before the hit-span cap", "filters sentence-initial connectives before the hit-span cap"; `tests/unit/analysis/tone/measure/markers.test.ts` and the Batch 35 measured-dimension tests. Already recorded in `plans/three-engine-deviations.md` row 35 (A2).

## Low

- Each extracted claim records `extraction.modelId: provider.name` (the provider, not the model): `extraction/batchExtractor.ts:229`.

### Current resolution: low

- **L1 — Resolved in `c3e3c2a`.** Extraction provenance records the producing model id, never the provider name: `batchRunner.ts` derives it from the response model (falling back to the request model, then `unknown`), caches `{ response, modelId }` so a cache hit preserves the original model, and `batchExtractor.ts` sets `extraction.modelId` from that outcome. Tests: `tests/unit/analysis/consistency/extraction/batchExtractor.test.ts` — "records the producing model rather than the provider name", "falls back to the request model when the response names no model"; `tests/unit/analysis/consistency/extraction/cache.test.ts` (cached claims keep `model-a`).

## What looks good

- External references ("Section 5 of the … Act", "Figure 3 of Approved Document A") are not flagged as broken, and a missing appendix is.
- `World Health Organization` and `Department of Labor` are correctly exempt.
- Concurrent extraction keeps batch order, and the cache key includes prompt and schema versions, provider and model.
- Changes carry an expected-text precondition.

## Fix order (historical)

C1–C3 and C5, then C4, H1–H3, M1–M3. Until C1–C4 are fixed, **do not apply unit, range or spelling corrections to a real report** without checking each one.

Status: completed — C1–C5 in `0287570` (C4 together with C1–C3/C5), H1–H3 in `d1929c9`, M1–M3 and L1 in `c3e3c2a`. The caution applied to the original snapshot only; all listed findings are resolved at current HEAD. M4 was already resolved before this remediation and needed no separate fix.

## Remediation summary

Original review snapshot: `8e5709f..9eb1901`. Findings were fixed after that snapshot in:

| Commit | Message | Findings |
| --- | --- | --- |
| `0287570` | `fix(rules): stop misreading currency, units, identifiers and names` | C1–C5 |
| `d1929c9` | `fix(rules): align range and percent variants with the profile` | H1–H3; adds this document to `.prettierignore` |
| `c3e3c2a` | `fix(analysis): correct sentence, tone and provenance minors` | M1–M3, L1 |

M4 was resolved earlier in `ff3253e` (Batch 35 A2). Related branch commits between the review snapshot and the remediation commits: `115f2da`, `de9f552`, `d848bcd`, `ec18eb9`, `cf64b73`; they touched adjacent review paths (profile-free expectations, profile adoption and extraction retry abort, workspace routing, legacy-page retirement, strict observed-value fields) and are listed for traceability. Only `115f2da` (profile-free silence, referenced by H2) and `ff3253e` (M4) are directly referenced by a resolution above.

State at the time of this update: HEAD is `c3e3c2a` before this document's own docs commit; the working tree contained only this untracked document. The remediation commits above did not include it; this document is committed next as a docs commit.

Current verification (at `c3e3c2a`, unchanged by a docs-only commit): `npm run verify` passed every automated stage — 385 test files / 5,138 tests; coverage 94.79% statements and lines, 84.44% branches, 96.78% functions. `word-host-evidence` remains pending (ADR-0051). No new plan deviations were recorded; M4 is already in `plans/three-engine-deviations.md` row 35 (A2).

## Not covered

Task-pane interaction flows beyond their tests, state migration beyond its tests, peer formatting consistency, citation and abbreviation rendering, and structure offsets on truncated documents.
