# ToneForge Three-Engine Implementation Baseline

Recorded 2026-12-19 by Batch 1 (W0.1) of the three-engine implementation plan.
The registered execution and reference inputs are
[`plans/toneforge-three-engine-implementation-plan-v2.md`](../plans/toneforge-three-engine-implementation-plan-v2.md)
and
[`plans/toneforge-three-engine-implementation-plan-reviewed.md`](../plans/toneforge-three-engine-implementation-plan-reviewed.md);
their verbatim archive copies are under `plans/archive/`.
Only commands run on this checkout are recorded; nothing below is inherited
from an earlier audit. A green automated run is not a release claim: the
human Word-host evidence gate remains open (ADR-0051).

- Repository: `c:/repos/ToneForge`
- `HEAD` at the start of Batch 1: `8e5709fedbc957030cdf35dfd7d318bcef6ade89`
- Branch: `main`
- Toolchain: Node `v26.12.1`, npm `12.0.2` (satisfies `package.json` Node
  `>=26.0.0`, npm `>=12.0.2`)
- Operating system: Windows 11 Pro
- Working tree before this batch: clean except for three untracked plan
  inputs (`plans/toneforge-three-engine-implementation-plan-consolidated.md`,
  `plans/toneforge-three-engine-implementation-plan-reviewed.md`,
  `plans/toneforge-three-engine-implementation-plan-v2.md`)

## 1. Verification baseline

Commands were run in this order on the checkout above; wall time is elapsed
time reported by a `System.Diagnostics.Stopwatch` around the command.

| Command                 | Exit | Wall time | Observed result                                                                                         |
| ----------------------- | ---- | --------- | ------------------------------------------------------------------------------------------------------- |
| `node -v`               | 0    | < 1 s     | `v26.12.1`                                                                                              |
| `npm -v`                | 0    | < 1 s     | `12.0.2`                                                                                                |
| `npm ci`                | 0    | 230.85 s  | `added 1321 packages, audited 1322 packages`; 42 vulnerabilities reported; 4 install scripts blocked    |
| `npm run typecheck`     | 0    | 9.74 s    | `tsc --noEmit` clean                                                                                    |
| `npm run lint`          | 0    | 6.71 s    | `eslint src tests --max-warnings 0` clean, zero warnings                                                |
| `npm run format`        | 1    | 16.13 s   | 3 pre-existing untracked plan inputs failed Prettier (see §7); no repository source flagged             |
| `npm run test`          | 0    | 147.2 s   | 286 test files passed; 4,447 tests passed (Vitest duration 145.15 s)                                    |
| `npm run test:coverage` | 0    | 302.13 s  | 286 test files; 93.83% statements, 93.83% lines, 84.44% branches, 95.8% functions (duration 295.90 s)   |
| `npm run build:check`   | 0    | 11.53 s   | webpack 5.111.1 compiled in 9,365 ms; 18 hashed JS assets; artifact check passed (budget 737,280 bytes) |

Notes on the observed results:

- `npm ci` printed 42 audit findings (24 moderate, 11 high, 7 critical) and
  four blocked install scripts from npm's install-script policy. Installation
  still exited 0 and the full suite passed; dependency remediation is outside
  this batch.
- `npm run test:coverage` measured 84.44% branches and 95.8% functions. The
  existing `docs/project-state.md` text records 84.45% branches and 95.80% —
  a 0.01 rounding difference, recorded here rather than silently copied.
- The `format` command's exit 1 was the pre-existing untracked plan-input
  state. Batch 1 adds the plan inputs (and verbatim archive copies) to
  `.prettierignore` beside the existing specification-input exception so the
  format gate checks repository source and the batch's own formatted docs
  without reformatting verbatim specification prose; see
  [`plans/three-engine-deviations.md`](../plans/three-engine-deviations.md).

### Bundle bytes (`npm run build:check`)

The production build emitted 18 hashed JavaScript assets totalling
1,676,395 bytes (1,637.1 KiB). Entry points:

| Entry point | Initial JS bytes | Composition                                                            |
| ----------- | ---------------- | ---------------------------------------------------------------------- |
| `taskpane`  | 647,903          | `runtime` 12,949 + `vendors` 554,392 + `905` 80,367 + `taskpane` 195   |
| `semantic`  | 647,918          | `runtime` 12,949 + `vendors` 554,392 + `905` 80,367 + `semantic` 210   |
| `commands`  | 635,544          | `runtime` 12,949 + `vendors` 554,392 + `626` 59,586 + `commands` 8,617 |

The artifact check reports a maximum JavaScript budget of 737,280 bytes (720
KiB); the largest entry point above is 647,918 bytes. Lazy chunks
(`202`, `351`, `600`, `62`, `728`, `781`, `789`, `834`, `97`, `common`,
`fluent`) are emitted separately.

## 2. Product foundation verification

The plan's existing foundation path was re-read in source and checked by the
tests named below. Every element is present; no competing profile model or
second governance envelope exists.

