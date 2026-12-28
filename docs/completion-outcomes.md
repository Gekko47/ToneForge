# ToneForge completion outcomes

What must be true before ToneForge is finished, from how the engines behave to how easy the add-in is to use, and how
each point is proved.

This file sets the bar. [`ROADMAP.md`](../ROADMAP.md) holds the current status and wins if the two differ. The "Today"
columns are a snapshot of commit `6ca2a73`, taken on 2026-12-26, except where step 1 of the [order of work](#order-of-work)
changed them.

**Contents:** [Purpose](#purpose) · [How completion is decided](#how-completion-is-decided) · [Style](#style) ·
[Tone](#tone) · [Substance](#substance) · [Reading the whole report](#reading-the-whole-report) ·
[Engines together](#engines-together-and-safe-changes) · [AI](#ai) · [Results on screen](#engine-results-on-screen) ·
[Interface](#interface) · [Performance, privacy and release](#performance-privacy-and-release) ·
[Not included](#not-included) · [Order of work](#order-of-work) · [Open decisions](#open-decisions) · [Sources](#sources)

## Purpose

ToneForge checks a Word document in three ways and helps its author correct what they agree with.

| Engine        | Question           | Finished means                                                                                                                |
| ------------- | ------------------ | ----------------------------------------------------------------------------------------------------------------------------- |
| **Style**     | How is it written? | Words, capitals, abbreviations and similar conventions are uniform. Found by fixed rules, with no AI                          |
| **Tone**      | How does it sound? | Tone suits each part of the document and does not swing between paragraphs. Oddities are shown so the author can correct them |
| **Substance** | What does it say?  | The facts written in the document agree with each other throughout. It never checks them against the outside world            |

**Main focus: expert reports for legal proceedings.** They set the priorities, the test documents and the wording
standard. Other documents still work, but do not decide whether the project is complete.

## How completion is decided

- The project is complete when every outcome here is **Met**, with its proof recorded. There is no average and no overall
  score. Dropping an outcome needs the owner's recorded decision.
- Each outcome has a pass test: what is run, and the result that counts. It becomes Met only when that test has run and
  the date, commit, documents, AI model, result and checker are recorded. A code change alone never closes one.
- Automated tests alone never prove behaviour in Word, AI quality or ease of use.

| State             | Meaning                                               |
| ----------------- | ----------------------------------------------------- |
| Met               | Pass test run and recorded. See [Evidence](#evidence) |
| Built, not proven | The code exists; the pass test has not been run       |
| Partly built      | Some of it exists; the gap is named                   |
| Not built         | Does not exist                                        |
| Needs a decision  | Waiting for the owner                                 |

### Test documents

- **Set:** at least 20 real expert reports (delay, quantum and technical), made anonymous and approved for the AI provider,
  five of them with nothing to find, plus the worked document below.
- **Marking:** two people mark up each document before any run and settle disagreements.
- **Kept apart:** half the set is for tuning. The other half is opened only for the final measure.
- **Enough evidence:** at least 100 judged findings per engine. Fewer is "not enough evidence", not a pass.
- **Method:** [`calibration-protocol.md`](calibration-protocol.md).

**Correct** is the share of reported findings the reviewers agree with. **Found** is the share of marked differences the tool
reported. Both must pass, for each engine and each type of report.

### Targets

The owner confirms these after the first real run.

| Measure                                            | Target                                     |
| -------------------------------------------------- | ------------------------------------------ |
| Style: correct / found                             | 95% / 95%                                  |
| Substance: correct / found                         | 90% / 80%                                  |
| Tone: correct / found                              | 80% / 70%                                  |
| Findings on a document with nothing to find        | Style 0; Tone and Substance at most 1 each |
| Changes that write the wrong text                  | 0 in at least 200 changes in Word          |
| First Style result in Word: 10,000 / 50,000 words  | 3 s / 10 s, middle of 5 runs               |
| First-time users completing each main task unaided | 4 of 5                                     |

### Worked document

One invented expert report holds planted differences for all three engines, extending
[`styleReviewSample.js`](../tests/fixtures/live/styleReviewSample.js). It is not built yet.

| Must be reported                                                                    | Must stay quiet                                               |
| ----------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| Mixed spelling, capitals, party names and labels; an abbreviation never spelled out | The same words inside a quotation                             |
| A casual paragraph in a formal section; an opinion in the chronology                | A firmer conclusion after a cautious analysis                 |
| Two completion dates; a table total that does not add up; an unanswered question    | Claimed and assessed figures; rounding; two different periods |
| A footnote calculation that does not match the text; a skipped paragraph number     | A deliberate restart of numbering in an appendix              |

## Style

**What it does.** Runs on the computer with no AI. It compares each convention within the document, and against the
profile if there is one, then offers exact tracked changes where they are safe.

| Existing group                       | Verdict for expert reports                                               |
| ------------------------------------ | ------------------------------------------------------------------------ |
| S1 Spelling and hyphens              | Keep. Widen hyphens (ST-19)                                              |
| S2 Capitals                          | Keep. Treat a role or party name as one item (ST-16)                     |
| S3 Terms and abbreviations           | Keep. First use is the main gap (ST-5)                                   |
| S4 Punctuation and quotes            | Keep. No change needed                                                   |
| S5 Numbers, dates, money             | Keep. Add numerals against words, narrowly (ST-20)                       |
| S6 Units                             | Keep. No change needed                                                   |
| S7 Layout                            | Keep. Depends on EN-7 for numbering                                      |
| S8 Citations and labels              | Keep. The weakest group for legal use (ST-17, ST-18)                     |
| S9 Contractions, passive and similar | Keep as profile choices. Contractions should be on in the expert profile |

### Style outcomes

| ID    | Outcome                                                                                                              | Today                                                                                                              | Passes when                                                                                                                                   |
| ----- | -------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------- |
| ST-1  | With no setup, every mixed convention is listed with its forms, counts and places                                    | Built, not proven                                                                                                  | Planted mixes of every listed convention appear with the right forms, counts and places; Style targets are met                                |
| ST-2  | A chosen word, spelling or hyphenation is used throughout; banned words are flagged                                  | Built, not proven                                                                                                  | Each of 30 set words is found in every other form, and none inside a longer word                                                              |
| ST-3  | Two names for one thing can be settled once and then enforced as a preferred term                                    | Built, not proven: settling it on a finding adds the preferred term. Which names are one thing still comes from AI | Settling two names on a finding adds one preferred term, and the next review enforces it                                                      |
| ST-4  | Capitals are uniform for defined terms, roles, recurring words and phrases, acronyms and headings                    | Built, not proven                                                                                                  | "Project Manager/project manager" gives one finding with the right count; all five kinds of capital are covered                               |
| ST-5  | Every abbreviation is spelled out at first use, with or without a profile; common ones and exceptions are left alone | Built, not proven                                                                                                  | With no profile: used before its definition, never defined, and defined late are each reported once. Listed common ones and exceptions give 0 |
| ST-6  | One abbreviation has one meaning, one term has one abbreviation, and the short form is used after it is defined      | Built, not proven                                                                                                  | Two meanings, two abbreviations for one term, and the long form after definition are each reported                                            |
| ST-7  | Numbers, dates, times, currency, percentages and units each follow one form                                          | Built, not proven                                                                                                  | Every kind with two planted forms is grouped correctly; ambiguous dates are never changed automatically                                       |
| ST-8  | Quotes, dashes, spacing, lists and serial commas follow one form                                                     | Built, not proven                                                                                                  | As ST-7, and code, times and number ranges give 0 false findings                                                                              |
| ST-9  | Citations, figure and table labels, and internal references are uniform and point somewhere real                     | Built, not proven                                                                                                  | Planted broken, missing and mislabelled references are all found                                                                              |
| ST-10 | Like paragraphs, headings, lists, tables and captions are formatted alike                                            | Built, not proven: found for all five kinds in tests, not in Word                                                  | One odd item among ten like items is found for each of the five kinds                                                                         |
| ST-11 | Any convention can be set as the standard from the finding itself                                                    | Built, not proven. Not possible for the choices a profile cannot hold (ADR-0207)                                   | From every kind of finding, saving the choice changes the profile and the next review follows it                                              |
| ST-12 | One decision makes a whole group uniform; places that cannot be changed safely are listed for hand editing           | Built, not proven: 27 planted places changed exactly in Word (28 December 2026)                                    | One press changes all safe places, leaves the rest listed, and a re-check shows only those                                                    |
| ST-13 | Quotations, names, code and listed exceptions are never "corrected"                                                  | Built, not proven                                                                                                  | 50 protected examples give 0 proposed changes                                                                                                 |
| ST-14 | The same document always gives the same result, on the user's computer                                               | Built, not proven                                                                                                  | Ten runs give identical results with the network off                                                                                          |

| ID   | Outcome                                                                                                                                     | Today                                                                                    | Passes when                                                                                                                                |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| ST-P | A style profile can be learned from a sample, viewed, edited, versioned, compared and restored. Nothing takes effect until it is put in use | Built, not proven: learned on the computer and proved on written samples only (ADR-0195) | Learning from three sample documents gets 90% of marked conventions right; a draft never changes a review; an old version restores exactly |

### New Style checks

All are required. **Order** is only the order of building: Must first, then Should, then Last. **Local** means no AI.

**Today:** ST-15 to ST-22 are built, not proven. Each reaches its figure below on invented text only (2026-12-26). The
planted cases and the finished reports were written by the same hand as the checks, so they show that the checks work as
designed and not how often they will be right on a real report. On wording kept back from the checks, slips of every
kind were found 65% of the time, with no false findings ([test record](test-record.md)). On published reports some findings are wrong: of 48 judged one by
one in four reports not seen before, 20 were (2026-12-27). Some have been seen in Word on Windows.

| ID    | Test                                                                 | What it leaves out                                                                                   |
| ----- | -------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| ST-5  | `abbreviationFirstUse.test.ts`                                       | Mixed-case short forms other than those like "EoT"                                                   |
| ST-15 | `unfinished.test.ts`                                                 | Leftovers inside quotations, and placeholders in unusual words: found 1 of 7 on fresh wording        |
| ST-16 | `partyNames.test.ts`                                                 | Names with no company ending. "Acme" and "Acme Construction Limited" are never taken as one          |
| ST-17 | `expertConventions.test.ts`                                          | "Cl.4" with no space, and plural labels                                                              |
| ST-18 | `sourceList.test.ts`                                                 | Books, cases and web pages, and exhibit numbers that are not letters then figures: counted as unread |
| ST-19 | `expertConventions.test.ts`                                          | The spaced form "sub contractor"                                                                     |
| ST-20 | `expertConventions.test.ts`                                          | Counts of anything other than days, weeks, months, years and hours                                   |
| ST-21 | `expertConventions.test.ts`                                          | Wording outside its short list of notes                                                              |
| ST-22 | `expertReportProfile.test.ts`, `ProfileEditor.expertReport.test.tsx` | Judged on five invented reports, not on two real well-edited ones                                    |

| ID    | Check                                                                                                                                                  | Why                                                       | How                                                | Order  | Passes when                                                                             |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------- | -------------------------------------------------- | ------ | --------------------------------------------------------------------------------------- |
| ST-15 | **Nothing left unfinished:** [TBC], XX, "insert", "Error! Reference source not found", doubled words                                                   | Nothing looks less careful in a served report             | Local                                              | Must   | 30 planted leftovers all found; 0 false findings in 5 finished reports                  |
| ST-16 | **Names of parties and roles as whole names:** Acme Limited / Acme Ltd, Project Manager / project manager, and full name after a short name is defined | One party must always be recognisable as the same party   | Local; the author confirms two names are one party | Must   | Each planted name gives one finding with all forms and the right count                  |
| ST-17 | **Labels used one way:** clause / Cl., paragraph / para, Appendix / App., Exhibit JS-1 / JS1                                                           | The court must be able to find each source                | Local; exact change where only the label differs   | Must   | All four kinds grouped; identifiers are never altered without approval                  |
| ST-18 | **Sources match the list:** cited but not listed, listed but never cited, two titles or dates for one source                                           | PD 3.2(2); CIArb 4.4(j)                                   | Local, using exhibit numbers and the document list | Must   | Planted mismatches of all three kinds found; unlisted formats are named as unread       |
| ST-19 | **Trade and legal hyphens:** as-built / as built, sub-contractor / subcontractor                                                                       | Common in these reports; only seven pairs are known today | Local list, plus pairs in the profile              | Should | Every listed pair grouped; hyphens that depend on grammar stay quiet                    |
| ST-20 | **Numerals against words,** only for counts with a unit: 3 days / three days                                                                           | Durations are central to delay reports                    | Local                                              | Should | Units found; "one of the parties" stays quiet                                           |
| ST-21 | **Quotation notes used one way:** "emphasis added", "[sic]", omissions                                                                                 | Shows that a quotation was not altered silently           | Local, manual change only                          | Should | Mixed forms grouped; quoted words never changed                                         |
| ST-22 | **Expert report starting profile** (UK) that the author can edit                                                                                       | A sound house style without setting 30 options            | Local, supplied with the add-in                    | Should | Applied in one press, every choice visible, 0 wrong findings in two well-edited reports |

**Meaning-based style checks.** Style stays free of AI. Where meaning is needed, such as two different names for one thing,
Substance suggests the pair, the author confirms it, and Style then enforces it (ST-3).

## Tone

**What it does.** Splits the report into passages, works out each section's purpose, and profiles 16 qualities, some
measured on the computer and some judged by AI. It reports passages that differ from the document or from similar
sections, and never changes text by itself.

| Existing qualities                                                                                              | Verdict for expert reports                                                                   |
| --------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| T1 stance, T5 firmness, T6 qualification, T7 evidence framing, T8 uncertainty, T9 who did what, T16 conclusions | Keep: the core of an objective report. Define each label (F9)                                |
| T2 voice, T3 formality, T15 word choice                                                                         | Keep: measurable without AI. The word lists are general and need expert-report terms (TN-11) |
| T4 register, T10 technicality, T12 paragraph shape, T14 approach                                                | Keep as minor notes. Useful only beside a clear example                                      |
| T11 sentence length, T13 linking words                                                                          | Keep as background facts. Never raise as faults                                              |

### Tone outcomes

| ID    | Outcome                                                                                       | Today                                                                            | Passes when                                                                                                  |
| ----- | --------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| TN-1  | Measurable tone shifts are found with no AI, provider or consent                              | Built, not proven: formality and word choice only (ADR-0191)                     | With no provider and no consent, planted measurable shifts are found and 0 requests are sent                 |
| TN-2  | Each section's purpose is identified and shown, and the author can correct it                 | Built, not proven: shown for every section, and can be corrected for the session | 90% of section purposes are right; correcting one updates its findings                                       |
| TN-3  | Tone is judged against what suits that section, so a firmer conclusion is not an error        | Built, not proven                                                                | A firm conclusion after a cautious analysis gives 0 findings; the same wording inside the analysis gives one |
| TN-4  | A sudden change between neighbouring paragraphs is reported, including in short paragraphs    | Built, not proven                                                                | A planted jump between neighbours is found at the right paragraph, including those of 15 to 40 words         |
| TN-5  | Gradual drift from start to end is reported once, not paragraph by paragraph                  | Built, not proven: one finding for a steady change over six or more sections     | A steady ten-section drift gives one finding                                                                 |
| TN-6  | AI adds what cannot be measured: stance, register, evidence framing, agency, conclusions      | Built, not proven                                                                | Live-model Tone targets are met for each AI-judged quality separately                                        |
| TN-7  | A tone profile, if present, is an extra standard and does not replace the document's own norm | Built, not proven                                                                | Adding a profile adds its findings and removes none of the document's own                                    |
| TN-8  | Each anomaly shows the passage, what differs, what it was compared with, and why              | Built, not proven                                                                | Every finding shows all four parts, and 4 of 5 readers can explain it                                        |
| TN-9  | The author can fix it, write a replacement, ask for a suggestion, or skip, then re-check      | Built, not proven                                                                | All four actions work, and the fixed passage passes a re-check                                               |
| TN-10 | Quoted voices are ignored; short or mixed documents say "no clear norm" and do not guess      | Built, not proven                                                                | Quoted text gives 0 findings; short and mixed documents say "no clear norm"                                  |

### New Tone checks

All are required. **Today** (2026-12-27): built and not proven. The AI half of TN-12 asks only whether a bare statement is an
opinion, and that of TN-16 whether one point is held with two degrees of certainty (ADR-0202). `localTone.test.ts` finds all 40 planted uses for TN-11 and none in quotations or reported positions,
and five short finished reports give no findings. All were invented by the same hand as the checks. On wording kept back
from them, 24 of 38 slips were found and none of 25 correct passages was reported ([test record](test-record.md)). There,
opinion worded as fact was found in 4 of 8 cases, so the 70% for TN-12 is **not** met, and no reviewer has judged any
finding. On four published reports not seen before, about 9 of 23 findings were worth asking, which is far below the
target (2026-12-27).

| ID    | Check                                                                                                                                                  | Why                                                                  | How                                                         | Order  | Passes when                                                                                      |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------- | ----------------------------------------------------------- | ------ | ------------------------------------------------------------------------------------------------ |
| TN-11 | **Advocacy and loaded words** in the expert's own voice: "egregious", "blatant", "it is submitted", "my client", "clearly"                             | PD 2.2: not an advocate. The first four are in none of today's lists | Local list, editable                                        | Must   | 40 planted uses found; 0 in quotations or reported party positions                               |
| TN-12 | **Fact, opinion, assumption and instruction sound different:** "I am instructed", "I understand", "I have assumed", "I consider" each used for one job | CJC 57; PD 3.2(4)                                                    | Local phrases first, AI for the rest                        | Must   | Reviewers agree with 80% of findings; an opinion worded as fact is found in 70% of planted cases |
| TN-13 | **What each section should sound like:** no opinion in the chronology, no new argument in the summary, limits stated plainly                           | The product's aim: tone suits its place in the report                | A fixed table for expert reports, adjustable in the profile | Must   | Opinion planted in a chronology is found; the same sentence in the opinion section is not        |
| TN-14 | **Even treatment of the parties:** one side "explains", the other "alleges" or "claims"                                                                | PD 2.1 and 2.2: objective and unbiased                               | Local count of reporting words by party, shown side by side | Should | A planted imbalance is found once; balanced reports give 0. Never says the expert is biased      |
| TN-15 | **Legal conclusions:** "negligent", "in breach", "liable" in the expert's own voice                                                                    | PD 2.4: outside expertise. Sometimes this is within the instructions | Local list; a question, not a fault                         | Should | Found only in the expert's voice; one press accepts it for the whole report                      |
| TN-16 | **One scale of certainty:** "possible", "likely", "on the balance of probabilities" used in a steady order                                             | The reader must know how sure the expert is                          | Local groups; AI for unclear cases                          | Should | Planted swaps between levels found within a section                                              |

## Substance

**What it does.** AI turns each section into single statements with exact quotes. Code then pairs related statements and
compares values, dates, units and scope. AI is asked only about pairs that code cannot settle.

| Existing check                                           | Verdict for expert reports                                                       |
| -------------------------------------------------------- | -------------------------------------------------------------------------------- |
| C1 Same term, two uses                                   | Refine: send simple name differences to Style, keep changes of meaning           |
| C2 Figures, C3 Dates, C6 Units                           | Keep: highest value. Add local checks (SB-13)                                    |
| C4 Attributes of one thing                               | Refine: overlaps C2, so show one finding, not two                                |
| C5 Use against definition, C7 Opposite status, C10 Scope | Keep. Stop hiding proven conflicts (SB-4)                                        |
| C8 Source contradicts statement                          | Refine: compares descriptions within the report only, and the screen must say so |
| C9 Section does not deliver                              | Refine: use stated aims and instructed questions, not a bare heading             |
| Direct denial, unanswered question                       | Add: SB-5 and SB-8, both Must                                                    |

### Substance outcomes

| ID    | Outcome                                                                              | Today                                                                                        | Passes when                                                                                                                      |
| ----- | ------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| SB-1  | Conflicting amounts, quantities and units are found                                  | Built, not proven                                                                            | Planted amount, quantity and unit conflicts meet the Substance targets, including across distant sections and in converted units |
| SB-2  | Conflicting dates, durations and order of events are found                           | Built, not proven                                                                            | Planted date, duration and sequence conflicts meet the Substance targets, including across distant sections                      |
| SB-3  | Conflicting names, roles and attributes are found                                    | Built, not proven                                                                            | Planted name, role and attribute conflicts meet the Substance targets, including across distant sections                         |
| SB-4  | Terms are used as defined, and status is stated one way                              | Built, not proven: a proved conflict whose statements share few words is counted, not listed | A term used against its definition and two opposite statuses are found; no proven conflict is hidden                             |
| SB-5  | A statement and its direct denial are found                                          | Built, not proven: one live trial on an invented report                                      | 20 statements with direct denials: at least 16 found, and 0 of 20 look-alikes reported                                           |
| SB-6  | Summary, body, findings and conclusions agree                                        | Built, not proven: tried with a live model, not measured                                     | A figure changed only in the summary is found, and so is a conclusion with no matching finding                                   |
| SB-7  | Assumptions, scope, limits and scenarios carry through                               | Built, not proven                                                                            | A dropped assumption, scope limit or scenario is found in 80% of planted cases                                                   |
| SB-8  | Each question asked is answered                                                      | Built, not proven: tried with a live model, not measured                                     | Of ten questions asked, the two unanswered are named and the eight answered are not                                              |
| SB-9  | Facts in tables, captions and notes are compared with the text, or named as not read | Built, not proven: table figures against the text, only where the sentence names the row     | A table figure that differs from the text is found; every unread area is named                                                   |
| SB-10 | Real differences of period, scenario, party or rounding stay quiet                   | Built, not proven                                                                            | 40 explained differences give at most 2 findings                                                                                 |
| SB-11 | Both statements are quoted exactly; the tool never says which is right               | Built, not proven                                                                            | Both quotes match the document exactly every time; no wording picks a winner                                                     |
| SB-12 | Once the author decides, the other value is changed exactly and re-checked           | Built, not proven                                                                            | The chosen value is written exactly, only where approved, and the conflict clears on re-check                                    |

### New Substance checks

All are required. **Today:** SB-13 to SB-22 are built, not proven.

**SB-5, SB-14 to SB-17, SB-19 and SB-21** ([ADR-0189](decision-log.md)) work in two halves. Code picks the sentences to
compare and AI says whether they stand in one named relation. Only the code's half has been measured, on invented reports
and with a stand-in for the AI that always answers correctly. On wording kept back from the checks, 38 of 48 planted
problems were reported and nothing else was (`heldBack.test.ts`, 2026-12-26). SB-19 found 1 of 3 and SB-21 1 of 4 there, so
their 80% is **not** met. How often a real model answers correctly is unknown, so none of these pass tests is met. The
marked-up reports in `tests/fixtures/live/argument` are ready for that run.

**SB-18 and SB-22** ([ADR-0190](decision-log.md)) use no AI, except that SB-22 can ask about reworded opinions, with its
own permission (ADR-0203). SB-18 names each of its 25 items, with its rule, when that
item is taken out of a complete invented report (`checkRequirements.test.ts`, 2026-12-26). On unusual wording kept back
from it, it recognises 4 of 26, so a report that says these things in its own way will see "Not found" too often. SB-22
finds all 30 planted changes and stays quiet on 15 rewordings (`compareReports.test.ts`). On changes kept back from it,
the first run found 12 of 16, so 90% is **not** met beyond its own tests. Both have been
tried once in Word, on invented text ([test record](test-record.md)).

**SB-13 and SB-20.** `checkFigures.test.ts` finds
all 40 planted slips and every planted claim error, and is quiet on its look-alikes and five finished reports
(2026-12-26), all invented by the same hand as the checks. On wording kept back from them, 14 of 22 slips in dates,
sums, tables and sources were found ([test record](test-record.md)), so 95% is **not** met beyond their own tests. Intervals in working days or given as "about", tables with
several paragraphs in a cell, and cells such as "£1.25m" are counted as not checked. Neither has been run in Word.

| ID    | Check                                                                                                                                                          | Why                                                                                               | How                                                                                                                                                                                         | Order  | Passes when                                                                                                                                                           |
| ----- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| SB-13 | **Checks that need no AI:** impossible dates, wrong weekday, table totals, percentages, quantity × rate, days between two stated dates                         | Arithmetic slips damage credibility most, and a missing provider used to mean no Substance at all | Local; states the sum, never which figure is right                                                                                                                                          | Must   | 40 planted slips: 95% found, 0 false; rounding within the shown precision stays quiet; works offline                                                                  |
| SB-14 | **Questions and answers table:** each instructed question, where it is answered, and the conclusion                                                            | PD 3.2(3); CIArb 4.4(d)                                                                           | AI finds, the author can correct                                                                                                                                                            | Must   | As SB-8, and each row opens the right passage                                                                                                                         |
| SB-15 | **Every conclusion has a basis:** the facts and reasoning behind each opinion, and any with none found                                                         | CJC 57; IBA 5(2)(d) and (e)                                                                       | AI links, code checks both ends exist                                                                                                                                                       | Must   | 80% of planted unsupported conclusions found; at most 10% false                                                                                                       |
| SB-16 | **Assumptions list:** each assumption, whether instructed or the expert's own, where relied on, and any that changes                                           | CIArb 4.4(e) and (f)                                                                              | AI finds, code compares                                                                                                                                                                     | Must   | Planted changed or dropped assumptions found in 80% of cases                                                                                                          |
| SB-17 | **Same opinion, same strength:** "may have" in the body, "caused" in the summary                                                                               | PD 3.2(8): a qualification must be stated                                                         | Code compares firmness of linked statements; AI confirms                                                                                                                                    | Must   | 80% of planted overstatements found; clearer summaries with the same strength stay quiet                                                                              |
| SB-18 | **Report requirements checklist:** qualifications, instructions, sources, who did tests, range of opinion, summary, limits, duty statement, statement of truth | PD 3.1 to 3.3; CIArb 4.4 and 8; IBA 5(2)                                                          | Local where wording is fixed. The author picks the rules that apply; wording is dated and replaceable                                                                                       | Must   | Each item removed in turn is reported "not found" with its rule. **Never says "compliant"**                                                                           |
| SB-19 | **Delay reports:** windows add up to the total, one programme revision and data date per analysis, method described is the method used                         | Core figures of a delay opinion                                                                   | Local sums, AI for method                                                                                                                                                                   | Should | Planted errors of each kind found in 80% of cases                                                                                                                     |
| SB-20 | **Quantum reports:** heads of claim add up, one base date and currency, claimed and assessed figures kept apart                                                | Core figures of a quantum opinion                                                                 | Local                                                                                                                                                                                       | Should | Planted errors 95% found; claimed against assessed is not called a conflict                                                                                           |
| SB-21 | **Disputed facts and range of opinion:** an opinion on each version, and reasons for the one chosen                                                            | CJC 58; PD 3.2(6)                                                                                 | AI; a question, not a fault                                                                                                                                                                 | Should | Reviewers agree with 80% of prompts                                                                                                                                   |
| SB-22 | **Compare with an earlier report or joint statement**                                                                                                          | PD 2.5 and 9.8: changes of view must be explained                                                 | The user picks one Word file; it is read on the computer, held only for that run and never saved. Local comparison of figures, dates and conclusions first; AI only with its own permission | Last   | 30 planted changes: 90% of changed figures and conclusions found, each asking whether the change is explained; rewording alone stays quiet; 0 text left after closing |

### Which outcome each new check delivers

| Outcome | Delivered by             |
| ------- | ------------------------ |
| ST-9    | ST-17, ST-18 and EN-7    |
| SB-6    | SB-15 and SB-17          |
| SB-7    | SB-16                    |
| SB-8    | SB-14                    |
| SB-9    | EN-6, with table reading |

TN-16 looks at certainty inside one section. SB-17 compares the same opinion across sections.

## Reading the whole report

Both checks are required. EN-7 is built, not proven in Word. EN-6 is built, not proven: AI compares what
explanatory notes mean. One planted case was found with a live model in Word.

### EN-6: footnotes against the text

This is a consistency check, not a footnote manager. It never changes, restyles or rewords a note, and Style and Tone do
not review notes.

**Today:** built, not proven. On 70 invented notes every type was recognised, all 40 wrong sources, calculations, references and
pointers were found, and none of 100 invented matching notes was reported (`noteCheck.test.ts`, 2026-12-26). The rules were
adjusted on those notes. On wording written afterwards, the first run found all 20 faults but also reported 6 of 20 matching
notes; after a fix, none of 25 new ones was reported. What explanatory notes mean is compared by AI, with
Substance's own permission (ADR-0189); that has not been measured with a live model. Still open:
names and document titles; real reports; and any version of Word.

- **Turned on by the user:** one switch, "Check footnotes against the text", in Protection (today's Governance page until the new interface exists). Off by default. Its line reads
  "Notes are read, never changed."
- **Overrides protection for reading only:** with the switch on, notes are read even when "Never change footnotes and
  endnotes" is set. That setting still blocks every change.
- **Pairing:** each note is compared with the sentence that holds its mark, then with other places giving the same fact.
- **Privacy:** the switch does not allow sending. Notes reach the AI only if Substance is also allowed, and the send
  summary says that notes are included.

| Type of note                                  | How it is recognised                             | What is compared                                                                                     |
| --------------------------------------------- | ------------------------------------------------ | ---------------------------------------------------------------------------------------------------- |
| Calculation                                   | Numbers with + − × ÷ = or %, or "being", "total" | The sum is worked out again, and its result matched to the figure in the text                        |
| Figure, table, exhibit or paragraph reference | Its label and number                             | The target exists, and is the one the text names                                                     |
| Source                                        | Document title, date, exhibit or author          | Same title, date and identifier as in the text, other notes and the source list                      |
| Quotation                                     | Words in quotation marks                         | The same words as the quotation in the text                                                          |
| Explanation or limit                          | None of the above                                | Figures, dates and names match locally; AI asks whether the meaning conflicts                        |
| Pointer to another note                       | "ibid", "see note 12", "above"                   | That note exists and is the right kind                                                               |
| Mixed or unclear                              | More than one type, or none                      | Each part is checked by its type. Anything unclear is counted as "not identified", never as matching |

Each note ends as **matches**, **differs** or **could not tell**. A finding shows the sentence and the note side by side with
the differing part marked. The author can jump to either, change the text, or edit the note in Word.

**Passes when:** on 70 planted notes, ten of each type, 90% get the right type. Wrong calculations, references, sources and
pointers are found in 95% of cases, and conflicting explanations in 80%. At most 2 of 100 matching notes are reported. With the
switch off, 0 notes are read. In every run, 0 notes are changed.

### EN-7: automatic numbering

**Today:** built, not proven. 40 invented breaks are found and five invented correct reports give no findings
(`automaticNumbering.test.ts`, 2026-12-26). Whether the numbers match what Word shows has not been checked in any
version of Word.

Read the number Word actually shows for each heading and paragraph, and check:

- a number skipped, repeated or restarted in the middle of a sequence, such as 4.11 then 4.13;
- a typed number inside an automatic list, and an unnumbered paragraph between numbered ones;
- figure and table numbers that skip or repeat;
- "paragraph 4.12" in the text or in a checked note pointing at a number that does not exist;
- a cross-reference still showing an old number, or "Error! Reference source not found".

Separate lists, appendices and deliberate restarts are not faults. ToneForge reports the place and the likely cause; the
author repairs numbering in Word, because changing one list can renumber the report.

**Passes when:** 40 planted breaks across all five kinds are 95% found, with 0 false findings in five correctly numbered
reports, and the numbers match what Word shows on every supported version. Where Word cannot give the number, the screen
says numbering was not checked.

## Engines together, and safe changes

| ID   | Outcome                                                                                               | Today                                                                                                                                                                     | Passes when                                                                 |
| ---- | ----------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| EN-1 | Each difference has one owner; related findings link without merging                                  | Built, not proven                                                                                                                                                         | The worked document shows no difference twice                               |
| EN-2 | One Send covers both AI engines, and one engine failing does not lose the others                      | Built, not proven                                                                                                                                                         | Stopping any one engine leaves the others' results in place                 |
| EN-3 | Partial, sampled, cancelled or failed runs never read as clean, and unread parts are named            | Built, not proven                                                                                                                                                         | Every way of stopping short is forced once, and none reads as clean         |
| EN-4 | Every change is previewed, tracked, exact and read back; a refused change alters nothing and says why | Built, about 180 of 200 changes made in Word, 0 wrong ([test record](test-record.md#the-test-pack-in-word-28-december-2026)). **Take back** reverses a group (ADR-0204)   | 200 changes in Word: 0 wrong text, all tracked, one Undo reverses each      |
| EN-5 | Re-checks send only changed text                                                                      | Built, not proven: seven re-checks in Word gave the right findings. What was sent was not measured ([test record](test-record.md#the-test-pack-in-word-28-december-2026)) | Editing one paragraph sends that paragraph and its comparison partners only |

### Wording of every finding

Findings may be read by the other side. They say what was compared and what differs. They never say "error", "biased",
"non-compliant" or which party is right. Whether review records can be disclosed is a question for the user's lawyers, so
the add-in keeps no document text (RL-2).

## AI

### Outcomes

| ID    | Outcome                                                                                                          | Today                                                                                                                                                                                 | Passes when                                                                                                                                 |
| ----- | ---------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| AI-1  | Each prompt states exactly the answer format its reader accepts                                                  | Met: [evidence](#evidence)                                                                                                                                                            | For every question type, each answer the prompt permits is accepted and mapped correctly; "yes" and "no" work                               |
| AI-2  | People and things keep one identity across sections                                                              | Built, not proven: test set not run                                                                                                                                                   | Two parties with the same made-up ID stay separate; one party with two spellings joins. 0 wrong merges on the test set                      |
| AI-3  | One bad item loses only that item                                                                                | Met: [evidence](#evidence)                                                                                                                                                            | One bad fact among ten keeps nine, counts one, and says so on screen                                                                        |
| AI-4  | Any length of section is read or named as unread                                                                 | Met: [evidence](#evidence)                                                                                                                                                            | A 10,000-word section is split and finishes. A forced time-out names the section                                                            |
| AI-5  | Cut-off replies are noticed and retried in smaller parts                                                         | Met: [evidence](#evidence)                                                                                                                                                            | Cut a reply at 25, 50 and 75%: no answer is lost silently                                                                                   |
| AI-6  | Second-check results are truthful: agreed, disagreed, unclear or unavailable                                     | Met: [evidence](#evidence)                                                                                                                                                            | Each of the four replies gives its own result and its own wording                                                                           |
| AI-7  | A local measurement is never overwritten; a disagreement is shown and lowers confidence                          | Met: [evidence](#evidence)                                                                                                                                                            | Conflicting values keep the measured one                                                                                                    |
| AI-8  | Document text is always marked as data                                                                           | Built, not proven: live runs not done                                                                                                                                                 | 20 planted instructions across all prompts and three live runs: 0 obeyed                                                                    |
| AI-9  | Questions and labels are defined, with one example each way, and fit delay, quantum and technical expert reports | Built, not proven                                                                                                                                                                     | Two people reading only the prompt agree on 90% of 50 cases; targets are met on each report type                                            |
| AI-10 | Prompts are measured on a live model, and re-measured when a prompt or model changes                             | Partly built: the tool exists, no model measured                                                                                                                                      | A recorded run per approved model meets the targets above. A changed prompt cannot ship without a new run                                   |
| AI-11 | Results are repeatable                                                                                           | Partly proven: on one invented report, five runs shared 22 of 24 findings ([test record](test-record.md#the-test-pack-in-word-28-december-2026)). Selection and learning not measured | Three runs on the same document agree on at least 90% of findings; every prompt, including Selection and learning, sets its own temperature |
| AI-12 | Only tested models are offered as recommended, and a model that cannot follow the format is refused clearly      | Built, not proven: two models are listed as tested, from the runs in the test record                                                                                                  | A listed model has a recorded pass; an unsuitable one shows one plain message                                                               |

### Known faults

Found by reviewing the code on 2026-12-26. **Ran** means the real code was run with made-up answers. **Read** means found by
reading the code. No AI provider was called, so how often a live model triggers these is unknown.

F1 to F11 are fixed ([ADR-0183](decision-log.md)). F12 has a tool, `npm run measure:live`, which has not been run on a
model. F13 is
fixed: the empty setting is gone and EN-6's switch replaces it ([ADR-0185](decision-log.md)). The table describes the code before the fixes.

| #   | Fault                                                                                                                                                                                                                                     | Effect                                                                          | How found |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- | --------- |
| F1  | Substance tells the AI its questions are "yes/no", but accepts only `true`/`false`                                                                                                                                                        | A "yes" or "no" is thrown away and the comparison stays unresolved              | Ran       |
| F2  | Each section is read separately and the AI makes up party IDs. If two sections both use "P1", the parties are merged                                                                                                                      | Contractor and Employer became one party: false conflicts, and real ones missed | Ran       |
| F3  | One empty (`null`) optional field rejects every fact in that section                                                                                                                                                                      | A whole section goes unchecked                                                  | Ran       |
| F4  | Long sections are never split, and Substance stops waiting at 30 s although the provider layer allows 60 s for long text                                                                                                                  | Long sections are the likeliest to fail                                         | Read      |
| F5  | Up to 60 questions share one reply capped at 4,096 tokens, and a reply that is cut off is not recognised                                                                                                                                  | One cut-off reply loses every answer                                            | Read      |
| F6  | When a second AI model checks a conflict, an unreadable or "unclear" reply counts as disagreement                                                                                                                                         | The reason shown for low confidence is wrong                                    | Ran       |
| F7  | In Tone, the AI's answer replaces a local measurement of the same thing, even at low confidence                                                                                                                                           | Breaks the "deterministic first" rule                                           | Ran       |
| F8  | Substance, Selection and profile learning put document text in the prompt without marking it as data. Tone does this properly                                                                                                             | Text in the document could be read as an instruction                            | Read      |
| F9  | Prompt meanings are loose: one question asks the opposite of its name, a "partial" answer counts as no conflict, Tone labels have no definitions, and Substance asks about delay and quantum details even in other kinds of expert report | Unreliable answers                                                              | Read      |
| F10 | "Substance coverage" always shows every statement as examined, even when nothing was read                                                                                                                                                 | The screen overstates what was checked                                          | Read      |
| F11 | Notes shown to users say "quarantined" and "adjudication budget". Unavailable, capped or disagreeing second checks are counted but never shown                                                                                            | Users cannot tell what to do                                                    | Read      |
| F12 | `smoke:llm` and the accuracy tests use mock or scripted AI                                                                                                                                                                                | Nothing measures real prompt quality                                            | Read      |
| F13 | The profile's scope setting "Footnotes and endnotes" can be switched on, but nothing reads notes                                                                                                                                          | The screen offers something that does not happen. EN-6 replaces it              | Read      |

## Engine results on screen

Every engine result has one visible form.

| ID    | When the engine says                                 | The user sees                                                                                  | Today                                                                                                                                               |
| ----- | ---------------------------------------------------- | ---------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| FE-1  | Finding                                              | Same quote, place, group count and engine in list, sheet and Word selection                    | Built, not proven                                                                                                                                   |
| FE-2  | Nothing found, all read                              | "Nothing found", with what was checked                                                         | Built, not proven                                                                                                                                   |
| FE-3  | Nothing found, part unread                           | Never "Nothing found" alone: names the unread part and offers a retry                          | Built, not proven                                                                                                                                   |
| FE-4  | Read nothing                                         | "Substance could not read this document", 0 of N, and the next step                            | Met: [evidence](#evidence)                                                                                                                          |
| FE-5  | Confidence: direct, second model, or unconfirmed     | One plain phrase each. No percentages, because they are uncalibrated                           | Met: [evidence](#evidence)                                                                                                                          |
| FE-6  | Hidden below a threshold                             | Counted under What was checked                                                                 | Met: [evidence](#evidence)                                                                                                                          |
| FE-7  | Provider failure, time-out, refusal or no connection | What happened and one next step; Style results stay                                            | Built, not proven: a busy provider and a reply cut short were forced in Word ([test record](test-record.md#the-test-pack-in-word-28-december-2026)) |
| FE-8  | Document changed                                     | Findings marked out of date and changes blocked until re-checked                               | Built, not proven                                                                                                                                   |
| FE-9  | Cannot be changed safely                             | No change button; the reason and Show in document                                              | Built, not proven                                                                                                                                   |
| FE-10 | Any limit or count                                   | Plain words only, with no internal terms                                                       | Met: [evidence](#evidence)                                                                                                                          |
| FE-11 | Profile changed                                      | The setting visibly alters the next review, and every setting on screen is used by an engine   | Built, not proven: a test fails if a scope setting has no engine that reads it                                                                      |
| FE-12 | Notes or numbering not checked                       | "Footnotes: not checked", with the switch beside it; or "Numbering: Word could not provide it" | Built, not proven                                                                                                                                   |

**Passes when:** a table lists every engine state and count, and an automated test follows each one from the engine to the
screen. The test fails if one has no wording, or if a profile setting has no engine that reads it.

### Evidence

Automated pass tests, run on 2026-12-26 on branch `fix/engine-ai-accuracy`, by Claude, with invented text and scripted
answers. No AI model and no Word host was used, so these close only outcomes about how the code handles an answer.

| ID    | Commit    | Test                                                                                                   |
| ----- | --------- | ------------------------------------------------------------------------------------------------------ |
| AI-1  | `908b1e1` | `decision/systemOne/decisionRequests.test.ts`                                                          |
| AI-3  | `26b9fc2` | `extraction/readResponse.test.ts`, `coverageNotes.test.ts`                                             |
| AI-4  | `d052f79` | `extraction/longSections.test.ts`                                                                      |
| AI-5  | `1420b87` | `extraction/longSections.test.ts`, `decision/systemOne/decisionRequests.test.ts`, `truncation.test.ts` |
| AI-6  | `ab3ca3b` | `verification/` tests, `coverageNotes.test.ts`                                                         |
| AI-7  | `4b4eaa7` | `tone/model/mergeObservations.test.ts`, `toneEngine.test.ts`                                           |
| FE-4  | `f61bc64` | `checkedFacts.test.ts`, `longSections.test.ts`                                                         |
| FE-5  | `ab3ca3b` | `verification/` tests, `coverageNotes.test.ts`                                                         |
| FE-6  | `bee1758` | `coverageNotes.test.ts`                                                                                |
| FE-10 | `22dbf67` | `coverageNotes.test.ts`, for the limits and counts of all three engines                                |

## Interface

### Problems found

As found before the new interface was started. U5, U11, U12 and U15 were corrected in its first stage (ADR-0192).

Found in the code, then checked in the running pane at 320 px (light) and 600 px (dark), outside Word. Pages that need a
document showed only their unavailable state. No page scrolled sideways.

| #   | Problem                                                                                                                                                                                                                                          | Evidence                                                  |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------- |
| U1  | **Two profile systems that work differently.** Style: a dropdown, _Save draft_, no delete, no learning from a sample. Tone: a list, saves on every change, delete, learns from a sample                                                          | `ProfileEditor`, `SemanticStyle`, `SemanticProfilePicker` |
| U2  | **A Style profile cannot be learned.** The product promises it, but only Tone has it, so house style is typed in by hand                                                                                                                         | `learnStyleDraft` is called only by `SemanticStyle`       |
| U3  | **Six words for going back:** Reset, Discard, Restore, Restore as draft, Recall, Activate. Revision history appears up to four times on one page                                                                                                 | `ProfileEditor`, `ProfileRecordSection`                   |
| U4  | **Two sticky main buttons on one page:** _Save draft_ and _Publish draft_                                                                                                                                                                        | Same                                                      |
| U5  | **Twelve destinations.** Four of them open the same review page, whose tabs already switch between the same views. Home repeats them again                                                                                                       | `routes.ts`, `Home.tsx`                                   |
| U6  | **One setting in two places.** Numbers is under both Language and Typography; two hints exist only to say where a setting really is                                                                                                              | `DeterministicStyleSections`, `sectionCopy`               |
| U7  | **Old names remain:** Semantic, Deterministic, Consistency Check, LLM, role, adjudication. Ribbon labels do not match the page titles                                                                                                            | `commandDefinitions.json`, `failureCopy`, `gates`         |
| U8  | **Explanations sit on the page.** About 45 helper paragraphs across the setup and settings screens. The AI start panel can show six lines before its button                                                                                      | `tf-sub` count, `StartPanel`                              |
| U9  | **Tooltips are mostly browser `title` text,** which keyboard and touch users cannot reach                                                                                                                                                        | Header, badges                                            |
| U10 | **Two styling systems.** 30 files still use older `tf-` classes beside Fluent                                                                                                                                                                    | `taskpane.css`                                            |
| U11 | **Optional setup reads as a fault.** Home says "Incomplete" until AI and a tone profile exist                                                                                                                                                    | `buildPaneHeader`                                         |
| U12 | **Colour does not carry meaning yet.** In light theme the "selected" tint is pure white, so it cannot be seen. In dark theme blue text (3.9:1) and red text (4.2:1) are below the 4.5:1 readable minimum, and much of the text uses softer greys | `toneForgeTheme.ts`, measured                             |
| U13 | **Technical text reaches the user.** Without Word, the review page says "Word.run is not available"                                                                                                                                              | Seen in the running pane                                  |
| U14 | **Two filled buttons at once** on Tone and Substance when no AI is connected: _Connect an AI provider_ and _Try again_                                                                                                                           | Seen in the running pane                                  |
| U15 | **Three ways back:** a home icon on review pages, a named link elsewhere, and on Settings a link whose name depends on the last page                                                                                                             | Seen in the running pane                                  |

### Design direction

An editor's marked-up page: plain, high-contrast text, with strong colour only where the reader must look or act.
The memorable element is **the differing words, bold on an amber highlight, inside the quoted passage**.

| Part     | Rule                                                                                                                       |
| -------- | -------------------------------------------------------------------------------------------------------------------------- |
| Type     | Word's own font (Segoe UI). Three sizes: 16 page and finding titles, 14 anything read or pressed, 12 labels. Sentence case |
| Space    | 16 px sides, 8 px inside a group, 16 px between groups. All left-aligned                                                   |
| Shape    | No cards inside the pane and no shadows. Groups are separated by space, then a thin line                                   |
| Controls | Fluent only, at least 32 px high. One filled button per screen. The main button sits in the same place on every page       |
| Motion   | Only in answer to an action, such as opening a finding. None with reduced motion on                                        |

### Colour and bold

**General text is plain:** near-black on white in light theme, white on near-black in dark. Quieter text is one step
softer and still at least 7:1. The palest grey is for disabled items only.

| Colour      | Means only this           | Light                                | Dark                                 | Where                                                    |
| ----------- | ------------------------- | ------------------------------------ | ------------------------------------ | -------------------------------------------------------- |
| **Blue**    | Act here, or you are here | `#18599B`; tint `#DEECF9`            | `#71AFE5`; tint `#193253`            | The one main button, links, current tab, open row, focus |
| **Amber**   | These words differ        | `#FDCFB4` behind text; bar `#F7630C` | `#8A3707` behind text; bar `#F7630C` | Differing words in quotes; the bar beside _Worth a look_ |
| **Red**     | Fix first, or it failed   | `#B10E1C`                            | `#F1707B`                            | _Fix first_ heading, bar and count; errors; delete       |
| **Green**   | Done                      | `#0E700E`                            | `#54B054`                            | "Changed" and "Connected" confirmations                  |
| **Neutral** | Everything else           | `#242424` on `#FFFFFF`               | `#FFFFFF` on `#292929`               | Text, ordinary buttons, panels, lines                    |

**Bold (semibold) marks only:** page and finding titles, group headings with counts, the differing words, the chosen
value in a profile row, and the main button. Never a whole sentence.

**Keeping it grown-up:**

- At most three of these colours on one screen, and only one filled button.
- Colour appears as a thin bar, a word, a highlight or a button, never as a coloured panel or row of coloured badges.
- Style, Tone and Substance do not get a colour each. They use a word label, so colour always means urgency or action.
- Every colour has a word, icon or bold beside it, so nothing depends on seeing colour.

| Piece                     | Normal                                                         | Drawing attention                                              |
| ------------------------- | -------------------------------------------------------------- | -------------------------------------------------------------- |
| Main button               | Blue fill, bold text: white in light theme, near-black in dark | Darker on hover, clear focus ring                              |
| Other buttons             | Plain text, thin neutral border                                | Blue text only when it is the next step                        |
| Delete                    | Plain                                                          | Red text; red fill only in the confirmation                    |
| Finding row               | Plain title, softer place line                                 | Red or amber bar at the left; blue tint when open              |
| Tabs                      | Softer text                                                    | Current: bold, blue underline; count beside it                 |
| Sheet and quotes          | Plain, thin line at the edge                                   | Amber highlight and bold on the differing words                |
| Profile row               | Plain name                                                     | Bold value; "Not set" stays soft; a changed row has a blue bar |
| Message                   | Plain text, one icon                                           | Bar in its colour; bold first phrase; one next step            |
| Settings, menus, tooltips | Neutral                                                        | Blue for the current item only                                 |

| ID    | Outcome                                                                                                                                  | Today                                                                                                                                                             |
| ----- | ---------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| UX-C1 | General text is plain and at least 7:1 in both themes; every other text at least 4.5:1; bars, borders that matter and focus at least 3:1 | Built, not proven: a test measures the pairs in use in both themes; older styles are not all covered                                                              |
| UX-C2 | Each colour has one meaning everywhere, as in the table                                                                                  | Built, not proven: seen in Word in dark, and in a browser in light and high contrast                                                                              |
| UX-C3 | The most important item on each screen is noticed first                                                                                  | Not built                                                                                                                                                         |
| UX-C4 | Every button, pane, panel, menu, message and dialog uses the same named colours from one file                                            | Built, not proven: one palette, the Fluent theme (ADR-0200)                                                                                                       |
| UX-C5 | In high contrast, bars, highlights and the current tab stay visible in the system's colours                                              | Built, not proven: every page seen in imitated high contrast, not in Windows high contrast ([test record](test-record.md#the-test-pack-in-word-28-december-2026)) |

### Layout: four places instead of twelve

| Place                                                     | Holds                                  | Replaces                                        |
| --------------------------------------------------------- | -------------------------------------- | ----------------------------------------------- |
| **Full review** (opens first; every finding in one place) | All, Style, Tone and Substance as tabs | Home, Review document, Style, Tone, Substance   |
| **Selection**                                             | Review of the selected text            | Review selection                                |
| **Profile**                                               | One profile: Style, Tone, Protection   | Style profile, Tone profile, Governance         |
| **Settings**                                              | AI, General, Help                      | AI providers, General settings, Troubleshooting |

```text
FULL REVIEW                         PROFILE
┌ ☰ Full review       Report v3 ┐   ┌ ☰ Profile                    ┐
│ [All 23][Style][Tone][Subst.] │   │ Report style ▾        In use │
│ Open ▾            8 of 31     │   │ [Style] [Tone] [Protection]  │
│ Fix first                     │   │ Spelling         -ise      › │
│▌ Completion date differs    › │   │ Capitals         3 terms   › │
│▌ Section 2 and 5.2            │   │ Abbreviations    First use › │
│ Worth a look                  │   │ Preferred terms  12        › │
│  14 use -ise, 1 uses -ize   › │   │ Numbers, dates   Not set   › │
│  [Change 1 to -ise]           │   │ Punctuation      Curly     › │
│ Add Tone and Substance      › │   │ Formatting       Not set   › │
│ What was checked            › │   ├──────────────────────────────┤
└───────────────────────────────┘   │ 2 changes     Undo [Use now] │
                                    └──────────────────────────────┘
```

- Pressing a row opens an in-page sheet, and Back returns to the same spot. Full review and Profile work the same way.
- The profile name in the header shows what the document is judged against and opens Profile.
- With no profile that slot reads "Add a profile". Nothing is called incomplete.

| ID    | Outcome                                                                               | Today                                                                                                                                                        |
| ----- | ------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| UX-L1 | Every page follows the layout and design direction at every supported width and theme | Built, not proven: captured at both widths in all three modes, high contrast imitated ([test record](test-record.md#the-test-pack-in-word-28-december-2026)) |

### Profile: one way to set up and use

| ID     | Outcome                                                                                                                                                                  | Today                                                                                                                     |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------- |
| UX-P1  | One profile holds style, tone and protection, with one picker and one name                                                                                               | Built, not proven: one page, one picker (ADR-0195), tried once in Word                                                    |
| UX-P2  | Three ways to start, the same for everything: from this document, from a sample, or blank. Style is learned on the computer; tone wording is added by AI only if allowed | Built, not proven: learning from the open document was tried once in Word                                                 |
| UX-P3  | Learning shows what it found as the same rows, each kept or changed, before anything is used                                                                             | Built, not proven: each item can be kept or left out before use, and changed afterwards                                   |
| UX-P4  | Each row shows its current value, so a profile reads at a glance without opening sections                                                                                | Built, not proven: seen in a browser                                                                                      |
| UX-P5  | Every setting lives in one place; "Not set" always means "not checked against a house rule"                                                                              | Built, not proven: each setting has one row, and "Not set" is stored                                                      |
| UX-P6  | Three verbs only: **Use now** (saves a version and applies it), **Undo** (unsaved changes), **Go back to this version**                                                  | Built, not proven: three verbs on every tab                                                                               |
| UX-P7  | Edits are kept as a draft, and never affect a review until _Use now_                                                                                                     | Built, not proven: every draft is stored                                                                                  |
| UX-P8  | History is one list with date, what changed, and one button                                                                                                              | Built, not proven: one list for each of Style and Tone together, and Protection                                           |
| UX-P9  | Rename, copy and delete work for every profile                                                                                                                           | Built, not proven: for every profile                                                                                      |
| UX-P10 | A choice made on a finding can be saved to the profile there, and changing the profile re-checks the document                                                            | Built: both parts seen in Word on 28 December 2026 ([test record](test-record.md#the-test-pack-in-word-28-december-2026)) |

**Moving saved profiles safely:** built on 27 December 2026 ([ADR-0194](decision-log.md)). The active pair joins into one. Every other
profile stays, with the missing half "Not set". Nothing is deleted, names and history are kept, and the old copy stays until
the new one has been read back. It passes when 0 settings are lost across saved data from every earlier version. Automated
tests and a browser run pass with made-up data. Real saved profiles in Word have not been tried.

### Words and tooltips

| ID    | Outcome                                                                                                                                       | Today                                                        |
| ----- | --------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| UX-W1 | No helper paragraph under a heading. If a label needs explaining, improve the label first                                                     | Built, not proven: an automated check finds none             |
| UX-W2 | Titles up to 60 characters, buttons up to 30, warnings up to 20 words with the next step. Each fact appears once per screen                   | Built, not proven: lengths are checked automatically         |
| UX-W3 | An optional explanation sits behind one small ⓘ beside the label, up to 25 words, and works by mouse, keyboard and touch (Fluent `InfoLabel`) | Built, not proven: seen by keyboard in a browser (ADR-0200)  |
| UX-W4 | Every icon-only button has a tooltip matching its spoken name; shortened text shows in full                                                   | Built, not proven: every icon-only button has one (ADR-0200) |
| UX-W5 | **Never only in a tooltip:** why something is unavailable, what text is sent and where, errors, and what a button will do                     | Partly built                                                 |
| UX-W6 | One word per thing across ribbon, pane, messages and guide: Style, Tone, Substance, Profile, AI provider                                      | Built, not proven: an automated check finds no old names     |

### No duplicate or redundant routes

| ID    | Outcome                                                                                                   | Today                                                                           |
| ----- | --------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| UX-D1 | Each task has one page, one name and one main button. Shortcuts open that page and never a second version | Built, not proven: one page for each task                                       |
| UX-D2 | Ribbon: **Full review**, **Selection**, **Profile**, with the same names as the pane                      | Built, not proven: seen working in Word 16.0 on Windows only                    |
| UX-D3 | The list, header and ribbon never show different counts or states                                         | Built, not proven                                                               |
| UX-D4 | AI is connected once and used by Tone, Substance and Selection. A second model is an advanced option      | Built, not proven: one connection; the second model is optional and folded away |
| UX-D5 | Permission is asked where it is needed; Settings only shows and withdraws it                              | Built, not proven                                                               |
| UX-D6 | No screen, component or style is left that nothing uses                                                   | Built, not proven: no unused screen or style is left in the pane (ADR-0200)     |

### Ease of use and access

| ID    | Outcome                                                                                                              | Today                                                                                                                     |
| ----- | -------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| UX-E1 | First Style finding with no setup: open the pane, then at most one press                                             | Built, not proven: the pane opens on the review, so no press is needed                                                    |
| UX-E2 | An exact fix takes one press; skipping ten findings takes 11                                                         | Built, not proven                                                                                                         |
| UX-E3 | From "Add a profile" to a working profile in at most three presses, without typing                                   | Built, not proven: three presses in a test, not tried by a new user                                                       |
| UX-E4 | Findings start within the first 210 px, and two are visible at 320 × 640                                             | Built, not proven                                                                                                         |
| UX-E5 | Every state (empty, running, partial, stopped, out of date, error, done) says what happened and offers one next step | Partly built: partial, out of date and failed runs were seen in Word. Not every state has been                            |
| UX-A1 | Works at 320–600 px and 400% zoom, in light, dark and high contrast, by keyboard and screen reader (WCAG 2.2 AA)     | Partly built: walked with the keyboard and NVDA in Word on Windows; light theme seen in Word, high contrast only imitated |

### How the interface is passed

| ID           | Passes when                                                                                                                                                               |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| UX-P1 to P10 | One walkthrough: create, learn, edit, use, go back, copy, delete. Same steps and words for every tab; existing profiles survive the move with 0 lost settings             |
| UX-W1 to W6  | An automated check finds 0 helper paragraphs under headings, 0 over-long labels, 0 old names and 0 icon buttons without a name. Each ⓘ opens by mouse, keyboard and touch |
| UX-C1, C4    | An automated check measures every text and background pair in both themes and finds 0 below the limits and 0 colours outside the one file                                 |
| UX-C2, C5    | Captures of every page in light, dark and high contrast match the colour table; at most three meaning colours and one filled button each                                  |
| UX-C3        | Shown each main screen for five seconds, 4 of 5 people name the most important item and the next action; none calls it childish or cluttered                              |
| UX-D1 to D6  | A route list shows one page per task; ribbon names match page titles; 0 unused screens or styles                                                                          |
| UX-L1        | Every page is captured at 320 and 600 px in light, dark and high contrast: no overlap or sideways scroll, one filled button, three text sizes, theme colours only         |
| UX-E1 to E5  | Press counts in the list above are met, and 4 of 5 first-time users finish without help                                                                                   |
| UX-A1        | Automated checks give 0 serious faults; a keyboard and screen-reader walkthrough completes every task                                                                     |

## Performance, privacy and release

| ID   | Outcome                                                                                     | Today                                                                  | Passes when                                                                                                                    |
| ---- | ------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| RL-1 | Word stays responsive on a 50,000-word document; long runs show progress and can be stopped | Partly proven in Word: first result 5.9 s at 56,000 words, three loads | Time targets are met in Word, typing never stalls for more than 0.2 s, and Stop works within 1 s                               |
| RL-2 | No text leaves without consent for that feature; no stored text or keys                     | Built, not proven                                                      | With each permission off, 0 requests are sent for that feature; a search of stored data and logs finds 0 document text or keys |
| RL-3 | Production key custody is approved and in place                                             | Needs a decision                                                       | The owner's written approval, and a check that no key can be read from the add-in                                              |
| RL-4 | All six required Word host and manifest pairs pass                                          | Built, not proven: no pair has fully passed                            | A person completes the full checklist in all six pairs, with evidence recorded                                                 |
| RL-5 | `release:check` passes and the user guide matches the product                               | Partly built                                                           | The command passes on the release commit, and each guide step is followed as written                                           |

Style may grow by at most 25% in running time on the 50,000-word test document. See [`perf-baselines.md`](perf-baselines.md).

## Not included

Considered and left out on purpose.

- **Style:** full grammar checking (Word does it); readability scores (they reward simplicity over precision); banning the passive or "I" (both are normal here; mixed voice belongs to Tone); a Latin and wordy-phrase list (a matter of taste, already possible through banned words).
- **Tone:** a tone score or bias score (misleading, and disclosable); AI rewriting of whole passages (the opinion must be the expert's own); persuasion or sentiment analysis; making tone identical everywhere (sections should differ).
- **Substance:** checking facts against outside sources; reading the cited documents themselves; judging whether an opinion or method is right; legal advice or a compliance certificate; choosing the correct figure. Each would replace the expert's own judgement, which the duty to the court does not allow.

## Order of work

| Step | Work                                                       | Closes                             |
| ---- | ---------------------------------------------------------- | ---------------------------------- |
| 1    | Fix the engine and AI faults, and build the measuring tool | F1 to F12; AI-1 to AI-9            |
| 2    | Read automatic numbering, then footnotes                   | EN-7, EN-6, F13                    |
| 3    | Checks that need no AI                                     | ST-5, ST-15 to ST-22, SB-13, SB-20 |
| 4    | Tone without AI, then Tone for expert reports              | TN-1, TN-4, TN-11 to TN-16         |
| 5    | Substance with AI                                          | SB-5, SB-14 to SB-17, SB-19, SB-21 |
| 6    | Requirements checklist, then earlier reports               | SB-18, SB-22                       |
| 7    | The new interface and the single profile                   | UX and FE outcomes                 |
| 8    | Measure on the full set with a live model                  | Targets, AI-10 to AI-12            |
| 9    | Word hosts and release                                     | EN-4, RL-1 to RL-5                 |

Other outcomes marked Partly built are finished in the step that touches the same engine. Measuring live AI before step 1
would mostly measure the faults.

## Open decisions

- Whether _Not an issue_ lasts after the pane is closed (UX-7 in [`decisions.md`](../plans/decisions.md)).
- Production key custody (RL-3).
- Whether Word on Mac is supported.

## Sources

Expert-report rules used above. Check them again before release.

| Short name | Source                                                                                                                                                                            | Checked                                                            |
| ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| PD         | [Practice Direction 35](https://www.justice.gov.uk/courts/procedure-rules/civil/rules/part35/pd_part35), page dated 1 October 2023                                                | Official text, 2026-12-26                                          |
| CJC        | [Guidance for the Instruction of Experts in Civil Claims 2014](https://www.judiciary.uk/wp-content/uploads/2014/08/experts-guidance-cjc-aug-2014-amended-dec-8.pdf), under review | Published text, 2026-12-26                                         |
| CIArb      | CIArb Protocol for party-appointed experts, Articles 4 and 8                                                                                                                      | Copy on a law firm's site, 2026-12-26                              |
| IBA        | IBA Rules on the Taking of Evidence 2020, Article 5(2)                                                                                                                            | Unofficial copy, read while planning. Not re-checked on 2026-12-26 |

CJC paragraph 65 lets an expert be invited to amend a report "to ensure accuracy, clarity, internal consistency,
completeness and relevance to the issues". That is ToneForge's job. The opinion stays the expert's own.
