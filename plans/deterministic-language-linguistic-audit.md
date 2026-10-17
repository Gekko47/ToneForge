# Deterministic Language & Mechanics — Linguistic Audit and Remediation Plan

Status: audit complete; remediation not started.
Scope: the language and language-mechanics rules in
[`src/rules/language.ts`](src/rules/language.ts:1),
`src/rules/houseStyle.ts`,
[`src/rules/typography.ts`](src/rules/typography.ts:1), as registered in
[`src/analysis/deterministic/ruleRegistry.ts`](src/analysis/deterministic/ruleRegistry.ts:414),
against [`StyleProfile.ts`](src/core/domain/StyleProfile.ts:396), planned by
[`deterministicChanges.ts`](src/changes/deterministicChanges.ts:398) and
presented by the findings pane.

This is the single source of truth. It merges the earlier linguistic audit, the
Word-overlap revision, and the correction-coverage review.

---

## 1. Premise

1. **24 registered rules, not 23.** language 8, typography 6, formatting 7,
   structure 1, integrity 2. [`typography/ellipsis`](src/analysis/deterministic/ruleRegistry.ts:438)
   is a rule of its own, separate from `typography/quotes`.
2. **No style preset system exists.** A search for `preset`/`PRESET` in `src/`
   returns nothing; there is one canonical
   [`StyleProfile`](src/core/domain/StyleProfile.ts:743). A "preset" is a field
   default.
3. **Word runs alongside these rules.** Microsoft Word's built-in spelling and
   grammar proofing is always active, so the scope excludes anything it covers
   reliably (§3).

---

## 2. Word-overlap policy

Word's baseline proofing reliably covers: spelling and typos; standard
sentence-initial capitalisation; grammar (agreement, frequently-confused words,
comma usage and the serial comma, comma splices, punctuation with quotes);
apostrophe use in contractions and possessives; mixed spelling variants (a US
dictionary flags `colour`); and typing-time AutoCorrect (straight → smart
quotes, `--` → em dash, `...` → ellipsis).

**Policy.** A check is **removed** when Word covers it reliably; **de-scoped**
when Word covers it only under an opt-in setting, with the residual value
stated; and **retained** only when it delivers a house-deterministic result Word
cannot express — house-defined terms and lists, configurable conventions,
existing-text corrections, and document-level structural facts.

**The decisive line: correctness vs house convention.** Word answers "is this
English correct?"; ToneForge answers "does this match *this house's* declared
convention, deterministically and appliably, on the text that already exists?"

---

## 3. Rule inventory and Word verdict