| Foundation step                                 | Source evidence                                                                                                                                                                                                                                                                                                                                                                               | Test evidence                                                                                                                                                                                                                |
| ----------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Sample capture                                  | `captureSample` / `captureFromText` in [`src/style/sampleCapture.ts`](../src/style/sampleCapture.ts)                                                                                                                                                                                                                                                                                          | [`tests/unit/style/sampleCapture.test.ts`](../tests/unit/style/sampleCapture.test.ts)                                                                                                                                        |
| Quality gate                                    | `evaluateSampleQuality` in [`src/style/sampleQuality.ts`](../src/style/sampleQuality.ts): default minimum 40 words and 2 sentences; `SAMPLE_QUALITY_BANDS` are confidence bands, not gates                                                                                                                                                                                                    | [`tests/unit/style/sampleQuality.test.ts`](../tests/unit/style/sampleQuality.test.ts)                                                                                                                                        |
| Deterministic measurement                       | `computeMeasuredProfile` in [`src/style/metrics.ts`](../src/style/metrics.ts)                                                                                                                                                                                                                                                                                                                 | [`tests/unit/style/metrics.test.ts`](../tests/unit/style/metrics.test.ts)                                                                                                                                                    |
| Optional consented semantic interpretation      | `learnStyleDraft` in [`src/style/learnStyle.ts`](../src/style/learnStyle.ts) calls `buildStyleProfile` only when `includeSemantic` is true; [`src/ai/prompts/profilePrompts.ts`](../src/ai/prompts/profilePrompts.ts:154) `buildProfilePromptV2` throws unless `includeRawText === true`                                                                                                      | [`tests/unit/style/learnStyle.test.ts`](../tests/unit/style/learnStyle.test.ts); [`tests/unit/style/profiler.test.ts`](../tests/unit/style/profiler.test.ts)                                                                 |
| Editable `StyleProfile` draft                   | `createEmptyProfile` in [`src/core/domain/StyleProfile.ts`](../src/core/domain/StyleProfile.ts:915); `learnStyleDraft` returns a schema-parsed draft with `sourceSampleIds`                                                                                                                                                                                                                   | [`tests/unit/core/domain/StyleProfile.test.ts`](../tests/unit/core/domain/StyleProfile.test.ts); [`tests/unit/style/learnStyle.test.ts`](../tests/unit/style/learnStyle.test.ts)                                             |
| `ProfileRecord` revision                        | [`src/core/domain/ProfileRecord.ts`](../src/core/domain/ProfileRecord.ts): draft, immutable published versions, audit trail, `createRecord` / `updateDraft` / `publishDraft` / `activatePublished` / `restoreAsDraft`; persisted by `saveProfileRecord` / `loadProfileRecord` in [`src/core/state/persistence.ts`](../src/core/state/persistence.ts:557)                                      | [`tests/unit/core/domain/ProfileRecord.test.ts`](../tests/unit/core/domain/ProfileRecord.test.ts); [`tests/unit/core/state/profileRecordPersistence.test.ts`](../tests/unit/core/state/profileRecordPersistence.test.ts)     |
| `GovernanceProfile` ownership                   | [`src/core/domain/GovernanceProfile.ts`](../src/core/domain/GovernanceProfile.ts:497): `style`, `rules`, `scope`, `protection`, `editorial`, `provenance`; `createGovernanceProfile` wraps a `StyleProfile`; `saveProfileRecord` seeds/refreshes it; `updateGovernancePolicy` bumps `version` and appends history                                                                             | [`tests/unit/core/domain/GovernanceProfile.test.ts`](../tests/unit/core/domain/GovernanceProfile.test.ts); [`tests/unit/core/state/terminologyPersistence.test.ts`](../tests/unit/core/state/terminologyPersistence.test.ts) |
| `resolveResolvedPolicy()` output and provenance | [`src/core/domain/ResolvedPolicy.ts`](../src/core/domain/ResolvedPolicy.ts:251): parses profile and governance, resolves house style/language/typography/semantic and governance policy, and records provenance (`profileId`, `profileRevision`, `governanceId`, `governanceVersion`, timestamps) at lines 288–295                                                                            | [`tests/unit/core/domain/ResolvedPolicy.test.ts`](../tests/unit/core/domain/ResolvedPolicy.test.ts)                                                                                                                          |
| Analysis context carries profile and governance | `acquireAnalysisContext` in [`src/word/analysisAcquisition.ts`](../src/word/analysisAcquisition.ts:1173) defaults policy to `createGovernanceProfile(options.profile)` (line 1187) and returns `createAnalysisContext({ profile: options.profile, policy, … })` (lines 1274–1281); [`src/analysis/analysisContext.ts`](../src/analysis/analysisContext.ts:133) carries `profile` and `policy` | [`tests/unit/analysis/analysisContext.test.ts`](../tests/unit/analysis/analysisContext.test.ts)                                                                                                                              |

