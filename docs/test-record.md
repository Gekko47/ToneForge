# ToneForge test record

What has been tested, what it is known to do, and where the gaps are. One section per stage, newest last.
[`completion-outcomes.md`](completion-outcomes.md) says what must be true before the project is complete.

**How to read it.** "Works" means an automated test passes on text written for the test. Nothing here has been run in Word,
on a real report or with a live AI model unless it says so.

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
