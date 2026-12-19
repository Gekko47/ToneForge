# ToneForge — Professional Document Assurance: Three-Engine Implementation Plan

## Review engines: Style, Tone, Substance

| Field | Value |
| --- | --- |
| Plan ID | `TF-3E-2026-12` |
| Repository | `Gekko47/ToneForge` |
| Supplied repository | `ToneForge-main.zip`; archive comment contains marker `224dd6a2e4d1fb07f4dce55da45ce57ebd4ace94` (not independently verified as a Git commit) |
| Review date | 2026-12-17 |
| Replaces | `toneforge-detailed-revised-implementation-plan.md` |
| Repo destination | `plans/toneforge-three-engine-implementation-plan.md` (copy only after this plan is approved and its baseline is re-established in a Git checkout) |
| Audience | An autonomous coding agent (Cline / Roo) working batch by batch |

> **Repository review and baseline qualification (2026-12-17).** This plan was reviewed against the supplied `ToneForge-main.zip` and the separate plan file. The ZIP has no `.git` directory; its comment contains the revision marker above, but this does not prove that marker is `HEAD`, establish ancestry, or establish a clean working tree. The supplied tree is authoritative for this review. The previous draft's audit of `50c6c03` is superseded. Source and documentation were inspected statically; automated tests, typecheck, lint, build, package, live-provider, and Word-host checks were **not run**. The execution environment inspected with the archive was Node `v22.16.0` / npm `10.9.2`; `package.json` requires Node `>=26.0.0` and npm `>=12.0.2`, and dependencies were not installed. B0.1 must therefore clone/open the actual Git repository, verify `git rev-parse HEAD`, compare it with the archive marker if possible, install with the supported toolchain, and establish the real baseline before implementation. All counts and sizes below are archive inspection measurements, not claims of a passing build.

> **Authority rule.** `ROADMAP.md` is the canonical implementation sequence, status ledger, and release-gate record. This plan is detailed execution guidance. Batches must add/update the corresponding `ROADMAP.md` row; they must not invent a competing status source. `docs/project-state.md` remains an evidence/compatibility index.

---

## Product identity and strategic direction

> **Authority and status.** This section states the target product identity that governs this supporting implementation plan. `ROADMAP.md` remains the canonical mission, implementation sequence, status ledger and release-gate record. B1.1 reconciles its Mission and the user-facing `README.md` with this identity. This is a target-state definition, not a claim that every capability below is already implemented or host-verified.

### Product positioning

ToneForge is a **professional document quality review and editorial governance platform for Microsoft Word**. It helps professionals produce documents that follow an established standard, communicate with an appropriate and consistent professional voice, and remain coherent across their claims, evidence, assumptions, reasoning and conclusions.

The product is document-centred, profile-aware and author-controlled. It is not primarily a prompt interface or an automatic writing service. Its three complementary review engines — **Style, Tone and Substance** — examine different aspects of the same captured document revision and explain what deserves attention. The author remains responsible for professional judgement and every applied change.

“Document assurance” describes the evidence-led review process; it does **not** mean certification, a guarantee of correctness, or an external verification of the document's truth.

### Primary product functions

| Function | Product responsibility | Existing foundation / planned work |
| --- | --- | --- |
| **1. Learn and govern the writing standard** | Learn measurable and semantic characteristics from suitable writing samples; let the author edit and version the result; express scope, protection, editorial pins and governance rules separately. | Existing `learnStyleDraft()` and sample-quality path produce an editable `StyleProfile`; `ProfileRecord` owns revision history. `GovernanceProfile` supplies the additive scope, protection, editorial-pin and rule-policy envelope. `resolveResolvedPolicy()` produces the immutable resolved contract. This plan must verify and reuse that foundation, not build a second profile system. |
| **2. Understand the document being reviewed** | Capture one Word document revision, its structure, formatting, source locations, eligible content and exclusions. Respect the applicable profile, governance scope and protection boundaries. | Existing `DocumentSnapshot`, `FormattingSnapshot`, `AnalysisContext` and acquisition path; the plan adds the shared structure and coordinate model required by Tone and Combined Review. |
| **3. Review Style, Tone and Substance** | Style checks conventions and presentation; Tone assesses how the document communicates; Substance checks internal coherence among claims and reasoning. | Extend deterministic Style variants, implement the bounded Tone engine, and strengthen the existing C1–C10 Substance engine additively. |
| **4. Explain evidence and support decisions** | Show what was examined, what was found, where the evidence is, what it was compared with, why it matters, what remains uncertain and what decision belongs to the author. | Separate typed engine reports, explicit coverage, plain-language presentation and cross-engine related links. Combined Review coordinates the reports but does not flatten them into one findings stream. |
| **5. Improve the document under author control** | Offer exact corrections where they are safe, manual decisions where they are not, and a reviewed, previewed and traceable path to Word changes. | Existing `ChangePlan` → revision adapter → `applyReviewedPlan` path. Style may propose supported exact corrections; Tone is advisory only; Substance conflicts require an author decision unless the report itself establishes the resolution. |

### Intended users and document contexts

The primary orientation is consequential professional writing, especially expert reports, technical and engineering reports, legal and professional submissions, and consultancy or advisory reports. These are priority contexts for examples, section-function handling, presets and calibration because the existing claim model already represents assumptions, expert opinions, calculations, scenarios, qualifications, party positions, causation, delay and conclusions.

This orientation is not an exclusive file-type restriction. Other professional documents may be reviewed where the active profile, supported document structures and coverage make the review meaningful. The built-in v1 Tone presets remain the three explicitly named in §5.4; do not imply that every industry has a validated preset or that a synthetic benchmark establishes production accuracy.

### Identity-defining principles

1. **Document-first.** The document, its revision, structure and evidence are the primary subject; a paragraph rewrite is a supporting workflow, not the product's centre.
2. **Standard-aware.** Review is measured against an identifiable, editable `StyleProfile` and the applicable `GovernanceProfile`, not only a transient prompt or generic language rules.
3. **Three distinct kinds of judgement.** Style is deterministic where measurable; Tone is interpretive and advisory; Substance assesses internal coherence and evidential support within the reviewed material. Their outputs and confidence models remain distinct.
4. **Evidence-led and epistemically honest.** A user can inspect the passage, comparison, scope and reason. Confirmed conflicts, possible conflicts, explained differences, exclusions and unknowns are not conflated.
5. **Author-controlled.** A recommendation is not an edit. No engine silently changes Word. Changes use the existing reviewed plan, preview, protection and preservation checks.
6. **Word-native and privacy-conscious.** The product operates in the Word workflow, captures one revision for a run, and sends raw document text to a provider only through the applicable explicit feature consent and fresh per-run disclosure.
7. **Coverage-aware.** A run reports what it examined and did not examine. “Complete” describes declared technical coverage, not guaranteed correctness.

### Product boundaries and non-goals

ToneForge is not a generic chatbot, a general-purpose AI ghostwriter, an automatic rewriting service, a document-management system, a legal or technical decision-maker, or an external fact-checking platform. Substance review checks consistency and evidential relationships **inside the material supplied to the review**. It does not establish that a cited source is authentic, that an expert's calculation is mathematically correct beyond the explicitly implemented value-reparse checks, or that a factual assertion is true in the outside world. External source retrieval, independent source validation, spreadsheet recalculation and professional advice remain out of scope unless separately specified and approved.

Do not create a universal document-quality score, a single pass/fail certification, or a cross-engine confidence score. Tone, deterministic Style and model-assisted Substance use different evidence and calibration regimes. Combined Review must show per-engine status, findings, coverage and relationships rather than imply that unlike measurements can be safely averaged.

### Scope of this implementation plan

This plan is the next implementation increment for the three-engine review experience. It does **not** rebuild sample capture, `learnStyleDraft()`, `StyleProfile`, `ProfileRecord`, `GovernanceProfile` or their existing editors/versioning. B0.1 verifies their current state and the exact way `ResolvedPolicy` enters analysis. B1.1 documents the product identity and engine ownership. Later batches add or strengthen review capabilities and their controlled workflow. If the real checkout does not contain the profile/governance foundation described here, stop and reconcile the plan with `ROADMAP.md` before introducing a substitute.

---

## 0. Agent operating protocol

### 0.1 Read order (before the first batch, and again at the start of every session)

1. `ROADMAP.md` — canonical mission, rules, status ledger and release gates.
2. This plan's **Product identity and strategic direction**, then §1 to §5.
3. `.cline/rules/toneforge.md` plus the path-scoped rule files for the paths the batch touches (`.cline/rules/*.md`; `.roo/rules/` holds the same rules).
4. The batch's **Read first** list. Each batch is self-contained: re-open the listed files; do not rely on memory of earlier batches.

### 0.2 Batch loop

For every batch, in order:

1. Confirm a clean working tree (`git status`) and record `git rev-parse HEAD`. B0.1 must establish a real Git checkout; do not treat the ZIP comment marker as a verified commit.
2. Re-open every file in **Read first** and every caller of any contract you will change (`grep` the symbol across `src/` and `tests/`).
3. Resolve every **VERIFY** item in the batch. If the code contradicts the plan, stop (see §0.4).
4. Implement the smallest change that satisfies the batch. Write the tests in the same commit.
5. Narrow checks, in this order, on the files changed:
   - `npm run typecheck`
   - `npx eslint <changed paths> --max-warnings 0`
   - `npx vitest run <changed test paths>`
   - `npm run size:check` (exists after B0.2)
6. Run `npm run verify` once, after the narrow checks pass.
7. Update documentation named in the batch (`docs/project-state.md` evidence, ROADMAP ledger row, ADRs).
8. Commit (§0.5). Commit only after `npm run verify` passes.
9. Report using the template in §0.3.

### 0.3 Status vocabulary and report template

Use the canonical `ROADMAP.md` vocabulary: `PASS`, `PASS WITH DOCUMENTED LIMITATION`, `IMPLEMENTED`, `PARTIAL`, `BLOCKED`, `NOT STARTED`. A batch report may additionally say `FAIL` for an individual command result, but do not add `FAIL` as a competing roadmap state.

```text
Batch:            <id>
Status:           <status>
Commit:           <sha> <message>
Files changed:    <list with line counts>
Behaviour added:  <bullets>
Checks run:       <command → result, for every command actually run>
Not run:          <anything not run, with reason>
Size report:      <new files > 300 lines, baselined files that grew>
Perf evidence:    <measurement vs budget, or "not applicable">
Open items:       <known limitations>
```

A mocked provider or mocked Word host is a typed contract, not an integration. Never report a test, host, provider, model run or release gate as verified unless it was executed in this session.

### 0.4 Stop conditions (report `BLOCKED`, do not improvise)

- A **VERIFY** item contradicts this plan.
- The batch would require weakening `tsconfig.json`, `eslint.config.mjs`, coverage thresholds or bundle budgets.
- The batch would require persisting a credential, or raw document text outside the consent gate.
- The batch cannot be completed inside the size limits in §0.5 and §2.3 (split it and report the split).
- `npm run verify` fails for a reason outside the batch. Record the failure in the report; do not fix unrelated code. The current script delegates to `stage:verify`; it executes the repository verification graph, not an informal subset.

### 0.5 Commit rules

- Conventional Commits, enforced by `commitlint.config.cjs`.
- Types: `build chore ci docs feat fix perf refactor revert spike style test security`.
- Scopes allowed by the config: `ai analysis changes checker config core docs formatting format reformat rules safety settings style test ui word`. Use `analysis` for tone, structure and combined-review code; `rules` for variant detectors; `ui` for task-pane code; `core` for domain schemas and state; `settings` for consent and settings UI.
- Subject in sentence-case or lower-case. Body explains why and cites the batch id and ADR numbers.
- Size per commit: at most 500 changed lines excluding tests, fixtures and docs; at most 12 files. Split a batch into `a`/`b` commits when it exceeds this.
- Never commit secrets. Never amend or force-push.

### 0.6 VERIFY marker

`VERIFY:` marks a fact this audit did not confirm. The agent confirms it from source before editing. If confirmed, proceed. If not, record the actual state in the commit body and adapt the batch within its stated goal; if the goal cannot be met, apply §0.4.

---

## 1. Verified repository facts (static audit of the supplied `ToneForge-main.zip`)

### 1.1 Baseline evidence

| Check | Result for this review of the supplied archive |
| --- | --- |
| Source / documentation inspection | Completed statically against the supplied ZIP. No `.git` metadata is present. |
| `npm run typecheck`, `npm run lint`, `npm run test`, `npm run test:coverage`, `npm run build:check`, `npm run verify` | Not run. The available Node/npm versions are below the package engines; dependencies were not installed. |
| Historical test / coverage statements | `ROADMAP.md` and prior reports contain historical results only. They are not a pass for this archive revision. Current `tests/` tree contains 290 `.ts`/`.tsx` files; test count and coverage must be measured on the target toolchain. |
| `npm ci` / lockfile | Not attempted in this environment. Do not carry forward the previous npm 10 lockfile conclusion as a fact about this archive. Use the supported Node/npm pair and follow the repository's clean-install instructions. |
| Word-host verification | Not run in this review. Keep the human Word-host gate open until evidence is captured against the target repository and supported hosts. |
| Real-model verification of C1–C10 or Tone | Not run. Mock/scripted-provider tests are contract tests, not provider-quality evidence. |

B0.1 MUST re-run the baseline in a real Git checkout on the supported toolchain. Record exact `HEAD`, Node/npm versions, install command/result, command output and timings. Historical reports must be labelled historical; no status is inherited from the earlier `50c6c03` audit.

### 1.2 Structure, size and tooling

| Area | Fact from the supplied archive |
| --- | --- |
| Source inventory | `src/` contains 326 tracked-looking `.ts`/`.tsx` files and approximately 71,955 lines; `src/taskpane/` contains 119 files / 22,776 lines. These are archive counts, not Git-tracked counts. |
| Test inventory | `tests/` contains 290 `.ts`/`.tsx` files and approximately 73,937 lines. Fixture and generated data must be separated from executable test logic when enforcing file limits. |
| Oversized existing source files | `src/rules/language.ts` 2,271 · `src/taskpane/components/DeterministicStyleSections.tsx` 1,833 · `src/word/analysisAcquisition.ts` 1,844 · `src/word/revisionAdapter.ts` 1,779 · `src/reformat/orchestrator.ts` 1,587 · `src/formatting/analyzer.ts` 1,425 · `src/analysis/deterministic/ruleRegistry.ts` 1,110 · `src/analysis/consistency/comparison/deterministicEvaluationResolver.ts` 1,100 · `src/core/state/migration.ts` 997 · `src/taskpane/shell/PaneRouter.tsx` 1,939 · `src/analysis/consistency/indexedEngine.ts` 962 · `src/taskpane/pages/SemanticReview.tsx` 944. Re-measure in B0.1 from the actual Git checkout. |
| File-size lint | The repository has no general ESLint `max-lines` rule. B0.2's proposed size ratchet is new work and must not be described as already enforced. |
| Classic `for(;;)` | Banned by the repository's `no-restricted-syntax` `ForStatement` rule in `src/` and `tests/`; `for…of` and `while` are available. Confirm scope in `eslint.config.mjs` in B0.1. |
| TypeScript | Strict options include `strict`, `exactOptionalPropertyTypes`, `noUncheckedIndexedAccess`, `noUnusedLocals` and `noUnusedParameters`. Zod is used for runtime contracts; `any` is lint-forbidden. |
| Verification graph | `scripts/verification-graph.mjs`, graph `toneforge-repository-v1`: typecheck → lint → format → secret-scan → docs → skills → test → coverage → build-artifacts → built-secret-scan → manifest → package → package-check, plus a recorded-never-executed human `word-host-evidence` gate. `npm run verify` runs `stage:verify`. There is no `size:check` stage yet; B0.2 adds it deliberately. |
| Coverage | The configured coverage scope and 80% thresholds must be verified in B0.1 from `vitest.config.*`; `src/taskpane/**` is outside the present coverage include set. Do not add per-directory overrides to avoid tests. |
| Bundle budget | Existing webpack and artifact checks are the authority. Preserve the existing 720 KiB initial-JS cap and lazy route architecture; B0.1 records current measured output rather than relying on historical ADR figures. |
| Architecture guards | `tests/unit/architecture/` includes `moduleBoundaries.test.ts`, `disclosureGuards.test.ts`, `noNewLegacyCss.test.ts`, `oneTaskpane.test.ts`, and `variadicLoadGuard.test.ts`. Extend these rather than create parallel guard systems. |
| Skills parity | `.cline/skills/` and `.roo/skills/` must remain in parity via `npm run skills:validate`. |
| ADRs | `docs/decision-log.md` ends at accepted ADR-0158 (semantic style profiler). Next available numbers are **0159** and **0160**; B1.1 reserves these after confirming in the live checkout. |

### 1.3 Style engine (deterministic)

| Area | Fact |
| --- | --- |
| Registry | `src/analysis/deterministic/ruleRegistry.ts` declares rules with profile paths; bodies live in `src/rules/` and `src/formatting/`. Rule groups: `language`, `typography`, `formatting`, `structure`, `integrity`. |
| Existing rule IDs | `typography/dashes, quotes, ellipsis, numbers, whitespace, punctuation` · `language/numbers, terminology, banned, capitalisation, abbreviations, dateAmbiguous, dates, currency, units, time, delimiterPairing, listPunctuation` · `formatting/body, headings, direct, lists, tables, page, headersFooters` · `structure/headingHierarchy` · `integrity/emptyHeading, unknownStyle`. |
| Policy vs internal | Rules are profile-driven (policy). The only within-document majority vote is `language/listPunctuation` (ties silent, report-only). |
| Spelling | **Removed by decision.** ADR-0154 de-scoped spelling, variant consistency and apostrophe usage as Word proofing. Spec §4.3 "removes the generic US/UK variant table". `language.locale` (closed set `en-US, en-GB, en-AU, en-CA, en-IE, en-NZ`, default `en-US` for every profile) only supplies the default numeric date shape. `HouseStyle.spellingVariant` is metadata only. |
| Not present | Citation/reference format rules (S8); contractions, first-person/impersonal, passive, fragment rules (S9); footnote/endnote, cross-reference and emphasis consistency (S7 parts); ordinal and unit-plural rules; internal-consistency detection for capitalisation, abbreviations, numbers, dates, quotes, units. |
| Scope kinds | `SCOPE_KINDS` has no `footnotes` or `endnotes`; `analysisAcquisition.ts` lists them as unsupported structural content. |
| Finding metadata | `DeterministicFindingMetadataSchema` fields: `profilePath, expected, actual, occurrenceGroupKey, safeBatchKey, correctionAvailable, correctionReason`. No classification field. |
| Report-only rule | A finding must carry a usable correction or a true `correctionReason` (ADR-0154). |

### 1.4 Semantic profile and Semantic Review

| Area | Fact |
| --- | --- |
| Profile dimensions | `SemanticStyleProfileSchema` has exactly 16 dimensions: `tone, voice, formality, register, assertionStyle, qualificationStyle, evidenceFraming, uncertaintyStyle, sentenceArchitecture, paragraphArchitecture, transitions, agency, technicality, rhetoricalStyle, conclusionStyle, lexicalPreferences`. They map one-to-one onto T1–T16 (§5.2). The active semantic baseline is resolved through `ResolvedPolicy.semantic`, not by reading a raw profile and governance record independently. |
| Value shapes | Closed enums and bounded scores (for example `tone.primary` is one of 8 `ToneTrait` values; `formality.score` 0–100 with derived label bands; `assertionStyle.strength` is `categorical/qualified/conditional/provisional`). |
| Defaults | Every dimension has a Zod default, so an unset dimension is indistinguishable from a defaulted one. |
| Existing review | `src/analysis/semantic/semanticReviewEngine.ts` (754 lines) is selection-based: one passage, a bounded assessment, at most one revision, five flags, protected-fact preservation validation. Page `SemanticReview.tsx` is 944 lines in the supplied archive. It must not change behaviour. |
| Budgets | ADR-0150: `SEMANTIC_STAGE_TIMEOUT_MS` (default 90000), `SEMANTIC_REVIEW_MAX_TOKENS` (default 3000), both compiled in through `src/core/config/env.ts`, `webpack.dev.js`, `webpack.prod.js` and `.env.example`; `SemanticReview.tsx` reads them and passes them to its engine. |
| Prompts | Every prompt builder takes `includeRawText` and throws unless `true`. Responses are parsed with Zod; `parseModelJson` / `parseModelJsonArray` in `src/ai/providers/modelJson.ts` tolerate model JSON quirks. |
| Provider interface | `LlmProvider.complete({prompt, systemPrompt, temperature, maxTokens, signal})`. `withRetry` in `src/ai/providers/retry.ts`. `MockAdapter` (`{ provider: "mock" }`) for tests. |
| LLM roles | `LlmRoleSchema = general | consistency_decision`. `LlmPurposeSchema = semantic_review | consistency_extraction | consistency_decision`. |

### 1.5 Substantive (consistency) engine

| Area | Fact |
| --- | --- |
| Entry | `src/analysis/consistency/indexedEngine.ts` (962 lines in the supplied archive): consent gate → extraction → resolve → index → candidates → deterministic evaluation → model adjudication → confidence → report. Bridge: `bridge.ts` → `Finding` with `kind: "consistency"`, `source: "ai"`. |
| Checks | `C1`–`C10` in `contracts/checkIds.ts`. Candidate retrievers `candidates/c1…c10`. `c8Reference.ts` and `c9SectionPromise.ts` are 47 lines each; C9 emits one candidate per section containing all that section's claims. |
| Claim model | `ExpertReportClaimSchema` already has: `claimClass` (includes `EXPERT_OPINION, EXPERT_CONCLUSION, ASSUMPTION, CALCULATION, SCENARIO, QUALIFICATION, REFERENCE, QUOTATION, CONTRACTUAL_REQUIREMENT, PARTY_POSITION`), `adoptionStatus`, `evidenceBasis`, `modality`, `polarity`, `qualifiers`, `assertionStrength` (`definitive/qualified/tentative/unknown`), `scenario`, `scope`, `temporal`, `quantum`, `programme`, `delay`, `causation`, `responsibility`. |
| Missing | Typed claim-to-claim relationships (`supported_by`, `assumes`, `derived_from`, …). No instruction/terms-of-reference claim class. |
| Decision questions | `E_QUESTIONS` in `comparison/deterministicEvaluationResolver.ts` are named `E-ENTITY-SAME … E-SUBSTANTIVE-CONFLICT` (28 identifiers). |
| Document input | `ConsistencyDocument = { revision, text, sections: string[] }`. `ConsistencyReview.tsx` builds `text` inline: every node's text joined by blank lines; every heading rendered as `## Title` (heading level is lost); no exclusion of tables, captions or quotations. `buildExtractionBatches` splits on `^#{1,6}\s+`. |
| LLM calls | `extractClaims` runs batches **sequentially** (`for…of` with `await`). No concurrency. |
| Module boundary | ESLint scope `src/analysis/consistency/**` forbids `word, taskpane, commands, reformat, changes`; it may import `ai/providers` (the ROADMAP names it the single sanctioned exception to deterministic-first, ADR-0052). |
| Consent | `consistencyReviewConsent: z.boolean().default(false)` in persisted settings; wired in `persistence.ts`, `migration.ts`, `settingsModel.ts`, `RedactionSettingsSection.tsx` (the global settings surface); `AiReviewSection.tsx` is the in-page Consistency Review section, not the global settings surface, `ConsistencyReview.tsx`. |
| Calibration | Uncalibrated heuristics; the 0.75 presentation bar and `CONSISTENCY_ACTIONABLE_CONFIDENCE` are in use. |

### 1.6 Findings, changes and Word access

| Area | Fact |
| --- | --- |
| `FindingKind` | `deterministic | semantic | formatting | consistency`. |
| `Finding` shape | `id (uuid), kind, category, range {start,end,unit} in the absolute accept-all review-view coordinate, message, severity (info|warning|error), evidence (string), confidence (number 0–1, default 1), actionable?, advisoryReason?, nodeIds[], source (deterministic|ai|profile|user), risk, reversible, status (new|reviewed|accepted|ignored|deferred), actual?, expected?, explanation?, ruleId?`. One range per finding. |
| Planner | `src/changes/planner.ts` treats non-actionable findings as non-applicable and routes `kind === "semantic"` to `semanticChanges(finding)`, which can use `finding.expected` or parse a quoted replacement from `finding.message` (`quotedReplacement`). Add a defence-in-depth `ruleId` prefix guard for `tone:`; never rely only on convention or the UI to prevent a Tone finding from creating a `ChangePlan`. |
| Mutation path | Only `src/word/revisionAdapter.ts` writes. UI reaches it through `src/reformat/orchestrator.ts` (`applyReviewedPlan`). |
| Snapshot | `DocumentNode.type`: `body, paragraph, heading, listItem, table, tableCell, caption, section, header, footer, footnote, endnote, comment, textBox, shape, smartArt, contentControl, field, image, other`. There is **no quotation node type**; inline quotations are identified textually with `detectQuotedRanges`. `FormattingSnapshot.paragraphs[]` carries alignment, line/paragraph spacing, list level, left/right/first-line indents, paragraph-level font and bold/italic/underline values plus per-property provenance; `tables[]` carries table style, header-row metadata and cell style name. It does not expose a list-marker glyph taxonomy, a complete per-cell formatting matrix or inline/run-level emphasis; S7 scope must be limited to the captured DTO values and known provenance. |
| Quoted text | `detectQuotedRanges(text)` in `src/rules/protection.ts` (text-based). |
| Analysis context | `src/analysis/analysisContext.ts` freezes the whole context with `deepFreeze`. `identity.analysisText` is the current analysis window; `identity.analysisStart` / `analysisEnd` locate that window in the full accept-all review view. Acquisition currently often starts at zero, but new mapping code must not hard-code that assumption. |
| Routes | `src/taskpane/routes.ts` is the destination registry (`consistency` at line 21 and 78). `PaneRouter.tsx` (1,939 lines in the supplied archive) wires pages with `React.lazy`, header markers and lifted result state. `Home.tsx` + `homeState.ts` render review cards. |
| State | `CURRENT_STATE_VERSION` 15, `STORAGE_KEY` `ToneForge.State.v15`. Migrations are additive; new consent flags are set to `false`, never derived. |

### 1.7 Existing product foundation this plan must preserve

The supplied repository and canonical roadmap already establish the foundations for ToneForge's product identity:

| Foundation | Existing contract | Implementation consequence |
| --- | --- | --- |
| Learn from writing samples | `src/style/learnStyle.ts` (`learnStyleDraft`), sample capture and sample-quality modules | Keep deterministic measurement available without model consent; semantic interpretation is optional and separately consent-gated. Preserve sample evidence and provenance. |
| One canonical learned profile | `src/core/domain/StyleProfile.ts` and `src/core/domain/ProfileRecord.ts` | Do not introduce a parallel `ToneProfile`, `HouseProfile` or second source of learned conventions. The existing profile is editable and revisioned. |
| Normative governance | `src/core/domain/GovernanceProfile.ts` | Governance carries scope, protection, editorial pins, governance rules and provenance. It is not a second place to author house terminology; the current domain comments expressly place wording on `StyleProfile`. |
| One resolved policy | `src/core/domain/ResolvedPolicy.ts` (`resolveResolvedPolicy`) | `ResolvedPolicy` combines the learned profile and governance inputs, applies explicit semantic pins and carries profile/governance provenance. Profile-aware analysis and planning must use this resolved snapshot, not resolve conflicting raw objects independently. |
| Document acquisition and mutation | `DocumentSnapshot`, `FormattingSnapshot`, `AnalysisContext`, `ChangePlan`, `revisionAdapter` | Bind every run to one captured document revision and use the existing protected, previewed Word mutation path. |

The roadmap records the sample-learning and editable-profile UI as existing implementation. B0.1 must re-open the files and tests above in the actual Git checkout, verify the path end to end and record any discrepancy. This plan adds document review capabilities; it does not claim that the underlying learning, profile editing, versioning or production Word integration has been newly implemented by these batches.

---

## 2. Binding constraints

### 2.1 Architecture and lint

1. Extend the existing architecture. Do not rebuild the indexed consistency engine, replace the semantic style profile, or create a generic AI proofreading engine.
2. `src/rules/**`, `src/formatting/**`, `src/style/**`, `src/changes/**` stay pure: no `ai`, `word`, `taskpane`, `commands`.
3. Deterministic engines never call a model.
4. Engines never mutate Word. Edits flow through `ChangePlan` → revision adapter → `applyReviewedPlan`.
5. `src/analysis/tone/**` mirrors the consistency boundary (§4.3): no `word, taskpane, commands, reformat, changes`; may import `ai/providers`. ADR-0159 records this additional narrow exception. The repo already has ADR-0096 for semantic review, ADR-0052 for consistency review, and ADR-0158 for the semantic style profiler; do not describe Tone as the second or only AI exception.
6. `core/domain` stays Office-free, AI-free, UI-free.
7. Never add `any`, never weaken a compiler option, never add a per-directory coverage override.
8. Do not add a `FindingKind`. Reuse `kind`, `category`, `ruleId` and additive optional metadata.

### 2.2 Privacy and consent

1. Raw document text leaves the add-in only after **two independent Tone gates**: persisted `toneReviewConsent` (default `false`, never derived) and a fresh per-run `allowUnredacted` confirmation. These gates serve different purposes: feature-level permission and explicit disclosure/confirmation for the current text transfer. No provider request is made unless both are true.
2. The current Consistency Review's `allowUnredacted` path is a gate, not a redaction pipeline: when false, extraction is skipped. Do not describe it as automatically scrubbing document content. Likewise, the provider's optional `redact` hook and `redactSensitiveText` logging helper are not proof that source document text sent to a model has been redacted.
3. The preflight must disclose the configured provider and the eligible document text/character count, sections, batch count and estimated calls. State plainly that selected document text is sent to the configured provider. Do not promise that names or sensitive content are automatically removed unless a separate, tested source-text redaction pipeline is implemented and explicitly enabled.
4. Re-check both consent gates immediately before each provider dispatch. Revoking consent aborts the run and clears the session cache/results. Ignore late responses from providers that do not honour abort. Consent is not a substitute for provider availability or user confirmation of the current run.
5. Every prompt builder takes `includeRawText` and throws unless `true`; call sites may only pass `true` after the two gates pass. Parse every response with Zod; malformed or unparseable output is counted in coverage, never silently dropped or turned into a finding.
6. No credential is stored, logged or put in a URL. Logs redact content with `redactSensitiveText`; do not log excerpts, prompts, model output or document-derived cache keys.
7. Document text and model output are never persisted by the Tone engine. Cache and results are in-memory, bounded, and scoped to a task-pane session; clear them on consent revocation, document revision change and session teardown. Do not put excerpts, text hashes that enable document correlation, or model output in persisted state/telemetry.
8. Semantic Review hand-off has its own existing `semanticOptIn` gate. Tone consent must not imply semantic consent, consistency consent or permission to apply changes.

### 2.3 File size and maintainability

| Rule | Limit |
| --- | --- |
| New source file (non-test) | Target ≤ 300 lines; hard cap 400 |
| New test file | Hard cap 500 lines |
| New fixture / data file | Hard cap 600 lines; split by family when larger |
| One exported function | Target ≤ 60 lines |
| Existing file over 400 lines | May not grow, except a declared wiring edit of at most 15 lines, with the baseline updated in the same commit and `size-exception:` in the commit body |
| Barrel `index.ts` | Re-exports only |

B0.2 enforces these in `npm run size:check` and in the verification graph. Where a batch needs more than a wiring edit in an oversized file (`ruleRegistry.ts`, `PaneRouter.tsx`, `migration.ts`, `persistence.ts`), put the logic in a new module and import it.

### 2.4 Performance rules (speed is a release criterion)

Code rules for all new code:

1. **One scan, shared.** Scan each text at most once per detector family per run and share the result across every rule that needs it. A `WeakMap` keyed by the frozen `nodes` array is valid only when scanner-registry identity is also stable. Cache profile-independent, node-local raw scanner hits only; do not cache mapped document offsets, analysis-window offsets or profile-dependent exclusions. Re-map and validate offsets against the current `AnalysisContext` window on every run so the same nodes array cannot leak stale offsets across a different `analysisStart` or analysis window.
2. **No classic `for(;;)`** (lint-banned). In hot paths use `for…of` over arrays, `while` with a manual index, or `String.prototype.matchAll`. Do not use `reduce` with object/array spread (quadratic).
3. **Precompile** every regular expression at module scope. Never build a `RegExp` inside a loop or per node.
4. **Use `Map` / `Set`** for lookups. No `indexOf` / `includes` on arrays inside loops. Sort once.
5. **No repeated serialisation.** No `JSON.stringify` inside loops; no deep clone of nodes; do not `deepFreeze` reports or large result sets.
6. **Bound everything.** Every list, batch, retry, adjudication and concurrency has an explicit cap with a named constant, recorded in coverage when it bites.
7. **Models only for interpretation.** Anything measurable (counts, ratios, lexicon hits, lengths, structure) is computed locally. The number of model calls is `ceil(batches / concurrency)` rounds plus a capped adjudication stage.
8. **Concurrency.** Use both a bounded work pool and a shared provider-call scheduler. A pool limits jobs; it does not by itself limit concurrent provider calls when multiple engines or retry paths run together. In Combined Review, one scheduler caps active `LlmProvider.complete()` attempts globally (initial maximum 3) across Tone and Substance, including both the consistency extraction and decision providers. Results merge in deterministic document order and abort propagates to queued and in-flight work.
9. **Cache.** Segment observations are cached in a bounded in-memory LRU by a key that includes the segment text hash, prompt/schema/dimension-registry versions, provider identity and model identifier. Cache only successful validated observations; never cache malformed/partial output as success. An unchanged segment is not re-sent only while its full cache key matches. Cache scope is the task-pane session and is cleared on consent revoke, document/revision change and session disposal.
10. **Lazy loading.** Tone, structure and combined-review code load only with the page that uses them (`React.lazy`, ADR-0153). The initial task-pane bundle must not grow; report bytes before and after in every UI batch.
11. **UI.** Progress state updates are throttled to at most one per 100 ms. Result lists use the existing incremental/paginated list rendering. No synchronous work over 50 ms on the UI thread; chunk long loops with `await` yields via a shared `yieldToUi()` helper only if a measured budget requires it.

Measured budgets (engineering ceilings, enforced by perf guard tests with a 2× tolerance for noisy CI variance; recorded median-of-five must still meet the stated ceiling on the agreed reference runner; fixture = 50,000 words ≈ 330,000 characters, ≈ 2,500 paragraphs, 40 sections, generated by `tests/helpers/syntheticDocument.ts`):

| Stage | Ceiling (median of 5 runs, Node) |
| --- | --- |
| Structure map build (B3.1) | 50 ms |
| Section-function classification (B3.2) | 10 ms |
| Measured feature extraction, all measured dimensions, whole document (B3.3) | 400 ms |
| Style variant tally, one linear scan per family, shared by every rule (B2.1) | 300 ms |
| All style variant rules together, reading the shared tally | 150 ms |
| Aggregation + comparison + departure detection (B3.7–B3.8) | 100 ms |
| Segmentation + batching (B3.5) | 50 ms |
| Existing deterministic review on the same fixture | Recorded in B0.3 as the regression baseline; new rules may add at most 25% to that figure |

Model-bound wall clock is reported, not budgeted: `rounds × p50 call latency`. Initial constants (tuned only from measured data, B6.2): batch character budget 6,000; concurrency 3; adjudication cap 24; segment cap 120 (stratified sampling beyond it, always disclosed as `sampled` coverage).

### 2.5 UI

Fluent UI v9 only. No colour literals in `src/taskpane/**` except `toneForgeTheme.ts`. No native `alert/confirm/prompt`. No new legacy stylesheet classes (`noNewLegacyCss.test.ts`). Use the shell components (`PaneHeader`, `Breadcrumb`, `PageContainer`, `Section`). Announce state changes through the existing announcement helpers. Severity is never conveyed by colour alone. New pages must pass `disclosureGuards.test.ts` and `oneTaskpane.test.ts`.

### 2.6 Testing

Tests mirror the source tree (`src/x/y.ts` → `tests/unit/x/y.test.ts`; cross-module in `tests/integration/`; shared data in `tests/fixtures/`). Deterministic code is tested directly. Model-assisted code uses `MockAdapter`; no test touches the network. `mockReset`, `clearMocks`, `restoreMocks` are on. Coverage stays ≥ 80% globally; do not add overrides.

### 2.7 Documentation

Every new module boundary, schema change, dependency or API contract gets an ADR (Context, Decision, Consequences, Status). Revise an existing ADR in place when revisiting it. Update `ROADMAP.md` (mission and ledger), `README.md` (product promise and supported scope), `docs/project-state.md` (evidence), `docs/architecture.md` (boundary table), `docs/privacy-security.md` (consent table) and `docs/CHANGELOG.md` where the batch says so. `npm run docs:validate` checks links. Never upgrade a planned capability to an implemented product claim without source and test evidence.

### 2.8 Product identity and document-assurance constraints

1. **Professional document review is the product centre.** New work must improve learning/governance of the writing standard, document understanding, Style/Tone/Substance assessment, evidence-led decisions or author-controlled changes. A feature that primarily turns ToneForge into a chatbot, ghostwriter or autonomous rewriter is outside this plan.
2. **One learned standard, one governance envelope, one resolved snapshot.** `StyleProfile` remains the canonical learned and editable writing profile; `GovernanceProfile` supplies its normative scope/protection/editorial/rule envelope; `ResolvedPolicy` is the run's immutable, provenance-bearing policy snapshot. Do not duplicate terminology, semantic dimensions, profile history or rule settings in a new store.
3. **Engine contracts remain distinct.** Style owns deterministic conventions and supported exact corrections. Tone owns interpretive communication observations and advisory review prompts. Substance owns claim and reasoning coherence checks. A Combined Review page may coordinate and relate their reports but may not flatten their findings, priorities or confidence into one synthetic engine.
4. **Evidence precedes judgement.** Every user-facing issue must identify the passage/location and the comparison or rule behind it. Model-derived statements are validated against the reviewed text. A confirmed conflict, possible conflict, intentional variation, explained difference and unassessed item have distinct outcomes.
5. **Internal coherence is not external truth.** Substance must not claim external fact-checking, source authentication, legal correctness, professional correctness or independently verified arithmetic. State exactly what was compared or re-parsed and what was not.
6. **No universal score or certification.** Show engine-specific results and coverage. Do not average incompatible confidence values, infer a single document-quality grade, or label a document certified, compliant or error-free merely because a run completed.
7. **A recommendation is not a change.** All edits require the established ChangePlan/review/preview/apply flow. Tone never creates a change; unresolved Substance conflicts require a human decision; only Style adapters with proven exact rendering may propose deterministic replacements.
8. **Run provenance is part of the result.** Where the source contracts permit, retain the captured document revision, StyleProfile ID/revision, GovernanceProfile ID/version, applicable scope, engine status, coverage and provider/model identity. Mark results stale when any relevant revision changes.
9. **Do not overstate target audiences or calibration.** Expert reports, technical reports and legal submissions are priority contexts, not proof of domain-wide validation. Synthetic fixtures test code behaviour; only appropriately annotated owner-approved documents and named live-model runs can support model-quality claims.


---

## 3. Binding decisions

These decisions are revised against the supplied archive. ADR numbers are allocated in B1.1 after confirming the live decision log. ADR-0158 already exists and is not available for reuse.

| ID | Decision |
| --- | --- |
| D1 | **Category naming.** Style categories stay `S1`–`S9`, tone dimensions `T1`–`T16`, substantive checks `C1`–`C10`. The expert-report coverage categories formerly named `E1`–`E8` are renamed **`X1`–`X8`**, because the consistency engine already owns identifiers `E-ENTITY-SAME … E-SUBSTANTIVE-CONFLICT` (`E_QUESTIONS`). |
| D2 | **S1 regional spelling is a gated decision, not an assumed reversal.** ADR-0154 is revised in place only if the product owner accepts the narrow proposal. If accepted, reintroduce a **closed, data-only variant lexicon** (stem + suffix families, never a dictionary or spell checker) for internal variant consistency and only the limited locale policy cases in §5.1.2. If rejected, spelling correctness and regional spelling remain Word proofing / excluded; no spelling lexicon or spelling-specific profile settings are added. If accepted, locale does not drive spelling unless `variants.spelling.enforceLocale` is explicitly `true` (default `false`). |
| D3 | **Finding classification and group status are separate.** Occurrence findings use only `policy_violation`, `internal_inconsistency` or `possible_inconsistency`; a missing classification reads as `policy_violation`. `profile_conflict`, `no_dominant`, `mixed` and `consistent` are group-summary statuses, not occurrence classifications. Exempt and unsupported occurrences are counted by reason in coverage, not emitted as findings. |
| D4 | **Internal-inconsistency rules live in the existing `language` rule group** with rule IDs `language/variant*` and categories `language.variant.<family>` (text) or `formatting.variant.<family>` (formatting). No new rule group; `groupOf` and `GROUP_SCOPES` stay unchanged. |
| D5 | **Dominant style and resolution.** Compute the strict plurality among non-exempt occurrences; show its share without applying a threshold. A tie has no dominant. A profile expectation is explicit and typed: `silent`, `single(formId)`, or `one_of(formIds)` (only where the resolved policy expressly allows that closed set). With `silent` or `one_of`, a strict dominant plus minority forms is `internal_inconsistency` and minority occurrences may be proposed for correction to the dominant form. With `single(P)`, occurrences not in P remain the existing policy rules' `policy_violation` findings (no duplicate internal-inconsistency findings); if P is dominant the group status is `mixed`, and if another form is dominant the group status is `profile_conflict`. A tie is `no_dominant`. Profile-conflict resolutions are *follow the profile*, *follow the document*, or *update the profile* where representable; `one_of` and tie cases offer explicit `adopt_form` choices. Nothing is preselected or applied without the user's choice. Propose a correction only when the family adapter can render it exactly; otherwise list a manual edit with a true reason. |
| D6 | **Tone engine location and exception.** `src/analysis/tone/` is a model-assisted engine with local deterministic stages. ADR-0159 records it as a narrow exception, with an ESLint scope mirroring consistency. The repo already contains other sanctioned AI paths (ADR-0096, ADR-0052 and ADR-0158); the ADR must describe the boundary accurately rather than claim this is the second exception. |
| D7 | **Tone consent.** Add persisted `toneReviewConsent` (default `false`, never derived), state v15 → v16 and storage key `ToneForge.State.v16`; migration explicitly sets the new flag to `false`. Also require a fresh per-run `allowUnredacted` confirmation before any provider call. Tone uses the existing `general` role; reuses only `SEMANTIC_STAGE_TIMEOUT_MS` for timeout, and calculates its own bounded output tokens from named engine constants (not the Semantic Review token budget). |
| D8 | **Tone reports remain separate from unified findings.** `ToneReport` is authoritative. Where existing navigation requires a `Finding`-shaped compatibility reference, it is `kind: "semantic"`, `source: "ai"`, `category: "tone.<Tn>.<slug>"`, `ruleId: "tone:<Tn>"`, `actionable: false` and always has `advisoryReason`; it is never passed into `unifiedFindings` or the change planner. Add a planner defence-in-depth guard for `ruleId` starting `tone:`. Tone text must not use the quoted-replacement phrasing parsed by `quotedReplacement`. |
| D9 | **Tone priority and confidence mapping.** Keep `high/medium/low/informational` inside `ToneReport`; if a reference `Finding` is required, map `high` and `medium` to `warning`, and `low`/`informational` to `info`. Never map Tone to `error`: the current findings summary treats `error` as mandatory, not merely high priority. Tone confidence remains qualitative in the report; any numeric compatibility value is explicitly uncalibrated. No threshold is called calibrated before B6.1 annotated evidence. |
| D10 | **Tone is advisory in v1.** No automatic rewrite and no Tone-originated `ChangePlan`. A UI action may offer "Review wording in Semantic Review" only when `semanticOptIn` is independently enabled, the current host supports selecting/navigating to the exact evidence range, and the selection is revalidated against the current document revision. Otherwise show a clear unavailable/manual-review state. All edits stay inside the existing preservation-validated, user-approved path. |
| D11 | **Persisted semantic profile is not changed.** Tone observations use their own vocabulary (`ObservedStance` with 9 values) mapped to `ToneTrait` through a compatibility table (§5.3). No enum is added to `SemanticStyleProfileSchema`; no profile migration. |
| D12 | **Baseline modes.** The Tone page offers exactly three, chosen per run: `profile` (the active semantic baseline from `ResolvedPolicy.semantic`), `preset` (built-in document-type preset: expert report / technical report / legal submission), and `inferred` (dominant baseline from the document). Explicit whole-dimension pins in `ResolvedPolicy.governance.editorial.explicitFields` remain authoritative in all three modes; apply them as whole dimensions using `ResolvedPolicy.semantic`, never by guessing whether a defaulted leaf was intentionally set. For dimensions without an explicit governance pin, the selected mode supplies the baseline. Do not invent per-leaf partial mixing from defaulted profile values. The baseline panel states the source and any governance-pinned dimensions. Default mode: `profile` if an active semantic profile exists, otherwise `inferred`. |
| D13 | **Measured vs model split.** T2, T3, T11, T13 and the marker parts of T5, T8, T9, T10, T12, T15 are computed locally. The model labels only T1, T4, T6, T7, T14, T16, the interpretive parts of T5/T8/T9/T10/T12, and section function when the heading lexicon returns `unknown`. |
| D14 | **Shared structure module.** New pure module `src/analysis/structure/` builds sections, blocks and exclusions from `DocumentSnapshot` + `FormattingSnapshot`. It captures the current document-section representation for Tone and Combined Review. Existing consistency input is not silently changed: add a pure `buildConsistencyDocument(snapshot)` adapter, first prove parity with the current `ConsistencyReview.tsx` inline construction, then replace the inline builder only in a bounded wiring change. |
| D15 | **Substance changes are additive.** No new check ID is introduced unless B4.1 records, with a failing fixture, that a material category cannot be represented in `C1`–`C10`. Additions are reason codes, optional contract fields and candidate-filter guards. |
| D16 | **Claim links are an optional additive field** on `ExpertReportClaimSchema` (`links?: ClaimLink[]`), extracted only when the model supplies them, never required, never inferred locally. The consistency store schema version is bumped only if the persisted record shape changes (VERIFY in B4.6). |
| D17 | **Combined review is a coordinator, not a merged engine.** A pure, dependency-injected `src/analysis/combined/coordinator.ts` runs the three engines against one captured `AnalysisContext`/revision. Engine reports remain separate. Use one shared provider-call scheduler across Tone and Substance, including consistency extraction and decision-provider requests/retries. Related-finding links are computed from exact evidence, never used to suppress a finding or merge a model opinion into deterministic findings. |
| D18 | **Honest coverage.** Sampling, skipped segments, unparseable responses, exclusions and unsupported scopes (footnotes, endnotes) are reported in each engine's coverage and shown in the UI. A result never claims completeness it does not have. |
| D19 | **Benchmarks.** Automated tone and style fixtures are synthetic and labelled `provenance: "synthetic-authored"`; tests use a scripted `MockAdapter` and make no model-quality claim. A live-model run is a human evidence step recorded in `docs/tone-benchmark.md` with provider and model named. The owner's real anonymised documents are added only by the owner. |
| D20 | **Oversized files do not grow.** New behaviour lands in new modules (§4). Wiring edits in baselined files are at most 15 lines and declared via the size baseline (§2.3). |
| D21 | **Tone findings are review items, not executable actions.** Every tone issue is presented in plain language: headline, observed passage, what it is compared against, why it matters, and two or three review prompts (§5.6). Do not store UI commands or executable `ToneAction`s in the engine contract; the UI derives navigation, intentional/reviewed state actions from current host capabilities and consent. Dimension IDs, scores and feature numbers appear only in collapsed details. Issues are prioritised, consolidated by pattern and capped in the default view. |
| D22 | **Substance findings state what was compared and who must decide.** An issue is presented only after the evidence and value verification gates (B4.3), and anything shown as a conflict also passes a distinct-provider/model corroboration pass; this is a second opinion, not statistically independent evidence. For the reader each is classified *Conflict: decide which is correct*, *Differs from the rest of the document*, or *Possible conflict: check*; differences the engine can explain (other scenario, period, basis, an update) are listed separately as *Checked and explained*. The engine never states which of two statements is correct unless the report itself establishes it: for a pair or an even split it says a human decision is needed; for an outlier it shows how many places state the majority position. |
| D23 | **Document style summary.** The Style page opens with the conventions the document actually uses per family (dominant form, share, counts) beside what the profile expects and a status (*Consistent*, *Mixed*, *Conflicts with profile*, *No dominant style*). Each row opens its group decision card. |
| D24 | **Product identity.** ToneForge is a professional document quality review and editorial governance platform for Microsoft Word. The document and its revision are the primary subject; learning the writing standard, Style/Tone/Substance review, evidence-led decisions and controlled improvement are its five primary functions. This plan does not create a generic chatbot, ghostwriter or document-management system. |
| D25 | **Single profile and resolved policy.** `StyleProfile` remains the one canonical learned/editable style profile; `GovernanceProfile` remains the policy, scope, protection and provenance envelope; `ResolvedPolicy` is resolved once for the captured run and carries both provenance identities. Profile-aware engines consume the supported fields of that same resolved snapshot. Do not create a second learned profile or duplicate house terminology in governance. |
| D26 | **Document-assurance result envelope.** A combined run is tied to one document revision and the profile/governance versions used to interpret it. It reports per-engine availability, status, scope and coverage, plus evidence-linked relationships. If the existing contracts cannot persist one item of provenance, identify the gap and add it additively; do not infer identity from the current UI selection after the run. |
| D27 | **No synthetic overall quality verdict.** Combined Review presents the three engine reports separately and may provide navigation and related links, but it does not calculate a universal quality score, merge incomparable confidence values, or issue a pass/fail certification. A complete technical run is not a guarantee of correctness. |
| D28 | **Substance is internal coherence review.** C1–C10 and X1–X8 assess relationships within the supplied review material. The engine does not establish external truth, authenticate referenced documents, independently validate source reliability, provide professional advice or claim full recalculation of expert arithmetic. Any value reparse is described narrowly as a deterministic comparison of values quoted in the document. |
| D29 | **Professional-document focus.** Expert reports, technical/engineering reports, legal/professional submissions and consultancy/advisory reports are priority contexts for presets, section functions, fixtures and calibration. The three v1 Tone presets remain `expert_report`, `technical_report` and `legal_submission`; further domain presets or quality claims require evidence and a separate decision. |
| D30 | **No autonomous document rewriting.** Style corrections are proposals subject to exact-render rules, preview and user approval; Tone is advisory and never writes; Substance identifies and explains issues and asks for author decisions where required. No engine mutates Word outside the existing revision adapter path. |

---

## 4. Target architecture

### 4.1 Data flow

```text
Style samples ─▶ capture / quality gate / measure / optional semantic interpretation
                         │
                         ▼
                 StyleProfile (editable, versioned)
                         │
GovernanceProfile ────────┘  (scope, protection, editorial pins, rules, provenance)
                         │
                         ▼
              resolveResolvedPolicy() once
                         │
                         ▼
             ResolvedPolicy + profile/governance provenance
                         │
Word host ──(src/word, existing)──▶ DocumentSnapshot + FormattingSnapshot
                         │          (captured once, one revision token)
                         └──────────────────┬────────────────────────────┐
                                            │                            │
              ┌─────────────────────────────┼────────────────────────────┤
              ▼                             ▼                            ▼
      STYLE (deterministic)          TONE (model-assisted)       SUBSTANCE (C1–C10)
      resolved conventions,          shared structure,          supplied-document claim
      policy and variants             measurements, baseline,    extraction, indexing,
      + formatting peers              interpretation              comparison and verification
              │                             │                            │
              ▼                             ▼                            ▼
   DeterministicReviewReport          ToneReport                 ConsistencyReport
   (findings + variant groups)        (issues + coverage)        (issues + coverage)
              │                             │                            │
              └──────────────┬──────────────┴──────────────┬─────────────┘
                             ▼                             ▼
                  combined coordinator          evidence-based related links
                             │
                             ▼
        Document assurance review workspace in the Word task pane
        (per-engine status, evidence, decisions, scope and coverage)
                             │
                             ▼
        ChangePlan (supported Style corrections + separate Semantic Review hand-off)
        → revisionAdapter (single Word mutation path; author approval required)
```