No foundation element was missing or materially different, so no
plan/ROADMAP reconciliation stop was triggered.

## 3. Resolved VERIFY items (R:B0.1 (a)–(f) and v2 W0.1 (g)–(n))

### (a) How `DeterministicRuleContext` exposes nodes and text

[`src/analysis/deterministic/contracts.ts`](../src/analysis/deterministic/contracts.ts:262)
defines `DeterministicRuleContext` with:

- `context: AnalysisContext` — text via `context.text` (equal to
  `identity.analysisText`) and nodes via `context.nodes`; full snapshot and
  formatting are on the context too.
- `profile: DeterministicStyleProfile` — resolved deterministic projection
  from `deterministicProfileOf(policy.profile)`.
- `policy: ResolvedPolicy`.
- `examinedNodes: readonly DocumentNode[]` — the narrowed set this run
  examined, equal to `context.nodes` on a full scan
  (`deterministicReviewEngine.ts:269-285`).

Each `DocumentNode` carries optional `text` and optional `sourceRange`
(`startOffset`/`endOffset` in the accept-all view and `rawStartOffset`/
`rawEndOffset` in the raw view). Rules therefore read text and nodes from the
context or `examinedNodes`, never from Office or a host reader.

### (b) Coordinate spaces for findings, changes and nodes

Verified in source as stated by the plan:

- [`src/core/domain/Finding.ts`](../src/core/domain/Finding.ts:39) defines
  `range.start`/`end` as character offsets in the reviewed analysis view.
- [`src/core/domain/DocumentSnapshot.ts`](../src/core/domain/DocumentSnapshot.ts:12)
  documents `SourceRange.startOffset`/`endOffset` as accept-all analysis-view
  offsets matching finding/change character ranges, and
  `rawStartOffset`/`rawEndOffset` as raw `body.text` offsets for Word range
  APIs (`Range.set`/`Range.select`) that still count tracked deletions.
- Acquisition maps raw paragraph ranges through
  `alignRawToReviewed` and records both pairs
  ([`src/word/analysisAcquisition.ts`](../src/word/analysisAcquisition.ts:1330),
  [`src/word/documentReader.ts`](../src/word/documentReader.ts:440)).
- `locate`/navigation and apply relocate a reviewed offset to raw before
  touching Word (`src/word/sourceLocator.ts:101-152`;
  `src/word/revisionAdapter.ts:1601-1704`).

### (c) `analysisText` window and `analysisStart`

`AnalysisContext.identity` carries `fullText`, `analysisText`,
`analysisStart`, `analysisEnd`, and `analysisTruncated`
([`src/analysis/analysisContext.ts`](../src/analysis/analysisContext.ts:114)).
`createAnalysisContext` fills `analysisStart` from the snapshot (default 0)
and sets `context.text = identity.analysisText` (lines 154–162).
`analysisText` is a window into `fullText` (`fullText.slice(0, maxChars)`).

**Baseline finding:** every current production acquisition sets
`analysisStart = 0` ([`src/word/analysisAcquisition.ts`](../src/word/analysisAcquisition.ts:1458),
[`src/word/documentReader.ts`](../src/word/documentReader.ts:222), and
`src/word/documentReader.ts:507`), and no source module currently computes a
document-absolute offset by adding `analysisStart` to a window-local offset
(a repository search finds only propagation of the field). Tests seed
non-zero node `SourceRange` offsets
([`tests/unit/word/protectionApply.test.ts`](../tests/unit/word/protectionApply.test.ts:273)),
but no test exercises a non-zero `AnalysisContext.identity.analysisStart`.
Later batches introducing structure/Tone/Combined must add that test and the
`analysisStart + localOffset` mapping rather than assuming it exists.

### (d) `allowUnredacted = false` skips extraction rather than redacting

Confirmed in [`src/analysis/consistency/indexedEngine.ts`](../src/analysis/consistency/indexedEngine.ts:419):
when a provider exists but `!request.allowUnredacted`, the engine pushes
"Extraction was skipped: no class-level redaction is implemented, so document
text was not sent unless you opt out of redaction for this run; nothing was
compared." and does not call `extractClaims`. The request default is
`allowUnredacted: false`
([`src/analysis/consistency/contracts/request.ts`](../src/analysis/consistency/contracts/request.ts:43)).
The confirmation is component state in `ConsistencyReview.tsx:91` and resets
to `false` on mount. When allowed, the evidence/plan prompt gate still uses
`includeRawText` / `allowUnredacted` explicitly
(`indexedEngine.ts:632-633,699-700`; `SystemOneCompiler.ts:398-400`).

### (e) `buildConsistencyDocument(snapshot)` parity

