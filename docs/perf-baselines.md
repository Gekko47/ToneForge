# ToneForge Performance Baselines

Baseline values are intentionally recorded as measurements to collect on the
available Word hosts; release targets are not invented without host evidence.

| Scenario                     | Measurement                                  | Baseline status              | Collection method                                          |
| ---------------------------- | -------------------------------------------- | ---------------------------- | ---------------------------------------------------------- |
| Small edit to finding update | Time from Word change event to status update | Pending Desktop Word run     | Enable observer diagnostics and record timestamps          |
| 50k-word document            | Peak memory and scan duration                | Pending Desktop Word run     | Use a sanitized fixture; compare before/after batch review |
| Review batch construction    | Time to partition nodes                      | Unit-test baseline available | `performance.now()` around `partitionReviewBatches`        |
| Cancellation                 | Time from AbortSignal to stopped review      | Unit-test baseline available | Abort before the next batch and record completion          |
| Large finding list           | Task-pane render duration                    | Unit-test baseline available | Render paginated `FindingsList` with 500 findings          |

The current implementation uses a debounced observer, bounded AI batches,
AbortSignal propagation, and incremental finding-list rendering. The observer
still requires a live Word change-range source for precise dirty-node mapping;
until that host event is verified, it conservatively rescans the current
structured nodes rather than claiming a measured incremental latency.

## Repository verification baseline (2026-12-19)

Measured on Windows 11 Pro with Node v26.12.1 and npm 12.0.2 at
`HEAD 8e5709fedbc957030cdf35dfd7d318bcef6ade89`. These are engineering
baselines, not release targets; the synthetic 50,000-word engine numbers arrive
with Batch 3. See [`three-engine-baseline.md`](three-engine-baseline.md) for
the full record and the 86 over-cap files.

| Stage                   | Wall time | Observed result                                                                           |
| ----------------------- | --------: | ----------------------------------------------------------------------------------------- |
| `npm ci`                |  230.85 s | 1,321 packages added, 1,322 audited; exit 0                                               |
| `npm run typecheck`     |    9.74 s | `tsc --noEmit` clean; exit 0                                                              |
| `npm run lint`          |    6.71 s | `eslint src tests --max-warnings 0` clean; exit 0                                         |
| `npm run test`          |   147.2 s | 286 test files, 4,447 tests passed; exit 0                                                |
| `npm run test:coverage` |  302.13 s | 286 files, 4,447 tests; 93.83% statements/lines, 84.44% branches, 95.8% functions; exit 0 |
| `npm run build:check`   |   11.53 s | webpack 5.111.1 compiled in 9,365 ms; 18 hashed JS assets; exit 0                         |

Production bundle at that baseline: 18 hashed JavaScript assets totalling
1,676,395 bytes. Largest initial entry point: `semantic` at 647,918 bytes
(`taskpane` 647,903; `commands` 635,544). Artifact budget reported by the
check: 737,280 bytes (720 KiB).

## Engine baselines, synthetic 50,000-word document

Measured 2026-12-19 on Windows 11 Pro (local workstation class / audit
sandbox), Node v26.12.1, npm 12.0.2, using
`tests/helpers/syntheticDocument.ts` (`words: 50_000`, `seed: 1`, 40 sections)
and `tests/unit/perf/deterministicBaseline.test.ts` (median of five runs;
`TF_PERF=skip` was not set). These are engineering baselines, not release
targets. Word-host timing remains pending human evidence (ADR-0051).

| Stage                                                    | Median of 5 | Budget / note                               |
| -------------------------------------------------------- | ----------: | ------------------------------------------- |
| Existing deterministic review (`runDeterministicReview`) |    132.9 ms | Regression baseline; new Style rules ≤ +25% |

## Three-engine validation (2026-12-24)

Windows 11 Pro, Node v26.12.1, synthetic 50,000-word document, median of five runs. These are Node engine
figures; no Word host was measured.

| Stage                                       | Median of 5 | Ceiling |
| ------------------------------------------- | ----------: | ------: |
| Structure map build                         |     25.8 ms |   50 ms |
| Changed-block diff                          |      0.5 ms |   30 ms |
| Section-function classification (40 × 100)  |      4.1 ms |   10 ms |
| Measured tone features and dimensions       |     68.4 ms |  400 ms |
| Segmentation and tone preflight             |     17.8 ms |   50 ms |
| Tone aggregation and departures             |      4.9 ms |  100 ms |
| Variant tally (three representative scans)  |      1.9 ms |  300 ms |
| All Style variant rules                     |      5.4 ms |  150 ms |
| Internal-reference scan                     |      4.1 ms |   50 ms |
| Workspace: build 500 cards                  |      0.8 ms |   50 ms |
| Workspace: filter and step a 500-item queue |      0.1 ms |   16 ms |
| Local re-check of one value pair            |      0.4 ms |  300 ms |
| Existing deterministic review (CPU)         |  125–141 ms |  166 ms |

