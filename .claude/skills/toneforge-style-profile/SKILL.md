---
name: toneforge-style-profile
description: Work on how ToneForge learns, stores and applies a writer's style profile. Use when changing src/style, Learn Style, sample quality, style metrics, profile versions or style variants, or when a review does not use the expected profile.
---

# Style profile

One `StyleProfile` drives review and reformatting. It holds a style, a tone or both
(`src/core/domain/profileHalves.ts`, ADR-0194), and records what the writer does;
`GovernanceProfile` records what the project requires, and
`src/core/domain/ResolvedPolicy.ts` combines them.

```text
sample → quality check → measured profile (always)
       → interpreted profile (optional, needs consent)
       → draft → publish → activate → effectiveProfile
```

## Where

| Concern                       | Module                                                      |
| ----------------------------- | ----------------------------------------------------------- |
| Capture and `.txt` import     | `src/style/sampleCapture.ts`, `src/style/textFileImport.ts` |
| Quality bands and minimum     | `src/style/sampleQuality.ts`                                |
| Measurement                   | `src/style/metrics.ts`                                      |
| Interpretation by a model     | `src/style/profiler.ts`                                     |
| Turning a sample into a draft | `src/style/learnStyle.ts`                                   |
| Versions and differences      | `src/style/versioning.ts`, `src/style/variantDiff.ts`       |
| Draft, publish, activate      | `src/core/domain/ProfileRecord.ts`                          |

## Rules

1. Measurement always produces a result. A provider failure means a less detailed
   profile, never an empty one.
2. Quality describes confidence. Only the minimum (`eligible`) blocks learning; the
   band never does.
3. Thresholds have one home, `sampleQuality.ts`. Derive copy and tests from its result
   rather than repeating the numbers.
4. Learning writes a draft. Activation is a separate, explicit step (ADR-0098).
5. The sample text is never stored: only its hash, counts, level and reasons.
6. Style variants are sparse and stay within the storage budget; see
   `toneforge-domain-state`.

Only `profiler.ts` and `learnStyle.ts` may reach a model (ADR-0158). The rest of
`src/style/` is pure.

## "It is not using my profile"

Check in this order: does the profile in use have that half set; is the version published **and** activated; what does
`effectiveProfile` return; does `ResolvedPolicy` override it with a governance rule;
is the field connected to a rule (`unwiredProfilePaths` in
`src/analysis/deterministic/ruleRegistry.ts`); and was the review run before the
profile changed?

## Test

`npx vitest run tests/unit/style tests/unit/core/domain`. Test measurement directly on
text. For the interpreted path use `MockAdapter`, and assert that without consent the
provider is never called.