| # | ruleId | group | headline category | profile fields read | correctable | Word verdict |
|---|--------|-------|-------------------|---------------------|-------------|--------------|
| 1 | `language/terminology` | language | `language.terminology.preferred` | `terminology`, `legacyPreferredTerminology`, `requiredTerms` | mixed | Keep |
| 2 | `language/banned` | language | `language.bannedTerm` | `bannedTerms` | yes | Keep, rename cat. (E4) |
| 3 | `language/legacyTitleCase` | language | `houseStyle.capitalization.titleCase` | `houseStyle.capitalization.titleCaseWords` | yes | Merge (E7) |
| 4 | `language/capitalisation` | language | `language.capitalisation.sentenceCase` | `sentenceCase`, `properNouns`, `prohibitedCapitalised`, `headingCase` | yes | Remove `.sentenceCase` (E9) |
| 5 | `language/abbreviations` | language | `language.abbreviation.prohibited` | `approved`, `preferredExpanded`, `requireFirstUseExpansion`, `prohibitedVariants` | yes | Keep |
| 6 | `language/dates` | language | `language.date.ambiguous` | `dates.formats`, `dates.requireUnambiguous`, `locale` | no | Keep (split, C6) |
| 7 | `language/currency` | language | `language.currency.representation` | `representation`, `symbolSpacing`, `magnitude` | mixed | Keep, widen (E5) |
| 8 | `language/units` | language | `language.unit.spacing` | `valueSpacing`, `capitalisation`, `symbols` | yes | Keep, plurals (E2) |
| 9 | `typography/dashes` | typography | `typography.emDash` | `emDash`, `enDashSpacing` | yes | Keep |
| 10 | `typography/quotes` | typography | `typography.doubleQuotes` | `doubleQuotes`, `singleQuotes`, `apostrophes` | yes | Keep (form) |
| 11 | `typography/ellipsis` | typography | `typography.ellipsis` | `ellipsis` | yes | Keep |
| 12 | `typography/numbers` | typography | `typography.decimalSeparator` | separators + `language.numbers.*` | mixed | Split (E6) |
| 13 | `typography/whitespace` | typography | `typography.whitespace` | `normaliseWhitespace`, `flagTabs`, `nonBreakingSpace` | yes | Keep |
| 14 | `typography/punctuation` | typography | `typography.punctuation` | `slashSpacing`, `spaceBeforeParenthesis`, `spaceAfterHyphen` | yes | Keep (opt-in) |
| 15 | `formatting/body` | formatting | `formatting.bodyStyle` | `formatting.bodyStyle` … | mixed | Out of scope |
| 16 | `formatting/headings` | formatting | `formatting.headingStyle` | `formatting.headings`, `structure.maxHeadingLevel` | yes | Out of scope |
| 17 | `formatting/direct` | formatting | `formatting.directFormatting` | `formatting.bodyStyle` | no | Out of scope |
| 18 | `formatting/lists` | formatting | `formatting.listLevel` | `formatting.lists` | yes | Out of scope |
| 19 | `formatting/tables` | formatting | `formatting.tableStyle` | `formatting.tables` | no | Out of scope |
| 20 | `formatting/page` | formatting | `formatting.pageSetup` | `formatting.page` | no | Out of scope |
| 21 | `formatting/headersFooters` | formatting | `formatting.headerFooter` | `formatting.headersFooters` | no | Out of scope |
| 22 | `structure/headingHierarchy` | structure | `formatting.headingHierarchy` | `allowSkippedHeadingLevels`, `maxHeadingLevel` | no | Keep, rename cat. (E8) |
| 23 | `integrity/emptyHeading` | integrity | `formatting.emptyHeading` | `reportEmptyHeadings` | no | Out of scope |
| 24 | `integrity/unknownStyle` | integrity | `formatting.unknownStyle` | `reportUnknownStyles` | no | Out of scope |

**Namespace contradictions to fix:** row 3 (language rule, `houseStyle.*`
category), row 12 (typography rule, `language.number.*` categories), row 22
(structure rule, `formatting.*` category), and `language.bannedTerm` breaking
the `language.terminology.*` namespace.

---

## 4. Duplicates and overlaps

- **D1 — `language/legacyTitleCase` duplicates `language/capitalisation.properNouns`.**
  `checkTitleCaseWords()` and the `properNouns`
  branch of [`findCapitalisationIssues()`](src/rules/language.ts:685) perform the
  same operation: capitalise a listed word wherever it appears. They also collide
  with `headingCase: "title"` over one character. `houseStyle` exists solely to
  host this field. The distinction is naming, not behaviour. **Merge** (E7).
- **D2 — `typography/numbers` carries the `language.number.*` namespace.**
  Four of its six categories are language mechanics driven by `language.numbers.*`,
  so a `language.number.range` finding reports `ruleId: "typography/numbers"`
  while its category and path say `language`. **Split** (E6).
- **D3 — `language/terminology` and `language/banned` are one operation split for
  approval safety.** Correct, but the third sibling's category `language.bannedTerm`
  breaks the namespace. **Rename** (E4).
- **D4 — `headingCase` vs `sentenceCase`.** Resolved by §5 R1: with
  `sentenceCase` removed, the only capitalisation owners are `headingCase`
  (headings), `properNouns` and `prohibitedCapitalised` (house lists).

---

## 5. Removals and de-scopes (Word rationale)

- **R1 — remove `language.capitalisation.sentenceCase` (body prose).** Sentence
  initial capitalisation is a core Word grammar rule applied everywhere, and the
  ToneForge copy false-positives on `e.g.`, `i.e.`, `Fig.` and initials. Keeping
  it is a worse copy of a rule Word runs reliably. Remove the check, the field,
  its category, its registry path and its UI toggle, with a state migration
  (E9). `headingCase: "sentence"` survives — heading case is a house convention
  Word does not enforce.