No `src/analysis/structure/` module or `buildConsistencyDocument` exists yet
(confirmed absent). The current inline builder is
`src/taskpane/pages/ConsistencyReview.tsx` (since retired; see `plans/three-engine-deviations.md`):
it maps snapshot nodes to blocks, converts `heading` nodes to `## <trimmed
title>` (skipping empty headings), leaves other nodes as their `text ?? ""`,
sections are collected from headings, and blocks are joined with `\n\n`.
Parity testing must pin this behaviour when the pure adapter is introduced in
the structure batch; the baseline does not swap it in.

### (f) Where `ResolvedPolicy` is resolved and provenance binding

`resolveResolvedPolicy(profile, governance)` is the pure resolver
([`src/core/domain/ResolvedPolicy.ts`](../src/core/domain/ResolvedPolicy.ts:251))
and records provenance at lines 288–295. It is called:

- by the deterministic review engine when no resolved policy option is
  supplied ([`src/analysis/deterministic/deterministicReviewEngine.ts`](../src/analysis/deterministic/deterministicReviewEngine.ts:213));
- by the reformat path ([`src/reformat/orchestrator.ts`](../src/reformat/orchestrator.ts:158));
- by tests directly.

The captured `AnalysisContext` already carries the matching `profile` and
`policy` (`createAnalysisContext` inputs at
`analysisContext.ts:133-136`, populated by `acquireAnalysisContext` from
`options.profile` and `options.policy ?? createGovernanceProfile(options.profile)`).
That is the provenance to bind to Tone and Combined: resolve once from the
captured `context.profile` + `context.policy` (or pass a supplied
`resolvedPolicy`), never re-read persisted state inside a run. No combined
or Tone capture path exists yet, so the binding is a verified input contract
rather than an implemented shared runner.

### (g) `PaneRouter.tsx` consistency report lifting

`PaneRouter` has **two** shell components after the active-profile
conditional ([`src/taskpane/shell/PaneRouter.tsx`](../src/taskpane/shell/PaneRouter.tsx:539)):

- `PaneShellWithoutProfile` (lines 564–777) declares its own
  `const [consistencyResult, setConsistencyResult] = useState<ConsistencyReport | null>(null)`
  at line 574 and passes it to `ConsistencyReview`, `DebuggingPanel`, Home,
  and the header.
- `PaneShellWithProfile` (lines 779–1940) independently declares the same
  state at line 943 and passes it to the same consumers.

A second lifted store (workspace/run state) cannot be mounted inside either
branch without splitting it; it must be created above the
`!activeProfile ? … : …` conditional in `PaneRouter` (or in a provider
wrapping that conditional) and shared by both shells.

### (h) Deterministic Review apply and confirmation

Deterministic Review applies through
[`applyReviewedPlan`](../src/reformat/orchestrator.ts:1332) from the overlay
handlers `overlayAccept` and `overlayAcceptAll`
([`src/taskpane/shell/PaneRouter.tsx`](../src/taskpane/shell/PaneRouter.tsx:1476)
and `1566`). Confirmation is the overlay's per-finding **Accept** or group
**Accept all of this type** press (`FindingDetailOverlay.tsx:213-235`), gated
by `acceptBlocker`/`acceptBlockerReason` and review-gate conditions, with the
plan's changes already previewed (`previewPlanRef`). `applyReviewedPlan`
re-checks schema v2, complete coverage, `prepareTrackedEditing`, fresh
document hash (staleness), and unresolved conflicts before writing through
the revision adapter. There is no separate confirmation dialog for a single
deterministic accept; the explicit press is the confirmation.

### (i) Default of tracked editing

**Enabled by default.** `readEnabled()` in
[`src/reformat/trackedEditing.ts`](../src/reformat/trackedEditing.ts:19)
returns `localStorage.getItem(TRACKED_EDITING_KEY) !== "false"`, and returns
`true` if storage throws. Readiness is separate: `trackedEditingPrepared`
stays false until `prepareTrackedEditing` probes the real host (lines 34–60).

### (j) Deterministic engine without a `ProfileRecord`; profile-free rules

The engine requires an `AnalysisContext.profile` and `context.policy`
(`resolveResolvedPolicy(context.profile, context.policy)` at
`deterministicReviewEngine.ts:213-214`). A schema-valid minimal profile is
`createEmptyProfile(name)` ([`src/core/domain/StyleProfile.ts`](../src/core/domain/StyleProfile.ts:915)),
with matching minimal governance from `createGovernanceProfile(profile)`
([`src/core/domain/GovernanceProfile.ts`](../src/core/domain/GovernanceProfile.ts:525)).
So a deterministic run does not require a `ProfileRecord`; the Context only
needs those two values.

**No rule declares zero `profilePaths` today.** `DeterministicRule.profilePaths`
is required in [`src/analysis/deterministic/ruleRegistry.ts`](../src/analysis/deterministic/ruleRegistry.ts:325);
a search finds no `profilePaths: []` and no `requiresProfile` field, and
[`tests/unit/analysis/deterministic/ruleRegistry.test.ts`](../tests/unit/analysis/deterministic/ruleRegistry.test.ts:106)
asserts `rule.profilePaths.length > 0` for every rule. Therefore no
profile-free rule set exists yet; the Phase 2 document-only rules must be
added with the `requiresProfile` change.