The existing deterministic review is three separate runs of that test alone (about 101 ms wall), against the
132.9 ms baseline plus 25%. In one run alongside the other suites it read 188 ms of CPU, within the guard's 2×
tolerance but over the ceiling, so only an isolated run is a fair measurement.

Every budget is enforced by `npm run test`. `npm run test:coverage` records timings and does not enforce them (owner's
decision, 2026-12-26): instrumentation about doubles the time, and two budgets failed CI there by 3 and 11 ms while
passing in the normal run.

With the expert-report checks (2026-12-26, same computer), the same test run alone six times read 125, 125, 140, 141,
156 and 172 ms of CPU (118–124 ms wall): a median of 140.5 ms, with one run over the 166 ms ceiling. The CPU clock
moves in steps of about 16 ms, so single runs vary by that much. The synthetic document no longer repeats words by
chance; the previous commit read 125–126 ms of CPU on the new text. The capitals rule was then trimmed, and alone it takes
about the 25 ms it took before this stage.

### Tone on this computer

A 50,000-word document made of invented reports, median of five runs, 2026-12-26: 163 ms alone and 243 ms beside other
tests. It runs apart from the Style scan. The test allows 250 ms with the usual tolerance of 2. Word is not measured.

### Questions, reasons and assumptions

An invented 50,000-word report that reaches every limit, one run, 2026-12-26: 0.26 s on the computer, 49 requests and about
507,000 characters sent, beyond what Substance sent before. 240 comparisons are asked for and the rest are counted under
_What was checked_. The provider's own time is not measured, nor is Word.

### Requirements and earlier reports

An invented 50,000-word report, one run beside other tests, 2026-12-26: the checklist took 39 ms. Comparing it with an
earlier version in which every sentence is alike took 0.8 s. The comparison runs only while its sheet is open, so typing
does not wait for it. Word is not measured.

### Bundle

| Initial entry | Now (bytes) | 2026-12-19 baseline |  Change |
| ------------- | ----------: | ------------------: | ------: |
| `taskpane`    |     648,796 |             647,903 |    +893 |
| `semantic`    |     648,811 |             647,918 |    +893 |
| `commands`    |     649,464 |             635,544 | +13,920 |

All are under the 737,280-byte cap; the 18 JavaScript assets total 2,060,278 bytes. The task pane is 893 bytes
above the baseline: within the v2 allowance of 1 KiB per UI batch, but not at or below the baseline as the
release gate in the consolidated plan words it. The growth of `commands` has not been analysed.

### Model-bound wall clock

Calls, not seconds, are fixed by the document. Seconds depend on the provider and have not been measured
against a live one. Tone runs `ceil(batches / 6)` rounds plus at most 24 adjudications; Substance extracts in
`ceil(batches / 6)` rounds plus at most 60 adjudications. In Combined review at most six calls are in flight
across both engines.

| Document     | Tone batches (rounds) | Substance extraction batches (rounds) |
| ------------ | --------------------: | ------------------------------------: |
| 5,000 words  |                 6 (2) |                                 4 (2) |
| 50,000 Quick |                20 (7) |                               40 (20) |
| 50,000 Full  |               60 (20) |                               40 (20) |

Worked example, **assuming** 5 s per call: Tone Quick on 50,000 words is 7 rounds (35 s) plus up to 8
adjudication rounds (40 s). Substance extraction is 20 rounds (100 s); 60 adjudications one after another would
add 300 s. The run panel states that duration depends on the provider and shows no time estimate.

### Word-host timing protocol (pending human evidence)

1. Open a sanitised 50,000-word document in desktop Word and, separately, Word on the web.
2. Open Full review, then each of its Style, Tone and Substance tabs.
3. Record seconds from the click to the first result and to completion, and the provider and model.
4. Record peak memory, and whether Word stayed responsive while typing during a run.

## Style findings in Word, 29 December 2026

Word 16.0 on Windows, development build, invented text in a temporary document, driven by script. Seconds until the findings show:
the middle of four edits, and one opening. It is not host verification (ADR-0051). Typing was not timed.

| Words  | After an edit, before | After | Opening, before | After |
| ------ | --------------------: | ----: | --------------: | ----: |
| 5,000  |                   3.9 |   2.5 |             7.6 |   3.7 |
| 56,000 |                   6.8 |   3.7 |             9.8 |   5.2 |

At 56,000 words an edit is now 1.2 s waiting for typing to stop, 1.9 s reading and 0.4 s checking. The 5,000-word "after" was timed
before the last correction to `sessionCapabilities.ts`. Set `DEBUG_CONSISTENCY=1` to log each step as `[timing]` (ADR-0212).

The old and new code were run on the same document, with a table, list, footnotes, headers and tracked changes. What they read and
the 89 to 93 findings were the same on opening and after typing, adding and deleting a paragraph. In one comparison Word was still
laying out a new table, so its line spacing differed between two reads; the findings did not, and it did not recur once settled.