- **R2 — remove proposed apostrophe-usage rule.** `it's`/`its` and `1990's` are
  Word's grammar and frequently-confused-words territory. Retain only
  [`typography/quotes`](src/rules/typography.ts:326) apostrophe *form*, which
  Word converts only while typing.
- **R3 — remove proposed variant-consistency rule.** With the proofing language
  set, Word flags the foreign variant as a misspelling. Re-adding a curated set
  restores the US/UK table deleted for duplicating Word.
- **R4 — de-scope proposed serial-comma rule.** Word's grammar settings include
  comma usage and the serial comma. Revisit only if bulk, appliable
  serial-comma correction is needed, which Word will not do across a document.
- **R5 — confirm spelling/typo detection stays de-scoped**, consistent with the
  excused [`houseStyle.spellingVariant`](src/core/domain/StyleProfile.ts:685) in
  [`METADATA_ONLY_PROFILE_PATHS`](src/analysis/deterministic/ruleRegistry.ts:299).

**Retained despite partial overlap.** `properNouns` and `prohibitedCapitalised`
are kept for **house-defined terms only** — Word cannot know them. The
typographic AutoCorrect overlaps (`dashes`, quote/apostrophe *form*, `ellipsis`)
are kept because AutoCorrect acts only while typing and leaves existing text
untouched.

---

## 6. Correction replacement coverage

Every surfaced finding must carry a usable correction or be explicitly
report-only with a reason, per [`planDeterministicChange()`](src/changes/deterministicChanges.ts:398).

### 6.1 Coverage matrix

| Category | `correctionAvailable` | Planner path | Usable? |
|---|---|---|---|
| `typography.emDash` | true | message-parse | yes, fragile (G1) |
| `typography.enDashSpacing` | true | message-parse | **tight case is a no-op (G2)** |
| `typography.doubleQuotes` | true | message-parse | **wrong glyph for opening quote (G3)** |
| `typography.singleQuotes` | true | message-parse | **same as G3** |
| `typography.apostrophes` | true | message-parse | yes, fragile (G1) |
| `typography.decimalSeparator` | true | message-parse | yes, fragile (G1) |
| `typography.thousandsSeparator` | true | message-parse | yes, fragile (G1) |
| `typography.ellipsis` | true | message-parse | yes, fragile (G1) |
| `typography.whitespace` | true | message-parse | yes, fragile (G1) |
| `typography.punctuation` | true | `expected` | yes |
| `language.terminology.preferred` | true | `expected` | yes |
| `language.terminology.missing` | false | report-only | **no reason (G4)** |
| `language.bannedTerm` | true | delete | yes |
| `language.capitalisation.headingCase` | mixed | `expected` | yes when true; **no reason in sentence mode (G4)** |
| `language.capitalisation.properNoun` | true | `expected` | yes |
| `language.capitalisation.prohibited` | true | `expected` | yes |
| ~~`language.capitalisation.sentenceCase`~~ | ~~true~~ | — | struck — removed under R1/E9 |
| `language.abbreviation.prohibited` | conditional | `expected` | yes when approved; **no reason otherwise (G4)** |
| `language.abbreviation.firstUse` | true | `expected` | yes |
| `language.abbreviation.preferredExpanded` | true | `expected` | yes |
| `language.number.percentageSpacing` | true | `expected` | yes |
| `language.number.spelling` | false | report-only | **no reason (G4)** |
| `language.number.range` | conditional | `expected` | yes when not chained/to; **no reason otherwise (G4)** |
| `language.number.negative` | true | `expected` | yes |
| `language.currency.representation` | false | report-only | **no reason (G4)** |
| `language.currency.spacing` | true | `expected` | yes for symbols; **not checked for codes (G5)** |
| `language.currency.magnitude` | false | report-only | **no reason (G4)** |
| `language.unit.spacing` | true | `expected` | yes |
| `language.unit.capitalisation` | true | `expected` | yes |
| `language.unit.preferredSymbol` | true | `expected` | yes |
| `language.date.ambiguous` | false | report-only | **no reason (G4)** |
| `language.date.format` | false | report-only | **correctable subset not offered (G6)** |
| `language.abbreviation.punctuation` | true | `expected` | yes (A3) |
| `language.time.spacing` | true | `expected` | yes (A4) |
| `language.time.meridiemCase` | true | `expected` | yes (A4) |
| `language.time.format` | false | report-only | yes, with a reason (A4) |
| `language.delimiterPairing` | false | report-only | yes, with a reason (A8) |
| `language.listPunctuation` | false | report-only | yes, with a reason (A10) |
| `houseStyle.capitalization.titleCase` | true | `expected` | merged (E7) |