### (k) Semantic review on a navigated selection

`navigateToFinding` ([`src/word/sourceLocator.ts`](../src/word/sourceLocator.ts:41))
selects the finding's character range in Word (relocating reviewed offsets
to the raw view and refusing out-of-range or unsupported hosts).
`readSelectionScope` ([`src/word/selectionScope.ts`](../src/word/selectionScope.ts:165))
reads the current selection (including caret-in-paragraph handling) into a
schema-validated `SemanticSelectionAnchor` carrying document id, node ids,
raw offsets, selected text and hash. `SemanticReview` already consumes
`readSelectionScope` before calling `reviewSemanticSelection`
([`src/taskpane/pages/SemanticReview.tsx`](../src/taskpane/pages/SemanticReview.tsx:349));
`applyApprovedSemanticRevision` ([`src/reformat/semanticApply.ts`](../src/reformat/semanticApply.ts:175))
resolves the anchor and applies a whole-paragraph revision where supported or
requires `supportsRangedReplacement` for a partial range. So yes: a passage
selected by `navigateToFinding` is a valid anchor for both semantic review
and approved apply, subject to the host's ranged-replacement capability and
the existing preservation gates.

### (l) Extraction batching and sequencing

`buildExtractionBatches` ([`src/analysis/consistency/extraction/batch.ts`](../src/analysis/consistency/extraction/batch.ts:55))
builds one batch per Markdown-heading-delimited section that has paragraphs
(paragraphs split on blank lines; no separate character or paragraph count
cap in the batcher). `extractClaims`
([`src/analysis/consistency/extraction/batchExtractor.ts`](../src/analysis/consistency/extraction/batchExtractor.ts:174))
iterates with `for (const batch of batches)` and awaits each provider call,
so extraction is **sequential** (one call at a time), retried only for
transient errors, with a default 30 s per-call timeout
(`DEFAULT_TIMEOUT_MS`, lines 63–66). No extraction concurrency exists yet.

### (m) Value normaliser spans

The value normalisers do **not** expose matched text spans.
`parseNumericParts` ([`src/analysis/consistency/normalisation/quantities.ts`](../src/analysis/consistency/normalisation/quantities.ts:29))
is internal and returns `{ value, multiplier, suffix }`;
`normaliseValue` returns a `ClaimValue` with `raw`, optional
`normalized`/`unit`/`currency` and no offsets. `normaliseDate` /
`extractDates` likewise return parsed fields without match offsets. Evidence
spans come from `locateEvidence`, which anchors the model-quoted evidence
text in its paragraph (`batchExtractor.ts:126-157`), not from the value
normalisers. Value-span localisation must be implemented separately for
value alignment.

### (n) Where `semanticOptIn` is written; inline-grant feasibility

The only UI writer is the "Allow semantic analysis" switch in
[`src/taskpane/components/RedactionSettingsSection.tsx`](../src/taskpane/components/RedactionSettingsSection.tsx:29),
which calls the settings-page `onChange` with a rebuilt settings object; the
explicit settings draft mapping includes `semanticOptIn`
([`src/taskpane/settings/settingsModel.ts`](../src/taskpane/settings/settingsModel.ts:101),
`124-125`, `270-271`). Readers are `SemanticReview.tsx:416`,
`SemanticStyle.tsx:232,340`, and `DebuggingPanel.tsx:151`. An inline grant
is feasible through one shared writer (the plan's later
`grantFeatureConsent` action), but no inline writer exists today; adding one
must not derive or overwrite the other consent flags.

## 4. Additional Batch 1 key checks