The coordinator binds reports to one captured document revision and the `ResolvedPolicy` provenance used for the run. Engines retain separate typed report contracts and result lists. `relatedFindings` stores cross-report evidence references only; it does not feed Tone compatibility references into `unifiedFindings`, suppress findings, or create a fourth merged finding stream. Combined Review does not calculate an overall quality score. The `ChangePlan` path remains supported Style corrections plus the independently consented Semantic Review hand-off; Tone itself never creates a change, and unresolved Substance conflicts remain author decisions.

### 4.2 New and changed modules (line caps are hard caps; see §2.3)

New `src/analysis/structure/` — pure.

| File | Cap | Purpose |
| --- | --- | --- |
| `types.ts` | 150 | `DocumentStructure`, `StructuralBlock`, `SectionNode`, `ExclusionReason` |
| `buildStructure.ts` | 300 | Nodes + formatting snapshot → sections (level, path, node IDs), blocks, per-block eligibility |
| `exclusions.ts` | 200 | Node-type, style-name and inline quoted-range exclusion (uses `detectQuotedRanges`) |
| `sentences.ts` | 150 | One deterministic sentence-span index with absolute accept-all document offsets, shared by Tone segmentation and Combined related-evidence linking |
| `buildConsistencyDocument.ts` | 180 | Pure adapter preserving the current `{ revision, text, sections }` contract; exact parity with the existing inline builder is tested before it replaces that builder |
| `index.ts` | 20 | Barrel |

New `src/analysis/tone/` — model-assisted, bounded.

| Path | Cap | Purpose |
| --- | --- | --- |
| `contracts/dimensions.ts` | 250 | `T1`–`T16` registry, profile mapping, measured/model split, comparison scope class |
| `contracts/observation.ts` | 250 | `ObservedDimension`, `SegmentObservation`, `SectionProfile`, `DocumentProfile` |
| `contracts/baseline.ts` | 150 | `ToneBaseline`, `BaselineMode`, `BaselineOrigin` |
| `contracts/issue.ts` | 250 | `ToneIssue`, severity, confidence label, adjudication |
| `contracts/report.ts` | 200 | `ToneReport`, `ToneCoverage` |
| `contracts/request.ts` | 100 | `ToneReviewRequest` (persisted `toneReviewConsent` and transient `allowUnredacted`, both literal-true at execution) |
| `contracts/stance.ts` | 150 | `ObservedStance`, stance→`ToneTrait` compatibility table |
| `sections/functionLexicon.ts` | 250 | Heading patterns → `SectionFunction` |
| `sections/classifySection.ts` | 150 | Lexicon-first classification with `unknown`/`mixed` |
| `measure/tokenise.ts` | 200 | Single-pass word/token scanner; consumes the shared sentence spans from `analysis/structure/sentences.ts` rather than defining a second sentence-boundary algorithm |
| `measure/markers.ts` | 250 | Marker lexicons (hedges, boosters, contractions, connectives, evaluative, first/second person) |
| `measure/features.ts` | 300 | Per-segment `FeatureVector` |
| `measure/measuredDimensions.ts` | 250 | `FeatureVector` → measured dimension values |
| `segment/segmenter.ts` | 250 | Eligible blocks → segments (stable IDs, hashes) |
| `segment/batcher.ts` | 200 | Segments → model batches under the character budget |
| `preflight.ts` | 120 | What will be sent: sections, segments, characters, estimated calls |
| `model/prompts.ts` | 250 | Stage-1 and stage-2 prompt builders (`includeRawText` gate) |
| `model/responseSchema.ts` | 200 | Zod response schemas and normalisers |
| `model/cache.ts` | 80 | In-memory segment-observation cache |
| `model/profileSegments.ts` | 300 | Stage 1: segment profiling |
| `model/adjudicate.ts` | 250 | Stage 2: contextual adjudication of capped candidates |
| `baseline/presets.ts` | 200 | Document-type presets |
| `baseline/resolveBaseline.ts` | 250 | Profile / preset / inferred resolution |
| `baseline/inferBaseline.ts` | 200 | Dominant-baseline inference with evidence floor |
| `compare/aggregate.ts` | 250 | Segment → section → document aggregation |
| `compare/comparisonPlan.ts` | 250 | Valid comparison pairs per dimension |
| `compare/departures.ts` | 250 | Deterministic candidate departures |
| `compare/severity.ts` | 100 | Severity and confidence label rules |
| `toneEngine.ts` | 300 | Orchestration |
| `bridge.ts` | 150 | `ToneIssue` → `Finding` |
| `presentation/labels.ts` | 150 | Friendly names for dimensions and subcategories |
| `presentation/templates.ts` | 250 | Headline, description, why-it-matters and option templates by dimension and direction |
| `presentation/viewModel.ts` | 250 | `ToneReport` → overview, priority cards, minor group, section strip |
| `coverage.ts` | 150 | Coverage assembly |
| `index.ts`, `README.md` | — | Barrel and module documentation |

New `src/rules/variants/` — pure, one pass.

| Path | Cap | Purpose |
| --- | --- | --- |
| `types.ts` | 120 | `VariantFamily`, `VariantForm`, `VariantOccurrence` |
| `variantKey.ts` | 120 | Closed, enabled-family keying for Style/Substance ownership guard; no generic linguistic normalisation |
| `tally.ts` | 250 | Single-pass occurrence tally, memoised on the `nodes` array |
| `exemptions.ts` | 200 | Quoted ranges, URLs/emails/code, proper-name adjacency, configured exceptions |
| `decide.ts` | 200 | Dominant form, tie and profile conflict → classification (D5) |
| `groupSummary.ts` | 250 | Per-group counts, shares, dominant form, profile form, resolution options |
| `adapter.ts` | 150 | `VariantFamilyAdapter` contract and round-trip test helper |
| `resolutions.ts` | 300 | Chosen resolution → exact correctable findings and manual edits |
| `spelling/families.ts` | 250 | Suffix-family definitions |
| `spelling/stems*.ts` | 300 each | Closed stem lists, split by family |
| `spelling/findSpellingVariants.ts` | 250 | Rule body |
| `capitalisation.ts`, `abbreviations.ts`, `typographyVariants.ts`, `numberDateVariants.ts`, `unitVariants.ts`, `citationVariants.ts`, `usageConventions.ts` | 300 each | One file per style family |

Other new files: `src/analysis/consistency/verification/{evidenceGate,valueReparse,confirmationPass}.ts` (250 each), `src/analysis/consistency/presentation/{verdictClass,comparisonView,explanations}.ts` (250 each), UI components `StyleDocumentSummary`, `StyleDecisionCard` (250 each) and `ConsistencyFindingCard`, `ConsistencyComparison`, `ConsistencyDecisionPanel`, `CorrectionsToMake` (250 each), `src/shared/utils/boundedPool.ts` (80; bounds queued engine jobs) and `src/shared/utils/providerCallScheduler.ts` (≤ 180; bounded semaphore plus generic scheduled-provider wrapper; no import from `ai/providers`), `src/analysis/deterministic/variantReport.ts` (≤ 180; attaches typed group summaries to the deterministic report), `src/core/domain/StyleProfileVariants.ts` (250), `src/formatting/peerConsistency.ts` (350), `src/analysis/deterministic/rules/variantRules.ts` (250; registry entries, imported by `ruleRegistry.ts` with a ≤ 10-line edit), `src/analysis/combined/{coordinator,relatedFindings,types}.ts` (300 / 250 / 150), `src/taskpane/pages/ToneReview.tsx` (300), `src/taskpane/components/StyleVariantSettings.tsx` (300), `src/taskpane/components/{ToneReviewResults,ToneOverview,ToneIssueCard,ToneBaselinePanel}.tsx` (300 / 200 / 250 / 200), `src/taskpane/state/toneSession.ts` (120), `src/taskpane/state/ToneSessionProvider.tsx` (150; shell-owned React context/provider with per-shell store factory), `src/taskpane/pages/CombinedReview.tsx` (300), `scripts/check-file-sizes.mjs` (150), `tests/helpers/{syntheticDocument,perfBudget}.ts` (250 / 80).

### 4.3 ESLint scopes (added in B1.5)

```text
src/analysis/structure/**   forbid: ai/**, word/**, taskpane/**, commands/**, reformat/**, changes/**
                            allow : core/domain, shared/utils, rules/protection, formatting/formattingSnapshot (types)
src/analysis/tone/**        forbid: word/**, taskpane/**, commands/**, reformat/**, changes/**
                            allow : ai/providers (type + registry), core/domain, shared/utils, analysis/structure, rules/variants (read-only lexicon)
src/analysis/combined/**    forbid: ai/**, word/**, taskpane/**, commands/**, reformat/**, changes/**   (pure coordination)
src/rules/variants/**       inherits src/rules/**  (core/domain + shared/utils; explicit read-only import of rules/protection.ts for detectQuotedRanges)
```

`tests/unit/architecture/moduleBoundaries.test.ts` gains one allowed and one forbidden import case per scope.

---

## 5. Contracts and specifications

### 5.1 Style specification (S1–S9)

#### 5.1.1 Classification and ownership

Occurrence-level finding classifications are `policy_violation`, `internal_inconsistency` and `possible_inconsistency`; `intentional_or_exempt` is counted in coverage but does not emit a finding. Group-level statuses are `consistent`, `mixed`, `profile_conflict` and `no_dominant`. Do not put a group status on every occurrence or conflate a policy violation with the document-level dominant form. D5 defines the ownership and resolution rules.

**Profile/governance boundary.** A family's expected form and personal/house convention come from the canonical `StyleProfile` carried by `ResolvedPolicy`. `GovernanceProfile.rules` can govern the resulting category's severity, protected behaviour, scope and auto-fix permission; it is not a second source for terminology or spelling conventions. Rule implementations and report builders consume the same resolved run snapshot and must not silently read different raw profile/governance records.

| Concern | Owner | Boundary |
| --- | --- | --- |
| Surface form of a word, symbol, number, date, unit, quote, dash, capitalisation, abbreviation form, citation form | **Style** | Emits at the token level. Compares against the `StyleProfile` convention exposed through the run's `ResolvedPolicy`; governance rules determine configured severity, applicability, protection and auto-fix policy. |
| Same concept named differently, or a value/unit/status/scope that conflicts between claims | **Substance** (C1–C10) | Must not emit a candidate only when the two compared forms are a verified pair in the closed Style-variant registry and their semantic values are otherwise identical; do not normalise arbitrary lexical or numeric differences as Style (guard in B4.2). |
| Voice, formality, register, assertion strength, qualification, evidence framing | **Tone** | Must not count Style variant forms as lexical preference (T15 lexicons are disjoint from the variant lexicon; tested). |
| Whether an opinion is *materially* inconsistent with its qualification (X6) | **Substance** | Tone T5/T6 may flag inconsistent *expression*; Substance decides materiality. |

#### 5.1.2 Category specifications

Status column is the audit's initial reading; B0.1 verifies each cell and B2.14 records the final status in `docs/three-engine-coverage-matrix.md`. Status values: `implemented`, `partial`, `missing`, `excluded` (with the ADR that excludes it).

| ID | Subcategories (compare policy and internal use) | Existing coverage | New work | Batch |
| --- | --- | --- | --- | --- |
| S1 Language and spelling | spelling variant · regional spelling · preferred house spelling · recognised inflection/suffix variants | `language/terminology` (preferred house terms); regional spelling `excluded` by ADR-0154 | Variant lexicon rule (internal + narrow policy), **conditional on the owner accepting the ADR-0154 revision in B1.1**. If declined, new regional-spelling detection and spelling-specific profile fields remain excluded; existing terminology rules and all S2–S9 variant families still proceed. If accepted, policy compliance is emitted only for `en-US` versus `en-GB`/`en-AU`/`en-NZ`/`en-IE` on families `our`, `re`, `yse`, `ll`, `ogue`; `-ise`/`-ize` policy compliance is only enforced for `en-US` (preferred `-ize`) and is internal-only in other locales because Oxford spelling is legitimate in `en-GB`; `en-CA` is internal-only. Do not infer the required locale from document majority. Proper names, quoted text, source titles, registered names and configured exceptions are exempt. Hyphenated/closed/open compound variants are **out of scope in v1** until a separately curated equivalent-pair list and profile policy are approved; do not infer them from generic token similarity. | B2.2–B2.3 (conditional on owner approval for spelling) |
| S2 Capitalisation | defined-term · proper-noun · role/title · heading convention · acronym/initialism · recurring term | `language/capitalisation` (proper nouns, prohibited, heading case) | Internal: recurring term cased two ways; defined term capitalised inconsistently after definition; acronym cased two ways; role/title cased two ways (same string, differing case only). | B2.4 |
| S3 Terminology and abbreviations | defined concept · preferred-term · alternate-term · first-use definition · abbreviation consistency · acronym expansion consistency · defined-term form | `language/terminology`, `language/abbreviations` (first use, preferred expansion, prohibited, punctuation) | Internal: one acronym expanded two ways; one concept with two abbreviations; defined-term form drift (singular/plural/hyphenation only). Wider concept drift stays C1. | B2.5 |
| S4 Punctuation and typography | quotation marks · apostrophes · hyphens and dashes · ellipses · brackets · list punctuation · spacing · configured conventions | `typography/*` (policy), `language/delimiterPairing`, `language/listPunctuation` | Internal mixing when the profile is silent: straight vs curly quotes/apostrophes, single vs double outer quotes, hyphen/en/em dash usage in the same role, ellipsis forms, spaced vs unspaced dashes. | B2.6 |
| S5 Numbers, dates, times, ranges | number style · separators · date format · time format · range notation · percentage · currency · ordinal | `language/numbers`, `dates`, `dateAmbiguous`, `time`, `currency`; `typography/numbers` | Internal mixing: numerals vs words under a threshold-free rule (same role, same document), date shape mixing, 12h/24h mixing, range notation mixing, percent form (`%` vs `per cent`), ordinals (`1st` vs `first`). | B2.7 |
| S6 Units | unit spelling · symbol · symbol case · value–unit spacing · pluralisation · unit-system preference · display precision | `language/units` (spacing, case, preferred symbol) | Internal: symbol vs spelled-out for the same unit, spacing mixing, plural form mixing, metric/imperial mixing flagged as `possible_inconsistency`. Precision is reported only when a profile declares it. | B2.8 |
| S7 Formatting and structure | heading hierarchy · paragraph layout · list · table · figure/caption · footnote/endnote · cross-reference · emphasis · numbering | `formatting/*`, `structure/headingHierarchy`, `integrity/*` | Peer consistency is limited to captured DTO fields: paragraph alignment, spacing, line spacing, indents, list level, paragraph-level font/bold/italic/underline with known provenance; heading numbering and caption label form; table style/header-row metadata where present. List marker glyphs, per-cell formatting and inline/run-level emphasis are not captured and remain excluded; footnote/endnote and cross-reference formatting also remain excluded until host scopes exist. | B2.9 |
| S8 Citations and references | in-text form · footnote form · reference-list entry · author names · year · title capitalisation · URL/DOI · pinpoints · cross-reference labels | none | Pattern-based internal consistency only: author–date vs numeric vs bracketed forms, `et al.` form, year placement, `Figure`/`Fig.` and `Table`/`Tbl.` labels, URL/DOI presentation. No bibliographic validation. Policy compliance only when `citation.style` is configured. | B2.10 |
| S9 Grammar and usage | first-person vs impersonal · active/passive where defined · defined constructions · contractions · fragment policy for headings/bullets | none | Configured toggles only (default off): contractions, first-person pronouns, fragment policy for list items/headings. Passive-voice detection is heuristic, report-only, labelled low confidence, off by default. | B2.11 |

**Profile additions** (all optional with defaults, persisted-state-budget safe: booleans, enums and short arrays only; no lexicons in the profile). Convention preferences and family-level internal-consistency controls live under one new top-level `variants` key defined in `src/core/domain/StyleProfileVariants.ts` and attached to the canonical `StyleProfile`. Do not add a parallel terminology/variant store to `GovernanceProfile`. The resolved policy must preserve the new key for every profile-aware rule. Mandatory/advisory severity, scope, protected behaviour and auto-fix policy continue to come from `GovernanceProfile.rules` through `ResolvedPolicy`:

```text
variants.spelling       = { internalConsistency: boolean (true), enforceLocale: boolean (false), exceptions: string[] (max 200, default []) }  // include only if D2 approved
variants.capitalisation = { internalConsistency: boolean (true) }
variants.abbreviations  = { internalConsistency: boolean (true) }
variants.typography     = { internalConsistency: boolean (true) }
variants.numbers        = { internalConsistency: boolean (true) }
variants.units          = { internalConsistency: boolean (true), systemMix: boolean (false) }
variants.citation       = { style: "none" | "author-date" | "numeric" | "footnote" (default "none"), internalConsistency: boolean (true) }
variants.usage          = { contractions: "unspecified" | "allow" | "avoid", firstPerson: "unspecified" | "allow" | "avoid",
                            fragmentsInLists: "unspecified" | "allow" | "avoid", passive: "unspecified" | "avoid" }   // all default "unspecified"
```

