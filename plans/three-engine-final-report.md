# Three-engine implementation: final report

All 62 batches are committed on `main`. Commands and results per batch are in
[three-engine-progress.md](three-engine-progress.md); differences from the plan are in
[three-engine-deviations.md](three-engine-deviations.md). Nothing here is a release claim.

| Phase                      | Batches | Delivered                                                              | Left open                                                               |
| -------------------------- | ------- | ---------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| 0 Baseline and guard rails | 1–3     | Baseline, ledger, size guard, perf and journey helpers                 | None                                                                    |
| 1 Contracts and consent    | 4–10    | ADRs, per-feature consent, shared pool and scheduler, plain navigation | None                                                                    |
| 2 Workspace and friction   | 11–17   | One run panel, workspace queue, zero-setup Style                       | Host behaviour                                                          |
| 3 Style consistency        | 18–32   | Variant families, formatting peers, internal references                | All families `partial` by documented exclusions                         |
| 4 Tone                     | 33–45   | Local measures, model stages, lens, wording ladder, re-check           | Live-model quality                                                      |
| 5 Substance                | 46–54   | Gates, confidence tiers, decisions, value alignment, local re-check    | X1 gap; X5 and X7 shown only with scripted links; polarity not compared |
| 6 Combined                 | 55–58   | Coordinator, related links, one Send, journey tests                    | Links appear only for the kind pairs in the relation table              |
| 7 Release                  | 59–62   | Calibration harness, performance and privacy checks, user guide        | See below                                                               |

## Needs a person

1. **Word host.** Run the matrix in [manual-verification.md](../docs/manual-verification.md), including ranged
   value replacement, navigation and tracked changes. The `word-host-evidence` gate is pending.
2. **Live models.** Run Tone and Substance with a real provider; record quality and timing.
3. **Calibration.** Annotate real documents under [calibration-protocol.md](../docs/calibration-protocol.md). Until
   then no threshold is calibrated.
4. **Real-document timing.** Follow the protocol in [perf-baselines.md](../docs/perf-baselines.md).
5. **Screen reader and visual checks** of the new surfaces.

## Decisions for the owner

- The initial task pane is 893 bytes over the Batch 1 baseline. The consolidated gate says not above it; the v2
  plan allows 1 KiB per UI batch. The `commands` bundle grew 13,920 bytes and has not been analysed.
- A contradiction that differs only by negation is not raised, because comparison does not read claim polarity.
- Some proven C10 and C7 conflicts fall below the presentation threshold and are not shown.
- The run panel shows no time estimate, although the v2 design lists one.