| Check                                                                                | Result                                                                                                                                                                                                                                                                              |
| ------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Last ADR number                                                                      | `ADR-0159` (`docs/decision-log.md`, "The Office testing toolkit moves to the latest Microsoft releases…"). ADR-0160 onward are not present and are allocated by the plan.                                                                                                           |
| `src/analysis/anchorResolution.ts`                                                   | Absent; location/validation lives in `analysis/consistency/extraction/evidenceValidator.ts`, `word/selectionScope.ts`, `word/rangeResolution.ts`.                                                                                                                                   |
| `requiresProfile` / empty `profilePaths`                                             | No `requiresProfile` field anywhere in `src`; no `profilePaths: []`; `ruleRegistry.ts:325` requires the array and `ruleRegistry.test.ts:106` asserts length > 0.                                                                                                                    |
| `resolveResolvedPolicy` needs profile + governance                                   | Yes: signature takes `(profileInput: StyleProfile, governanceInput: GovernanceProfile)` and parses both (`ResolvedPolicy.ts:251-256`).                                                                                                                                              |
| `GovernanceProfileSchema.parse({})` validity                                         | **Invalid**: `id`, `style`, and `provenance` (`createdAt`, `createdBy`) are required (`GovernanceProfile.ts:497-520`). A minimal profile must be created with `createGovernanceProfile(style)` (which supplies id, style, rule/scope/protection/editorial defaults and provenance). |
| `language.lists` serial-comma expressibility                                         | Not expressible today: `language.lists` is a boolean list-punctuation consistency toggle (`StyleProfile.ts:515`); it has no serial-vs-non-serial preference. The planned optional `variants.punctuation.serialComma` field is required for that expressiveness.                     |
| `scripts/validate-skills.mjs` canonical list                                         | `CANONICAL_SKILLS` has 11 entries: `ponytail` plus ten `toneforge-*` skills (`architecture`, `consistency`, `domain-state`, `findings-pipeline`, `fluent9-ux`, `llm`, `officejs`, `scaffold`, `style-profile`, `testing`). Both `.cline/skills` and `.roo/skills` match.            |
| `variantKey` location                                                                | No `variantKey` module or `src/rules/variants/` directory exists yet (`src/shared/utils` has no `variantKey.ts`).                                                                                                                                                                   |
| `PaneRouter.tsx` shell branches                                                      | Two (`PaneShellWithoutProfile`, `PaneShellWithProfile`), each holding its own lifted state; see (g).                                                                                                                                                                                |
| `ConsistencyRunOptions`                                                              | Exists at `src/analysis/consistency/indexedEngine.ts:80`, with optional `provider`, `decisionProvider`, `decisionFallbackPolicy`, `generalModel`, `decisionModel`, `signal`, `isCurrent`, `onProgress`, `currentRevision`, `now`, and `store`.                                      |
| `reviewSemanticSelection` / `applyApprovedSemanticRevision` on a navigated selection | Yes, subject to capability/preservation gates; see (k).                                                                                                                                                                                                                             |
| Extraction batch size / sequential `batchExtractor`                                  | One batch per non-empty heading section; extraction is sequential; no batch count/size cap beyond section structure; default per-call timeout 30 s; see (l).                                                                                                                        |
| Value normaliser spans                                                               | Not exposed; see (m).                                                                                                                                                                                                                                                               |
| `semanticOptIn` writers                                                              | One settings switch (`RedactionSettingsSection.tsx`); see (n).                                                                                                                                                                                                                      |

## 5. Current journey step counts (before-picture)

Read from the current task-pane source (v2 §2.1) for later journey tests:

- **J1 (first useful Style result):** Home → _Complete setup_ → Deterministic
  Style (`profile`) → build and save a profile → Deterministic Review
  (`review`). At least 5 user actions and a style sample; the Review route
  renders `ReviewWithoutProfile` until a profile exists
  (`PaneRouter.tsx:721-728`; `homeState.ts:68-74`; `setupStatus.ts:89-100`).
- **J2 (first Substance result, provider already connected):** Settings →
  find and enable consistency consent (`RedactionSettingsSection.tsx:36-45`)
  → Home → Consistency Review (`consistency`) → _Check Consistency_ → tick
  _Allow unredacted evidence for this run_ (`ConsistencyReviewPreflight.tsx:87-93`)
  → _Start consistency review_. 7 actions, 3 pages; with the box unticked
  the run is a no-op/dead end (`indexedEngine.ts:423-426`).
- **J3 (first Tone result):** not applicable — no Tone route, engine, or page
  exists (`src/analysis/tone/`, `tone` route absent).

## 6. Over-limit files at baseline

Applicable caps from R §2.3 / consolidated §0.3: source cap 400 lines, test
cap 500, fixture cap 600, script cap 400. Counts below are lines in the
tracked file at `HEAD` (trailing newline not counted as a line). There are
86 files over their cap: 45 source, 35 tests, 1 fixture, and 5 scripts. These
are the grandfathered entries for the Batch 2 baseline; they are not
permission to grow except a declared wiring edit.