The `(G1)`–`(G6)` annotations record each gap **as the audit found it**; the
workstream in §10 that closed it carries the fix, and §10.4 is the acceptance
list. The A-series rows are the additions the same section authorises, wired end
to end before they shipped. The removals and de-scopes (R1–R5, E7, E9) are
recorded in [`docs/decision-log.md`](../docs/decision-log.md) (ADR-0154) so a
future reader does not re-add them.

### 6.2 Gaps with root cause

- **G1 — every `typography/*` finding omits `expected` (absent suggestion
  field, systemic).** [`makeFinding()`](src/rules/typography.ts:96) sets
  `expected` only when the site passes it, and no typography site does; the
  planner re-parses the human `message` in
  [`typographyReplacement()`](src/changes/deterministicChanges.ts:335). A reworded
  message returns `null`, so the finding surfaces with a disabled Approve and no
  reason. Fix: C1.
- **G2 — `typography.enDashSpacing` tight correction is a no-op (range excludes
  the text to remove).** Range is the dash alone; the correction is meant to
  remove the surrounding spaces, so replacing the dash changes nothing. Fix: C2.
- **G3 — quote direction wrong (a single-character match cannot know open vs
  close).** The curly correction returns the closing glyph for every straight
  quote, so `"hello"` → `”hello”`. Fix: C1 (site computes the glyph by parity).
- **G4 — report-only findings carry no `correctionReason` (intentional
  report-only not annotated).** The schema field exists
  ([`Finding.ts`](src/core/domain/Finding.ts:203)) but language findings never
  set it. Fix: C3.
- **G5 — `language.currency.spacing` ignores the `code` representation
  (unhandled textual variant).** The marker is symbol-only, so `GBP100` gets no
  finding. Fix: C4 (optional).
- **G6 — `language.date.format` offers no correction even when the field order
  is known (report-only applied category-wide).** Only `numeric` is genuinely
  undecidable; `dmy`, `mdy`, `year-first` and `day-month-year` have known field
  order and could be rewritten. Fix: C6.
- **G7 — the pane's report-only sentence asserts a host limitation that is
  usually false (one fallback string for every cause).** See §6.4. Fix: C3 + C7.

### 6.3 Which report-only findings need the UI revision

The pane's [`unapprovableReason()`](src/taskpane/approvalControls.ts:170) uses
`deterministic.correctionReason` when present and otherwise the fallback
**"Detected, but ToneForge cannot safely correct this property in this Word
host."**

**Need C3 — 9 language categories, all from
[`makeFinding()`](src/rules/language.ts:175), which has no `correctionReason`
parameter:**

| Category | Rule | Kind | True reason to state |
|---|---|---|---|
| `language.date.ambiguous` | `language/dates` | always | day/month order cannot be resolved without guessing |
| `language.date.format` | `language/dates` | always (conditional under C6) | shape conversion would guess the field order |
| `language.number.spelling` | `typography/numbers` | always | spelling a numeral out rewrites the author's prose |
| `language.currency.representation` | `language/currency` | always | no symbol ↔ code mapping in the profile |
| `language.currency.magnitude` | `language/currency` | always | abbreviating/expanding changes the figure |
| `language.terminology.missing` | `language/terminology` | always | the term is absent — no text to rewrite |
| `language.capitalisation.headingCase` | `language/capitalisation` | per finding (sentence mode) | lower-casing could destroy a proper noun |
| `language.abbreviation.prohibited` | `language/abbreviations` | per finding (no approved form) | the profile supplies no replacement |
| `language.number.range` | `typography/numbers` | per finding (`to` / chained) | rewriting register or one chained separator would be a guess |

**Already correct — 7 formatting/structure/integrity findings** carry a true
reason from [`analyzer.ts`](src/formatting/analyzer.ts:344):
`formatting.headingHierarchy`, `formatting.directFormatting`,
`formatting.unknownStyle`, `formatting.emptyHeading`, `formatting.tableStyle`,
`formatting.headerFooter`, `formatting.pageSetup`.

