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