| File                                                                     | Lines | Cap |
| ------------------------------------------------------------------------ | ----: | --: |
| `scripts/check-build-artifacts.mjs`                                      |   533 | 400 |
| `scripts/dev-gateway.mjs`                                                |   774 | 400 |
| `scripts/host-smoke.mjs`                                                 |  1164 | 400 |
| `scripts/unified-debug.mjs`                                              |  1639 | 400 |
| `scripts/validate-manifest.mjs`                                          |  1115 | 400 |
| `src/ai/gateway/gatewayClient.ts`                                        |   709 | 400 |
| `src/ai/providers/gatewayAdapter.ts`                                     |   426 | 400 |
| `src/analysis/consistency/benchmark/benchmark.ts`                        |   459 | 400 |
| `src/analysis/consistency/comparison/claimPairDiff.ts`                   |   418 | 400 |
| `src/analysis/consistency/comparison/deterministicEvaluationResolver.ts` |  1100 | 400 |
| `src/analysis/consistency/comparison/evaluationProfiles.ts`              |   479 | 400 |
| `src/analysis/consistency/contracts/claim.ts`                            |   418 | 400 |
| `src/analysis/consistency/decision/contextExpansion.ts`                  |   464 | 400 |
| `src/analysis/consistency/decision/DecisionPlanCompiler.ts`              |   413 | 400 |
| `src/analysis/consistency/decision/systemOne/SystemOneCompiler.ts`       |   401 | 400 |
| `src/analysis/consistency/indexedEngine.ts`                              |   962 | 400 |
| `src/analysis/deterministic/coverage.ts`                                 |   534 | 400 |
| `src/analysis/deterministic/deterministicReviewEngine.ts`                |   588 | 400 |
| `src/analysis/deterministic/ruleRegistry.ts`                             |  1110 | 400 |
| `src/analysis/semantic/protectedFacts.ts`                                |   585 | 400 |
| `src/analysis/semantic/semanticReviewEngine.ts`                          |   831 | 400 |
| `src/changes/deterministicChanges.ts`                                    |   562 | 400 |
| `src/core/domain/GovernanceProfile.ts`                                   |   544 | 400 |
| `src/core/domain/SemanticStyleProfile.ts`                                |   671 | 400 |
| `src/core/domain/StyleProfile.ts`                                        |   937 | 400 |
| `src/core/state/migration.ts`                                            |   997 | 400 |
| `src/core/state/persistence.ts`                                          |   846 | 400 |
| `src/formatting/analyzer.ts`                                             |  1425 | 400 |
| `src/reformat/orchestrator.ts`                                           |  1587 | 400 |
| `src/rules/language.ts`                                                  |  2271 | 400 |
| `src/rules/typography.ts`                                                |   801 | 400 |
| `src/shared/office/taskpaneNavigation.ts`                                |   530 | 400 |
| `src/taskpane/components/DebuggingPanel.tsx`                             |   416 | 400 |
| `src/taskpane/components/DeterministicStyleSections.tsx`                 |  1833 | 400 |
| `src/taskpane/components/GovernancePolicySection.tsx`                    |   707 | 400 |
| `src/taskpane/components/ProfileEditor.tsx`                              |   717 | 400 |
| `src/taskpane/components/semantic/SelectedTextStyle.tsx`                 |   462 | 400 |
| `src/taskpane/components/SemanticProfileEditor.tsx`                      |  1041 | 400 |
| `src/taskpane/pages/SemanticReview.tsx`                                  |   944 | 400 |
| `src/taskpane/pages/SemanticStyle.tsx`                                   |   521 | 400 |
| `src/taskpane/shell/headerMarkers.ts`                                    |   466 | 400 |
| `src/taskpane/shell/PaneRouter.tsx`                                      |  1939 | 400 |
| `src/taskpane/troubleshooting/checks.ts`                                 |   542 | 400 |
| `src/types/office.d.ts`                                                  |   526 | 400 |
| `src/word/analysisAcquisition.ts`                                        |  1845 | 400 |
| `src/word/capabilityProbe.ts`                                            |   648 | 400 |
| `src/word/documentObserver.ts`                                           |   566 | 400 |
| `src/word/documentReader.ts`                                             |   597 | 400 |
| `src/word/revisionAdapter.ts`                                            |  1742 | 400 |
| `src/word/selectionScope.ts`                                             |   542 | 400 |
| `tests/fixtures/expertProse.ts`                                          |   610 | 600 |
| `tests/integration/reformatOrchestrator.test.ts`                         |  2297 | 500 |
| `tests/unit/ai/gateway/gatewayClient.test.ts`                            |   561 | 500 |
| `tests/unit/analysis/consistency/comparison.test.ts`                     |  1100 | 500 |
| `tests/unit/analysis/consistency/comparison/dDerivation.test.ts`         |   584 | 500 |
| `tests/unit/analysis/consistency/engine.test.ts`                         |   899 | 500 |
| `tests/unit/analysis/consistency/retrieval.test.ts`                      |   647 | 500 |
| `tests/unit/analysis/deterministic/coverageTruthfulness.test.ts`         |   567 | 500 |
| `tests/unit/analysis/deterministic/deterministicReviewEngine.test.ts`    |   945 | 500 |
| `tests/unit/analysis/semantic/semanticReviewEngine.test.ts`              |  1090 | 500 |
| `tests/unit/architecture/moduleBoundaries.test.ts`                       |  1419 | 500 |
| `tests/unit/changes/planner.test.ts`                                     |   583 | 500 |
| `tests/unit/commands/commandContracts.test.ts`                           |   830 | 500 |
| `tests/unit/formatting/analyzer.test.ts`                                 |  1006 | 500 |
| `tests/unit/rules/language.test.ts`                                      |  1046 | 500 |
| `tests/unit/rules/typography.test.ts`                                    |   642 | 500 |
| `tests/unit/scripts/devGateway.test.ts`                                  |   872 | 500 |
| `tests/unit/scripts/hostSmoke.test.ts`                                   |  1158 | 500 |
| `tests/unit/scripts/unifiedDebug.test.ts`                                |  2055 | 500 |
| `tests/unit/taskpane/components/consistencyReview.test.tsx`              |   895 | 500 |
| `tests/unit/taskpane/components/DeterministicStyleSections.test.tsx`     |  1088 | 500 |
| `tests/unit/taskpane/components/ProfileEditor.test.tsx`                  |   675 | 500 |
| `tests/unit/taskpane/pages/PaneRouterAutoScan.test.tsx`                  |   714 | 500 |
| `tests/unit/taskpane/pages/SemanticReview.test.tsx`                      |   584 | 500 |
| `tests/unit/taskpane/pages/SemanticStyle.test.tsx`                       |   637 | 500 |
| `tests/unit/taskpane/settings/llmRoles.test.ts`                          |   589 | 500 |
| `tests/unit/taskpane/troubleshooting/checks.test.ts`                     |   655 | 500 |
| `tests/unit/word/analysisAcquisitionDegradedScope.test.ts`               |   654 | 500 |
| `tests/unit/word/analysisAcquisitionStructuralScopes.test.ts`            |   795 | 500 |
| `tests/unit/word/autoScanInvariants.test.ts`                             |   535 | 500 |
| `tests/unit/word/capabilityProbe.test.ts`                                |   730 | 500 |
| `tests/unit/word/documentObserver.test.ts`                               |   590 | 500 |
| `tests/unit/word/protectionApply.test.ts`                                |   599 | 500 |
| `tests/unit/word/revisionAdapter.apply.test.ts`                          |  2511 | 500 |
| `tests/unit/word/revisionAdapter.test.ts`                                |   634 | 500 |
| `tests/unit/word/selectionScope.test.ts`                                 |   656 | 500 |