Each sub-object is added by the batch that introduces its rule (B2.3, B2.4, B2.5, B2.6, B2.7, B2.8, B2.10, B2.11). Every new path is declared in the rule registry so the registry audit (`tests/unit/analysis/deterministic/ruleRegistry.test.ts`, which checks each rule's `profilePaths` against the profile and `METADATA_ONLY_PROFILE_PATHS`) passes. Every editor surface that exposes `delimiterPairing` (VERIFY: `grep -rn delimiterPairing src/taskpane`) gets the matching toggles.

#### 5.1.3 Style finding contract

Reuse `DeterministicFinding`. Add to `DeterministicFindingMetadataSchema` (B1.2, additive, optional): `classification`, `groupKey`, `relatedKey?`. Avoid storing group aggregates (`competingForms`, `formCounts`, `dominantForm`, `profileForm`) on each occurrence finding; those values belong in the typed group-summary report. Each occurrence finding states its exact source occurrence, group key, profile path and explicit profile expectation where applicable, plus either an exact proposed correction (`expected`, `correctionAvailable: true`) or a true `correctionReason`. Group-level counts, dominant form, displayed competing forms and resolution options belong in the separate variant-group report, not repeated as synthetic findings.

#### 5.1.4 Dominant style, profile conflict and resolutions

```ts
// src/rules/variants/groupSummary.ts and adapter.ts (Zod schemas are the runtime source of truth; TS types are inferred)
interface VariantGroupSummary {
  groupKey: string; family: VariantFamily;
  label: string;                                   // "Spelling: -ise / -ize", "Date format", "Quotation marks"
  forms: { formId: string; label: string; count: number; share: number; example: string }[];   // count desc, at most 4 displayed
  dominant: string | null;                         // formId; null on a tie
  otherCount: number;                                // total occurrences beyond the four displayed forms
  profileExpectation: VariantProfileExpectation;  // explicit silent | single | one_of; never infer silence from null
  status: "consistent" | "mixed" | "profile_conflict" | "no_dominant";
  nonExemptCount: number;                           // denominator for shares
  exemptCount: number;                              // excluded occurrences; coverage carries reason breakdown
  resolutions: ResolutionOption[];
}
interface ResolutionOption {
  id: "follow_profile" | "follow_document" | "update_profile" | `adopt_form:${string}`;
  label: string; changeCount: number; manualCount: number;
  available: boolean; unavailableReason?: string;
}
type VariantProfileExpectation =
  | { mode: "silent" }
  | { mode: "single"; formId: string }
  | { mode: "one_of"; formIds: readonly string[] }; // only an explicit closed policy set

interface VariantFamilyAdapter {
  family: VariantFamily;
  scanner: VariantScanner;
  profileExpectation(policy: ResolvedPolicy): VariantProfileExpectation;
  render(o: VariantOccurrence, targetFormId: string): { text: string; exact: true } | { manual: string }; // exactness is per occurrence
  exactRender: boolean;                            // true only when render is a lossless token substitution
  profilePatch?(formId: string): ProfilePatch | null;   // patches canonical StyleProfile only; ProfileRecord owns the new revision
}
```

Rules:

1. The tally counts **all** non-exempt forms, including forms a policy rule already flags, so the dominant form reflects what the document actually does.
2. For `single(P)` profile expectations, forbidden occurrences remain existing policy-rule `policy_violation` findings; the variant layer adds only the group summary (no duplicate internal finding). For `silent` / explicit `one_of`, the variant layer may emit `internal_inconsistency` findings on minority occurrences when a strict dominant exists. A `profile_conflict` or `no_dominant` is a group status and is surfaced through the group decision card, not as the classification of every occurrence.
3. `buildResolution(summary, optionId)` (B2.12) turns a chosen option into correctable findings (`expected` from `adapter.render`) plus a list of manual edits. Those findings go through the existing `planChanges` and reviewed-apply path; nothing bypasses user approval.
4. `safeBatchKey` is set only when `adapter.exactRender` is true and the family is on the low-risk list (spelling variants, glyph swaps, ellipsis form, spacing). `profile_conflict` and `no_dominant` corrections are never batch-approved.
5. Every exact-render adapter passes a round-trip property test: for generated occurrences, `scan(render(o, f))` yields exactly one occurrence of form `f` at the same location and text outside the replaced span is unchanged. For mixed-support families, test each adapter branch and mark non-exact cases as manual.
6. The `DeterministicReviewReport` gains a typed variant-group summary/coverage field via a small new report-assembly module; do not fabricate one `Finding` per group or silently drop groups because the existing report has only occurrence findings.

Initial render support (each family batch confirms it with tests and records it in the coverage matrix):

| Family | Rendered exactly | Manual (reported with a reason) |
| --- | --- | --- |
| Spelling | Counterpart map, case pattern kept | None |
| Capitalisation | Defined terms and acronyms to the dominant casing | Recurring terms marked `possible_inconsistency` (proper-noun risk) |
| Typography | Straight/curly quotes and apostrophes, dash forms, ellipsis forms, dash spacing | Single vs double outer quotes (nesting) |
| Numbers, dates, times | Separators, percent form, time form, range notation; dates when day/month are unambiguous and parseable | Ambiguous dates |
| Currency | Symbol ↔ ISO code | Spelled-out amounts |
| Units | Name → symbol; symbol → name for singular values; spacing | Plural names, compound units |
| Citations | Label forms (`Fig.` ↔ `Figure`), `et al` punctuation | Other forms |
| Abbreviations | None (the user chooses which expansion or abbreviation to keep) | Every occurrence |
| Peer formatting | Through the existing formatting corrections (VERIFY) | Direct formatting the corrections cannot express |

### 5.2 Tone dimension registry (T1–T16)

`src/analysis/tone/contracts/dimensions.ts` exports one frozen registry. The registry is the single source for the engine, prompts, comparison and UI. A unit test asserts: exactly 16 entries; every `profileKey` is a `keyof SemanticStyleProfile` and is resolved from the run's `ResolvedPolicy.semantic`; every `measured` and `model` flag is set; every dimension has a comparison scope class.

| ID | Profile key | Computed by | Comparison scope class | Subcategories carried in observations |
| --- | --- | --- | --- | --- |
| T1 Overall professional tone | `tone` | model (stance) + measured evaluative markers as supporting evidence | like-function | neutral/objective · analytical · assertive · cautious/reserved · persuasive/advocacy · advisory/recommendatory · conversational/informal · critical/evaluative · empathetic/supportive |
| T2 Voice and point of view | `voice` | measured | stable | first singular · first plural · impersonal/institutional · third-person author reference · agent-suppressed passive · direct reader address · collective voice · attribution to external source |
| T3 Formality | `formality` | measured | stable | contractions · colloquial vocabulary · idioms · discourse-marker openings · direct address · slang/casual intensifiers · formal legal/technical constructions · ornate language |
| T4 Register and audience | `register` | model | like-function | specialist · professional generalist · legal/formal · executive · public · instructional · academic · internal organisational |
| T5 Assertiveness and commitment | `assertionStyle` | measured markers + model context | stable | definitive · strong-qualified · balanced · tentative inference · possibility/hypothesis · inability to conclude · recommendation/normative |
| T6 Qualification and reservation | `qualificationStyle` | model + measured conditional counts | stable | assumptions beside opinions · limitations · conditionals · scope restrictions · reliance on supplied information · caveats · fact/inference/opinion distinction · qualification placement · summary-vs-detail consistency |
| T7 Evidence framing and attribution | `evidenceFraming` | model | stable | direct observation · documentary · party/witness account · expert interpretation · inference · assumption · external authority · disputed/unverified · absence of evidence |
| T8 Uncertainty and confidence | `uncertaintyStyle` | measured markers + model | stable | explicit uncertainty · probability · confidence language · ranges/estimates · known unknowns · data limitations · alternative explanations · unresolved disputes · precision of confidence |
| T9 Agency and attribution of action | `agency` | measured (passive ratio, named actors) + model | like-function | named vs unnamed actor · active vs passive · explicit vs ambiguous responsibility · organisational vs individual · attribution of decisions/omissions · action vs outcome · causation vs sequence |
| T10 Technicality and density | `technicality` | measured (acronym/term density) + model | function-dependent | specialist density · unexplained terms · defined-term use · acronyms in prose · plain-language explanation · precision vs accessibility · shifts in assumed expertise |
| T11 Sentence architecture and cadence | `sentenceArchitecture` | measured | function-dependent | length distribution · simple vs complex · clause density · parentheticals · front-loaded vs delayed proposition · fragments · variety · repeated templates · nested clauses |
| T12 Paragraph architecture and flow | `paragraphArchitecture` | measured + model for ordering | like-function | topic sentence · evidence-first · explanation-first · conclusion-first · one vs multi-point · length/density · signposting · evidence→analysis→conclusion transitions |
| T13 Transitions and discourse markers | `transitions` | measured | function-dependent | additive · contrastive · causal · inferential · concessive · sequencing · summary · section-purpose signposting · abrupt vs bridged topic changes |
| T14 Rhetorical approach | `rhetoricalStyle` | model | like-function | explanatory · analytical · evaluative · comparative · argumentative · evidential · narrative/chronological · problem-solution · recommendation-led |
| T15 Lexical preferences and evaluative language | `lexicalPreferences` | measured (`toneAvoid` and marker lexicons) | stable (avoid list) / function-dependent (evaluative density) | preferred neutral terms · evaluative adjectives/adverbs · emotive language · intensifiers · hedges · stock phrases · first-person stance markers · loaded/conclusory language · consistent terms for comparable parties/events |
| T16 Conclusion and recommendation | `conclusionStyle` | model (conclusion/recommendation/summary sections only) | like-function | direct vs qualified · reasoning summary before conclusion · link to evidence · limitations stated · recommendation strength · conditional vs unconditional · finding vs recommendation · summary-vs-detail consistency |

Comparison scope classes: **stable** = comparable across all eligible authorial sections; **like-function** = comparable only between sections with the same function (and within a section); **function-dependent** = comparable only within a section and between adjacent segments, never across functions.

### 5.3 Tone contracts

```ts
// src/analysis/tone/contracts/stance.ts
export const OBSERVED_STANCES = [
  "neutral_objective", "analytical", "assertive", "cautious_reserved", "persuasive_advocacy",
  "advisory_recommendatory", "conversational_informal", "critical_evaluative", "empathetic_supportive",
] as const;

// Stance → ToneTrait compatibility (profile.tone.primary + secondary). An empty list means no
// profile trait covers the stance; it is then tolerated only by section function (below).
export const STANCE_TRAITS: Readonly<Record<ObservedStance, readonly ToneTrait[]>> = {
  neutral_objective: ["neutral", "restrained"],
  analytical: ["analytical", "explanatory", "forensic"],
  assertive: ["assertive"],
  cautious_reserved: ["cautious", "restrained"],
  persuasive_advocacy: ["persuasive"],
  advisory_recommendatory: [],
  conversational_informal: [],
  critical_evaluative: ["forensic", "analytical"],
  empathetic_supportive: [],
};
// Section functions in which an otherwise unmapped stance is expected:
export const STANCE_TOLERATED_IN: Readonly<Partial<Record<ObservedStance, readonly SectionFunction[]>>> = {
  advisory_recommendatory: ["recommendations", "conclusions", "executive_summary"],
  critical_evaluative: ["analysis", "findings", "discussion", "opinion"],
};
```

```ts
// src/analysis/tone/contracts/observation.ts  (shapes; Zod schemas are the source of truth)
type ConfidenceLabel = "low" | "moderate" | "high";
interface ObservedDimension<V> {
  dimension: ToneDimensionId;            // "T1".."T16"
  values: readonly V[];                  // multi-label allowed; first is dominant
  applicable: boolean;                   // false when the dimension is not assessable here
  origin: "measured" | "model" | "hybrid";
  confidence: ConfidenceLabel;
  evidence: readonly ModelEvidenceSpan[]; // model-returned offsets are segment-local until validated and mapped
}
interface EvidenceSpan { segmentId: string; documentStart: number; documentEnd: number; analysisTextStart: number; analysisTextEnd: number; excerpt: string /* ≤ 160 chars; offsets validated against source text */ }
interface ModelEvidenceSpan { segmentId: string; start: number; end: number; excerpt: string /* segment-relative offsets from model output; never used as document offsets directly */ }
interface SegmentObservation {
  segmentId: string; sectionId: string; sectionFunction: SectionFunction;
  textHash: string; dimensions: readonly ObservedDimension<unknown>[];
  unparseable?: boolean;                 // counted in coverage
}
```

```ts
// src/analysis/tone/contracts/issue.ts
type ToneSeverity = "high" | "medium" | "low" | "informational";
type ToneClassification = "profile_departure" | "internal_departure" | "possible_departure" | "intentional_or_expected";
interface ToneIssue {
  id: string;                            // stable hash of dimension + baseline origin + evidence segment IDs
  dimension: ToneDimensionId; subcategory: string;
  classification: ToneClassification;
  severity: ToneSeverity; confidence: ConfidenceLabel;
  baseline: { origin: BaselineOrigin; label: string; sectionId?: string };
  observed: { label: string; sectionId: string; sectionFunction: SectionFunction };
  evidence: readonly EvidenceSpan[];     // at most 4; source-mapped spans with absolute document offsets
  comparedWith: readonly EvidenceSpan[]; // at most 2 passages elsewhere in the document that the issue is compared against (may be empty)
  explanation: string;                   // ≤ 400 chars, no replacement-quote phrasing (technical, shown under Details)
  caveats: readonly string[];            // genre, function, short-segment, low-evidence reasons
  adjudication: { status: "confirmed" | "downgraded" | "dismissed" | "not_run"; reason?: string };
  presentation: {                        // plain-language text, §5.6
    headline: string;                    // ≤ 120 chars
    description: string;                 // ≤ 300 chars
    whyItMatters: string;                // ≤ 200 chars
    reviewPrompts: readonly string[];     // 2 to 3 plain-language review prompts; no executable UI actions
    source: "template" | "model";        // where headline/option wording came from
  };
  relatedIssueIds: readonly string[];
}
/* UI navigation and status actions are derived in taskpane components from current host support, consent and revision state. */
```

`ToneReport` carries: `revision`, `baseline` (mode, origin, per-dimension origin), `sections` (id, heading, level, path, function, function origin), `coverage`, `issues`, `summary` (counts by dimension, severity, classification) and `limits` (constants in force). Coverage records: eligible/excluded characters by reason, segments profiled/cached/failed/unparseable/sampled, adjudications run/skipped/capped, sections with `unknown` function, `sectionsOmitted`, `edgePairCoverageLimited`, and whether the run was `complete`.

### 5.4 Section functions, comparison matrix and severity

Section functions (the original taxonomy, retained): `title_cover, executive_summary, introduction, instructions, background, chronology, methodology, evidence_considered, analysis, findings, discussion, opinion, limitations_assumptions, conclusions, recommendations, responses_to_questions, appendices, references, tables_data, unknown`, plus `mixed`. The classifier returns `unknown` or `mixed` rather than guessing; the original heading text is retained; no report is required to contain any function.

Comparison types: within-section; like-function; cross-section (stable dimensions only); profile compliance; document-baseline consistency. Which dimension is compared under which type is fixed by `comparisonPlan.ts` from the scope class in §5.2. T11 and T13 are never compared between `executive_summary` and `appendices`/`tables_data`.

Severity (never from linguistic distance alone):

| Severity | Rule |
| --- | --- |
| high | Material shift in certainty, qualification, attribution, evidential framing or professional stance (T5, T6, T7, T8, T9, T16) that may change how an opinion is understood, **and** the adjudication stage confirmed it. In any compatibility `Finding`, this is `warning`, not `error`. |
| medium | Clear unexplained shift in voice, register or rhetorical approach (T1, T2, T4, T14) that disrupts coherence. In any compatibility `Finding`, this is `warning`. |
| low | Local departure with limited interpretive effect (T3, T10–T13, T15 density). In any compatibility `Finding`, this is `info`. |
| informational | Plausibly intentional or function-expected difference worth showing, not recommending as an error. In any compatibility `Finding`, this is `info`. |

Initial departure thresholds are expressed in category steps (one ordinal band, one stance family, one `formalityLabel` band) and are labelled `uncalibrated` in the report until B6.1.

### 5.5 Substance categories X1–X8 (initial mapping, verified in B4.1)

These are coverage requirements, not new check IDs (D15). B4.1 fills the matrix with `supported`, `partial`, `gap` or `out_of_scope` plus the fixture proving each cell. This is an internal document-coherence review: it may compare references, provenance descriptions and evidence treatment stated in the supplied document, but it does not fetch, authenticate or independently validate external sources. A reference being identified or internally consistent is not a finding that its source is reliable or its content is true.

| ID | Coverage requirement | Candidate home in existing engine (verify in B4.1) | Known gap |
| --- | --- | --- | --- |
| X1 Instructions and terms of reference | question instructed · scope accepted/excluded · amendments · questions answered · conclusions mapped to questions | `C9` (`E-SECTION-FULFILS-PROMISE`), `C10` (`E-SCOPE-EXCEPTION`) | Assess instructions/terms only when their text is present in the reviewed document; no external ToR import or assumption that missing instructions are absent. No instruction claim class; C9 is one candidate per section |
| X2 Assumptions and dependencies | explicit/implicit assumptions · assumptions in calculations · contradicted across sections · changed between scenarios · conclusions dependent on assumptions | `ASSUMPTION` claims; C4/C5/C10 | No claim→claim dependency |
| X3 Evidence provenance and treatment | source identity/date/version · observed/reported/supplied/inferred · consistent characterisation · limitation carried through · considered vs not considered | `evidenceBasis`, `adoptionStatus`; `C8` (`E-REFERENCE-SUPPORTS-CLAIM`, `E-EVIDENCE-SUFFICIENT`) | No source-reliability adjudication (not required) |
| X4 Methodology and calculations | method described vs used · inputs · units/bases · rounding · results in text/tables/conclusions | `CALCULATION` claims; `C2`, `C6` (`E-MEASUREMENT-BASIS-SAME`) | Compare extracted/reported values, bases and stated rounding only; no arithmetic or spreadsheet recomputation, and never presented as verified arithmetic |
| X5 Reasoning chain | evidence → premises → assumptions → steps → findings → opinion → conclusion compatibility | None directly | Needs claim links (B4.3) |
| X6 Opinion and qualification consistency | opinion · certainty · assumptions · limitations · scope · reliance · reservations · summary overstating detail | `assertionStrength`, `qualifiers` on `EXPERT_OPINION`/`EXPERT_CONCLUSION`; `E-QUALIFIER-RECONCILES`, `E-MODALITY-COMPATIBLE` | Materiality judgement must live in Substance, expression in Tone T5/T6 |
| X7 Findings and conclusions | body findings · summary findings · conclusions · answers · recommendations · limitations · conclusion contradicting a finding | `C9`, `C2`, `C7` | Link-dependent parts |
| X8 Scenarios and sensitivity | scenario definitions · inputs/assumptions/results per scenario · scenario result presented as universal | `ScenarioContext`, `E-SCENARIO-SAME`; `C2`, `C10` | None identified |

Claim link types (D16): `supported_by`, `derived_from`, `assumes`, `qualifies`, `contradicts`, `supersedes`, `answers`, `summarises`.

---

### 5.6 Tone presentation contract

Tone results exist to be acted on. The default view shows a reader what to look at, why, and what to do, in plain language, and hides measurements.

**Friendly names** (the only names shown outside Details; the registry in §5.2 carries one per dimension and one per subcategory):

| ID | Shown as | ID | Shown as |
| --- | --- | --- | --- |
| T1 | Overall tone | T9 | Who is responsible |
| T2 | Voice (who is speaking) | T10 | Technical depth |
| T3 | Formality | T11 | Sentence style |
| T4 | Audience level | T12 | Paragraph flow |
| T5 | How firmly things are stated | T13 | Linking between ideas |
| T6 | Qualifications and caveats | T14 | Approach to the argument |
| T7 | Evidence and sources | T15 | Word choice |
| T8 | Uncertainty and confidence | T16 | Conclusions and recommendations |

**Overview** (top of the results): the expected tone in words and where it comes from ("Your profile: restrained, analytical, formal"); the document's overall tone in words; counts by priority; a section strip listing each section, its purpose, the tone observed, and *Matches*, *Differs* or *Not enough text*.

**Issue card** (one per issue, in this order):

1. **Headline**: one sentence saying what is different, for example "The summary states this more firmly than the detailed analysis."
2. **What was found**: one or two sentences naming the section and the observed behaviour.
3. **This passage** and **Compared with**, side by side: excerpts of at most 240 characters each, each with *Go to*. Where the comparison is the expected tone rather than another passage, the right-hand panel states the expectation in words.
4. **Why it matters**: one sentence on the reader's risk.
5. **Review prompts**: two or three short questions/options in plain language that help the reader judge the difference; they are content, not buttons or commands. Separately, the UI may expose *Go to passage* and the conditional Semantic Review hand-off. Mark-intentional/reviewed controls are optional and must not be added until the identity and status semantics are proven; do not alias an ordinary ignore action.
6. **Priority** and **confidence** as words with an icon, never colour alone.
7. **Details** (collapsed): the technical comparison, adjudication reason, caveats and the section function.

Worked example (the unit test reproduces it from a fixture): headline "The summary states this more firmly than the detailed analysis." · found "In the Executive Summary the opinion is stated without reservation. In section 5.2 the same opinion depends on three assumptions and a data limitation." · compared with the 5.2 excerpt · why it matters "A reader of the summary alone may take the opinion as more certain than the analysis supports." · review prompts "Should the summary carry the same caveat?", "Is the qualification intentionally omitted for brevity?" · priority High · confidence Moderate.

**Prioritising and limiting.** High and medium issues are listed first, ordered by priority then document position, and consolidated by pattern (the same difference in several sections is one issue with up to four examples). At most `TONE_ISSUES_SHOWN_DEFAULT` (initial 12) cards are expanded by default; the rest, and all low and informational differences, sit under a collapsed *Minor differences* group with a count. Nothing is dropped: the full list is reachable and the coverage notice says what was not assessed.

**Language rules.** Primary text is plain English, sentences of at most 25 words, no dimension IDs, scores, feature counts, "baseline", "dimension", "adjudication" or "stance code". Wording comes from templates keyed by dimension and direction (for example more firm / less firm, more or fewer qualifications, voice shift). The adjudication stage may supply a `headline` and two or three `reviewPrompts`; they are used only when they pass validation (no markup, no replacement-quote phrasing, no banned terms, length limits) and otherwise fall back to templates. They are never interpreted as executable actions.

### 5.7 Substance verification and presentation contract

**Precision first.** A statement is called a conflict only when the evidence behind it has been verified. Anything less certain is shown as a possible conflict, or withheld and counted. The engine never claims to know which of two statements is correct unless the report itself establishes it.

**Verdict classes shown to the reader** (built from the engine's `verdict`, `outcome`, confidence and the statement cluster):

| Class | When | What the reader sees |
| --- | --- | --- |
| **Conflict: decide which is correct** | `verdict: contradiction`, outcome `D-CONFLICT`, all verification gates passed, confirmation agreed (or the conflict was proven deterministically), and the related statements are a pair or an even split | Both statements side by side with their sections, what was checked, and a request for a human decision |
| **Differs from the rest of the document** | As above, and at least three statements about the same subject, predicate, period, scenario and basis exist with a strictly greatest group, and the issue involves a minority statement | The minority statement beside the majority position with counts and locations ("stated the same way in 6 other places") |
| **Possible conflict: check** | `verdict: unclear`, or outcome `D-AMBIGUOUS` / `D-INSUFFICIENT-EVIDENCE` above the review threshold, or the confirmation pass disagreed or was capped | The same layout with lower prominence, in a collapsed list |
| **Checked and explained** (not a finding) | `verdict: notAConflict` with `D-DIFFERENT-SCOPE`, `-SCENARIO`, `-BASIS`, `-PERIOD`, `-ATTRIBUTION`, `-PROGRAMME-BASIS`, `-VALUATION-BASIS`, `-MEASUREMENT-BASIS`, `D-UPDATED-POSITION`, `D-QUALIFIED-POSITION`, `D-FORECAST-VS-ACTUAL` | Listed under *Checked and explained* with the plain-language reason, so the reader can see what was considered and why it was not raised |

`D-CONSISTENT` and `D-NOT-COMPARABLE` produce nothing and are counted. Below the review threshold nothing is shown.

**Verification gates** (B4.3), applied in this order before an issue can reach the reader:

| Gate | Check | If it fails |
| --- | --- | --- |
| G1 Evidence | Both evidence quotes are verbatim in the document (whitespace-normalised only) and each resolves to a location | Withheld; counted as `unverifiedEvidence` (an ambiguous anchor demotes to *Possible conflict*) |
| G2 Values | For numeric, date, unit and status differences the values are re-parsed from the verbatim quotes with the deterministic normalisers and compared again, including unit conversion and stated rounding | The deterministic result overrides the model's; counted as `valueReparseOverrides` |
| G3 Confirmation | A model-adjudicated issue is corroborated only by the other existing provider role when its `LlmProvider.name` and actual response model differ from the primary decision response. Identity comes from current `LlmResponse.model` / `DecisionProviderMetadata.provider` + `.model`; no new identity properties are assumed. The alternate response must also say contradiction. Same-model replay is order-sensitivity testing only, not corroboration. Missing/reused/unknown alternate identity or disagreement demotes the issue. This is corroboration, not statistically independent evidence. | Demoted to *Possible conflict*; counted as `confirmationUnavailable`, `confirmationDisagreed` or `confirmationCapped` according to the reason |
| G4 Explanation | A superseding statement, a different scenario, period or basis, or a reconciling qualifier explains the difference | Moved to *Checked and explained* (existing outcomes; added only where a failing fixture shows a gap) |
| G5 Cluster | The statement cluster (same subject, predicate, scenario, basis) is looked up in the index to decide pair, split or outlier | Used for the verdict class and the comparison view |

**Comparison view** (what each issue carries to the UI): the verdict class; a headline; subject and predicate in plain words; the positions (each with its value in words, how many statements hold it, where they are, the evidence basis the report cites for it, and whether it is the outlier); the cluster size and majority count; the checks performed (same subject, period, scenario, basis, scope; values incompatible; units compatible), each shown as passed, failed or not applicable; whether a decision is needed and the question to put; and a templated next step.

**Positioning rules.** *Conflict: decide which is correct* always says a human must decide, for example "Two statements disagree about the completion date. ToneForge cannot tell from the report which is right. Check the source for each." *Differs from the rest of the document* says "This is the only place that says X; 6 other places say Y. Check whether this statement is the one in error." It never says "wrong" or "correct" about a side. *Possible conflict* says what is uncertain and what to check. Plain language only: no check IDs, `E-` questions or outcome codes outside *Details*.

## 6. Batches

Each batch lists: **Goal · Depends on · Read first · Create · Modify · Steps · Tests · Gate · Commit**. "Gate" is the batch's acceptance condition in addition to the §0.2 loop. A batch that exceeds the commit limit (§0.5) is split into `a`/`b` commits.

### Phase 0 — Baseline and guard rails

#### B0.1 — Baseline record, product-foundation verification, coverage matrix and plan registration

- **Goal.** Record the real baseline on the target toolchain, verify the existing learn/profile/governance foundation on the actual checkout, and fix the starting status of every S, T and X category so later batches measure change against evidence.
- **Depends on.** Nothing.
- **Read first.** `ROADMAP.md`, `README.md`, `docs/project-state.md`, `docs/stages/` index, `src/style/{learnStyle,sampleCapture,sampleQuality}.ts`, `src/core/domain/{StyleProfile,ProfileRecord,GovernanceProfile,ResolvedPolicy}.ts`, the profile editor and profile-learning tests, `src/analysis/deterministic/ruleRegistry.ts`, `src/analysis/consistency/contracts/checkIds.ts`.
- **Create.** `plans/toneforge-three-engine-implementation-plan.md` (verbatim copy of this plan); `docs/three-engine-baseline.md`; `docs/three-engine-coverage-matrix.md`.
- **Modify.** `ROADMAP.md` (one ledger row `TF-3E`, initially `NOT STARTED`; set to `PARTIAL` only once baseline/implementation work is actually underway, and use only canonical roadmap statuses); `docs/project-state.md` (evidence entry).
- **Steps.**
  1. Run `node -v`, `npm -v`, `npm ci`, `npm run typecheck`, `npm run lint`, `npm run test`, `npm run test:coverage`, `npm run build:check` (which runs the production build and artifact checks). Record each command, exit status, test/file counts, wall-clock time, and initial JS bundle bytes. If a command cannot run in the environment, record it as `not run` with the reason.
  2. In `docs/three-engine-baseline.md` also record: every source, test, fixture and script file above its applicable limit with its current line count; the 50,000-word perf fixture numbers are added by B0.3.
  3. Build `docs/three-engine-coverage-matrix.md` with three tables (S1–S9 subcategories, T1–T16 subcategories, X1–X8). For each row record `implemented | partial | missing | excluded`, the file/rule ID or ADR that justifies it, and the test file that proves it. Derive status from source, not from this plan. Where this plan's §5.1.2 or §5.5 disagrees with the code, the code wins and the discrepancy is recorded in the baseline document.
  4. Verify the product foundation end to end and record evidence: sample capture → quality gate → deterministic measurement → optional consented semantic interpretation → editable `StyleProfile` draft → `ProfileRecord` revision; `GovernanceProfile` ownership of scope/protection/editorial pins/rules; and `resolveResolvedPolicy()` output/provenance. Confirm the run's actual analysis context carries the matching profile and governance state. If any element is missing or materially different, record the gap and stop for plan/ROADMAP reconciliation; do not create a competing profile model.
  5. Resolve VERIFY items that later batches depend on and list outcomes in the baseline document: (a) how `DeterministicRuleContext` exposes nodes and text; (b) `Finding.range` / change-character offsets use the absolute accept-all review-view coordinate; `SourceRange.startOffset/endOffset` are in that same view, while `rawStartOffset/rawEndOffset` are separate Word raw-view offsets; (c) `AnalysisContext.identity.analysisText` is a window into the full accept-all text and a window-local offset maps to document offset as `analysisStart + localOffset`; acquisition currently uses `analysisStart = 0`, but tests must include a non-zero window start; (d) confirm that `allowUnredacted=false` prevents model extraction rather than redacting text; (e) prove `buildConsistencyDocument(snapshot)` parity with the current inline markdown builder before swapping it in; (f) identify where a `ResolvedPolicy` is resolved and prove the same profile/governance provenance can be bound to the Tone and Combined run without re-resolving stale state.
- **Tests.** None (documentation). `npm run docs:validate` must pass.
- **Gate.** The baseline document contains only commands that were run and results that were observed.
- **Commit.** `docs(docs): record three-engine baseline and coverage matrix`

#### B0.2 — File-size guard

- **Goal.** Make §2.3 enforceable and visible in the verification graph.
- **Depends on.** B0.1.
- **Read first.** `scripts/verification-graph.mjs`, `tests/unit/scripts/` (the existing graph test), `package.json` scripts, `eslint.config.mjs` (ignore patterns).
- **Create.** `scripts/check-file-sizes.mjs`; `scripts/file-size-baseline.json`; `tests/unit/scripts/checkFileSizes.test.ts`.
- **Modify.** `package.json` (`"size:check": "node scripts/check-file-sizes.mjs"`); `scripts/verification-graph.mjs` (add stage `{ name: "file-sizes", command: "npm run size:check", owner: "repository-code" }` immediately after `format`); the graph test that lists stages (VERIFY: `tests/unit/scripts/verificationSummary.test.ts`); `docs/project-state.md` (one paragraph describing the size guard and baseline).
- **Steps.**
  1. The script reads tracked files with `git ls-files` (`src/**/*.{ts,tsx}`, `tests/**/*.{ts,tsx}`, `scripts/**/*.mjs`), counts lines, and applies caps: 400 for `src/`, 500 for `tests/` (except `tests/fixtures/**`: 600), 400 for `scripts/`.
  2. A file over its cap must appear in `scripts/file-size-baseline.json` (`{ "<path>": <lines> }`) as a grandfathered pre-existing exception. A baselined file fails if it grows beyond the recorded count. A non-baselined file over its cap fails. A baseline entry whose file is missing or no longer exceeds the cap fails ("remove the entry"). New files are always held to the hard cap.
  3. `--write-baseline` may only lower or remove entries and refuses otherwise. A declared wiring exception requires `--allow-growth <exact-path> --reason "<ticket/batch and justification>"`; wildcard/global growth is forbidden, the path must already be in the baseline, and the override applies to that single invocation only. The command prints before/after counts and the reason.
  4. Generate the initial baseline from the current tree. Exit codes: 0 ok, 1 violations; output lists each violation with path, lines, cap.
- **Tests.** Temp-directory fixtures: new file over cap fails; baselined growth fails; shrink prompts a lower baseline; missing baseline path fails; `--write-baseline` refuses to raise without the exact-path one-shot override; missing reason, wildcard path, wrong file, and second-path growth all fail.
- **Gate.** `npm run size:check` passes on the tree; `npm run verify` includes the stage.
- **Commit.** `build(config): add file size guard to the verification graph`

#### B0.3 — Synthetic documents and performance budget helpers

- **Goal.** Give every later batch a deterministic large-document fixture and a budget assertion, and record the existing engine's baseline.
- **Depends on.** B0.1.
- **Read first.** `src/core/domain/DocumentSnapshot.ts`, `src/formatting/formattingSnapshot.ts`, `tests/fixtures/sampleDocs.ts`, `tests/fixtures/expertProse.ts`, `src/analysis/analysisContext.ts`, `src/analysis/deterministic/deterministicReviewEngine.ts` (`runDeterministicReview`), `docs/perf-baselines.md`.
- **Create.** `tests/helpers/syntheticDocument.ts`; `tests/helpers/perfBudget.ts`; `tests/unit/perf/syntheticDocument.test.ts`; `tests/unit/perf/deterministicBaseline.test.ts`.
- **Modify.** `docs/perf-baselines.md` (new table "Engine baselines, synthetic 50,000-word document").
- **Steps.**
  1. `buildSyntheticDocument({ words, sections, seed })`: seeded PRNG (no `Math.random`); returns `{ nodes, formatting, analysisText }` that parse with the real schemas. Mix: headings (levels 1–3), body paragraphs, list items, a few tables and captions, quoted passages, repeated variant forms at configurable rates. Prose is drawn from a fixed word bank so output is identical per seed. Presets `words: 5_000` and `words: 50_000`.
  2. `measureMedian(fn, runs = 5)` using `performance.now()`; `expectWithinBudget(medianMs, budgetMs, tolerance = 2)` fails with a message naming the stage, median, budget and tolerance. `TF_PERF=skip` skips locally; CI never sets it.
  3. Baseline test runs the existing deterministic review on the 50,000-word fixture with the default profile and prints the median to the test log; the figure is copied into `docs/perf-baselines.md` with the date, Node version and machine class (e.g. "audit sandbox"), marked "engineering baseline, not a release target".
- **Tests.** Generator determinism (same seed → identical output); schema validity; size targets within ±5%.
- **Gate.** Perf tests pass; baseline recorded.
- **Commit.** `test(test): add synthetic document and performance budget helpers`

### Phase 1 — Decisions, contracts, consent, boundaries

#### B1.1 — Product identity, ADRs and engine ownership documentation

- **Goal.** Make the professional document-assurance identity canonical in the repository and record the decisions in §3 before code depends on them. Keep `ROADMAP.md` authoritative; this detailed plan must not become a competing mission or status ledger.
- **Depends on.** B0.1.
- **Read first.** `README.md`, `ROADMAP.md` Mission and canonical rules, `docs/decision-log.md` (ADR-0052, ADR-0096, ADR-0150, ADR-0153, ADR-0154, ADR-0158), `StyleProfile.ts`, `GovernanceProfile.ts`, `ResolvedPolicy.ts`, the specification section on language conventions (`grep -rn "variant table" docs/`), `docs/architecture.md`, `docs/privacy-security.md`, `.cline/rules/commit-docs.md`.
- **Create.** `docs/three-engine-ownership.md` (§5.1.1 matrix with worked examples: `organisation/organization`; `10 km` vs `10 kilometres`; "the expert is certain" vs "may indicate").
- **Modify.** `README.md` (product promise and product boundaries); `ROADMAP.md` (Mission wording only, preserving its canonical status/sequence role); `docs/decision-log.md`; `docs/architecture.md`; `docs/privacy-security.md`; the specification file found above.
- **Steps.**
  1. Align the `ROADMAP.md` Mission and `README.md` summary with §Product identity: professional document quality review and editorial governance in Word; one learned `StyleProfile` plus its `GovernanceProfile` envelope; three distinct engines; evidence-led decisions; author-controlled changes. State the non-goals and Substance limitation accurately. Do not present planned Tone/Combined capabilities as already implemented, and do not change the canonical roadmap's status vocabulary or release gates.
  2. Add **ADR-0159** "Tone review is a bounded model-assisted engine": context (selection-based Semantic Review cannot compare tone across a document), decision (D6–D11, D13 and D12's resolved-policy precedence), boundaries (§4.3), two consent gates and raw-text disclosure (§2.2), non-goals (no rewrite, no persistence of text or model output), consequences, status `Accepted`, links to ADR-0052/ADR-0096 and ADR-0150.
  3. Add **ADR-0160** "Three-engine ownership, finding classification, combined review": D1, D3–D5, D15–D18 and D24–D30. Do not reuse or amend accepted ADR-0158; it is the semantic style profiler decision.
  4. **Only if the product owner explicitly approves D2**, revise ADR-0154 in place: add a dated "Revised" subsection stating the narrow reintroduction (closed lexicon, internal inconsistency, limited policy compliance, `enforceLocale` default `false`), keep the original reasoning intact, and list what remains excluded (spelling correctness, apostrophe grammar, sentence-initial capitalisation). Revise the specification's "removes the generic US/UK variant table" passage and the `locale` / `spellingVariant` comments' documented intent to match. If declined, leave ADR-0154 and the specification unchanged, record the owner decision in the new ADR/coverage matrix, and skip B2.2 plus spelling-specific parts of B2.3; do not block other S1–S9 variant families.
  5. Add the tone consent row and the tone data-flow statement to `docs/privacy-security.md`; add the new scopes to the boundary table in `docs/architecture.md`. Update `docs/three-engine-ownership.md` with the product promise, five primary functions, ownership matrix, reviewed workflow and explicit non-goals; keep it a concise implementation-facing contract rather than a second roadmap.
- **Tests.** `npm run docs:validate`.
- **Gate.** README and ROADMAP describe the same product identity without claiming planned functions are implemented; the existing profile/governance ownership remains intact; no ADR contradicts another; ADR-0154 is revised only when the owner approved D2, otherwise remains unchanged and the rejection is documented.
- **Commit.** `docs(docs): add tone engine and three-engine ownership decisions`

#### B1.2 — Style finding classification metadata

- **Goal.** Add D3 without changing any existing finding's behaviour.
- **Depends on.** B1.1.
- **Read first.** `src/core/domain/Finding.ts` (lines 140–326), `src/analysis/deterministic/contracts.ts`, `src/analysis/deterministic/deterministicReviewEngine.ts` (`summarize`, `groupFindings`), `tests/unit/analysis/deterministic/`.
- **Modify.** `src/core/domain/Finding.ts` (additive optional fields from §5.1.3; `ClassificationSchema`); `src/analysis/deterministic/contracts.ts` (`classificationOf(finding)` returning `policy_violation` when absent; summary schema gains `byClassification` with a Zod default of zeros); `deterministicReviewEngine.ts` (`summarize` counts it — wiring only).
- **Steps.** `classification` has only the occurrence values from §5.1.1; absent metadata defaults to `policy_violation`. Group statuses and aggregate form counts remain in the separate `VariantGroupSummary`, not in `Finding`. `groupFindings`: a group is `safeBatchApproval` only when every finding in it carries a `safeBatchKey` from an exact-render adapter (§5.1.4); `possible_inconsistency` findings are never batch-approved. Profile-conflict/no-dominant decisions remain group-level and are not batch-approved.
- **Tests.** Existing findings read as `policy_violation`; summary counts; schema rejects unknown classification values and does not store group aggregates; group batch-approval follows the exact-render rule; full existing deterministic test suite unchanged.
- **Gate.** No change to any existing snapshot or expected output.
- **Commit.** `feat(core): classify deterministic findings as policy or internal`

#### B1.3 — Tone contracts and dimension registry

- **Goal.** Land the tone type system with no behaviour.
- **Depends on.** B1.1.
- **Read first.** `src/core/domain/SemanticStyleProfile.ts`, `src/core/domain/ResolvedPolicy.ts` (especially `resolveSemantic` and governance `explicitFields`), `src/analysis/consistency/contracts/{report.ts,request.ts,coverage.ts}` (shape precedents), §5.2–§5.4.
- **Create.** `src/analysis/tone/contracts/{dimensions,observation,baseline,issue,report,request,stance}.ts`, `src/analysis/tone/contracts/index.ts`, `src/analysis/structure/types.ts`, `src/analysis/tone/README.md` (module purpose, boundaries, data flow, privacy), and tests.
- **Steps.**
  1. Implement §5.2 as a frozen `TONE_DIMENSIONS` registry with a `profileKey: keyof SemanticStyleProfile` type constraint; runtime baseline values are read from the one run's `ResolvedPolicy.semantic`, not from a raw profile object.
  2. Implement §5.3 as Zod schemas (strict objects). `ToneReviewRequestSchema.toneReviewConsent` and its transient `allowUnredacted` run-confirmation field are both `z.literal(true)`; the latter is never part of persisted settings. `ToneIssue.explanation` has a refinement rejecting text matching the pattern `quotedReplacement` parses (read `src/changes/planner.ts` for the exact pattern; export it for reuse only if it is already exported, otherwise duplicate the pattern in the test).
  3. `SectionFunctionSchema` per §5.4. `STANCE_TRAITS` and `STANCE_TOLERATED_IN` per §5.3.
- **Tests** (`tests/unit/analysis/tone/contracts/`). Registry has 16 entries, unique IDs, valid `profileKey`s, every entry has a scope class; every `ObservedStance` has a `STANCE_TRAITS` key; request schema rejects missing/false consent; issue schema rejects replacement-quote phrasing; schemas round-trip.
- **Gate.** Typecheck clean; no import outside the allowed list in §4.3.
- **Commit.** `feat(analysis): add tone contracts and dimension registry`

#### B1.4 — Tone consent, state v16, settings UI

- **Goal.** Add `toneReviewConsent` end to end (D7).
- **Depends on.** B1.1.
- **Read first.** Every file in `grep -rln consistencyReviewConsent src tests`; `src/core/state/migration.ts` (the v14→v15 step), `src/core/state/persistence.ts` (`STORAGE_KEY`, legacy keys, settings schema near line 173), `tests/unit/core/state/` migration tests, `src/taskpane/components/RedactionSettingsSection.tsx` (global settings surface), `src/taskpane/settings/settingsModel.ts`, `src/core/state/persistence.ts`, `src/core/state/migration.ts`, `docs/privacy-security.md`. `src/taskpane/settings/AiReviewSection.tsx` is an in-page review section and is not the global consent-settings location.
- **Modify** (wiring only; baselined files may grow ≤ 15 lines each, declared with `size-exception:`): `src/core/state/migration.ts` (`CURRENT_STATE_VERSION` 16; step v15→v16 sets `settings.toneReviewConsent = false`); `src/core/state/persistence.ts` (`STORAGE_KEY` `ToneForge.State.v16`; add `ToneForge.State.v15` to the legacy-key list; schema field `toneReviewConsent: z.boolean().default(false)`); `src/taskpane/settings/settingsModel.ts`; `RedactionSettingsSection.tsx` (toggle plus adjacent disclosure: selected document text is sent in batches to the configured provider; Tone does not auto-redact; tone results/cache are session-only); do not duplicate global consent toggles in `AiReviewSection.tsx`.
- **Steps.** Mirror every place `consistencyReviewConsent` appears. The flag is never derived from `semanticOptIn` or `consistencyReviewConsent`. Disabling consent immediately disables the tone page's run control, aborts active Tone work, prevents subsequent provider dispatch, and clears Tone session data. The per-run `allowUnredacted` confirmation is not persisted.
- **Tests.** Migration from a v15 fixture yields `false` and preserves all other fields; round-trip; legacy key read-through; settings model; the new toggle renders, is off by default and writes only `toneReviewConsent`; `disclosureGuards` still passes.
- **Gate.** Existing migration and persistence tests unchanged and green.
- **Commit.** `feat(settings): add tone review consent and state v16`

#### B1.5 — ESLint boundary scopes

- **Goal.** Enforce §4.3 before any engine code exists.
- **Depends on.** B1.3.
- **Read first.** `eslint.config.mjs` (consistency block near lines 366–448, deterministic block, `src/rules` block), `tests/unit/architecture/moduleBoundaries.test.ts`.
- **Modify.** `eslint.config.mjs` (three new blocks, written in the same shape as the consistency block); `tests/unit/architecture/moduleBoundaries.test.ts`; `docs/architecture.md`.
- **Tests.** For each scope, `lintText` a forbidden import (e.g. `import … from "../../word/…"` at `src/analysis/tone/probe.ts`) and an allowed import; assert the first errors and the second does not. For `src/rules/variants/**`, explicitly allow the read-only `rules/protection.ts` import and keep every other non-core/non-shared import forbidden. Include `src/analysis/combined/` forbidding `ai/**`.
- **Gate.** `npm run lint` passes on the whole tree.
- **Commit.** `build(config): add lint boundaries for tone, structure and combined review`

### Phase 2 — Style engine: internal consistency alongside policy compliance

Common rules for every B2.x batch:

- Rule bodies are pure functions in `src/rules/variants/` (or `src/formatting/peerConsistency.ts`). They receive the same context type the existing `language` rules receive and return `DeterministicFinding[]`. They never call a model.
- Each rule runs on the shared tally (B2.1); no rule rescans the document text.
- Every profile field added by a family batch is exposed through the field-driven `StyleVariantSettings` control; the family batch adds its typed descriptor, label, default and help text. No setting may exist only in the schema without a reachable user control, and no UI control may write an unrecognised profile path.
- Every occurrence finding carries only its occurrence classification, `groupKey` / `occurrenceGroupKey = <ruleId>|<family>|<groupKey>`, validated node/range identity, and either a proposed correction (`expected`, `correctionAvailable: true`) or a true `correctionReason`. Aggregate form counts and dominant/profile state live in `VariantGroupSummary`.
- Exempt occurrences (quoted ranges, URLs/emails/code-like tokens, proper-name adjacency, configured exceptions, protected nodes) increment `coverage` exemption counters and produce no finding.
- Every family provides a `VariantFamilyAdapter` (§5.1.4) and counts all non-exempt forms, including forms a policy rule already flags. Per-occurrence findings for forms the profile forbids stay with the existing policy rule; the variant layer adds the group summary and, for `profile_conflict` and `no_dominant`, the resolution options. VERIFY how each existing policy encodes "no preference"; a family whose profile cannot express "no preference" is always treated as mandated.
- Every family batch proves its adapter with the round-trip property test (§5.1.4) and records its render support in `docs/three-engine-coverage-matrix.md`.
- Register each rule's declared profile paths in the registry so the registry audit (`tests/unit/analysis/deterministic/ruleRegistry.test.ts`, which checks each rule's `profilePaths` against the profile and `METADATA_ONLY_PROFILE_PATHS`) passes.
- Profile additions live in one new file, `src/core/domain/StyleProfileVariants.ts` (≤ 250 lines), exposed through **one** new top-level key `variants` in `StyleProfileSchema` (a ≤ 15-line wiring edit to the baselined `StyleProfile.ts`). Field names in §5.1.2's profile block are placed under `variants.*` (for example `variants.spelling.enforceLocale`). VERIFY that `deterministicProfileOf` and `resolveResolvedPolicy` carry the new key through; add it where they build objects explicitly.

#### B2.1 — Variant kit: tally, exemptions, dominance, group summaries, adapter contract

- **Goal.** One shared, fast foundation for all consistency rules, including detection of the document's dominant convention (D5).
- **Depends on.** B1.2, B0.3.
- **Read first.** `src/analysis/deterministic/contracts.ts` (`DeterministicRuleContext`, scope helpers), `src/rules/protection.ts` (`detectQuotedRanges`, protected-node helpers), `src/rules/language.ts` (`findListPunctuationIssues` as the majority/tie precedent), `src/shared/utils/` (hash/text helpers).
- **Create.** `src/rules/variants/{types,tally,exemptions,decide,groupSummary,adapter,variantKey}.ts`, `src/rules/variants/index.ts`, `src/analysis/deterministic/variantReport.ts` (≤ 180; assembles `VariantGroupSummary[]` into the public deterministic report); tests under `tests/unit/rules/variants/` and `tests/unit/analysis/deterministic/`; `tests/unit/perf/variantTally.test.ts`.
- **Modify.** `src/analysis/deterministic/contracts.ts` (add `variantGroups: z.array(VariantGroupSummarySchema).default([])` to `DeterministicReviewReportSchema`, importing the schema exported by `groupSummary.ts` and preserving existing report consumers); `src/analysis/deterministic/deterministicReviewEngine.ts` (≤ 15-line wiring edit to attach the variant report).
- **Steps.**
  1. `types.ts`: `VariantFamily` (string union), `VariantScanner { family; scan(text, emit) }` where `emit(groupKey, formId, start, end)` reports node-local offsets; `VariantOccurrence { nodeId, nodeStart, nodeEnd, documentStart, documentEnd, text, formId, exempt?: ExemptionReason }`. Document offsets are absolute in the accept-all review text, not the analysis-window-local coordinate.
  2. `tally.ts`: `collectVariantTally(ruleContext, scanners)` scans one time per scanner and eligible node, caching only node-local profile-independent scanner hits in a `WeakMap` keyed by nodes plus scanner-registry identity. On every run, map each node-local hit using `node.sourceRange` into absolute document offsets, then validate the exact slice against `AnalysisContext.identity.fullText` and the current `identity.analysisText` window (`analysisStart + localWindowOffset`). Do not cache mapped document/window offsets or profile-specific exemptions. Reject/mark unmappable occurrences as unsupported coverage rather than guessing. Precompile regexes at module scope; avoid per-occurrence spreads.
  3. `exemptions.ts`: compute quoted ranges once per node via `detectQuotedRanges`; URL/email/code-like pattern mask; proper-name adjacency (capitalised neighbour mid-sentence); configured exception set (case-insensitive `Set`). Exemption is an overlap test against sorted ranges (moving pointer or binary search; no nested loops).
  4. `decide.ts`: `decideGroup({ forms, profileExpectation })` returns `{ dominant, status, share }` implementing D5. `single` expectations use policy findings for off-profile occurrences; only `silent` / explicit `one_of` expectations generate internal-inconsistency findings for minority occurrences. Exempt and unsupported occurrences are excluded from dominance but reported separately in coverage.
  5. `groupSummary.ts`: `summariseGroups(tally, adapters, profile)` returns `VariantGroupSummary[]` (§5.1.4), at most 4 forms per group, forms sorted by count then first appearance; `consistent` groups carry counts only. Resolution options are listed with counts but their findings are built lazily by B2.12.
  6. `adapter.ts`: the `VariantFamilyAdapter` contract and a reusable `roundTripCheck(adapter, samples)` test helper.
  7. `variantReport.ts`: `buildVariantReport(ruleContext: DeterministicRuleContext, existingFindings)` invokes the shared tally over `ruleContext.examinedNodes` once, resolves each family's expectation from `ruleContext.context.profile`, reconciles existing policy findings with group status, and returns typed `variantGroups` plus coverage counts. In `buildReport`, an absent `ruleContext` (the empty-window branch) produces `variantGroups: []`; a supplied context calls the adapter. The report never creates synthetic Findings for a group.
- **Tests.** Tally correctness on small texts; memoisation (same `nodes` array returns the same object); exemption cases; `decideGroup` for each of the four D5 outcomes, a three-form plurality, a tie, a single form, and exempt exclusion; `summariseGroups` shares and resolution counts; perf: tally with three representative scanners on the 50,000-word fixture ≤ 300 ms median (tolerance 2×, §2.4) and summaries ≤ 50 ms on top.
- **Gate.** `src/rules/variants/**` imports only `core/domain`, `shared/utils` and the read-only `rules/protection.ts` helper; the report adapter imports only the variant API and deterministic report contracts; every function ≤ 60 lines.
- **Commit.** `feat(rules): add variant tally, dominance and group summary kit`

#### B2.2 — S1 spelling variants: lexicon and detector (only if D2 is approved)

- **Run only if** the product owner explicitly approves the ADR-0154 revision in B1.1. Otherwise mark `excluded` in the coverage matrix and skip this batch; do not infer approval from the plan or prior discussion.
- **Goal.** Implement D2's closed variant lexicon and the detector, without profile wiring.
- **Depends on.** B2.1.
- **Read first.** ADR-0154 (revised in B1.1), `src/rules/language.ts` terminology rules (to avoid overlap with house terms).
- **Create.** `src/rules/variants/spelling/{families,stemsOur,stemsIse,stemsOther,irregularPairs,findSpellingVariants}.ts`; tests under `tests/unit/rules/variants/spelling/`.
- **Steps.**
  1. `families.ts` defines suffix families `our`, `re`, `ise` (`-ise/-ize` with `-isation/-ization`, `-iser/-izer`, `-ises/-izes`, `-ised/-ized`, `-ising/-izing`), `yse`, `ll` (doubled consonant before `-ed/-ing/-er/-ers`), `ogue`, `ence`, `aeoe`, each with the endings valid for every stem in the family.
  2. Stem lists are **closed and explicit** (no algorithmic suffix stripping). Admission criteria for every entry, recorded in a header comment and enforced by a test that checks each entry has a counterpart: (a) both forms are standard in a major English variety; (b) identical meaning and part of speech in every context; (c) the word is not a unit name (units belong to S6: `metre/meter`, `litre/liter`, `kilometre/kilometer` are excluded here); (d) the word is not a technical term where one form is a different concept (`program`, `disk`, `dialog`, `analog`, `practice/practise`, `licence/license`, `tyre/tire`, `kerb/curb`, `draught/draft`, `cheque/check` are excluded).
  3. `irregularPairs.ts`: explicit pairs (`judgement/judgment`, `ageing/aging`, `acknowledgement/acknowledgment`, `grey/gray`, `sceptic/skeptic`, `mould/mold`, `plough/plow`, `aluminium/aluminum`, `sulphur/sulfur`, `artefact/artifact`, `manoeuvre/maneuver`, `enrol/enroll`, `fulfil/fulfill`, `instalment/installment`, and similar that meet the criteria). Irregular pairs are internal-only.
  4. Build one `Map<lowercaseSurface, { family, groupKey, formId, counterpart }>` at module load from stems × endings. `findSpellingVariants(context, tally, options)` uses an ASCII word regex compiled once and a single `Map.get` per token.
  5. Policy compliance (when `enforceLocale` is true and the locale qualifies per §5.1.2): emit `policy_violation`, or `profile_conflict` when the document's dominant form differs from the profile's (D5), with `expected` = counterpart in the same case pattern (lowercase, Capitalised, UPPER) and `correctionAvailable: true`. Everything else is internal, with proposed corrections to the dominant form. The adapter's `render` is a lookup in the counterpart map, so it is always exact.
- **Tests.** Every family: one stem, all endings; case preservation; exemption cases; tie and majority; policy cases for `en-US` vs `en-GB` on `our/re/yse/ll/ogue` and the `ise` family `en-US` only; `en-CA` internal-only; criteria test over all entries; perf: 50,000 words with 2% variant rate ≤ 100 ms.
- **Gate.** No stem file over 300 lines (split by letter range if needed).
- **Commit.** `feat(rules): add closed-lexicon spelling variant detector`

#### B2.3 — S1 wiring: profile fields, registry, editor toggles

- **Goal.** Add the generic `variants` root to the canonical `StyleProfile` and ensure it survives the one resolved-policy path and registry integration, so S2–S9 families can be configured independently of the spelling decision.
- **Depends on.** B2.1; B2.2 only when D2 was approved and spelling support is being wired.
- **Read first.** `src/core/domain/StyleProfile.ts` (`LanguageConventionProfileSchema` neighbourhood, locale/`spellingVariant` comments), `src/analysis/deterministic/ruleRegistry.ts` (a `language/*` entry as the shape precedent, `METADATA_ONLY_PROFILE_PATHS`, declared-path lists) and `tests/unit/analysis/deterministic/ruleRegistry.test.ts` (the registry audit), `grep -rn delimiterPairing src/taskpane`.
- **Create.** `src/core/domain/StyleProfileVariants.ts` (the `variants` root and only the settings for approved/implemented families; include `variants.spelling` only if D2 was approved), `src/analysis/deterministic/rules/variantRules.ts` (exports `VARIANT_RULES: readonly DeterministicRule[]`; omit the spelling rule when D2 was declined), `src/taskpane/components/StyleVariantSettings.tsx` (≤ 300; metadata-driven settings controls).
- **Modify.** `StyleProfile.ts` (one key, ≤ 15 lines); `ResolvedPolicy.ts` / deterministic profile projection as required to preserve the same resolved convention snapshot; `ruleRegistry.ts` (spread `VARIANT_RULES`, declare paths; ≤ 15 lines, declared size exception); `ProfileEditor.tsx` (≤ 15-line mount for `StyleVariantSettings`); revise `locale` / `spellingVariant` comments only if D2 was approved; any other existing settings surface found by `grep -rn delimiterPairing src/taskpane` only where it already owns the corresponding setting. Governance severity, scope, protection and auto-fix continue to use `ResolvedPolicy.rules`; do not move convention lists into `GovernanceProfile`.
- **Steps.** Add the one top-level `variants` key to `StyleProfileSchema`, and prove it is preserved by `resolveResolvedPolicy()` and the deterministic projection used by the rule engine. Every adapter receives the same `ResolvedPolicy` and resolves its convention from `policy.profile`; severity, protected behaviour, scope and auto-fix follow `policy.rules` and the resolved governance contract. Register only the rules whose families have been accepted and implemented; when D2 is approved, register `language/variantSpelling` and declare its rule metadata as required by `DeterministicRule`. Its adapter returns `single(formId)` only when `enforceLocale` is true (per §5.1.2) or, after B2.14, when `variants.spelling.preferred` names a side. When D2 is declined, do not add spelling paths, rule registrations or comments that imply the ADR-0154 decision changed. Create `StyleVariantSettings.tsx` as a small field-driven control surface and mount it once in the current `ProfileEditor.tsx` with a ≤ 15-line wiring edit; it renders only the profile settings that exist in the active schema, with labels/help text and defaults. Each family batch adds its descriptor alongside its schema field; do not make a user-facing toggle inert or expose a path that is not registered.
- **Tests.** Registry audit passes; profile defaults and strip-on-load; when D2 is approved, spelling findings and settings behave as specified; when declined, assert no spelling rule/profile field is registered; other family settings remain independent; editor toggles persist; existing deterministic tests unchanged.
- **Gate.** Persisted-state size test (ADR-0154's budget test, VERIFY its location) still passes.
- **Commit.** `feat(rules): wire approved variant families into deterministic review`

#### B2.4 — S2 capitalisation consistency

- **Create.** `src/rules/variants/capitalisation.ts`, tests.
- **Depends on.** B2.3.
- **Rule.** `language/variantCapitalisation`, category `language.variant.capitalisation`.
- **Behaviour.**
  1. *Defined terms.* Detect definitions (`("X")`, `(the "X")`, `"X" means`, `X (the "Y")`). After the definition, occurrences of the term cased differently (ignoring sentence-initial and heading positions) are `internal_inconsistency`.
  2. *Recurring single-token terms.* One pass counting mid-sentence casings per lowercase token; a token that appears capitalised and lowercase mid-sentence, each at least twice, is `possible_inconsistency` (never `internal_inconsistency`, because the capitalised form may be a proper noun).
  3. *Acronyms.* The same letter sequence cased as all-caps and Title/lower mid-sentence.
  4. *Headings.* Heading-case convention mixing within one heading level (title case vs sentence case) when the profile does not set one; compare per level using the first and later words' casing pattern against a small closed minor-word list.
  5. Cap output at 200 groups, ordered by occurrence count, and record the cap in coverage.
- **Tests.** Each behaviour positive and negative; sentence-initial and heading exemptions; the 200-group cap.
- **Gate.** Rule adds ≤ 50 ms to the 50,000-word fixture.
- **Commit.** `feat(rules): add capitalisation consistency detection`

#### B2.5 — S3 terminology and abbreviation consistency

- **Create.** `src/rules/variants/abbreviations.ts`, tests.
- **Depends on.** B2.3.
- **Rule.** `language/variantAbbreviations`, category `language.variant.abbreviation`.
- **Behaviour.** Detect `Full Name (ABBR)` and `ABBR (Full Name)` definitions in one pass. Flag: one abbreviation with more than one normalised expansion (`internal_inconsistency`, evidence lists both definition sites); one normalised expansion with more than one abbreviation; a defined term whose later form differs only by number, hyphenation or possessive (`possible_inconsistency`). Do not duplicate first-use or preferred-expansion findings from `language/abbreviations`. Concept drift stays with C1.
- **Tests.** Competing expansions; competing abbreviations; plural/hyphen drift; no duplicate with `language/abbreviations` on a shared fixture (assert disjoint ranges).
- **Commit.** `feat(rules): add abbreviation consistency detection`

#### B2.6 — S4 punctuation and typography mixing

- **Create.** `src/rules/variants/typographyVariants.ts`, tests.
- **Depends on.** B2.3.
- **Rule.** `language/variantTypography` (group `language`, D4), category `language.variant.typography`.
- **Behaviour.** One scanner counting: straight vs curly double quotes; straight vs curly apostrophes in word-internal position; single vs double outer quotation marks (count only opening marks not preceded by a letter); hyphen-minus / en dash / em dash used as a spaced or unspaced dash; ellipsis forms (`…`, `...`, `. . .`); spaced vs unspaced em dash. Numeric ranges are S5 and are not counted here.
- **Tests.** Each pair mixed and uniform; policy-owned forms skipped; code-like and URL exemptions.
- **Commit.** `feat(rules): add punctuation and typography mixing detection`

#### B2.7 — S5 numbers, dates, times and ranges mixing

- **Create.** `src/rules/variants/numberDateVariants.ts`, tests.
- **Depends on.** B2.3.
- **Rule.** `language/variantNumbers`, category `language.variant.numbers` (sub-keys `separator`, `date`, `time`, `range`, `percent`, `currency`, `ordinal`).
- **Behaviour.** Thousands/decimal separator style for numbers with four or more digits (excluding years, identifiers, and numbers directly adjacent to letters); date shapes (day-first textual, month-first textual, ISO, numeric) using the existing date recogniser from `language/dates` where exported; 12-hour vs 24-hour and `am`/`a.m.`/`AM` forms; range notation (en dash, hyphen, "to"); `%` vs `per cent` vs `percent` and spaced vs unspaced `%`; currency symbol vs ISO code vs spelled-out; numeric vs `1st`-style ordinals. **Numerals-versus-words mixing is excluded** (requires role inference); record the exclusion and its reason in the coverage matrix.
- **Tests.** Each sub-key mixed and uniform; ambiguous dates yield `possible_inconsistency`; exclusions for IDs and years.
- **Commit.** `feat(rules): add number and date format mixing detection`

#### B2.8 — S6 units mixing

- **Create.** `src/rules/variants/unitVariants.ts`, tests.
- **Depends on.** B2.3.
- **Rule.** `language/variantUnits`, category `language.variant.units`.
- **Behaviour.** Detect `<number><space?><unit>` using the unit lexicon from `language/units` (reuse; do not duplicate). Flag per unit: symbol vs spelled-out; spaced vs unspaced; symbol-case variants; spelled-out spelling variants (`kilometre/kilometer`, `litre/liter`, `metre/meter` are owned here). Metric/imperial system mixing is reported only when `variants.units.systemMix` is `true` (default `false`) and as `possible_inconsistency`. Display precision is reported only when a profile declares it.
- **Tests.** Each case; non-breaking space counts as spaced; ranges and compound units (`m/s`, `kg·m`) handled or explicitly skipped with a coverage note.
- **Commit.** `feat(rules): add unit presentation mixing detection`

#### B2.9 — S7 formatting peer consistency

- **Create.** `src/formatting/peerConsistency.ts`, tests.
- **Depends on.** B2.3.
- **Read first.** `src/formatting/analyzer.ts` (conventions only; do not edit it), `src/formatting/formattingSnapshot.ts`, `src/analysis/deterministic/contracts.ts` scope kinds.
- **Rule.** `formatting/peerConsistency`, category `formatting.variant.<peer>` (group `formatting`). VERIFY the `formatting` group accepts rules declared outside `analyzer.ts`.
- **Behaviour.** Peer classes: paragraphs sharing `styleName` and `listLevel` (headings additionally grouped by heading level; captions by caption role); tables are compared only as table-level peers when `styleName` / `headerRow` metadata is present. A peer class needs at least three members. Compare only captured values: alignment, space before/after, line spacing, paragraph indents, list level and paragraph-level font/bold/italic/underline when provenance is `direct` or `style` and the value is known. `null`, `unknown` or `unsupported` provenance is not evidence of uniformity and is excluded from that property comparison. Do not infer list-marker glyphs or per-cell formatting. Add heading numbering scheme per level (`1.`, `1.1`, `A.`, `(a)`, `Section 1`) and caption label form (`Figure 1` / `Fig. 1` / separator `:` `.` `—`). Inline emphasis, cross-reference and footnote/endnote formatting stay `excluded` with the reason "no run-level or note scope in the snapshot". Do not report a deviation the existing `formatting/direct` rule already reports on the same range.
- **Tests.** Peer groups, tie, minimum peers, numbering schemes, caption forms, no duplicate with `formatting/direct`.
- **Commit.** `feat(formatting): add peer consistency detection`

#### B2.10 — S8 citation and reference presentation

- **Create.** `src/rules/variants/citationVariants.ts`, tests; extend `StyleProfileVariants.ts` with `variants.citation`.
- **Depends on.** B2.3.
- **Rule.** `language/variantCitations`, category `language.variant.citation`.
- **Behaviour.** Pattern families only: author–date `(Smith, 2020)` / `(Smith 2020)` / `Smith (2020)`; numeric `[1]` / `(1)` / superscript marker text; `et al.` vs `et al`; year placement; `Figure`/`Fig.`, `Table`/`Tbl.`, `Section`/`s.`/`§` labels; URL and DOI presentation (`https://doi.org/…` vs `doi:`). Report internal mixing; policy compliance only when `variants.citation.style` is not `none`. No bibliographic validation, no reference-list entry parsing in v1 (record as `excluded` with reason).
- **Tests.** Each family mixed and uniform; policy-declared style; exemptions for quoted text.
- **Commit.** `feat(rules): add citation presentation consistency detection`

#### B2.11 — S9 configured usage conventions

- **Create.** `src/rules/variants/usageConventions.ts`, tests; extend `StyleProfileVariants.ts` with `variants.usage`.
- **Depends on.** B2.3.
- **Rule.** `language/usageConventions`, category `language.variant.usage`. All toggles default `unspecified` (rule inert).
- **Behaviour.** `contractions: avoid` flags contractions; `firstPerson: avoid` flags first-person pronouns outside quoted text; `fragmentsInLists: avoid` flags list items and headings lacking a finite verb by a closed, conservative heuristic and labels them `possible_inconsistency`; `passive: avoid` flags `be + past participle` (closed irregular-participle list) as `possible_inconsistency`, report-only, with the caveat that detection is heuristic.
- **Tests.** Each toggle on and off; quoted-text exemption; heuristic limits documented in the rule's header comment and in a test.
- **Commit.** `feat(rules): add configured usage convention detection`

#### B2.12 — Resolution builder and apply path

- **Goal.** Turn a user's choice on a group into exact, reviewable corrections (D5).
- **Depends on.** B2.3–B2.11.
- **Read first.** `src/changes/planner.ts` (`planDeterministicChange`), `src/reformat/orchestrator.ts` (`applyReviewedPlan`), `src/taskpane/pages/DeterministicReview.tsx` and the components it uses to select, preview and apply corrections (VERIFY exactly how a user reviews and applies them).
- **Create.** `src/rules/variants/resolutions.ts` (≤ 300); tests.
- **Behaviour.** `buildResolution(summary, optionId, occurrences)` returns `{ findings, manual, profilePatch? }`. `follow_profile`: every occurrence whose form is not the `single` profile form (available only for `single` expectations). `follow_document`: every occurrence whose form is not the strict dominant form (unavailable when there is no dominant). `adopt_form:<id>`: every occurrence not already in that explicitly selected form (used for ties and explicit `one_of` decisions). `update_profile`: no document findings, only `adapter.profilePatch(dominant)`; available only when the profile can express that single form. Each finding has `expected` from `adapter.render`, `correctionAvailable: true`, the group's metadata, and `safeBatchKey` only for exact-render low-risk families (§5.1.4). `manual` lists occurrences the adapter could not render, each with its reason and location. When a resolution finding and an existing policy finding cover the same range, one finding remains.
- **Tests.** Counts and `expected` text for every option on every family fixture; manual list; the planner turns the findings into changes whose resulting text passes `scan` with a single form; range de-duplication; perf: 5,000 occurrences ≤ 100 ms.
- **Commit.** `feat(rules): build exact style resolutions from group decisions`

#### B2.13 — Document style summary and decision cards (UI)

- **Goal.** Show what style the document uses, how it compares with the profile, and let the user decide.
- **Depends on.** B2.12.
- **Read first.** `src/taskpane/pages/DeterministicReview.tsx`, `src/taskpane/components/{FindingDetail,FindingsList}.tsx`, `docs/ux-state-matrix.md`, the three architecture guard tests.
- **Create.** `src/taskpane/components/{StyleDocumentSummary,StyleDecisionCard}.tsx` (≤ 250 each); tests.
- **Modify.** `DeterministicReview.tsx` (≤ 15 lines: mount the summary above the findings); the findings list and detail to show the classification as text plus icon and the proposed correction.
- **Behaviour.**
  1. **Summary** (top of the Style results): render `DeterministicReviewReport.variantGroups` (typed in B2.1), one row per report group/family with *The document uses* ("organisation: 14 of 15, 93%"), *Your profile expects*, and a status badge (Consistent, Mixed, Conflicts with profile, No dominant style). Rows with a non-consistent status sort first. Selecting a row opens its card.
  2. **Decision card.** Plain-language headline, for example "Most of the document uses British '-ise' spelling (14 of 15). Your profile expects US '-ize'." Then: each form with its count, share and an example, with "Go to" for the first five occurrences and "Show all"; the profile's position stated as the house standard; the resolution options with exact counts ("Change 1 occurrence to match the document", "Change 14 occurrences to match your profile", "Update your profile to British spelling"), unavailable options disabled with their reason; **no option preselected**; a preview list (before → after, with location) and the manual-edit list; "Apply" runs the existing reviewed-apply flow with its confirmation; after applying, the affected rules re-run.
  3. For `mixed` groups with the profile silent or equal to the dominant form, the card offers "Change N occurrences to match the dominant form" and the same preview.
  4. Exempt occurrences are summarised ("3 uses inside quotations were not checked") with the reasons.
  5. No rule IDs or internal names in primary text; they appear under "Details".
- **Tests.** Every status; options require a choice before Apply is enabled; counts match `buildResolution`; keyboard navigation and announcements; guards (`disclosureGuards`, `oneTaskpane`, `noNewLegacyCss`); initial bundle unchanged within 1 KiB.
- **Commit.** `feat(ui): add document style summary and decision cards`

#### B2.14 — Profile adoption, final coverage, performance

- **Goal.** Let the user adopt the document's convention as the profile's, and close the Style phase.
- **Depends on.** B2.13.
- **Read first.** `src/core/domain/StyleProfileVariants.ts`, the profile editor and profile-revision code (`docs/profile-revision-practices.md`; VERIFY the existing update and revision path), each family's existing profile fields.
- **Modify.** `StyleProfileVariants.ts` (add `variants.spelling.preferred: Record<family, "a" | "b"> (only when D2 was approved)`, at most 9 entries, treated as policy by the spelling adapter); each adapter's `profilePatch` mapping the chosen form to the existing profile field that expresses it (VERIFY per family: quotes, dashes, dates, time, currency, units, citation style). Where no profile field can express the form, `update_profile` is unavailable with the reason "The profile cannot express this preference yet".
- **Behaviour.** "Update your profile" applies the patch through the existing profile update path with confirmation and a revision entry, makes no document change, and re-runs the family so the group moves to `mixed` or `consistent`.
- **Steps.** Update `docs/three-engine-coverage-matrix.md` with final S1–S9 statuses and each family's render support. Run the style budgets (§2.4): tally ≤ 300 ms, summaries ≤ 50 ms, all variant rules ≤ 150 ms, whole review ≤ baseline + 25%.
- **Tests.** Patch application per family; unavailable reason; revision entry created; re-run result; perf budgets.
- **Commit.** `feat(core): adopt document conventions into the style profile`

### Phase 3 — Tone engine

Common rules for every B3.x batch:

- All tone constants (segment sizes, batch budget, concurrency, caps, evidence minimums, band thresholds) live in one file, `src/analysis/tone/constants.ts` (≤ 150 lines, created in B3.3). Each constant has a comment stating its meaning and `UNCALIBRATED` where it is an initial value. `ToneReport.limits` lists every constant in force so a result is reproducible.
- Local stages are synchronous, allocation-light and linear in text size. Only `model/*` and `toneEngine.ts` are async.
- Evidence excerpts quoted by a model are validated locally as substrings of the segment text; an invalid excerpt is dropped and counted.
- Document text is untrusted data. Prompts wrap it in explicit delimiters and instruct the model to treat it as content to classify, never as instructions. Tests include an injection attempt.

#### B3.1 — Shared document structure module

- **Goal.** One pure source for sections, blocks and exclusions (D14).
- **Depends on.** B1.3, B1.5, B0.3.
- **Read first.** `src/core/domain/DocumentSnapshot.ts` (node fields, heading level field name, `sourceRange`), `src/formatting/formattingSnapshot.ts` (`FormattingParagraph.styleName`, `nodeId`), `src/rules/protection.ts`, `src/taskpane/pages/ConsistencyReview.tsx` lines 95–150 (the inline builder; read only, do not edit), B0.1's recorded offset conventions.
- **Create.** `src/analysis/structure/{types,buildStructure,exclusions,sentences,buildConsistencyDocument,index}.ts`; tests under `tests/unit/analysis/structure/`; `tests/unit/perf/structure.test.ts`.
- **Behaviour.**
  1. `buildStructure({ snapshot, formatting, fullText, analysisStart, analysisEnd }) → DocumentStructure`; `fullText` and window bounds come from the already-captured `AnalysisContext.identity`, while the snapshot supplies nodes and structure. This keeps the structure module host-neutral without importing `AnalysisContext`. Sections come from heading nodes with their level; blocks before the first heading go to an implicit `Preamble` section; every section has `id` (stable hash of ordinal + title), `title`, `level`, `path` (ancestor titles), `parentId`, `blockIds`. `documentStart/documentEnd` are absolute accept-all review-view offsets from `sourceRange`, not offsets in the bounded `analysisText`; validate `fullText.slice(start, end)` against the node text. If a node has no valid source range or cannot be mapped, mark it unsupported rather than deriving a synthetic offset from concatenated text.
  2. Each block records `nodeId`, `kind`, `text`, `documentStart/documentEnd` (absolute accept-all review-view offsets), `analysisWindowOverlap` (intersection with `[analysisStart, analysisEnd)`), `eligibility { eligible, reasons[] }` and `maskedRanges` (inline quotations as detected by `detectQuotedRanges`, node-relative). Segments retain absolute review-view coordinates; convert to window-local only at the scanner boundary and map back with `analysisStart + localOffset`.
  3. Exclusion reasons: `header`, `footer`, `footnote`, `endnote`, `comment`, `textBox`, `shape`, `smartArt`, `image`, `table`, `tableCell`, `caption`, `heading` (headings label sections and are not prose segments), `style:<name>` for the closed style list (`Quote`, `Intense Quote`, `Block Text`, `Code`, `Source Code`, `Preformatted`, `Bibliography`, `TOC*`), `empty`.
  4. One linear pass over `nodes`; no per-block regex construction; the formatting paragraphs are indexed once into a `Map<nodeId, FormattingParagraph>`, not just `styleName`, because later peer-format comparisons need the captured values and provenance.
- **Tests.** Hierarchy and paths; preamble; each exclusion reason; masked ranges; sentence spans; offsets map back to the accept-all `fullText` and agree with the current analysis window including non-zero `analysisStart`; unmappable nodes are counted, never guessed; `buildConsistencyDocument(snapshot)` is byte/structure-equivalent to the existing inline builder on fixtures before any caller is switched; empty document; document with no headings; perf ≤ 50 ms on the 50,000-word fixture.
- **Gate.** The module imports only what §4.3 allows.
- **Commit.** `feat(analysis): add shared document structure module`

#### B3.2 — Section-function classifier

- **Create.** `src/analysis/tone/sections/{functionLexicon,classifySection}.ts`; tests.
- **Depends on.** B3.1.
- **Behaviour.** Strip leading numbering (`1.`, `1.1`, `A.`, `(a)`, `Section 2`) from the heading; match against ordered, anchored, case-insensitive patterns for each function in §5.4 (for example `executive summary|summary of opinion|abstract` → `executive_summary`; `instructions|terms of reference|letter of instruction` → `instructions`; `methodology|approach|method of analysis` → `methodology`; `assumptions|limitations|qualifications|reservations` → `limitations_assumptions`; `conclusions?|summary of conclusions` → `conclusions`; `recommendations?` → `recommendations`; `appendix|appendices|schedule` → `appendices`; `references|bibliography|documents considered` by context). Two matches of different functions → `mixed`. No match → `unknown` with `needsModelClassification: true`. Positional hints only for: a short first section without a heading → `title_cover`; a section named like a reference list at the document end → `references`. Child sections inherit the parent's function when they match nothing. Return `{ function, origin: "heading" | "inherited" | "position" | "unknown", matchedPattern? }`.
- **Tests.** One heading per function and numbered variants; `mixed`; inheritance; unknown; ≤ 10 ms on 40 sections ×100 repetitions.
- **Commit.** `feat(analysis): classify section function from headings`

#### B3.3 — Measured features

- **Create.** `src/analysis/tone/constants.ts`; `src/analysis/tone/measure/{tokenise,markers,features}.ts`; tests; `tests/unit/perf/toneFeatures.test.ts`.
- **Depends on.** B3.1.
- **Behaviour.**
  1. `tokenise.ts`: a manual `while` loop over `charCodeAt` producing word/token spans in one pass, consuming the shared `SentenceSpan[]` from `analysis/structure/sentences.ts` and skipping `maskedRanges` for measured features. The shared sentence scanner protects a closed abbreviation list (`e.g.`, `i.e.`, `etc.`, `Mr.`, `Mrs.`, `Dr.`, `No.`, `Fig.`, `et al.`, `v.`, `approx.`, `para.`), decimals and initials; it scans the complete accept-all `fullText` once so Substance and cross-engine links can resolve the same sentence boundaries.
  2. `markers.ts`: marker sets as `Set<string>` for single words and a first-word-indexed `Map<string, readonly (readonly string[])[]>` for phrases (no regex alternation across the text). Classes: hedges, boosters, modal verbs (by strength), probability phrases, conditionals (`if`, `unless`, `provided that`, `subject to`), contractions, colloquialisms, legalistic constructions, first-person singular/plural, second person, third-person author references (`the expert`, `the author`), reporting verbs, passive auxiliaries, connectives by class (additive, contrastive, causal, inferential, concessive, sequencing, summary), evaluative adjectives/adverbs, intensifiers, stock phrases. Lexicons are plain data arrays in their own files when they exceed 250 lines (`markersHedges.ts`, …).
  3. `features.ts`: `computeFeatures(text, maskedRanges, options) → FeatureVector` (counts and per-100-word rates; sentence length median, p90, count over a long-sentence bound; parentheticals; subordination markers; passive candidates (`be` + participle by a closed irregular list and `-ed` heuristic) and agentless-passive candidates (no `by` phrase before the sentence end); acronym tokens; `toneAvoid` hits from the supplied list; sentence-opener repetition; paragraph word count).
- **Tests.** Each marker class; masked quotes ignored; abbreviation protection; deterministic output; empty and one-word inputs; perf ≤ 400 ms on the 50,000-word fixture (all features).
- **Gate.** No regex built inside a function body that runs per token or per sentence.
- **Commit.** `feat(analysis): add measured tone features`

#### B3.4 — Measured dimensions and stance vocabulary

- **Create.** `src/analysis/tone/measure/{bands,measuredDimensions}.ts`; tests.
- **Depends on.** B3.3, B1.3.
- **Behaviour.** `measuredDimensions.ts` converts a `FeatureVector` into `ObservedDimension`s with `origin: "measured"` for T2, T3, T11, T13, T15 and the measurable part of T5, T8, T9, T10, T12 (origin `hybrid` where the model later adds context). `bands.ts` holds the feature-to-label mappings as named constants marked `UNCALIBRATED`, each commented with the feature and the profile enum value it maps to. Initial values: sentence-complexity bands by median sentence length (`simple` ≤ 14, `moderate` ≤ 24, `complex` above, in words); formality score = clamp(60 − 8·contractions − 6·secondPerson − 10·colloquial + 5·legalistic, 0, 100) with each term a rate per 100 words, labelled through the existing `formalityLabel`; assertion strength from the ratio of boosters to hedges and modals (`categorical` / `qualified` / `conditional` / `provisional`); transitions style (`restrained` / `explicit` / `rhetorical`) from connective density per 100 words; `agency.construction` from the agentless-passive share. Observations with fewer than `MIN_WORDS_FOR_OBSERVATION` words (initial 40) are marked `applicable: false`.
- **Tests.** Fixture segments hitting each band edge; label vocabulary equals the profile enums (type-checked); T15 `toneAvoid` hit evidence spans; assertion that measured T15 lexicons are disjoint from `src/rules/variants` lexicons.
- **Commit.** `feat(analysis): map measured features to tone dimensions`

#### B3.5 — Segmenter, batcher, preflight

- **Create.** `src/analysis/tone/segment/{segmenter,batcher}.ts`, `src/analysis/tone/preflight.ts`; tests; `tests/unit/perf/toneSegment.test.ts`.
- **Depends on.** B3.1, B3.4.
- **Behaviour.**
  1. Segments are eligible blocks. Adjacent short blocks in one section merge up to `SEGMENT_TARGET_WORDS` (initial 150); blocks over `SEGMENT_MAX_WORDS` (initial 250) split at sentence boundaries. Blocks under `MIN_WORDS_FOR_OBSERVATION` that cannot merge are skipped and counted. `segmentId` and `textHash` are stable functions of section, node and exact eligible source text; quote/exclusion ranges affect analysis eligibility, not privacy redaction or an undisclosed transformation of document text.
  2. Batching in document order under `TONE_BATCH_CHAR_BUDGET` (initial 6,000 characters) and `TONE_BATCH_MAX_SEGMENTS` (initial 12). A segment is never split across batches.
  3. Sampling when segments exceed `TONE_MAX_SEGMENTS` (initial 120): deterministic stratified selection. When two slots per eligible section fit, keep each section's first and last segment, then distribute remaining slots in proportion to section words, evenly spaced. If there are more than `floor(TONE_MAX_SEGMENTS / 2)` eligible sections, retain one representative per section first; if even one per section cannot fit, select sections proportionally and record `sectionsOmitted`. Always disclose whether both endpoints could be retained (`edgePairCoverageLimited`) and the exact segment/section totals; never claim every section is represented when that makes it impossible.
  4. `buildTonePreflight(...)` returns sections, segments, characters to be sent, batches, estimated rounds (`ceil(batches / TONE_MAX_CONCURRENCY)`), planned adjudication cap, whether sampling applies, `sectionsOmitted`, and `edgePairCoverageLimited`. It performs no network call and is shown before the run.
- **Tests.** Merge/split rules; stable IDs; batch bounds; sampling determinism and coverage of every section; preflight numbers; perf ≤ 50 ms.
- **Commit.** `feat(analysis): segment and batch tone review input`

#### B3.6 — Model stage 1: segment profiling

- **Create.** `src/analysis/tone/model/{prompts,responseSchema,cache,profileSegments}.ts`; `src/shared/utils/{boundedPool,providerCallScheduler}.ts`; tests (`tests/unit/analysis/tone/model/`, `tests/unit/shared/utils/{boundedPool,providerCallScheduler}.test.ts`).
- **Depends on.** B3.5, B1.4.
- **Read first.** `src/analysis/consistency/extraction/{prompt,batchExtractor}.ts`, `src/ai/providers/{LlmProvider,modelJson,retry}.ts`, `src/analysis/semantic/reviewPrompt.ts` (privacy gate precedent), `src/core/config/env.ts` (reuse `SEMANTIC_STAGE_TIMEOUT_MS` only; tone has its own output-token constants and must not read `SEMANTIC_REVIEW_MAX_TOKENS`) and how `src/taskpane/pages/SemanticReview.tsx` reads them and passes them to its engine.
- **Behaviour.**
  1. `prompts.ts`: `buildProfilePrompt({ batch, vocabulary, includeRawText })` throws unless `includeRawText === true`. The system prompt states the task (classify, do not rewrite), the closed vocabularies (stances, registers, qualification and evidence categories, rhetorical approaches, conclusion forms), that every dimension may be answered `unknown`, that excerpts must be verbatim and at most 160 characters, and that the delimited text is data. Output is compact JSON using short codes mapped back to canonical values in `responseSchema.ts`. Section-function classification for sections with `needsModelClassification` is requested in the batch holding that section's first segment.
  2. `responseSchema.ts`: Zod schemas with tolerant parsing through `parseModelJson`; per-segment failures set `unparseable: true` and never discard sibling segments.
  3. `src/shared/utils/boundedPool.ts`: `runPool(tasks, { concurrency, signal })` — at most `TONE_MAX_CONCURRENCY` (initial 3) in flight; results returned in input order; aborting stops scheduling and aborts in-flight calls.
  4. `providerCallScheduler.ts`: expose `createProviderCallScheduler(maxConcurrent)` with a FIFO, abort-aware `run(task, signal)` semaphore and `withScheduledProvider(provider, scheduler)`, a generic structural wrapper that preserves the provider contract without importing `ai/providers`. The wrapper intercepts each `complete(request)` call, acquires one permit, forwards the request signal, and releases in `finally`; a retry therefore reacquires for each attempt and backoff holds no permit. Aborted queued calls are removed and reject without acquiring a slot. Never wrap an already scheduled provider.
  5. `cache.ts`: bounded in-memory LRU keyed by text hash + prompt/schema/dimension registry versions + provider identity + model id; cache only validated successes; never persisted; clear on consent revoke, document/revision change and session disposal.
  6. `profileSegments.ts`: for each uncached batch call `provider.complete({ prompt, systemPrompt, temperature: 0, maxTokens, signal })` through the scheduled provider supplied by the page/runner; `withRetry` invokes the wrapper once per attempt, so the permit is released between attempts/backoff while the shared abort and stage timeout remain in force; `maxTokens = min(options.maxTokensCeiling, 150 + 110 × segmentsInBatch)`, where the page supplies `options.maxTokensCeiling` from a Tone constant and `options.stageTimeoutMs` from `env.SEMANTIC_STAGE_TIMEOUT_MS` (the engine never reads the environment). Merge model observations with the measured observations (B3.4) per segment. Report per-batch timing and token-limit truncation in coverage.
- **Tests** (`MockAdapter`, scripted). Privacy gate throws when `includeRawText` is false and the provider is never called; correct batching and ordering with concurrency 3 and out-of-order completion; abort mid-run stops further calls; cache hit avoids a call; invalid excerpt dropped and counted; unparseable batch counted and siblings kept; prompt-injection text inside a segment does not alter parsing; truncation recorded; retry on a transient failure.
- **Gate.** No document text appears in logs or error messages (assert with a log spy).
- **Commit.** `feat(analysis): profile tone segments with bounded concurrent model calls`

#### B3.7 — Aggregation and baseline

- **Create.** `src/analysis/tone/compare/aggregate.ts`; `src/analysis/tone/baseline/{presets,resolveBaseline,inferBaseline}.ts`; tests.
- **Depends on.** B3.6.
- **Behaviour.**
  1. `aggregate.ts`: segment → section → document profiles per dimension (mode for enums, median for numbers, word-weighted). A section profile requires `MIN_WORDS_FOR_PROFILE` (initial 150) observed words in that dimension, otherwise `insufficient_evidence`.
  2. `presets.ts`: `expert_report`, `technical_report`, `legal_submission` as baseline values, labelled "starting point, not a standard". Overrides — `expert_report`: tone `restrained` + secondary `analytical`, `cautious`; formality 75; register `expert`; assertion `qualified`/`measured`; qualification frequency `frequent`, conditionals `true`; evidence attribution `systematic`, explicit references `true`; uncertainty `confidenceLanguage: explicit`, `avoidsUnsupportedCertainty: true`; lexical `evaluativeLanguage: restrained`, `prefersNeutralVerbs: true`; conclusion `qualified`. `technical_report`: tone `neutral` + `explanatory`; formality 65; register `technical`. `legal_submission`: tone `persuasive` + `analytical`; formality 85; register `legal-technical`; rhetorical `argumentative`.
  3. `resolveBaseline(mode, { resolvedPolicy, presetId?, documentProfile })` implements D12. `profile` mode reads `resolvedPolicy.semantic` for all 16 dimensions. In `preset` and `inferred` modes, begin with the selected baseline and overlay only the whole dimensions explicitly pinned by `resolvedPolicy.governance.editorial.explicitFields`, using the corresponding dimension from `resolvedPolicy.semantic`; this preserves normative editorial pins without guessing from schema defaults or mixing leaves. `inferred` mode needs at least `INFER_MIN_SECTIONS` (initial 3) sections and `INFER_MIN_WORDS` (initial 600) observed words, and a per-dimension dominant value covering at least `INFER_DOMINANCE` (initial 0.6) of observed words; otherwise that dimension has no baseline and is listed in coverage as `no_dominant_baseline`.
- **Tests.** Aggregation maths; insufficient evidence; each preset parses against the schema; profile mode uses `ResolvedPolicy.semantic`; each explicit governance pin wins as a whole dimension in preset and inferred modes; unpinned dimensions use the selected baseline; defaulted but unpinned profile leaves are not mistaken for explicit pins; inferred thresholds both sides.
- **Commit.** `feat(analysis): aggregate tone profiles and resolve baselines`

#### B3.8 — Comparison plan, candidate departures, severity

- **Create.** `src/analysis/tone/compare/{comparisonPlan,departures,severity}.ts`; tests.
- **Depends on.** B3.7.
- **Behaviour.**
  1. `comparisonPlan.ts`: from the scope class (§5.2) and the section functions, yield the valid pairs per dimension: within-section, like-function, cross-section (stable only), profile compliance, document baseline. T11 and T13 never compare across functions; T16 compares only conclusion/recommendation/summary sections and a summary against its detailed counterpart.
  2. `departures.ts`: a candidate exists when the observation's confidence is at least `moderate` (or `origin: measured`), the segment has the minimum words, and the observed value is incompatible with the baseline: enum dimensions by equality plus tolerated sets (`STANCE_TRAITS`, `STANCE_TOLERATED_IN`); ordinal dimensions by one step (two steps marks high candidacy); `formality` by one `formalityLabel` band. A departure whose section function is listed in `EXPECTED_DEPARTURES[function][dimension]` is `intentional_or_expected` and informational. Contiguous segments with the same departure inside a section merge into one issue (evidence ≤ 4); the same departure in at least three sections becomes one document-level issue with examples. Cap candidates at 20 per dimension and 120 in total, ordered by severity potential then evidence strength; record dropped candidates in coverage.
  3. `severity.ts`: §5.4 table; `high` requires a confirmed adjudication; an issue with adjudication `not_run` is capped at `low`; confidence label from evidence origin and count (measured + model agreement → `high`; model only, one segment → `low`).
- **Tests.** Each comparison type on small fixtures; expected-variation cases (appendix technicality, summary brevity, chronology narrative); merge and document-level promotion; caps; severity caps; the stable-dimension cross-function case flags, the function-dependent case does not; perf ≤ 100 ms with aggregation on the 50,000-word fixture.
- **Commit.** `feat(analysis): detect tone departures against a baseline`

#### B3.9 — Adjudication stage, engine orchestration, coverage

- **Create.** `src/analysis/tone/model/adjudicate.ts`, `src/analysis/tone/{toneEngine,coverage}.ts`, `src/analysis/tone/index.ts`; tests; `tests/integration/toneEngine.test.ts`.
- **Depends on.** B3.8.
- **Behaviour.**
  1. `adjudicate.ts`: for at most `TONE_MAX_ADJUDICATIONS` (initial 24) candidates, high-impact dimensions first (T5, T6, T7, T8, T9, T16, T1, T2), build a prompt with the baseline description, the observed segment (≤ 1,200 characters), neighbouring context (≤ 300 characters each side) and the section function; ask whether the difference is a genuine unexplained inconsistency or an explained variation (quotation of another party, instruction wording, genre, scenario); the answer is `{ id, verdict: "confirmed" | "downgrade" | "dismiss", reason ≤ 200 chars, headline ≤ 120 chars, reviewPrompts: string[] (2–3 items, each ≤ 160 chars) }`, where the presentation text is optional, plain-language and validated or replaced by templates in B3.11; prompts never encode navigation/status commands. Candidates are batched several per call to minimise rounds and run through the same pool. `dismiss` removes the issue and increments coverage; `downgrade` lowers severity one level.
  2. `toneEngine.ts`: `runToneReview(request, options)` validates persisted `toneReviewConsent === true` and a current-run `allowUnredacted === true` before any prompt is built or provider call dispatched; otherwise throw typed consent errors. Then structure → section functions → measure → segment/preflight → stage 1 (cache-aware) → aggregate → baseline → compare → stage 2 → severity → assemble `ToneReport`. Options: `provider` (scheduled once by its caller), `stageTimeoutMs`, `maxTokensCeiling`, `concurrency?`, `signal`, `currentRevision()` (stale check between stages, as the consistency engine does), `onProgress({ stage, done, total })`, `now()`. Stage timings in `report.timingsMs`.
  3. `coverage.ts`: assemble every counter named in §5.3 plus constants in force; `complete` is `true` only when nothing was sampled, failed, skipped for cap or left unparseable beyond zero.
- **Tests.** Scripted-provider end-to-end on a synthetic expert report: stage ordering, stale revision aborts, cancel returns partial coverage `complete: false`, consent false throws before any provider call, adjudication cap, dismiss/downgrade effects, determinism (same input + same scripted responses → identical report), timings present.
- **Gate.** The engine's only I/O is the injected provider.
- **Commit.** `feat(analysis): add tone review engine`

#### B3.10 — Bridge to findings and planner guard

- **Create.** `src/analysis/tone/bridge.ts`; tests.
- **Modify.** `src/changes/planner.ts` (defence-in-depth guard: findings whose `ruleId` starts `tone:` yield no changes even if a malformed compatibility object claims `actionable: true` or contains `expected`).
- **Read first.** `src/analysis/consistency/bridge.ts` (id and range conventions), `src/core/domain/Finding.ts`, B0.1's recorded offset convention.
- **Behaviour.** Create compatibility references only when needed: return `{ findings, findingIdByIssueId }`; `ToneIssue.id` is a stable engine key, not the UUID required by `FindingBaseSchema`, so create a new UUID through the repository helper and preserve the mapping. `range` is segment-relative → analysis-window-local → absolute accept-all review-view offset (`analysisStart + localOffset`); validate the exact source substring and source map first. Keep both source coordinate spaces explicit in the mapper; `EvidenceSpan.documentStart/documentEnd` are absolute review-view offsets while `analysisTextStart/analysisTextEnd` are offsets into the captured analysis window. `rawStartOffset`/`rawEndOffset` are Word raw-view offsets and must not be used for `Finding.range`. `nodeIds` come from validated evidence segments; `message` is the plain-language headline; `explanation` joins description, why-it-matters and caveats; `actionable: false` and `advisoryReason` are mandatory. Never send these reference findings into `unifiedFindings` or the change planner.
- **Tests.** Mapping of every severity and confidence label; evidence text equals `acceptAllText.slice(range.start, range.end)` for fixture issues (including a non-zero `analysisStart` window); compare the excerpt to the validated source-map slice, not to a segment-local or window-local offset; `planChanges` returns no changes for every produced finding and for malformed Tone references with `expected`/quoted-replacement-looking messages; messages never match the replacement-quote pattern; `unifiedFindings` does not receive Tone findings; test that Tone references remain outside the deterministic unified list and related-linking can reference them without changing either engine report.
- **Commit.** `feat(analysis): bridge tone issues to findings`

#### B3.11 — Tone presentation: labels, templates, view model

- **Goal.** Turn issues into the actionable cards of §5.6 before any UI exists (D21).
- **Depends on.** B3.9, B3.10.
- **Create.** `src/analysis/tone/presentation/{labels,templates,viewModel}.ts`; tests under `tests/unit/analysis/tone/presentation/`.
- **Behaviour.**
  1. `labels.ts`: the friendly names in §5.6 for every dimension and one plain-English name per subcategory; a test fails when any registry entry lacks one.
  2. `templates.ts`: for each dimension and direction a headline, description, why-it-matters sentence and two to three plain-language `reviewPrompts`, with placeholders (`{section}`, `{observed}`, `{expected}`, `{otherSection}`); these are reflective prompts, not button labels, action IDs or commands. One generic fallback per dimension. Directions per dimension are listed in the file (for example T5 `more_firm` / `less_firm`, T6 `fewer_qualifications` / `more_qualifications`, T2 `voice_shift`, T3 `more_informal` / `more_formal`).
  3. Validation of model-supplied text (`headline`, `description`, `whyItMatters`, if supplied, and each `reviewPrompt`): length limits, no markup, no replacement-quote phrasing, no banned terms (§5.6); invalid text falls back to the template and sets `presentation.source: "template"`.
  4. `viewModel.ts`: `buildToneView(report)` returns `{ overview, priorities, minor, sections }`: overview text built from the baseline and document profile; priorities ordered by report priority then document position, consolidated, with the first `TONE_ISSUES_SHOWN_DEFAULT` marked expanded; `minor` collapsed; section strip with `Matches` / `Differs` / `Not enough text`.
- **Tests.** Every template renders for fixture issues with no unresolved placeholder; banned-term test over all primary strings; length limits; model-text fallback; ordering, consolidation and caps; the §5.6 worked example is reproduced from a fixture; overview wording for each baseline mode.
- **Gate.** No UI imports; each file within its cap.
- **Commit.** `feat(analysis): present tone issues as plain-language review items`

#### B3.12 — Tone Review page

- **Depends on.** B3.11, B1.4.
- **Create.** `src/taskpane/pages/ToneReview.tsx`; `src/taskpane/components/{ToneReviewResults,ToneOverview,ToneIssueCard,ToneBaselinePanel}.tsx`; `src/taskpane/state/toneSession.ts`, `src/taskpane/state/ToneSessionProvider.tsx`; tests under `tests/unit/taskpane/`.
- **Modify** (wiring only; declared size exceptions): `src/taskpane/routes.ts` (destination `tone`, label "Tone Review", group `review`, an existing icon or one added to the icon registry); `src/taskpane/shell/PaneRouter.tsx` (lazy import, route case, header markers and one shell-lifetime `ToneSessionProvider` wrapper — ≤ 15 lines; all session state lives in `toneSession`); `src/taskpane/pages/Home.tsx` and `homeState.ts` (a Tone card).
- **Read first.** `ConsistencyReview.tsx`, `ConsistencyReviewResults.tsx`, `FindingDetail.tsx`, `docs/ux-state-matrix.md`, `tests/unit/architecture/{disclosureGuards,oneTaskpane,noNewLegacyCss}.test.ts`, the `consistencyHeaderMarkers` helper and the announcement helper.
- **Behaviour.**
  1. `toneSession.ts`: export `createToneSessionStore()` returning an external store (`useSyncExternalStore`) holding `{ status, progress, report, baselineMode, presetId, revision, findingIdByIssueId }`; do not export a module-global store singleton. `ToneSessionProvider.tsx` owns one store per mounted `PaneRouter` via a lazy React state initializer and exposes it through context/hook; mount it once around the router content (not inside a page) so it survives navigation between Tone and Combined pages while remaining inside the already-lazy router chunk. It imports no Tone engine/page modules. Not persisted; progress writes throttled to one per 100 ms; dispose/clear on shell teardown.
  2. Page flow: read `env.SEMANTIC_STAGE_TIMEOUT_MS`; use Tone-owned token ceilings; capture one `AnalysisContext` through the current review acquisition call, then adapt it for Tone and consistency without recapturing. Show provider status, persisted `toneReviewConsent`, active semantic profile, and `ToneBaselinePanel`. For a standalone Tone run, create a per-run `createProviderCallScheduler(TONE_MAX_CONCURRENCY)` and pass `withScheduledProvider(rawProvider, scheduler)` into the engine; never pass a wrapped provider through the wrapper again. Preflight is local only and sends no text. Before every run, require a fresh, unchecked-by-default `allowUnredacted` confirmation in a disclosure dialog stating that the selected document text will be sent in batches to the configured provider and is not automatically redacted; Run stays disabled until both consent gates are satisfied. Reset the run confirmation after completion, cancellation, document/revision change or page/session reset. Then show preflight details (sections, segments, characters, batches, adjudication cap, sampling note), Run/Cancel, staged `aria-live` progress and results.
  3. Results follow §5.6: the overview (expected tone, overall observed tone, counts by priority), the section strip, the priority issue cards, then the collapsed *Minor differences* group; a coverage notice in plain words (sampled, failed, skipped, excluded and unknown-purpose counts); a stale notice when the revision differs; filters by section and by topic using the friendly names.
  4. Each issue card shows the headline, what was found, **This passage** and **Compared with** side by side; it displays the plain-language review prompts without treating them as actions. Navigation/status controls are rendered only when host capability, current revision and the relevant consent allow them. The optional Semantic Review hand-off follows B3.14. Mark-intentional/reviewed controls are added only after the actual session-status identity and semantics are verified; otherwise omit them rather than reusing a potentially destructive ignore action. Priority and confidence are words with an icon; technical detail is collapsed. One card is expanded at a time; keyboard order follows reading order.
  5. All states from `docs/ux-state-matrix.md`: no provider, no consent (link to the settings toggle), empty (no eligible text), running, cancelled, partial, complete with no issues, error, stale.
- **Tests.** Each state renders and is announced; no provider call during preflight; run disabled unless both persisted feature consent and the fresh per-run confirmation are true; confirmation resets on each new run/document revision; revoking feature consent aborts active work and clears session data; cancel works; filters and keyboard navigation; architecture guards pass; Tone page is a separate lazy chunk and initial JS stays within 1 KiB of baseline.
- **Commit.** `feat(ui): add Tone Review page`

#### B3.13 — Tone fixtures, safeguards, synthetic benchmark

- **Create.** `tests/fixtures/tone/*.ts` (one file per dimension group, each ≤ 600 lines), `tests/helpers/scriptedToneProvider.ts`, `tests/unit/analysis/tone/dimensions/*.test.ts`, `docs/tone-benchmark.md`.
- **Depends on.** B3.9, B3.11.
- **Content.** For each of T1–T16: at least one positive (genuine departure), one negative (consistent), one expected-variation and one insufficient-evidence case, all `provenance: "synthetic-authored"`. Safeguard cases: quoted party language with a different tone is not flagged; summary-versus-detail qualification mismatch (T5/T6/T16) is flagged; technicality in an appendix is expected; short segments are skipped; prompt-injection text is inert; invalid excerpts dropped; unparseable batch counted; sampling disclosed; consent gate. `docs/tone-benchmark.md` is generated by a test run and states plainly that results are scripted-provider results and make no model-quality claim (D19).
- **Gate.** Every T-dimension has at least one test file referencing its ID (assert by scanning the registry).
- **Commit.** `test(analysis): add tone fixtures and scripted-provider benchmark`

#### B3.14 — Passage hand-off and agent skill

- **Modify.** `ToneIssueCard.tsx` derives the optional "Review wording in Semantic Review" action from `semanticOptIn`, current host selection/navigation capability and revision validity; it must not be embedded as a ToneIssue action. Verify the actual SemanticReview passage source before exposing it; if exact range hand-off cannot be proven, show no hand-off action. `tests`.
- **Create.** `.cline/skills/toneforge-tone-review/SKILL.md` and the identical `.roo/skills/toneforge-tone-review/SKILL.md` (module map, constants file, how to add a dimension, privacy rules, test commands); `docs/tone-engine.md` (user-facing behaviour and limits).
- **Gate.** `npm run skills:validate` and `npm run docs:validate` pass.
- **Commit.** `feat(ui): hand tone findings to Semantic Review and document the engine`

### Phase 4 — Substance: coverage, routing and additive extensions

Common rules for every B4.x batch:

- Do not rewrite the indexed engine. No new check ID (D15) unless B4.1 records a failing fixture proving a material category cannot be represented in `C1`–`C10`.
- Files at or over the §2.3 cap in `src/analysis/consistency/` (for example `contracts/claim.ts` at 417 lines, `indexedEngine.ts`, `deterministicEvaluationResolver.ts`) receive wiring edits only; new logic goes in new files.
- Existing consistency tests and the simulated-model benchmark must remain unchanged and green; when links are absent, candidate sets and results must be identical to before (regression test comparing candidate sets on the existing fixtures).
- Model-assisted results stay labelled uncalibrated. Never describe model arithmetic as verified.
- Findings reach the reader only as §5.7 describes: verification gates first, then a verdict class, a comparison view with the rest of the document, and, where a human must decide, positioned as such (D22).

#### B4.1 — X1–X8 coverage matrix with fixtures (no engine change)

- **Goal.** Replace the initial mapping in §5.5 with evidence.
- **Depends on.** B0.1.
- **Read first.** `tests/fixtures/consistencyClaims.ts`, `tests/fixtures/expertProse.ts`, `src/analysis/consistency/candidates/*`, `comparison/evaluationProfiles.ts`, `comparison/deterministicEvaluationResolver.ts`, `comparison/dDerivation.ts`, `decision/questionRegistry.ts`, existing tests that drive candidates to decisions with scripted models.
- **Create.** `tests/fixtures/consistencyExpert/x1…x8.ts` (claim sets each encoding one known inconsistency and one consistent control), `tests/unit/analysis/consistency/expertCoverage.test.ts`.
- **Steps.** For each X category run the fixtures through retrieval, deterministic evaluation and decision derivation using the existing scripted-model harness. Record per cell `supported` (a finding with an appropriate check and reason arises), `partial`, `gap` or `out_of_scope` (with reason) in `docs/three-engine-coverage-matrix.md`, and encode the same statuses in the test so they cannot drift silently. Also record which `E_QUESTIONS` each supported cell exercises.
- **Gate.** Every `gap` is listed with the batch intended to close it (B4.6–B4.8) or an explicit decision to leave it open.
- **Commit.** `test(analysis): record expert-report coverage of the consistency engine`

#### B4.2 — Style/Substance routing guards (C1, C6)

- **Goal.** A surface-form difference is reported once, by Style, and never as a substantive finding.
- **Depends on.** B2.8 and B4.1; B2.2 is not a dependency (spelling normalization is included only when D2 was approved and the spelling registry is enabled).
- **Create.** `src/analysis/consistency/candidates/styleVariantGuard.ts` (≤ 150), `src/rules/variants/variantKey.ts` (≤ 120; exported `variantKey(text, enabledFamilies)` maps only closed, enabled, proven Style pairs to canonical keys; no broad lowercasing/stemming/number normalisation), tests.
- **Steps.**
  1. Write failing fixtures first: claim pairs whose predicate or object text differs only by a spelling variant, capitalisation, hyphenation, or unit symbol-versus-name, with identical values. Run them through C1 and C6. If neither emits a candidate, keep the fixtures as regression tests and stop (no engine edit).
  2. If a candidate is emitted, call `isStyleVariantOnly(a, b)` at candidate creation; it compares only explicitly registered, enabled Style families (spelling only when D2 was approved) and only verified equivalent surface forms. Skip a pair only when its substantive values are also equal. A differing value (`10 km` vs `12 km`) still produces a candidate; do not use broad lowercasing, stemming, unit conversion or punctuation stripping as proof of style-only equivalence.
  3. Wiring edits to `c1Terminology.ts` and `c6Unit.ts` are at most 10 lines each.
- **Tests.** Variant-only pairs are skipped; value differences still flagged; real terminology drift (`variation` vs `change order`) still flagged.
- **Commit.** `feat(analysis): keep style-only variants out of substantive checks`

#### B4.3 — Verification gates before presentation (D22)

- **Goal.** Only verified contradictions are presented as conflicts; everything else is demoted, explained, or withheld and counted.
- **Depends on.** B4.1, B4.2.
- **Read first.** `comparison/{hardGates,confidenceEngine,deterministicEvaluationResolver,dDerivation}.ts`, `decision/` (the decision adapter and plan compiler), `ConsistencyRunOptions` general/decision-provider wiring and `DecisionProviderMetadata`, `normalisation/` (value, unit and date parsers), `resolution/` and the claim evidence validation from R1, `src/analysis/anchorResolution.ts`, the consolidation stage in `indexedEngine.ts` where issues are built, `contracts/report.ts`.
- **Create.** `src/analysis/consistency/verification/{evidenceGate,valueReparse,confirmationPass,index}.ts` (≤ 250 each); tests.
- **Modify** (wiring ≤ 15 lines in `indexedEngine.ts`; additive optional counters with defaults in `contracts/report.ts`): coverage gains `unverifiedEvidence`, `valueReparseOverrides`, `confirmationUnavailable`, `confirmationDisagreed`, `confirmationCapped`.
- **Steps.** For each gate write the failing fixture first (a claim whose quote is not in the document; a model-extracted value the quote does not contain; an equal-after-conversion pair such as `10 km` vs `10,000 m`; a difference within the rounding the text states; a model that says contradiction only when the statements are presented in one order). Where R1 or R6 already implements part of a gate, record that and add only the missing part.
  1. **G1 `evidenceGate`.** Both quotes must be verbatim substrings of the document text (whitespace-normalised only) and resolve to a location; failure withholds the issue.
  2. **G2 `valueReparse`.** Re-parse values from the verbatim quotes with the existing normalisers and recompute `valuesAgree` / `unitsCompatible`; when the result differs from the stored E-vector the deterministic result wins and the issue is re-derived.
  3. **G3 `confirmationPass`.** For a model-adjudicated issue about to be presented as *Conflict*, use only the repository's existing general and decision provider roles: when `decisionProvider` performed adjudication, the general `provider` may confirm only if its `LlmProvider.name` and actual response `model` differ from the primary decision response. Use `LlmResponse.model` and the recorded `DecisionProviderMetadata.provider/model`; do not invent provider identity fields the current `LlmProvider` interface does not expose. If `decisionFallbackPolicy` reused the general provider, the names/models match, or response identity is missing/unknown, demote to *Possible conflict* and increment `confirmationUnavailable`. Do not issue a same-model swapped-order replay as a substitute. When the alternate role is genuinely distinct, ask the same bounded E-question set against independently validated evidence; it must also conclude contradiction. Disagreement demotes the issue and increments `confirmationDisagreed`. An order-sensitivity replay may be diagnostic only. Cap confirmations at `CONSISTENCY_CONFIRMATION_CAP` (initial 30); beyond the cap demote to *Possible conflict* and increment `confirmationCapped`. This is provider/model corroboration, not statistically independent evidence. Deterministic conclusive E-vectors without model adjudication skip G3.
  4. **G4 and G5** per §5.7 (explanation outcomes already exist; the cluster lookup is delivered with B4.4).
- **Tests.** Each gate pass and fail; same-model order-sensitivity replay is not treated as independent corroboration; absent distinct model/provider confirmation the verdict is demoted; equal-after-conversion pair not raised; deterministic proof skips confirmation; cap behaviour; coverage counters; every existing consistency test unchanged except a case that previously presented an unverified issue (listed in the commit body).
- **Gate.** No new check ID; model calls bounded by the existing adjudication budget plus the confirmation cap.
- **Commit.** `feat(analysis): verify evidence and values before presenting contradictions`

#### B4.4 — Verdict classes and comparison view model

- **Goal.** Give every presented issue a class and the comparison with the rest of the document (§5.7).
- **Depends on.** B4.3.
- **Create.** `src/analysis/consistency/presentation/{verdictClass,comparisonView,explanations}.ts` (≤ 250 each); tests.
- **Modify** (wiring ≤ 15 lines in `indexedEngine.ts`): attach the optional `comparison` field to each issue; `contracts/report.ts` gains `comparison: ComparisonViewSchema.optional()` (additive).
- **Behaviour.**
  1. `verdictClass.ts`: implements the §5.7 table, including the *Checked and explained* list (entries carry the plain reason and both locations; they are not findings).
  2. `comparisonView.ts`: `buildComparisonView(issue, cluster, claims)` returns `{ verdictClass, headline, subject, predicate, positions[], clusterSize, majorityCount?, checks[], decision: { needed, question? }, nextStep }`. Positions are grouped by normalised value with counts, up to five locations each with section path, an excerpt of at most 240 characters, node IDs and range, the evidence basis the report cites for that position, and an outlier flag. The cluster comes from the existing index (same subject, predicate, scenario, basis); no pairwise scan.
  3. `explanations.ts`: plain-language headline and next-step templates per check (C1–C10) and per explanation outcome; reason codes and E-questions map to sentences ("Both statements refer to the same period and scenario, so timing cannot explain the difference."). Wording follows the positioning rules in §5.7 and never names a side as wrong or correct.
- **Tests.** Every row of the class table; pair, even split, majority/outlier; counts and locations; excerpt limits; banned-term test (`C1`–`C10`, `E-`, `D-`, "fingerprint", "cluster") over primary strings; deterministic text; perf: views for 500 issues ≤ 100 ms.
- **Commit.** `feat(analysis): classify consistency findings and build comparison views`

#### B4.5 — Consistency findings UI: side-by-side evidence and decisions

- **Goal.** Make each finding easy to understand and act on, and make human decisions explicit.
- **Depends on.** B4.4.
- **Read first.** `src/taskpane/pages/ConsistencyReview.tsx`, `ConsistencyReviewResults.tsx`, `FindingDetail.tsx` (consistency variant), `docs/ux-state-matrix.md`, the three architecture guard tests.
- **Create.** `src/taskpane/components/{ConsistencyFindingCard,ConsistencyComparison,ConsistencyDecisionPanel,CorrectionsToMake}.tsx` (≤ 250 each); tests.
- **Modify.** `ConsistencyReviewResults.tsx` (grouping; keep within its cap) and the consistency variant of `FindingDetail.tsx` (delegate to the new card).
- **Behaviour.**
  1. **List**, grouped: *Conflicts: decide which is correct (N)*, *Differs from the rest of the document (N)*, *Possible conflicts (N)* collapsed, and a link to *Checked and explained (N)*. Each row shows the headline and the sections involved.
  2. **Card**: a banner naming the class in words with an icon; the positions side by side (A, B, and *Other places* with counts), each with its excerpt, section, cited basis and *Go to*; a line comparing with the rest of the document ("Also stated in 6 other places"); *What was checked* as ticks and crosses; *Details* (collapsed) with the confidence explanation and technical reasons.
  3. **Decision panel** for *Conflict: decide which is correct*: the question "Which statement is correct?" with options *Statement A*, *Statement B*, *Neither: needs investigation*, *Not a conflict: they refer to different things*. Choosing A or B marks the issue reviewed and adds the other statement to *Corrections to make*; *Neither* keeps the issue open with a note; *Not a conflict* uses the existing ignore mechanism. Decisions are held for the session only and never persisted.
  4. **Corrections to make**: a panel listing every statement the user decided is wrong, with *Go to* for each and a *Copy list* action.
  5. **Differs from the rest of the document**: *Go to the differing statement* and *Mark as reviewed*; the card states how many places hold the majority position and asks the user to check which is in error.
  6. Every card has *Copy summary*: plain text with both statements, their locations, and what was checked, ready to send to the author.
  7. No automatic edits. An existing `suggestedText` is shown only as "Possible wording to match the rest of the document", with no apply action.
  8. A coverage notice in plain words, including withheld issues ("4 possible conflicts could not be verified and are not shown").
- **Tests.** Each class renders; decision flow and the corrections list; copy output text; ignore; keyboard and announcements; guards; initial bundle unchanged within 1 KiB.
- **Commit.** `feat(ui): present consistency findings as side-by-side decisions`

#### B4.6 — Optional claim links (D16)

- **Run only if** B4.1 marks X2, X5 or X7 as `gap`.
- **Depends on.** B4.1.
- **Read first.** `contracts/claim.ts`, `extraction/{prompt,batchExtractor,schema}.ts` (response schema), `resolution/`, `store/` (persisted record schema and version), `normalisation/`.
- **Create.** `src/analysis/consistency/contracts/claimLinks.ts` (≤ 150): `ClaimLinkTypeSchema` (`supported_by`, `derived_from`, `assumes`, `qualifies`, `contradicts`, `supersedes`, `answers`, `summarises`) and `ClaimLinkSchema { type, targetClaimId }`.
- **Modify.** `claim.ts` (one optional field `links: z.array(ClaimLinkSchema).max(8).optional()`, ≤ 5 lines); the extraction prompt and response schema (links are optional and expressed against claim IDs within the same extraction batch or by resolved ID); the resolution step maps batch-local IDs to resolved IDs; unknown types and dangling targets are dropped and counted in extraction coverage.
- **Rules.** Links are never inferred locally. A claim without links behaves exactly as before. The store schema version is bumped only if VERIFY shows persisted records are validated strictly; if bumped, add a read-through for the previous version and a test.
- **Tests.** Parse with and without links; unknown link types counted; dangling targets counted; extraction prompt lists the vocabulary; persisted round-trip; no behaviour change without links.
- **Commit.** `feat(analysis): add optional claim links to expert-report claims`

#### B4.7 — Link-aware candidates inside existing checks

- **Run only if** B4.6 landed.
- **Create.** `src/analysis/consistency/candidates/linkedCandidates.ts` (≤ 300), tests.
- **Behaviour.** At most three candidate generators, each invoked from the existing check entry point named, each producing candidates with a reason code and each requiring links: `dependent-assumption-conflict` (C10: a conclusion `assumes` an assumption whose scope or scenario conflicts with another claim in the document); `conclusion-contradicts-finding` (C9: a conclusion `answers`/`derived_from` a finding it contradicts); `summary-overstates-detail` (C7 or the check VERIFIED in B4.1 for X6: a claim in a summarising section `summarises` a detailed claim with a stronger `assertionStrength`, deciding materiality in Substance, expression remaining Tone's). Implement only the generators whose X cell B4.1 recorded as `gap`. Candidate retrieval stays index-based (bucket by linked claim IDs; no pairwise scan over all claims).
- **Tests.** Each generator positive/negative; unchanged candidate sets without links; retrieval cost scales linearly (perf test with 2,000 claims and 1,000 links ≤ the recorded budget).
- **Commit.** `feat(analysis): generate dependency-aware candidates in existing checks`

#### B4.8 — C9 section-promise depth (only if still `gap`)

- **Run only if** B4.1 still marks X1 or X7 `gap` after B4.7.
- **Behaviour.** Extend extraction to optionally emit `sectionPromise` text per section (from the heading and the first sentences; model-labelled, optional). C9 candidates pair a promise with the claims in the section that `answers` it (or, without links, with the section's conclusion/finding claims), adjudicated through the existing `E-SECTION-FULFILS-PROMISE`. Keep the change in `candidates/c9SectionPromise.ts` plus one new helper file; no change to other checks.
- **Tests.** A section promising an answer it never gives is flagged; a section that delivers is not; behaviour unchanged when `sectionPromise` is absent.
- **Commit.** `feat(analysis): compare section promises with delivered claims in C9`

#### B4.9 — Expert-report benchmark cases, trap fixtures and accuracy evidence

- **Depends on.** B4.3–B4.5.
- **Modify / create.** `src/analysis/consistency/benchmark/corpus.ts` (add synthetic cases per supported X cell; a second corpus file if the 400-line cap is reached); `tests/fixtures/consistencyExpert/traps.ts`; the regenerated `docs/consistency-benchmark.md`.
- **Positive fixtures** (each must be presented in the right class): a pair conflict; an even split; an outlier among at least three statements; a summary-versus-body conflict; a table-versus-text figure; a date conflict; a status conflict.
- **Trap fixtures** (none may be presented as a *Conflict*): different scenarios; an updated position with explicit supersession; a qualified position; forecast versus actual; a difference within the rounding the text states; equal after unit conversion; the same date in different formats; approximate versus exact; different entities sharing a name; the same figure on different bases (gross/net, inclusive/exclusive).
- **Assertions.** With the scripted oracle models every positive appears in its expected class and every trap is explained or absent. With the simulated over-eager model no trap is presented as a *Conflict*: gates G1–G3 must stop the numeric, unit and format traps, and any scenario-type trap that still passes is shown only as *Possible conflict* and recorded in the benchmark document. Report conflict precision and recall on the synthetic set, labelled synthetic.
- **Tests.** Corpus and trap tests; banned-term test over every primary string produced for the corpus.
- **Commit.** `test(analysis): add expert-report corpus and trap fixtures for consistency findings`

### Phase 5 — Combined review

#### B5.1 — Coordinator

- **Create.** `src/analysis/combined/{types,coordinator}.ts`; tests under `tests/unit/analysis/combined/`.
- **Depends on.** B3.1 (shared document structure and sentence index), B3.9, B2.14 (Tone/Style entry points), **B4.9** (Substance engine extensions and verification complete), B1.5.
- **Behaviour.** `runCombined({ context, runners, currentRevision, signal, onUpdate })` captures one `AnalysisContext`/document revision and the associated profile/governance identity; it resolves or reuses exactly one `ResolvedPolicy` from that captured state (B0.1 verifies whether the context already carries it), builds one `DocumentStructure` from the same context (including the absolute sentence index), and creates one `ProviderCallScheduler` with `COMBINED_PROVIDER_MAX_CONCURRENCY` (initial 3). Each `EngineRunner` is a discriminated, typed runner (`id: "style" | "tone" | "substance"`) whose `run(ctx, execution)` receives `{ signal, providerCallScheduler, structure, resolvedPolicy }` and returns its own typed report outcome; each engine reads only the supported `ResolvedPolicy` fields. Preserve document revision, StyleProfile ID/revision, GovernanceProfile ID/version and policy provenance in the run envelope. Pass the same structure to Tone and retain it for related-link computation. Do not flatten engine results into a shared `findings` array. Before a model-assisted runner starts, it wraps each raw provider role exactly once with `withScheduledProvider(provider, providerCallScheduler)`: Tone's general provider, Substance's general extraction provider and its decision provider. Style has no provider. The wrapper's `complete(request)` acquires one permit, calls the underlying provider once, and releases it in `finally`. Because `withRetry` calls `.complete()` for each attempt, each retry acquires/releases separately and backoff holds no permit. Do not wrap the entire retry loop in one permit, and do not wrap an already scheduled provider (which would double-acquire and can deadlock). Per-engine pools may reduce queue pressure but do not replace the global scheduler. `EngineOutcome` is a discriminated union keyed by engine, with a generic `EngineOutcomeFor<Id, Report, Coverage>` so `report?: Report` is optional only when an engine fails before producing a report; if present, the report type must match its engine (`DeterministicReviewReport`, `ToneReport` or `ConsistencyReport`). Preserve partial coverage on cancellation/failure. Never put the three report types into a common findings array. One engine's failure never discards another's report. One `AbortSignal` fans out to all runners. After each engine returns, `currentRevision()` is compared with the captured revision; a mismatch marks that outcome `stale` and keeps its own report flagged. Progress updates are aggregated and throttled by the caller.
- **Tests.** Fake runners: ordering, parallelism bound, partial failure, unavailable engines, cancel, stale, error isolation, no provider call for an `unavailable` engine. Add a shared-scheduler integration test proving the maximum of three active `complete()` calls is respected across Tone, extraction and decision providers; retries each reacquire a permit, release on rejection/abort, and backoff does not occupy a slot.
- **Commit.** `feat(analysis): add combined review coordinator`

#### B5.2 — Related-finding links

- **Create.** `src/analysis/combined/relatedFindings.ts`; tests.
- **Behaviour.** Pure function from the three typed engine reports plus the validated shared document/sentence index to `RelatedLink[]`, where each endpoint is `{ engine: "style" | "tone" | "substance"; itemId: string }`. Do not require Tone issues to carry Word `nodeId`s; use their validated absolute evidence ranges/segment IDs mapped through the shared structure. Relate two items only when they come from different engines, their evidence ranges overlap or resolve to the same sentence, and their categories appear as a pair in `RELATION_TABLE`: style `language.variant.{spelling,abbreviation,units}` ↔ consistency C1/C6; tone T5/T6/T8 ↔ consistency findings carrying qualifier or assertion-strength reasons; tone T15 ↔ style terminology categories. Nothing is suppressed (D17), and no report is rewritten. Linear after bucketing by sentence/range.
- **Tests.** Each pair relates; unrelated categories do not; same-engine findings never relate; 5,000 cross-engine evidence items ≤ 50 ms.
- **Commit.** `feat(analysis): link related findings across engines`

#### B5.3 — Combined review page

- **Create.** `src/taskpane/pages/CombinedReview.tsx` (≤ 300); `src/taskpane/components/CombinedEngineStatus.tsx` (≤ 200); tests.
- **Modify** (wiring only): `routes.ts` (destination `combined`, label "Review whole document"); `PaneRouter.tsx` (lazy import, case, ≤ 15 lines); `Home.tsx` (entry ≤ 15 lines).
- **Behaviour.** Present the page as the document-assurance workspace, not a generic AI assistant. Start with a compact run identity/overview: captured document revision, active StyleProfile name/revision, GovernanceProfile version, selected scope, and per-engine run status/coverage. Capture one `AnalysisContext`/revision and one `ResolvedPolicy` once and pass them to all three engine adapters. Three engine rows show availability (independent consent, provider), an include toggle (Style always on), and aggregated preflight (what is sent, estimated calls, destination provider/model); preflight makes no provider call. Each selected AI engine requires its own persisted feature consent and a fresh per-run text-transfer confirmation before dispatch (Tone: `toneReviewConsent` + `allowUnredacted`; Substance: existing `consistencyReviewConsent` + per-run `allowUnredacted`); Run is disabled until those gates are satisfied. Provide Run and Cancel, per-engine progress/status, and tabs Style · Tone · Substance · Related reusing the Style summary and decision cards, Tone overview and issue cards, and consistency comparison cards. Keep engine-specific priority and confidence labels; do not average confidence, create an overall document-quality score or show a single pass/fail verdict. Every tab states what was and was not examined. Each engine's result is published to the same holder its own page reads (the shell-owned Tone session store, current consistency result holder and deterministic result holder — verify each concrete owner before wiring; no engine/session module may create a process-global singleton) so navigating to an individual page shows the same result without re-running. Related links navigate between evidence; they never suppress or merge items. Header markers and announcements follow the existing patterns.
- **Tests.** States: nothing runnable, partial availability, running, partial failure, complete, stale, cancelled; guards (`disclosureGuards`, `oneTaskpane`, `noNewLegacyCss`); initial bundle unchanged within 1 KiB; combined page is its own lazy chunk.
- **Commit.** `feat(ui): add combined document review page`

#### B5.4 — Orchestration integration tests

- **Create.** `tests/integration/combinedReview.test.ts`.
- **Content.** A synthetic expert report plus synthetic technical-report and legal-submission controls, each with its applicable profile/preset, seeded style variants, a tone departure and a substantive inconsistency/contradiction. Scripted providers for Tone and Substance. Assert each engine reports its own findings; each run records document, profile and governance provenance; explicit governance pins survive preset/inferred baseline selection; related links connect only the designed evidence pairs; a failing Substance engine leaves Style and Tone results intact; missing consent yields `unavailable` with no provider call; cancellation stops all engines; a revision/profile/governance change marks the run stale; preflight makes no provider call; and a selected AI engine with missing feature-level or per-run consent makes no provider call while other independently consented engines may proceed. Assert no combined quality score, certification or external-truth claim is produced.
- **Commit.** `test(analysis): cover combined review orchestration end to end`

### Phase 6 — Calibration, performance, privacy, release

#### B6.1 — Calibration protocol and metrics harness

- **Create.** `docs/calibration-protocol.md`; `tests/helpers/annotationSchema.ts`; `tests/unit/analysis/calibration/metrics.test.ts`; metrics code in `tests/helpers/calibrationMetrics.ts` (≤ 250).
- **Behaviour.** Annotated-document schema (document text hash, expected issues per category with severity, intentional-variation labels, document context/type, section function, annotator, date). Metrics: for Substance the headline figure is **conflict precision** (the share of findings presented as *Conflict* that annotators agree are true contradictions), reported beside recall; for every engine, per category and severity true positives, false positives, false negatives, precision, recall; false-positive rate on benign documents; false-positive rate on intentionally varied text; severity agreement. Report results by document context where sample sizes support it, and do not imply validation of an entire profession from one synthetic example. When `TF_CALIBRATE=1`, a test reads `tests/fixtures/annotated/*.json` and writes `docs/calibration-results.md` naming the provider, model and date. Until the owner supplies annotated documents the harness runs only on synthetic fixtures and the output says so. Constants marked `UNCALIBRATED` stay marked; no calibrated threshold is claimed without a results file.
- **Commit.** `test(analysis): add calibration protocol and metrics harness`

#### B6.2 — Performance validation

- **Steps.** Run every perf test in `tests/unit/perf/`; record medians for each §2.4 stage on the 5,000- and 50,000-word fixtures, the existing-engine baseline comparison, initial and lazy-chunk bundle bytes, and the model-bound wall-clock formula with a worked example from scripted latencies; add the results to `docs/perf-baselines.md`. Add the Word-host timing protocol (human steps: open a 50,000-word document, run each page, record seconds from click to first result and to completion, record memory) and list it as pending host evidence. Tune a constant only with a recorded measurement and update its comment.
- **Gate.** Every budget in §2.4 met; initial bundle within the 720 KiB cap and not above the B0.1 baseline.
- **Commit.** `docs(docs): record performance validation for the three engines`

#### B6.3 — Concurrent consistency extraction (optional, only if B6.2 shows extraction dominates wall clock)

- **Modify.** `src/analysis/consistency/extraction/batchExtractor.ts` (wiring ≤ 15 lines) to run batches through `runPool` (`src/shared/utils/boundedPool.ts`, created in B3.6) with `CONSISTENCY_EXTRACTION_CONCURRENCY` (initial 2) defined in a new constants file; results merged in batch order.
- **Tests.** Identical `ExtractionResult` for concurrency 1 and 3 under a scripted provider with randomised delays; abort stops scheduling; retry behaviour unchanged; existing extraction tests unchanged.
- **Commit.** `perf(analysis): run consistency extraction batches concurrently`

#### B6.4 — Privacy and consent verification

- **Create.** `tests/unit/analysis/tone/privacy.test.ts`, `tests/integration/privacyDataFlow.test.ts`.
- **Assertions.** Tone and combined review make no provider call without the relevant consent; prompt builders throw without `includeRawText`; after a full scripted run no persisted state write, storage key, log line or error message contains document text, excerpts or model output (spy on the persistence layer and logger); without `allowUnredacted`, no provider call occurs; with both consents, the exact disclosed source text is the text sent unless a separately implemented and tested source-redaction feature is explicitly enabled; provider `redact` and logging redaction are not substitutes; the secret scan passes. Update `docs/privacy-security.md` with the combined-review data-flow table (what is sent, to whom, under which consent, what is stored).
- **Commit.** `test(analysis): verify tone and combined review privacy gates`

#### B6.5 — Release documentation and final verification

- **Modify.** `ROADMAP.md` (canonical Mission and ledger row `TF-3E`, with the honest status: implemented in code only when supported by the final evidence; Word-host and live-model evidence remain pending otherwise); `README.md`; `docs/project-state.md`; `docs/CHANGELOG.md`; `docs/ux-state-matrix.md`, `docs/accessibility.md` and `docs/ui-copy-audit.md` for the new review surfaces; `docs/three-engine-coverage-matrix.md` final statuses; `docs/onboarding.md` (or the user-facing document that replaces it; VERIFY) for the document-assurance workflow, profile/governance identity, Tone Review and Combined Review including limits (advisory only, sampling, consent, no external fact verification, no automatic rewrite).
- **Steps.** Run `npm run verify` and the full graph. Check README, ROADMAP, architecture and onboarding language against §Product identity and D24–D30: no unsupported implementation claims, no external fact-checking promise, no universal score/certification and no implication that a synthetic test proves professional-domain accuracy. Produce the final report with the §0.3 template per phase and a list of every item still requiring a human: Word-host matrix, live-model benchmark and calibration, owner-annotated corpus, real-document timing.
- **Gate.** The release gate for the Word host remains open; this plan never marks it passed.
- **Commit.** `docs(docs): update roadmap, state and changelog for the three engines`

---

## 7. Appendices

### 7.1 Batch order and dependencies

```text
B0.1 ─┬─ B0.2
      ├─ B0.3 ───────────────┐
      └─ B1.1 ─┬─ B1.2 ─ B2.1 ─ [B2.2 if approved] ─ B2.3 ─ B2.4 … B2.11 ─ B2.12 ─ B2.13 ─ B2.14
               ├─ B1.3 ─ B1.5 ─ B3.1 ─ B3.2
               │                 └──── B3.3 ─ B3.4 ─ B3.5 ─ B3.6 ─ B3.7 ─ B3.8 ─ B3.9 ─ B3.10 ─ B3.11 ─ B3.12 ─ B3.13 ─ B3.14
               └─ B1.4 ───────────────────────────────┘ (consent is needed by B3.6 and B3.12)
B0.1 ─ B4.1 ─ B4.2 (needs B2.8; B2.2 only if ADR-0154 spelling work is approved) ─ B4.3 ─ B4.4 ─ B4.5 ─ [B4.6 ─ B4.7 ─ B4.8 if gaps] ─ B4.9
B3.9 + B2.14 + B4.9 ─ B5.1 ─ B5.2 ─ B5.3 ─ B5.4
B5.4 ─ B6.1 ─ B6.2 ─ [B6.3] ─ B6.4 ─ B6.5
```

Phases 2, 3 and 4 may be implemented in any interleaving that respects the arrows; the recommended order is B0 → B1 → B2 → B3 → B4 → B5 → B6. Each batch leaves the repository releasable: no batch leaves a failing test, a dangling import or an unreachable setting.

### 7.2 Definition of done (whole plan)

1. Every batch's gate met and `npm run verify` green on the final commit.
2. `npm run size:check` green; no new file over its cap; no baselined file grown beyond a declared wiring edit. Any baseline-growth exception must name the exact path, measured before/after line counts, reason, and expiry/removal batch; a global or wildcard `--allow-growth` bypass is forbidden.
3. Every §2.4 performance budget met and recorded; initial task-pane bundle within the 720 KiB cap; tone, structure and combined code only in lazy chunks.
4. Privacy gates proven by tests (B6.4); no document text persisted or logged.
5. The coverage matrix lists every S, T and X subcategory with a true status, a justification and a test reference; no category is described as implemented without a test.
6. No `FindingKind` added; tone findings never produce a `ChangePlan` change; no write path other than the existing revision adapter.
7. Documentation current: ADR-0159, ADR-0160, revised ADR-0154 (if owner approved), architecture, privacy, project state, roadmap, changelog, tone engine, benchmarks, perf baselines.
8. Product identity is preserved: there is one canonical `StyleProfile`, one `GovernanceProfile` envelope and one `ResolvedPolicy` per run; each review result is bound to the captured document revision and profile/governance provenance; no duplicate profile or terminology source is introduced. README and ROADMAP use the same product promise and do not claim unverified capability.
9. Style: every convention family shows the document's dominant form, its share and the resolved profile expectation; governance rules supply severity/scope/protection/auto-fix policy; a profile conflict is presented as a decision with the available resolutions; every proposed correction is exact, previewed and user-approved. Tone: every issue is a plain-language review item with side-by-side passages, why it matters and reflective prompts, never an executable edit. Substance: nothing is presented as a conflict without passing the evidence and value gates and the confirmation pass; each finding shows what it was compared with, and a human decision is requested wherever the report cannot establish which statement is correct.
10. Combined Review presents per-engine reports, status and coverage; links related evidence without suppressing or merging issues; it has no universal quality score, aggregate confidence, pass/fail certification or external-truth claim. Substance is explicitly described as internal coherence review of the supplied material.
11. The author remains in control: no engine mutates Word outside the existing revision adapter path; every change is previewed and approved; unresolved substantive conflicts remain decisions, not edits.
12. Open evidence gates reported plainly: Word host, live model, owner-annotated corpus, real-document timing.

### 7.3 Risk register

| Risk | Mitigation in this plan |
| --- | --- |
| Variant lexicon false positives | Closed stem lists with admission criteria; exemptions; majority/tie rules; proposed corrections only where the adapter renders exactly, with a preview and an explicit user choice; `internalConsistency` and `enforceLocale` toggles |
| Tone model output unreliable or injected | Zod + tolerant parsing; verbatim-excerpt validation; adjudication stage; data-delimited prompts; tests with injection and malformed output; advisory-only findings |
| Latency of model calls | Bounded concurrency, batch budget, cache, sampling with disclosure, capped adjudication, local computation of everything measurable |
| Uncalibrated thresholds mistaken for truth | `UNCALIBRATED` constants listed in every report; qualitative confidence; B6.1 harness; no calibrated claim without results |
| Oversized files grow further | Size guard with ratchet baseline; wiring-only edits in baselined files |
| Bundle budget | Lazy chunks; bytes reported in each UI batch; cap check in `build:check` |
| Persisted-state growth | Profile additions are booleans and short arrays; lexicons in code; no tone data persisted |
| Duplicate or conflicting findings across engines | Ownership matrix; C1/C6 guards; disjoint lexicons; related links without suppression |
| Proposed style corrections change meaning | Exact-render adapters with round-trip property tests; manual list for anything else; previews; no preselected resolution; existing reviewed-apply flow |
| Substance false conflicts | Evidence and value gates, distinct-provider/model corroboration (not statistically independent), verdict classes with a collapsed *Possible conflict* list, trap fixtures, conflict precision as the headline calibration metric |
| Plain-language text drifts from meaning or reintroduces jargon | Templates by dimension and direction, validation of model-supplied wording, banned-term tests over every primary string |
| Hidden dependence on unverified host behaviour | Word-host evidence gate stays open; no host claim without host evidence |
| Profile / governance drift | Verify the existing `StyleProfile` → `GovernanceProfile` → `ResolvedPolicy` path in B0.1; use one resolved run snapshot; add tests proving governance pins and provenance survive each baseline mode |
| False document-assurance claim | No universal score/certification; state that Substance checks internal coherence, not external truth; show coverage and uncertainty in every engine |
| Product drifts into generic AI writing | D24/D30 non-goals; Tone stays advisory; only existing reviewed Word mutation path may apply supported changes |
| Professional-domain overclaim | Separate synthetic tests from owner-annotated/live-model evidence; stratify calibration by document context; do not infer external factual correctness |

### 7.4 Command reference

```text
npm run typecheck                          typecheck
npx eslint <paths> --max-warnings 0       lint changed paths
npx vitest run <paths>                    run selected tests
npm run size:check                        file-size guard (B0.2)
npm run docs:validate                     documentation links
npm run skills:validate                   skill parity (.cline / .roo)
npm run test:coverage                     coverage gate (80%)
npm run build:check                        build and artifact budgets (runs build)
npm run verify                            full verification graph
TF_CALIBRATE=1 npx vitest run tests/unit/analysis/calibration   calibration results (B6.1)
TF_PERF=skip                              local-only opt-out of perf guards
```
