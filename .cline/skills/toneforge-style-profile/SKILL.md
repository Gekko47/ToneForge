---
name: toneforge-style-profile
description: Work with ToneForge's learned style profile pipeline — sample capture, quality bands, deterministic metrics, optional semantic interpretation, and the draft/publish/activate record. Use when changing Learn Style, sample quality, style metrics, profiler output, profile versioning, or when analysis is not using the profile the user expects.
---

# Style Profile Pipeline

The profile is the product's reference point. It is learned in two layers:
deterministic measurements that always exist, and an optional semantic
interpretation that only exists with consent.

## When to use

- Changing sample capture, quality bands, or the Learn Style flow.
- Changing deterministic metrics or the measured profile.
- Changing profiler output or the semantic interpretation of a sample.
- Debugging "analysis is not using the profile I published".
- Changing profile diffing, changelogs, or version display data.

Trigger phrases: "learn style", "sample quality", "word count threshold", "metrics", "profiler", "profile draft", "publish profile", "active profile".

## When NOT to use

- Prompt gates, providers, or semantic review of a selection: use `toneforge-llm`.
- Schema, migrations, or the persisted `ProfileRecord`: use `toneforge-domain-state`.
- Profile page layout, stages rail, or copy: use `toneforge-fluent9-ux`.

## Pipeline

```text
Word selection or .txt import
    -> captureSample / captureFromText / captureFromFileText
    -> evaluateSampleQuality        (pass is the only gate)
    -> computeMeasuredProfile       (always)
    -> buildStyleProfile            (optional, consent-gated)
    -> learnStyleDraft              -> editable draft + evidence
    -> publishDraft                 -> immutable version
    -> activatePublished            -> effectiveProfile
```

## Non-negotiables

1. **Deterministic evidence is always produced.** Semantic interpretation is
   optional. A provider failure degrades the profile, it does not produce an
   empty one.
2. **Quality is confidence, not permission.** `pass`/`eligible` is the only
   blocking verdict. `level` (`insufficient`, `limited`, `good`, `strong`) says
   how much can be learned and must never gate the flow (D7).
3. **One threshold table.** [`SAMPLE_QUALITY_BANDS`](../../../src/style/sampleQuality.ts:21) is the single source
   (0 / 100 / 300 / 1 000 words); `DEFAULT_MIN_WORDS` (40) and
   `DEFAULT_MIN_SENTENCES` (2) hold the gate. Do not re-type these numbers in a
   component, a test, or a doc.
4. **Learning produces a draft.** Activation is a second, explicit press
   (ADR-0098). [`effectiveProfile`](../../../src/core/domain/ProfileRecord.ts:324) reads the active published
   version, else the draft — never a stale copy held by a component.
5. **No raw sample is persisted.** Evidence keeps the hash, counts, level, and
   reasons, never the text. The evidence schema carries no text field; do not
   add one.
6. **Learned and normative stay separate until resolution.** The style profile
   records what the writer does; governance records what the project requires.
   [`ResolvedPolicy`](../../../src/core/domain/ResolvedPolicy.ts:1) resolves them for analysis and planning.
7. **Imports are validated before use.** `.txt` only, up to
   [`MAX_TEXT_FILE_BYTES`](../../../src/style/textFileImport.ts:28) (1 MiB).
8. **Variants are sparse.** `StyleProfile.variants` is an optional sparse root;
   sections and fields carry no `.default(...)`, defaults come from
   [`resolveVariants`](../../../src/core/domain/StyleProfileVariants.ts:1), and
   writers delete a field/section that returns to default. Defaults add zero
   bytes per snapshot; state v17 stores retained snapshots as deltas against one
   base profile per record (ADR-0169), and
   `tests/unit/core/state/variantSnapshotBudget.test.ts` guards the half-budget
   bound (D18), including the all-sections worst case (109,547 bytes measured at
   Batch 32). Never raise the 256 KB bound.
   `variants.punctuation.serialComma` is an optional
   `unspecified | serial | nonSerial` field whose absent default is
   `unspecified`; it is report-only with no planner entry or correction
   (ADR-0154 R4). `variants.capitalisation` and `variants.abbreviations` are
   sparse toggle sections (`internalConsistency`, effective default `true`)
   exposed once implemented; the internal-consistency variant rules are
   report-only.

## Where it lives

| Concern                 | Module                                                            |
| ----------------------- | ----------------------------------------------------------------- |
| Capture                 | [`sampleCapture.ts`](../../../src/style/sampleCapture.ts:85)      |
| Quality gate and bands  | [`sampleQuality.ts`](../../../src/style/sampleQuality.ts:70)      |
| Deterministic metrics   | [`metrics.ts`](../../../src/style/metrics.ts:75)                  |
| Semantic interpretation | [`profiler.ts`](../../../src/style/profiler.ts:55)                |
| Learn into a draft      | [`learnStyle.ts`](../../../src/style/learnStyle.ts:84)            |
| Diff and changelog      | [`versioning.ts`](../../../src/style/versioning.ts:184)           |
| Draft/publish/activate  | [`ProfileRecord.ts`](../../../src/core/domain/ProfileRecord.ts:1) |

## Changing a threshold or a metric

1. Change the constant or the computation, not a caller.
2. If the value is user-visible, derive the copy from the result object; do not
   restate the number.
3. If the value changes what a profile contains, add a migration **only** when
   stored profiles must be reinterpreted; otherwise leave stored data alone.
4. Update the band-boundary tests, not just the happy path.
5. If the change alters the consent boundary, update [`docs/privacy-security.md`](../../../docs/privacy-security.md:1).

## Testing

`src/style/` is deterministic (except `profiler.ts`, which is consent-gated and
LLM-backed). Test capture, quality, and metrics directly with no mocks. Test
`buildStyleProfile` and `learnStyleDraft` with `MockAdapter`, and assert the
`includeRawText` gate throws before any provider call. Put suites under
`tests/unit/style/`.

## Verification

Run `npx vitest run tests/unit/style/` and `npx tsc --noEmit` first; then
`npm run verify` once.

## Referenced resources

- [`src/style/`](../../../src/style/learnStyle.ts:1) — the whole pipeline
- [`src/core/domain/ProfileRecord.ts`](../../../src/core/domain/ProfileRecord.ts:1) — draft, publish, audit
- [`src/core/domain/StyleProfile.ts`](../../../src/core/domain/StyleProfile.ts:1) — profile contract
- [`src/core/domain/ResolvedPolicy.ts`](../../../src/core/domain/ResolvedPolicy.ts:1) — learned vs normative
- [`docs/decision-log.md`](../../../docs/decision-log.md:1) — ADR-0098, ADR-0099
- [`docs/ux-state-matrix.md`](../../../docs/ux-state-matrix.md:1) — profile page states