**Inverse defect.** The pane suppresses Approve only when
`correctionAvailable === false`. A typography finding advertises `true` but
derives its replacement from the message, so a reworded message leaves a **live
Approve that does nothing**. C1 removes this class; C5 asserts it.

### 6.4 Findings pane presentation

- A `correctionAvailable: false` finding renders **without an Approve button** —
  [`FindingDetail.tsx:182`](src/taskpane/components/FindingDetail.tsx:182) omits
  it rather than disabling it, leaving "Go to text".
- The refusal sentence is [`unapprovableReason()`](src/taskpane/approvalControls.ts:170).
- Because language findings set no reason (G4), every one — a missing term, a
  spelled-out numeral, an ambiguous date, an unmappable code — is shown the
  host-scoped sentence, which is wrong: the obstacle is a semantic decision, an
  absent mapping, or the absence of text, none of which involve the Word host.
- Once C6 lands, the same per-finding flag makes the pane show Approve for the
  field-ordered date findings and the reason only for `numeric`.

---

## 7. Coverage gaps vs quality dimensions

Covered: terminology, prohibited and required terms, house proper nouns and
forbidden capitals, heading case, abbreviations, numbers, dates, currency,
units.

| Dimension | Status |
|---|---|
| Abbreviation punctuation (`eg` vs `e.g.`) | gap — add A3 |
| Time of day | gap — add A4 |
| Unit plurals (`2 kilograms`) | gap — fix E2 |
| Wordiness / plain English | gap — add A1 |
| Redundancy / pleonasm | gap — add A2 |
| Paired-delimiter integrity | gap — add A8 |
| List-item capitalisation / punctuation | gap — add A10 |
| Sentence-initial capitalisation | Word — removed R1 |
| Apostrophe usage | Word — removed R2 |
| Spelling / typos / variant consistency | Word — removed R3, R5 |
| Serial comma | Word — de-scoped R4 |
| Grammar, compound hyphens | Semantic Review / out |

---

## 8. Verdict

**Keep as-is:** `language/terminology`, `language/abbreviations`,
`language/dates`, `language/currency`, `language/units`, `typography/dashes`,
`typography/quotes`, `typography/ellipsis`, `typography/whitespace`,
`typography/punctuation`, `language/capitalisation` (minus `sentenceCase`).

**Keep, correct:** currency sets (E5), unit plurals (E2), terminology/banned
namespace (E4), typography `expected` (C1), en-dash range (C2), pane reason
(C3/C7).

**Split:** `typography/numbers` → `typography/numbers` + `language/numbers`
(E6); `language/dates` → ambiguous (report-only) + format (conditionally
correctable) (C6).

**Remove / merge:** `language/legacyTitleCase` into `properNouns`, retiring
`houseStyle.ts` (E7); `language.capitalisation.sentenceCase` (E9, R1).

**Rename:** `language.bannedTerm` → `language.terminology.banned` (E4);
`formatting.headingHierarchy` → `structure.headingHierarchy` (E8).

**De-scoped by Word:** apostrophe usage (R2), variant consistency (R3), serial
comma (R4), spelling/typos (R5), sentence-initial capitalisation (R1).

---

## 9. Additions (full detail)

- **A1 — wordiness phrase map (seed data under `language.terminology`).**
  `in order to` → `to`; `due to the fact that` → `because`; `at this point in
  time` → `now`; `prior to` → `before`. Delivered as a house-editable seed list,
  not a new rule (GA-2). Word rationale: wordiness is a Microsoft *Editor*
  refinement, not baseline Word proofing, so — unlike the serial comma (R4) —
  it is in scope; the seed list is what the de-scope in R4 did not cover.
- **A2 — redundancy phrase map (seed data under `language/terminology`).**
  `PIN number` → `PIN`; `ATM machine` → `ATM`; `end result` → `result`; `free
  gift` → `gift`. Same disposition and rationale as A1.
- **A3 — `language/abbreviation.punctuation`.** Enforce `e.g.` vs `eg`,
  `i.e.` vs `ie`, `etc.` vs `etc` per a profile preference. Correctable.
