# ToneForge test record

What has been tested, what it is known to do, and where the gaps are. One section per stage, newest last.
[`completion-outcomes.md`](completion-outcomes.md) says what must be true before the project is complete.

**How to read it.** "Works" means an automated test passes on text written for the test. Nothing here has been run in Word,
on a real report or with a live AI model unless it says so. Published reports were first read in the last stage,
[Fewer wrong findings](#fewer-wrong-findings-checked-on-real-reports).

**Fresh wording.** Checks usually pass the tests written with them, so each stage from C2 is also tried on sentences written
afterwards and not used to improve the checks. That score is the better guide to a real report. The sentences are still
invented, and by the same author.

## C1: numbering and footnotes (PR #3)

| Check                  | Works for                                                                                                             | Gaps                                                                                                               |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Automatic numbering    | 40 planted breaks: skipped, repeated, restarted, typed or missing numbers, and dead references. Quiet on 5 reports    | "Clause 5" is not checked. An unnumbered paragraph in Normal or Body Text style is missed                          |
| Footnotes and endnotes | 70 planted notes given the right type 90% of the time or better; wrong sums, sources and pointers found 95% or better | Names, titles and the meaning of explanations are not compared. Notes numbered afresh in each section are misnamed |
| Reading them from Word | A stand-in for Word only                                                                                              | Whether the numbers match the page, and the time it adds, are unknown                                              |

## C2: checks that need no AI

### Known to work

| Check                    | Works for                                                                                                                     |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------------------- |
| Leftovers (ST-15)        | [TBC], [insert …], [ ], £XX, XX March, dd/mm/yyyy, ??, `____`, "to follow", a DRAFT heading, "[JS to confirm]", doubled words |
| Abbreviations (ST-5)     | Never spelled out, used too early, introduced too late; glossaries, plurals and your own exceptions stay quiet                |
| Companies (ST-16)        | Limited / Ltd / Ltd., & / and, different capitals, and the full name after a short one is defined                             |
| Roles (ST-16)            | "Project Manager" beside "project manager" as one finding                                                                     |
| Labels (ST-17)           | clause / Cl., paragraph / para, Appendix / App., Exhibit / Exh., JS-1 / JS1. Only the label is changed, never the reference   |
| Sources (ST-18)          | Exhibits, and letters or reports by date: cited but not listed, listed but not cited, two titles or dates                     |
| Hyphens (ST-19)          | Every pair in the built-in list                                                                                               |
| Counts (ST-20)           | 3 days / three days, for days, weeks, months, years and hours                                                                 |
| Quotation notes (ST-21)  | "emphasis added", [sic] and omissions, listed only and never changed                                                          |
| Dates (SB-13)            | Impossible dates, wrong weekdays, and days, weeks or months between two dates                                                 |
| Sums (SB-13)             | Quantity × rate, totals, percentages, rises and falls, and deductions, in the usual wordings                                  |
| Tables (SB-13, SB-20)    | Column and row totals, subtotals, lines taken away, quantity × rate, and claimed less assessed                                |
| Claim figures (SB-20)    | Two different valuations, base dates or currencies for the same claim                                                         |
| Starting profile (ST-22) | One press creates it and puts it in use. No findings in 5 invented reports. Seen in a browser at 320 px                       |
| Substance with no AI     | Dates and sums are listed under Substance with no provider and no permission, and nothing is sent                             |

### On fresh wording

| Group                          | Slips found  | Correct passages wrongly reported |
| ------------------------------ | ------------ | --------------------------------- |
| Names, labels, hyphens, counts | 11 of 11     |                                   |
| Dates, sums, tables, sources   | 14 of 22     |                                   |
| Leftovers                      | 1 of 7       |                                   |
| **All**                        | **26 of 40** | **0 of 30**                       |

Two earlier fresh sets found about half and then 70% of slips, with 4 of 18 and 5 of 24 false findings. Their causes were
fixed and the sentences became tests, so only the last set, run once, is counted. All are in
[`freshWording.ts`](../tests/fixtures/freshWording.ts), with each miss marked.

### Gaps

- **Leftovers in unusual words:** "[figure to come]", "[day]", "[B?]", "\*\*\*", "A. N. Other". This is the weakest check.
- **Sums in unusual words:** "or £6,400", "i.e. £9,600", "£16,500 altogether", "with VAT it is …", working spread over
  two sentences, and more than a few items in one list. "Half of" and other fractions in words.
- **Tables:** a "Delay" column from planned and actual, cells with several paragraphs, and cells such as "£1.25m".
- **Dates:** working days, and lengths given as "about", are counted as not checked.
- **Names:** companies with no Limited, plc or similar ending, and misspelled names such as "Harker Building" for
  "Harker Build".
- **Labels:** plurals ("clauses", "Cls"), "¶", "Cl.4" with no space, and "Section" beside "section" when each is rare.
- **Hyphens:** pairs outside the list, and spaced forms such as "sub contractor" or "site wide".
- **Sources:** books, cases and web pages, and exhibit numbers that are not letters then figures.
- **Settings:** leftovers, sources and sums cannot be turned off.
- **Speed:** Style takes about 140 ms on 50,000 words outside Word. In Word it is not measured.

### Try first in Word

The steps are in [manual verification](manual-verification.md). Most useful to know: any finding you disagree with, and any
slip you know is there that was not listed. Both can be added to the tests.

## C3: tone that needs no AI

### Known to work

| Check                          | Works for                                                                                                                      |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------ |
| Loaded words (TN-11)           | 40 planted uses, such as "egregious", "it is submitted" and "my client". None in quotations or what a party is reported to say |
| Opinion and fact (TN-12)       | An opinion with no "in my opinion", one phrase used for two jobs, and a recorded fact given as an opinion                      |
| Each section's job (TN-13)     | Opinion in a chronology, background, instructions or evidence section; a new point in the summary; a vague limit               |
| Even treatment (TN-14)         | One side "explains" while the other "claims": one finding, both sides shown. Balanced reports stay quiet                       |
| Legal conclusions (TN-15)      | "negligent", "in breach", "liable" in the expert's own voice. One press accepts them for the whole report                      |
| Certainty (TN-16)              | Different levels of certainty for the same point within one section                                                            |
| Sudden changes (TN-4)          | A jump between neighbouring paragraphs, including those of 15 to 40 words                                                      |
| Measured shifts (TN-1)         | Formality and word choice, against the rest of the document                                                                    |
| With no provider or permission | Findings are listed under Tone and nothing is sent. Withdrawing permission keeps them                                          |
| Profile settings               | Words to avoid, words to allow, sections that hold no opinion, and instructions that ask for legal conclusions                 |
| Speed                          | 163 ms alone, 243 ms beside other tests, on 50,000 words outside Word. It runs after Style is shown                            |

### On fresh wording

| Check                                        | Slips found  | Correct passages wrongly reported |
| -------------------------------------------- | ------------ | --------------------------------- |
| Loaded words                                 | 4 of 10      |                                   |
| Opinion worded as fact                       | 4 of 8       |                                   |
| Opinion in the wrong section                 | 3 of 5       |                                   |
| Legal conclusions                            | 3 of 5       |                                   |
| Parties, certainty and sudden changes        | 7 of 7       |                                   |
| Vague limits, mixed phrases, fact as opinion | 3 of 3       |                                   |
| **All**                                      | **24 of 38** | **0 of 25**                       |

Two earlier sets found 14 and 17 of 38, with 1 of 20 and 2 of 25 false findings. Both were used to improve the checks, so
only the last set, run once, is counted. It is in [`freshToneHeldBack.ts`](../tests/fixtures/freshToneHeldBack.ts), with
each miss marked.

### Gaps

- **Loaded words outside the list:** "inconceivable", "turned a blind eye", "do not bear scrutiny", "a complete
  shambles". You can add words to your tone profile.
- **Opinion worded as fact:** causes stated plainly, such as "the lift dropped because …", and "was not adjusted
  properly". About half are missed.
- **Legal conclusions:** "contravened the 1998 Regulations", and what a contract clause does or does not protect.
- **Not built:** the AI half of telling fact from opinion (TN-12) and of certainty (TN-16).
- **Parties:** the same party under a role and a name is counted as one only when the report defines it in brackets.
- **Measured shifts** need enough text to know what is usual. The invented reports are short, so this is the least tested.
- **Accepting** a finding lasts until the pane closes. The profile setting for legal conclusions lasts.
- **No replacement is offered** on these findings: press **Go to** and edit in Word.
- **A section with an unusual heading** is not judged by its purpose, and _What was checked_ says so.

## C4: how the report holds together, with AI

**No live model has been used.** Code picks which sentences to compare and AI judges them. The tests use a stand-in that
always judges correctly, so they show what the code does and nothing about how well a real model judges.

### Known to work, with a perfect judge

| Check                           | Works for                                                                                                                    |
| ------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Questions (SB-8, SB-14)         | Ten questions: the two with no answer named, the eight others not. Each row opens its passage, and the author can correct it |
| Denials (SB-5)                  | 20 of 20 planted, including opposite words such as damp and dry                                                              |
| Opinions with no reason (SB-15) | 10 of 10 planted                                                                                                             |
| Assumptions (SB-16)             | 10 of 10 planted: changed, or with nothing resting on them. The list shows who made each one and where it is used            |
| Firmness (SB-17)                | 10 of 10 planted overstatements in a summary                                                                                 |
| Delay reports (SB-19)           | 9 of 9 planted: windows that do not add up, two programmes or data dates, two methods                                        |
| Disputed facts (SB-21)          | 5 of 5 planted: two accounts and an opinion on only one                                                                      |
| Explanatory notes (EN-6)        | Sent only with the note switch **and** Substance's permission. A note in conflict is reported and **Go to** opens it         |
| When something goes wrong       | Unreadable, missing or cut-off answers, a limit reached or a section not read: counted, and never reported as missing        |
| Permission                      | Without it no request is built. Withdrawing it removes the findings and the lists                                            |
| Speed                           | 0.26 s on the computer for 50,000 words, and at most about 50 more requests                                                  |

The two new lists were also viewed in a browser at 320 px, light and dark, with invented rows: nothing overflows or is cut off.

### On fresh wording, with a perfect judge

| Check                   | Problems found | Wrongly reported |
| ----------------------- | -------------- | ---------------- |
| Denials                 | 15 of 16       |                  |
| Firmness                | 7 of 8         |                  |
| Assumptions             | 7 of 7         |                  |
| Opinions with no reason | 5 of 8         |                  |
| Questions               | 2 of 2         |                  |
| Delay reports           | 1 of 3         |                  |
| Disputed facts          | 1 of 4         |                  |
| **All**                 | **38 of 48**   | **0**            |

An earlier fresh set was found much less often and had three answered questions reported as unanswered. Its causes were
fixed, so only the second set, run once, is counted. "Wrongly reported" cannot show what a real model would get wrong.
The reports are in [`tests/fixtures/live/argument`](../tests/fixtures/live/argument), ready for a live run.

### Fault found and fixed

**Go to** for a Substance finding selected the wrong words in Word. Its positions were counted in ToneForge's own copy of
the text, which has extra characters between paragraphs, so the error grew through the report. It now finds the exact
quotation. The other Substance checks had the same fault before this stage.

### Gaps

- **How well AI judges is unknown.** This is the largest gap in the project's Substance checks. It needs your live run.
- **A plain fact that AI labels as your opinion** may be reported as having no reason.
- **Delay reports** are read by set phrases for the method, the programme revision and the data date. Other wording is missed.
- **Disputed facts** depend on words such as "says" or "maintains". "Wrote" and "reports" are missed unless AI labels the
  sentence as a party's position. The reasons for the version chosen are not checked, and nor is a range of opinion.
- **Opinions in unusual words** ("to my mind", "was avoidable") are missed unless AI labels them.
- **An assumption that changes in quite different words** may not be compared in a long report.
- **Repeated sentences:** where the same sentence appears twice, **Go to** may open the earlier one.
- **Long reports** reach the limit of 240 comparisons. Opinions with no reason are asked about last, so they are the first
  to be left out. _What was checked_ gives the number.
- **Corrections** last until the pane closes.

## C5: requirements and earlier reports

Neither check uses AI.

### Known to work

| Check                   | Works for                                                                                                                                   |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Requirements (SB-18)    | 25 items across Practice Direction 35, the CIArb Protocol and the IBA Rules. Each one taken out of a complete report is named with its rule |
| Set wording             | A statement of truth or declaration with a missing or changed sentence, whatever its numbering and quotation marks                          |
| Not taken for an answer | 18 of 18 look-alikes, headings with nothing under them, and a contents page                                                                 |
| Earlier report (SB-22)  | 30 of 30 planted changes to figures, dates, conclusions and firmness, and opinions left out. Quiet on 15 rewordings                         |
| The same report twice   | Nothing reported for any of the five finished reports                                                                                       |
| Reading a Word file     | Headings, tables, split words and tracked changes. Refuses files that have a password, are damaged, are not Word or are far too large       |
| Privacy                 | Nothing from the earlier file is sent, stored or logged, or kept after **Remove** or closing                                                |
| On screen               | Both sheets were viewed in a browser at 320 px, one in light and one in dark. Nothing is cut off                                            |

### On fresh wording

| Check                            | Result                                                            |
| -------------------------------- | ----------------------------------------------------------------- |
| Requirements, in unusual wording | **4 of 26** recognised                                            |
| Changes since an earlier report  | 12 of 16 found on the first run, and 13 after one fault was fixed |
| Rewording alone                  | 0 of 8 reported                                                   |

### Gaps

- **The checklist knows only the usual phrases.** The kept-back wording was chosen to be unusual, so a real report should do
  better, but how much better is unknown. A wrong "Not found" is likely. The sheet says so, and **It is there** corrects it.
- **"Found" means that words were found**, not that they are enough. The passage is shown so that you can judge.
- **The CIArb and IBA wording** was read from copies on other sites. Check both against the publishers' own before release.
- **Other rules** (criminal and family courts, Scotland, and arbitration bodies' own rules) are not included.
- **Changes that are missed:** "half" to "a third", and opposites the comparison does not know, such as "avoidable" and
  "inevitable" or "met" and "fell short of".
- **Dates with no year** are compared as numbers, so the change is found but shown as "2, now 9".
- **New opinions** that were not in the earlier report are not listed. Nor does it look for your explanation of a change.
- **Opinions worded differently** with no change seen are counted, not listed.
- **AI is not used** to compare the two reports. The plan allows it with its own permission; it has not been built.
- **Choosing a file inside Word** has not been tried.
- **Corrections** last until the pane closes.

## Fewer wrong findings, checked on real reports

From C1 to C5 every check was tried on invented text only. This stage ran the checks that need no AI on published expert
reports and decisions, read what they said, and corrected the causes of wrong findings (2026-12-27).

**What was read.** Fifteen published documents from international arbitrations, taken as PDF files and turned into plain
text outside Word. They are not in this repository, and no test repeats their wording. Nothing was sent to an AI provider.

### Before and after, on the five reports used for correcting

"Style" is every finding of the Style engine with the expert report profile.

| Report | Style, before | Style, after | Abbreviations, before | After | Tone, before | After |
| ------ | ------------- | ------------ | --------------------- | ----- | ------------ | ----- |
| 1      | 837           | 205          | 63                    | 10    | 26           | 11    |
| 2      | 386           | 125          | 71                    | 20    | 27           | 16    |
| 3      | 175           | 47           | 94                    | 4     | 2            | 1     |
| 4      | 28,505        | 305          | 123                   | 12    | 40           | 7     |
| 5      | 5             | 3            | 1                     | 0     | 4            | 1     |

These reports were used to improve the checks, so the later figures flatter them.

### On reports not seen before

Two sets of four, by other authors. Each was run once before anything was changed because of it. The second is the better
guide, because the checks had by then been corrected against the first.

| Set    | Style findings in each report | Tone findings in each |
| ------ | ----------------------------- | --------------------- |
| First  | 59, 1,554, 169, 69            | 2, 23, 12, 14         |
| Second | 139, 63, 46, 37               | 7, 5, 11, 0           |

The 285 Style findings of the second set, as judged by the author of the checks and by nobody else:

| Kind                                             | Findings | Judgement                                                                                      |
| ------------------------------------------------ | -------- | ---------------------------------------------------------------------------------------------- |
| Straight or curly quotation marks, and omissions | 195      | A sample was read. In each, the report does mix the two forms                                  |
| Quotation marks that do not pair                 | 42       | Not judged. The PDF files break paragraphs, so most should not appear in Word                  |
| Everything else                                  | 48       | All read. **28 fair, 20 wrong.** About twelve of the 20 have since been corrected at the cause |

Of the 23 Tone findings, about **9 were worth asking**. Most of the others were a court's words that the PDF no longer
showed as a quotation, terms of art in patent law ("obvious"), or entries in a list of publications.

The checks that need two forms to compare, such as capitals and names, gave 77 groups in the second set. They were read
quickly and not counted. Titles of other works were the main false cause, and that is corrected.

**So findings are far fewer, and some are still wrong.** Style is at its least reliable on abbreviations, and Tone on
quoted law. No accuracy target in the outcomes document has been met by this.

### Serious faults found and corrected

- "Q4 2018" was offered a change to "Q4,2018", and page or note numbers beside a figure were read as one large number.
- The plural "analyses" could be changed to "analyzes".
- Numbers in web addresses, section numbers and issue numbers were read as dates.
- References to sections of a statute or of another report were reported as missing from this one.
- An abbreviation defined after a company's name that ends in a full stop was reported as never spelled out.

### What was given up

- **Local Tone raises only formality and word choice** from its measurements, and needs three examples. Shifts in firmness,
  qualification and uncertainty were mostly noise on real reports. The AI review still judges them.
- **A missing heading is not reported** where the report's numbering could not be read well enough to be sure.
- **Clauses are never reported as missing**, because a clause is nearly always in a contract.
- **Nothing was lost on the planted and kept-back slips** of C2 and C3: every one that was found before is still found.

### Gaps

- **Word itself.** Word gives whole paragraphs, real notes and real tables; the PDF files did not. The counts will differ.
- **Every judgement was made by the author of the checks.** Two independent readers are still needed.
- **Kinds of report.** These are arbitration reports. No report for an English court was among them.
- **Quoted text with no quotation marks**, such as an indented extract, is still read as your own words.
- **Letters after a name, the title of a journal and "--" used for a blank** in a law report are still reported.

## D1: the four places, the ribbon and colour

### Known to work

| What                   | Works for                                                                                                            |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------- |
| The four places        | Every page opens from the menu and its tab, with and without a profile. The pane opens on Full review                |
| Going back             | From Profile and Settings to the page they were opened from, one place at a time                                     |
| Findings with no setup | A Style finding appears with no press. Tone and Substance need up to three presses the first time and one afterwards |
| The profile's name     | Shown on Full review and Selection, and opens the profile. "Add a profile" when there is none                        |
| Ribbon                 | Three buttons with the names of the places. Both manifests pass Microsoft's checker                                  |
| Colour                 | The text and background pairs in use meet their limits in both themes                                                |

Seen in a browser at 320 and 600 px, light and dark: no page scrolls sideways, and each has one title. A finding, a quoted
passage, a warning and an error were also seen in light, dark and the browser's high contrast.

### Gaps

These were open when D1 was first recorded. The next section says which are closed.

## D1 completed: the interface in Word, with a screen reader

On 27 December 2026 the pane was used in Word 16.0 on Windows, with NVDA and the keyboard only, on a sample document of
321 words with planted differences. No text was sent to a provider and no setting was changed.

### Faults that only Word showed, now corrected

| Fault                                                                                   | Effect before                                     |
| --------------------------------------------------------------------------------------- | ------------------------------------------------- |
| The ToneForge tab was declared as one of Word's own                                     | The tab did not appear                            |
| The ribbon and the pane were separate pages                                             | Buttons opened a second page or did nothing       |
| Paragraph positions left out the paragraph mark                                         | Tone and Substance read only the last paragraph   |
| The document was watched only when a profile was in use                                 | With no profile, findings did not follow the text |
| Outcomes went to a region that NVDA does not read here                                  | "Skipped" and "Undone" were not heard             |
| Two copies of one Fluent part                                                           | Tab stuck at the Back button on two pages         |
| Undo, "Close options" and similar buttons vanish when pressed                           | Focus was lost, and Esc stopped working           |
| "What was checked" said body text was not checked when only its captions were protected | An untrue warning                                 |

### Known to work

| What               | Works for                                                                                                                      |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------ |
| Ribbon             | Three buttons, with the pane closed, open and collapsed. The right-click entry opens Selection with the paragraph already read |
| Findings           | 20 findings: opened, a form chosen, two tracked changes made exactly, skipped, undone, reopened, filtered                      |
| Hearing the pane   | Every page, tab, menu and sheet that needs no AI. Each control has a name, and focus always lands somewhere sensible           |
| Keyboard, all tabs | 880 presses of Tab and Shift+Tab over the eleven pages in a browser: none stuck, and every control reached                     |
| Layout             | 300, 320 and 600 px in light, dark and the browser's high contrast: no sideways scroll, nothing cut off                        |

### Gaps

- **Only one Word.** Not a Mac, the web, `manifest.json` or an older version. No host gate is closed.
- **Dark theme only in Word.** Light and high contrast were seen in a browser, with no findings on screen.
- **No AI review was run**, so its progress, results, questions and assumptions were not heard.
- **Saving, learning and switching a profile were not tried in Word**, because it holds real settings. Tests cover them.
- **One screen reader, driven by a script.** Nobody who relies on one has tried it, nor has any other person.
- **400% zoom was not tried**; 300 px wide is the nearest check.
- **Profile is still two editors with two histories**, and keeps older words such as Publish and Recall. That is the next
  stage.

## D2: one profile for style, tone and protection

Tested on 27 December 2026 with automated tests, and in a browser with made-up saved data from the version before.

### Known to work

| What               | Works for                                                                                                             |
| ------------------ | --------------------------------------------------------------------------------------------------------------------- |
| Joining            | A Style and a Tone profile in use become one, with every setting, version and history entry of both                   |
| Other cases        | Only one of the two; none chosen; unpublished changes on one side; two with the same id; a record that cannot be read |
| The old copy       | Kept when writing fails or the new copy does not read back the same                                                   |
| Size               | The largest case tested uses 122,900 of the 262,144 bytes allowed                                                     |
| Permissions        | None changes in the move                                                                                              |
| Tone with no style | Style says it is not set, Protection says everything is protected, and saving a style completes the profile           |
| Using several      | Choose, add with the same style, and delete. The page says which is in use, and focus stays by the list               |
| Layout             | Style, Tone and Protection at 320 and 600 px, light and dark: no sideways scroll                                      |

### Gaps

- **Not tried in Word**, where profiles are kept in the Office account, and **not tried with real saved profiles**.
- **No screen reader was run on this stage.**
- **An older version of the add-in cannot read the joined copy.**
- **The two editors remain**, with the older words Publish, Activate, Restore and Recall. In the Tone list, names sit tight
  against their buttons. Both go in the next stage.

## D3: one Profile page

Tested on 27 December 2026 with automated tests, and by a script in a browser on the page as served.

### Known to work

| What           | Works for                                                                                                  |
| -------------- | ---------------------------------------------------------------------------------------------------------- |
| Starting       | From no profile to a working one in two presses with no typing. Learning six conventions from pasted text  |
| Changing       | A change waits, is kept when the page is left, and reaches reviews only after Use now. Undo and going back |
| Every profile  | Choose, rename, copy, delete. No two can share a name                                                      |
| Learning       | A mixed convention is named and not set. Only what is ticked is used. Style learning calls no provider     |
| Permission     | Tone learning sends nothing without it, including when it is withdrawn while the page is open              |
| From a finding | A choice saved there also joins changes that are waiting                                                   |
| Focus          | Goes back to the row, menu or button it left, and to the picker after a delete                             |
| Layout         | 320 px light and high contrast, 600 px dark: no sideways scroll                                            |

### The gaps found first, and what was done

| Gap                                         | Now                                                                                                    |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| A learned profile applied ordinary defaults | 15 settings can be "Not set", and are then not checked                                                 |
| Protection changes were lost                | Stored as a draft. Protection has its own history. Seen in a browser after a reload                    |
| Two Back controls in an open row            | One. Seen in a browser                                                                                 |
| No screen reader                            | NVDA and the keyboard in Edge: starting, rows, Protection, History, going back. Two faults, both fixed |
| Learning tried on no real report            | Tried on four published documents, below                                                               |

NVDA said nothing when a protection was about to be turned off, because the question appeared further down the page: it
is a dialog now. The last outcome was read again on each tab: it is said once. Cancelling a dialog left focus nowhere: it
returns to the control that asked.

### Learning from real documents

Dr Lane's Phase 2 recommendations for the Grenfell Tower Inquiry, two reservoir reviews published by the government
(Toddbrook, and reservoir safety) and a High Court judgment, as plain text taken from the PDFs on this computer. Between 6 and 12
conventions were learned from each. Selected counts were compared with a plain text search, not every one.

Three wrong findings came out of it and were fixed (ADR-0195). After that, a learned profile reviewed the first 1,200 lines
of its own document and flagged only the odd ones out, such as 6 straight quotation marks among 208 curly, and one
"12:00" in a report that writes "9:45am".

This is four documents, with no second reader. It does not calibrate the limits of three uses and 80%.

### Gaps

- **Not tried in Word.** "Learn from this document" needs an open document, so only tests cover it.
- **Learning a tone with a live provider** was tried later, on one invented report. See "First runs with a live model".
- **The limits for learning a style are not calibrated.**
- **NVDA was driven by a script.** Nobody who relies on a screen reader has tried the page.
- **A profile saved before this keeps the ordinary defaults.** Learn it again, or choose "Not set" in its rows.

## First runs with a live model

27 December 2026, through OpenRouter: `openai/gpt-oss-120b` as the first model and `typesafe/jev-1.16` as the second.
Only invented text was sent, by a script that calls the engines directly. **This is a trial on two short reports, not a
measurement of quality.** The same reports were used to find the faults and to check the fixes.

| What            | Before the fixes                                              | After (ADR-0197)                                        |
| --------------- | ------------------------------------------------------------- | ------------------------------------------------------- |
| Substance       | 4 runs: 7 or 8 of 8 planted conflicts, 1 to 3 unread sections | 5 runs: 8 of 8, all 31 statements read                  |
| False findings  | 1 in each of 3 runs                                           | None in the last 3 runs                                 |
| Tone            | No passage judged in the first run, 3 of 5 in the second      | Last 3 runs: 7, 8 and 8 of 8 passages judged            |
| Learning a tone | Not run                                                       | 3 runs of 3 gave a usable profile, with 1 label varying |

- The Substance report is [`tests/fixtures/live/figures`](../tests/fixtures/live/figures): 8 conflicts of figures and
  dates, and 7 pairs that look like one and are not, such as 6.5 m against 6,500 mm. After the fixes none of the 7 was reported.
- In the Tone report, one paragraph was a rant. The checks on this computer found it with no AI, as words that argue, a
  sudden heated turn and a sudden informal one. The AI found it in every run after the fixes, as a low finding.
- A run took 30 seconds to 2.5 minutes.

### After strengthening both engines (ADR-0198)

The same day, the same models, six requests at a time.

| What                                   | Runs | Result                                                                            |
| -------------------------------------- | ---- | --------------------------------------------------------------------------------- |
| Substance, the figures report          | 3    | 8 of 8 each time, 7 of them as figure or date findings. None of the 7 look-alikes |
| Tone, the report with one rant         | 3    | The rant each time, and nothing else to act on                                    |
| Tone, a new report with 2 odd passages | 3    | Both each time, with nothing else. One of the three labels was missing once       |

- **Substance took 46 to 48 seconds**, against 69 to 85 before with two requests at a time. **Tone was not clearly
  quicker**: 48 seconds to 2 minutes.
- The new Tone report was written after the changes and was not used to adjust them. The other two were.
- Earlier attempts the same day had faults, now fixed: a section lost because its speaker had only a role, a question
  worded so that the AI looked for equal values, and counts written as words that were not read.

### Gaps

- **In the third Substance run two weaker questions came with the conflicts**: a cost with no reason given, and the same
  cost worded more firmly elsewhere. The second no longer appears beside a figure conflict. That change is tested with
  scripted answers and was not run live.
- **Now and then one comparison, or one passage in Tone, gets no usable answer.** It is counted under What was checked.
- **C1 and C4 to C7 still received nothing to compare.**
- **AI-11 is not met.** These reports are short and invented, and one label of a finding still varied.
- **The marked set in `tests/fixtures/live/argument` has not been run.** That needs a person to start it.
- **The second model was asked nothing in the last Substance runs**, since no doubtful pair was left for it.
- No other model, no real report, and not from inside Word.

## Decision model first, 27 December 2026 (ADR-0199)

`openai/gpt-oss-120b` with `typesafe/jev-1.16`, through OpenRouter and the local gateway, outside Word. The texts were
invented reports and 12 published expert reports of 3,300 to 66,000 words. Thresholds were adjusted on the same texts, so
these are trials and not a measure of accuracy.

| What                                                    | Result                                                                                                     |
| ------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Tone, the invented reports                              | Every planted passage found, in 1.8 to 3.6 seconds. Before: 48 seconds to 2 minutes                        |
| Tone, the published reports with 48 planted paragraphs  | 44 found in the full run. One report was then corrected and run again. 4.6 to 48 seconds a report          |
| Tone, what else it reported in the published reports    | 2 paragraphs, both really heated                                                                           |
| Substance, the figures report, 3 runs                   | 8 of 8 each time, 7 of them confirmed by the other maker's model. Before: none confirmed. 28 to 42 seconds |
| Substance, 6 planted clashes with 6 look-alikes, 3 runs | 6 of 6 each time and no look-alike: a role, a cause, a meaning, a material, a supplier and a state         |
| Substance, 4 published reports of 3,300 to 14,000 words | 1 to 4½ minutes. 0 to 6 such pairs each                                                                    |

- **Real slips were found in published reports**: one resolution dated both 10 and 19 September 1992, one degree given as
  1997 and as 1999 to 2001, and a risk called equal in one place and lower in another.
- **Wrong or weak pairs remain**, mostly where a report describes several courts or lists past jobs. After the courts were
  held apart, one report had no pair, one had one, and one had three, of which one still compared different courts.

The fastest companies were then compared with OpenRouter's own choice, two runs each.

| What                          | OpenRouter's choice | Fastest first     | Found                                                      |
| ----------------------------- | ------------------- | ----------------- | ---------------------------------------------------------- |
| The figures report, 500 words | 41 and 55 seconds   | 10 and 11 seconds | 8 of 8 in all four, every one confirmed by the other model |
| A published report, 3,300     | 87 and 76 seconds   | 22 and 25 seconds | 0 or 1 pair, and up to 3 opinions with no reason found     |

- **Two earlier runs of the figures report** also found 8 of 8, with 8 and 7 confirmed.
- **Cost:** a 5,700-word report made 291 requests and cost 2.5 cents with OpenRouter's choice. The decision model answered 271 of
  them for 0.7 cents.
- **Two sentences about the report itself were listed as opinions with no reason**: the expert's duty to the court, and
  a point not answered. They are now left out. That is tested with scripted answers only.

### Gaps

- **A short paragraph between very long ones can be missed by Tone.** That explains two of the misses.
- **C1 and C4 to C7 themselves still receive few pairs.** The new check finds such conflicts instead, so they show as
  "Two places say different things", with no value to copy across.
- No other pair of models, no person has judged the findings, and not from inside Word.

## The finished interface in Word, 27 December 2026

Word 16.0.20625 on Windows, in a temporary document, driven by script. No setting was changed and no text was sent. The texts
were an invented report of about 400 words with planted faults, and two published reports of 14,000 and 56,000 words.

### Faults that only Word showed, now corrected

| Fault                                                                                  | Effect before                                            |
| -------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| Word can accept a request for cursor events and send none                              | "No differences found" stayed over a changed report      |
| "Follows the cursor" was shown before Word had sent anything                           | An untrue line on the Selection page                     |
| "30 days at a rate of £1,500 per day, giving £54,000" was not worked out               | A wrong sum was missed                                   |
| "May have been one cause of" becoming "is the most probable cause of" was not compared | A firmer conclusion was missed against an earlier report |

### Known to work in Word

| What                        | Result                                                                                                                      |
| --------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Following an edit           | Typing, Undo and a script edit show in about 4 seconds                                                                      |
| Style, Tone, Substance      | Wrong weekday, impossible date, wrong sum, table total, informal paragraph, loaded words, mixed names, labels and leftovers |
| Word's own numbering        | 4.9, 4.10, 4.11, 4.13 read as Word shows them, and the missing 4.12 reported                                                |
| Cross-references            | "Error! Reference source not found" and a paragraph that does not exist                                                     |
| One tracked change          | Exact, in 1.2 seconds; one Undo restored the text and the finding came back                                                 |
| 42 changes in 56,000 words  | 42 right, nothing else changed in 360,483 characters, in 8.7 seconds                                                        |
| First result, 56,000 words  | 11.5, 5.9 and 5.8 seconds with a development build                                                                          |
| Comparing an earlier report | 4 of 4 planted changes, after the correction above                                                                          |

### Gaps

Most of the gaps found here were closed the same day: see the next section.

- Co-authors and any other version of Word have not been tried.

## The AI inside Word, 27 December 2026

Word 16.0 on Windows, in a temporary document, driven by script. The general model was `openai/gpt-oss-120b` and the decision
model `typesafe/jev-1.16`, both through OpenRouter. The texts were invented, or published expert reports. The settings that
were there before were put back afterwards.

### Known to work in Word

| What                                      | Result                                                                                                        |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Tone and Substance, an invented report    | Every planted problem found in 8 to 9.5 seconds, 509 words                                                    |
| The same, a published report              | 25.5 seconds for 3,345 words. 11 findings, read below                                                         |
| Footnotes                                 | Two wrong sums found locally, and a note that contradicts its sentence found by AI                            |
| An earlier report                         | 3 of 3 planted changes: a cost and a cause locally, and another cause by AI. A reworded opinion stayed quiet  |
| Report requirements                       | The Practice Direction 35 list works, and never says that a report meets the rules                            |
| Profile                                   | Learn from the document, use, edit, history, go back, copy and delete                                         |
| Light, dark, high contrast, 320 to 600 px | Nothing overlaps or runs off the side. High contrast was imitated, not set in Windows                         |
| A group of 30 changes                     | Written in 4.5 seconds. One **Take back** removed all of them in 4.3 seconds                                  |
| Take back after a later edit              | Refused, rejected nothing, and said what to do                                                                |
| OpenAI and Claude connections             | Both answered through OpenRouter's matching addresses, outside Word. No key from either company was available |

### Faults found and corrected

- A sentence followed by a footnote mark was joined to the next one, in every check.
- The word count beside **Send** did not follow edits. **Take back** was ignored while the text was being scanned again.
- One paragraph could be questioned by the AI and by the local check. "I am to answer two questions" was read as a question.
- Without a house rule, only the commoner form of a word was offered.
- "Procedural Order No. 1, paragraph 17" was read as a paragraph of the report itself.

### The 11 findings on the published report

I read them against the text. No independent person has.

| Judgement            | Findings                                                                                                                                                                                                   |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Worth asking         | Two date forms, two mixed capitals, and two judgements stated as facts                                                                                                                                     |
| Doubtful             | Two pay-application statements: signed at the start and not the end, against "signed". Two statements, one with its own reasons beside it. A comma style found in a passage quoted without quotation marks |
| Caused by the file   | An opinion cut off by a page break in the extracted text. A quotation mark lost in the same way was not confirmed                                                                                          |
| Wrong, now corrected | The paragraph of a procedural order                                                                                                                                                                        |

### Gaps

- **How often findings are wrong has not been judged by anyone else.** One report was read this way in Word.
- **Co-authors and other versions of Word**, including Mac and the web, have not been tried.
- **No key from OpenAI or Anthropic** has been tried.
- The opinions reported with no reason vary a little from run to run.
- In the last correction, only the automated test was run, not Word again.

## The test pack in Word, 28 December 2026

The author supplied a pack of invented texts: 40 style cases, a report with 16 planted conflicts, the same report with none, and
seven changes to make between reviews. It was run only in the pane, in Word 16.0 on Windows, with `openai/gpt-oss-120b` and
`typesafe/jev-1.16` through OpenRouter. The pack is not in the repository, and no test holds its text.

### Results

| Tried                         | Result                                                                                                                                            |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| Style, 40 cases one at a time | 36 found. Not covered: a full stop after a heading, a list of one item, and sentence length. A non-breaking space was tried with one setting only |
| 16 planted conflicts          | 16 in every finished run. 14 by comparing statements and 2 by checking the statement itself                                                       |
| Same results each time        | Five fresh runs on the report: 22 findings in every one, and 2 more in some                                                                       |
| The report with no conflicts  | 1 finding, under Minor differences, in each of the last 3 finished runs                                                                           |
| Seven changes between reviews | All seen as they should be, each with one **Re-check** of 14 to 20 seconds                                                                        |
| Footnotes and endnotes        | 5 read, 4 of 4 planted differences found, notes unchanged                                                                                         |
| Changes to the text           | About 180 so far, 0 wrong. Tried beside a contents list, a link, a content control, a text box and a footnote                                     |
| **Take back** and Word's Undo | 5 of 5 groups and 12 of 12 places restored exactly                                                                                                |
| Another profile, and back     | The same findings returned. A form chosen on a finding was saved, and the finding went without another press                                      |
| Selection                     | Permission given in place, a rewording ticked and written as a tracked change, dates kept                                                         |
| Provider failures, forced     | Two replies that failed part way were asked again and nothing was lost. A busy provider: the section was named                                    |
| Every page                    | 320 and 600 px in light, dark and imitated high contrast: no sideways scroll, one filled button, three text sizes                                 |

### Faults found and corrected

- **Selection never gave a usable suggestion** with this model. The text goes out in quotation marks, and they came back with it.
- A suggestion could add "According to the records" to a plain statement with no warning. A source that appears or goes now needs a
  tick, whatever the model says.
- A reply that failed part way, sent as a success, ended the whole Substance run. It is now asked again.
- **Re-check was always refused in Word**, and saved answers were lost at every edit (ADR-0210).
- Up to 80 statements in a run were lost to small slips in the model's reply (ADR-0208).
- One difference in a figure could be listed twice, by two checks. The full test run showed it, not Word.
- A plan was taken as denied by what happened, and "should have been found" as denied by "was not recorded".
- What the report says of itself, such as "neither letter gives a date", was called an opinion with no reason.
- Failures of Tone and Substance were shown in technical words.

### Gaps

- **Nobody else has judged the findings.** The pack is invented, and the checks were corrected against it, so 16 of 16 is not a measure of
  accuracy on a real report. The findings on opinions with no reason still vary from run to run.
- The run that failed was not recorded, so the cause given above is the likely one. The correction was tried with forced failures.
- The model still suggests rewording that adds doubt, sometimes. The tick is the safeguard.
- High contrast was imitated in the pane, not set in Windows.
- Other versions of Word, co-authors, and keys from OpenAI or Anthropic have not been tried.

## Left out of earlier stages

- The AI half of TN-12 and TN-16 was built later (ADR-0202). It asks about opinions worded as fact and about certainty, and not
  about assumptions or instructions.