## 7. Discrepancies and open limitations

- The pre-existing `npm run format` failure on the three untracked plan
  inputs is resolved by excluding the approved plan inputs (and their
  verbatim archive copies) in `.prettierignore`; recorded as a Batch 1
  deviation rather than silently reformatting approved specification prose.
  After that exclusion and Prettier formatting of the documents this batch
  writes, `npm run format` passed (`All matched files use Prettier code style!`).
- `docs/project-state.md` reports 84.45% branches / 95.80% functions; the
  measured baseline is 84.44% / 95.8%. Recorded here; the taskpane coverage
  exclusion remains as configured.
- `analysisStart` is always 0 in production acquisition and no code maps a
  window-local offset through `analysisStart`; only node `SourceRange` tests
  use non-zero offsets. This is a genuine gap for later window-aware work.
- `buildConsistencyDocument`, `src/analysis/structure`, `src/analysis/tone`,
  `src/analysis/combined`, `src/rules/variants`, and `variantKey` are absent
  as expected before their batches. No `requiresProfile` field or
  profile-free rules exist.
- `GovernanceProfileSchema.parse({})` is not valid; use
  `createGovernanceProfile(style)` for the minimal envelope.
- The Word-host evidence gate remains pending (ADR-0051). Nothing in this
  baseline is a release or host-verification claim.

## 8. Batch 32 (W3.12) Style phase close record

Recorded 2026-12-22 on Windows 11 Pro with Node v26.12.1. This section records
the Style phase close measured against the baseline above; it is not a release
claim and `word-host-evidence` remains pending (ADR-0051).

- **D18 snapshot budget and v17 fallback**: the all-sections worst-case fixture
  (three `ProfileRecord`s at the 20-revision retention cap plus a published
  version, every landed variants section non-default, 200 spelling exceptions,
  nine preferred keys) measured **513,688 bytes** with whole-snapshot records
  against the 262,144-byte (256 KB) half-budget bound. That triggered the
  designed state-v17 snapshot-delta fallback (ADR-0169). The same fixture
  measures **109,547 bytes** at v17, below the unchanged bound.
- **Style budgets on the synthetic 50,000-word fixture (median of 5)**: tally
  **1.9–3.2 ms** (budget 300 ms), summaries **0.1–0.2 ms** (budget 50 ms), all
  variant rules together **5.5–9.9 ms** (budget 150 ms), internal-reference scan
  **4.2 ms** (budget 50 ms). The shared formatting scan cache brought whole
  deterministic review to **142.8 ms wall / 156.0 ms CPU**, within the recorded
  132.9 ms + 25% = **166.1 ms** allowance. `tests/unit/perf/deterministicBaseline.test.ts`
  records both wall and process-CPU medians and asserts on CPU time with the
  shared ×2 tolerance; the coverage-instrumented stage records the measurement
  and the non-instrumented `npm run test` stage enforces the guard. No budget
  was widened.
- **Coverage and journeys**: final S1–S9 statuses and per-family render support
  are recorded in [`three-engine-coverage-matrix.md`](three-engine-coverage-matrix.md);
  `tests/journeys/J4.test.tsx` covers one-action safe-group apply and the
  at-most-three-action decision path.