- **A4 — `language/time`.** Time-of-day analogue of dates/currency: `9pm` →
  `9 pm`; spacing and am/pm case correctable, 12/24-hour reported only.
- **A8 — `language/delimiterPairing`.** Parity check for unclosed quotes and
  parentheses; report-only.
- **A10 — `language/listPunctuation`.** Minority-vote consistency of list-item
  capitalisation and end punctuation; report-only.

**De-scoped / rejected additions (recorded so they are not re-proposed):**
serial comma (R4), apostrophe usage (R2), variant consistency (R3),
compound-modifier hyphenation and grammar (Semantic Review).

---

## 10. Consolidated remediation workstream

One backlog. Each item: id, change, root cause, acceptance. Order is the
recommended execution order; dependencies noted.

### Workstream A — Correction replacement coverage

| Id | Change | Resolves | Acceptance |
|---|---|---|---|
| **C1** | Set `expected` at every typography call site (site computes the value, including the correct quote glyph by parity); make [`typographyReplacement()`](src/changes/deterministicChanges.ts:335) prefer `finding.expected`, message-parse as fallback. **GA-6 rider:** add a digit-adjacent exclusion to the quote checks — `5'9"` is flagged today because [`isBetweenWordChars`](src/rules/typography.ts:153) tests letters only, and parity would assign it a closing glyph | G1, G3, inverse dead button, GA-6 | every typography finding carries `expected`; planner builds a change for each; a digit-adjacent quote is not treated as a quotation mark |
| **C2** | Widen the `typography.enDashSpacing` range to span the dash and its spaces in **both** directions and set `expected` accordingly (bare en dash for tight, spaced en dash for spaced), so the two branches share one range semantics; **GA-5 rider:** update the existing range assertions in [`typography.test.ts`](tests/unit/rules/typography.test.ts:135) | G2, GA-5 | the tight correction actually removes the spaces; both branches use the same range span; range assertions updated |
| **C3** | Add a `correctionReason` parameter to [`makeFinding()`](src/rules/language.ts:175) and set it on all 9 report-only language categories with the true cause | G4, G7 | every `correctionAvailable: false` finding carries a reason that is not host-scoped |
| **C4** | Extend the `language.currency.spacing` marker to the code list | G5 | `GBP100` is found and corrected to `GBP 100` |
| **C6** | Add a shape formatter for `dmy`/`mdy`/`year-first`/`day-month-year` (preserve the source's separator and year width; `day-month-year` output spells the month); make `language.date.format` conditionally correctable; split `language/dates` so `language.date.ambiguous` stays report-only. **Category-set moves required:** remove `language.date.format` from [`DETERMINISTIC_REPORTED_ONLY_CATEGORIES`](src/changes/deterministicChanges.ts:119), add it to `DETERMINISTIC_CORRECTABLE_CATEGORIES`, add a planner case — moving only one side fails the "never declares a category both correctable and reported-only" invariant | G6 | field-ordered dates carry a `replaceText`; `numeric` stays report-only with a reason; both category sets and the planner agree |
| **C7** | Replace the host-scoped fallback in [`unapprovableReason()`](src/taskpane/approvalControls.ts:170) with a neutral fallback that does not assert a host limitation. **GA-9 rider:** reword the `actionable === false` sibling branch ([`approvalControls.ts:171`](src/taskpane/approvalControls.ts:171)) with the same neutrality, and update the tests asserting the current fallback string (in C5) | G7, GA-9 | a report-only language finding shows its specific reason; both fallback branches are neutral; fallback-string tests updated |
| **C5** | Targeted verification tests (depends on C1–C4, C6, C7) | — | see §10.4 |

Dependency: C1 before C5; C3 before C5; C6 before the date-related C5 cases.

### Workstream B — Correctness on retained rules

| Id | Change | Acceptance |
|---|---|---|
| **E2** | Optional trailing `s`/`es` on declared unit names in [`findUnitIssues()`](src/rules/language.ts:1591) | `5 kilograms` → `5 kg`; `3 metres` → `3 m` |
| **E3** | One precedence: `headingCase` wins in headings, so `prohibitedCapitalised` skips heading paragraphs exactly as it skips sentence starts ([`language.ts:732`](src/rules/language.ts:732)) — the concrete mechanism (GA-7) | two lists cannot contradict on one character |
| **E4** | Rename category `language.bannedTerm` → `language.terminology.banned` | ruleId stays `language/banned`; registry/planner/tests updated |
| **E5** | Widen [`CURRENCY_CODES`](src/rules/language.ts:1496) (`INR`, `CNY`, `BRL`, `ZAR`, `KRW`, …) and symbol glyphs (`₹`, `₩`, `R$`). **GA-8 rider:** build the representation regex ([`language.ts:1357`](src/rules/language.ts:1357)) from the same constant, so the two hand-maintained copies cannot diverge | codes and glyphs are recognised; one source for the code list |

### Workstream C — Structural cleanups

| Id | Change | Acceptance |
|---|---|---|
| **E6** | New `language/numbers` rule owns `language.number.*` + `language.numbers.*`; `typography/numbers` keeps the two separators | `ruleId`, category and path agree; registry invariants hold |
| **E7** | Migrate `titleCaseWords` into `properNouns`; keep the legacy field readable for migration; delete the rule, `houseStyle.ts` and the `houseStyle.capitalization.titleCase` category. **Keep the `houseStyle` section** — [`HouseStyleSchema`](src/core/domain/StyleProfile.ts:685) also holds `spellingVariant`, which R5 preserves as excused metadata and [`ProfileEditor.tsx`](src/taskpane/components/ProfileEditor.tsx:130) still edits. Consumers to update: [`resolveHouseStyle`](src/core/domain/ResolvedPolicy.ts:96), the versioning label ([`versioning.ts`](src/style/versioning.ts:149)), the incremental special-case ([`incrementalCoordinator.ts`](src/analysis/incrementalCoordinator.ts:88)), the governance source map ([`GovernanceProfile.ts`](src/core/domain/GovernanceProfile.ts:469)), and the planner case ([`deterministicChanges.ts`](src/changes/deterministicChanges.ts:490)) | no `houseStyle.*` *category*; `spellingVariant` still parses, edits and stays excused; existing findings still produced from `properNouns` |
| **E8** | Rename category `formatting.headingHierarchy` → `structure.headingHierarchy` | structure rule carries a structure namespace |
| **E9** | Remove the `capitalisation.sentenceCase` check, field, category, registry path and UI toggle. **No state migration:** a profile-field removal is not a state-schema change — persisted profiles re-parse through `StyleProfileSchema`, which strips the removed key (`CURRENT_STATE_VERSION` is 15, [`migration.ts`](src/core/state/migration.ts:34), and a version bump is reserved for state-shape changes). Removal sites: the check ([`language.ts`](src/rules/language.ts:754)), the field ([`StyleProfile.ts`](src/core/domain/StyleProfile.ts:185)), `CAPITALISATION_CATEGORIES`, the registry `emits`/`profilePaths`, the planner case, `DETERMINISTIC_CORRECTABLE_CATEGORIES`, the UI toggle, and the tests | field gone everywhere; old persisted profiles still parse; profile audit updated |

### Workstream D — Word-distinct additions

Every addition is wired end to end or it does not ship: a Zod field in
[`LanguageConventionProfileSchema`](src/core/domain/StyleProfile.ts:396), a
`PROFILE_FIELD_PATHS` entry, a registry rule (`emits == [category,
...filterCategories]`), a planner case or a
`DETERMINISTIC_REPORTED_ONLY_CATEGORIES` entry, and an editor control in
`DeterministicStyleSections.tsx`.

| Id | Change | Wiring |
|---|---|---|
| **A1** | Wordiness phrase map — **house-editable seed under `language.terminology`, not a new rule** (a built-in pack has no profile field for the registry to declare, and a house-editable map is what `language.terminology` already is) | seed data + docs; no schema/registry change |
| **A2** | Redundancy phrase map — same disposition as A1 | seed data + docs |
| **A3** | `language/abbreviation.punctuation` | `abbreviations.punctuation` field; registry entry on `language/abbreviations`; planner case; editor control |
| **A4** | `language/time` | `language.time` section (spacing, am/pm case, format); registry rule; spacing/case correctable, format report-only; editor controls |
| **A8** | `language/delimiterPairing` | no profile field (always on); registry rule; category in `DETERMINISTIC_REPORTED_ONLY_CATEGORIES` with a reason |
| **A10** | `language/listPunctuation` | `language.lists` toggle; registry rule; report-only category with a reason |

### Workstream E — Governance and verification

| Id | Change |
|---|---|
| **GOV-1** | Record ADRs for the Word de-scopes R1–R5 and the removals (E7, E9), so a future reader does not re-add them |
| **GOV-2** | Update registry invariants (`emits == [category, ...filterCategories]`; every reported category owned by a rule) in [`ruleRegistry.test.ts`](tests/unit/analysis/deterministic/ruleRegistry.test.ts:159) and [`deterministicChanges.test.ts`](tests/unit/changes/deterministicChanges.test.ts:91) |
| **GOV-3** | Update [`profileBehaviour.test.ts`](tests/unit/analysis/deterministic/profileBehaviour.test.ts:99) for the removed `sentenceCase` field |
| **V1** | Run `npm run verify` in full |

### §10.4 Verification (C5 detail)

- Every typography finding carries `expected`.
- The planner produces a change for each correctable category.
- Every `correctionAvailable: false` finding carries a non-host-scoped
  `correctionReason`.
- The en-dash tight correction changes the text.
- The pane shows a specific reason for a report-only language finding.
- `npm run verify` (typecheck → lint → format → test → build → manifest) is
  green.

---

## 11. Net effect

Removed: `language/capitalisation.sentenceCase` (R1/E9) and the merged
`language/legacyTitleCase` (E7). De-scoped with rationale: apostrophe usage
(R2), variant consistency (R3), serial comma (R4), spelling/typos (R5). Split:
`typography/numbers` (E6) and `language/dates` (C6). Coverage closed: every
surfaced finding now either carries a usable correction or states, in the pane,
a true reason it does not (C1–C4, C6, C7). Retained with house-deterministic
value: terminology, banned terms, proper nouns and forbidden capitals, heading
case, abbreviations, numbers, dates, time, currency and units, plus the
configurable typographic form rules. The rule set shrinks where Word already
answers the question and grows only where it cannot.

---

## 12. Evidence appendix — code verification

The v2 gap analysis is integrated into the workstreams above; nothing is a
separate backlog. GA-1 is a rider on E7, GA-2 on A1/A2 and the Workstream D
wiring, GA-3 on C6, GA-4 on E9, GA-5 on C2, GA-6 on C1, GA-7 on E3, GA-8 on E5,
GA-9 on C7, GA-10 on A1/A2, GA-11 on §6.1. This appendix keeps only the
code-confirmation evidence that justifies them.

| Claim | Verified at |
|---|---|
| G1 — only 3 of ~15 typography sites set `expected` | [`typography.ts:588`](src/rules/typography.ts:588), `:681`, `:714` |
| G2 — the tight en-dash range is the dash alone | [`typography.ts:227`](src/rules/typography.ts:227) |
| G3 — the closing quote glyph is returned unconditionally | [`deterministicChanges.ts:354`](src/changes/deterministicChanges.ts:354) |
| G4 — `makeFinding` has no `correctionReason` parameter | [`language.ts:175`](src/rules/language.ts:175) |
| G7 — the host-scoped fallback | [`approvalControls.ts:178`](src/taskpane/approvalControls.ts:178) |
| The 7 formatting report-only categories all carry reasons | [`analyzer.ts:344`](src/formatting/analyzer.ts:344) |
| 24 registered rules | [`ruleRegistry.ts:414`](src/analysis/deterministic/ruleRegistry.ts:414) |
| E7 blast radius — `HouseStyleSchema` also holds `spellingVariant` | [`StyleProfile.ts:685`](src/core/domain/StyleProfile.ts:685) |
| E7 consumers — resolver, versioning, incremental, governance, planner | [`ResolvedPolicy.ts:96`](src/core/domain/ResolvedPolicy.ts:96), [`versioning.ts:149`](src/style/versioning.ts:149), [`incrementalCoordinator.ts:88`](src/analysis/incrementalCoordinator.ts:88), [`GovernanceProfile.ts:469`](src/core/domain/GovernanceProfile.ts:469), [`deterministicChanges.ts:490`](src/changes/deterministicChanges.ts:490) |
| E9 — no state migration needed; version is 15, reserved for state-shape changes | [`migration.ts:34`](src/core/state/migration.ts:34) |
