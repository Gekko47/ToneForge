# Section 15 Review and Completion Plan

> **Scope:** [`plans/toneforge-modern-ux-provider-consistency-implementation-plan.md`](./toneforge-modern-ux-provider-consistency-implementation-plan.md:647) §15 only. Section 15 is an addendum that
> continues the cross-surface UX pass; it explicitly does **not** close Phases 0–6,
> claim Word-host evidence, or supersede [`ROADMAP.md`](../ROADMAP.md).
>
> **Evidence rule:** every status below cites a file and line in the working tree. A
> jsdom assertion is not host evidence, and a green automated graph is not a release.

## 1. Method, and one limitation

### 1.1 What was reviewed

- Section 15 in full (§15.1 completed work, §15.2 remaining work, §15.3 resume
  snapshot) in the context of §1 objectives, §2 non-negotiable constraints, §12
  cross-phase rules, and §13 cleanup.
- The working tree for every surface named in §15.2's audit table.

### 1.2 Limitation — no `git status` / `git diff` was possible

This architect session exposes **no shell tool**, so `git status`, `git diff`,
`git diff --cached`, and `git diff --check` could not be run. The review therefore
describes the **working-tree contents**, which is what a diff would ultimately
describe, but it cannot distinguish staged from unstaged hunks, and it cannot
prove which of these files are uncommitted versus already committed.

Before any implementation starts, run:

```text
git status --porcelain=v1
git diff --stat
git diff --cached --stat
```

and reconcile those paths against §3 of this document. If a file cited here is
already committed, the finding still stands but is a _pre-existing_ defect rather
than part of the uncommitted continuation.

## 2. Section 15 distilled

### 2.1 Core objectives

1. Finish a **verified** cross-surface UX pass — verified meaning compared against
   [`docs/ux-state-matrix.md`](../docs/ux-state-matrix.md), not "looks better".
2. Make every state answer four questions in the first viewport: **where am I, what
   is the primary action, what blocks it, where do I fix it**.
3. Remove duplication while preserving every safety-critical disclosure (consent
   scope, data scope, coverage, unsupported host, refusal, mutation).
4. Keep the architecture fixed: Fluent UI 9, current shared shell/primitives, no
   blanket `taskpane.css` / `--tf-*` migration, no routing or domain refactor.

### 2.2 Intended behaviour changes

| #   | Behaviour change                                                                                                | Explicit in §15   |
| --- | --------------------------------------------------------------------------------------------------------------- | ----------------- |
| 1   | Home renders only unmet setup items, each naming its real blocker and destination                               | §15.1.1           |
| 2   | "Identify" and "import" are separate acts; import writes a **draft**, publish activates                         | §15.1.2           |
| 3   | Disconnect asks first; Cancel is a no-op; the irreversible consequence is in the dialog                         | §15.1.3           |
| 4   | Header markers stay labelled and take a full row at narrow widths                                               | §15.1.4           |
| 5   | Every non-Home route renders its own page h1 and active nav item                                                | §15.1.5           |
| 6   | Deterministic profile first save creates and activates; dirty edits are guarded before Reset/Restore/Switch/New | §15.1.6           |
| 7   | One statement per fact: no duplicate banner, no duplicate no-profile copy                                       | §15.1.7           |
| 8   | Visible text, not `title`, carries task-critical meaning                                                        | §15.2 copy rule 2 |

### 2.3 Architectural approach (§15.2 copy rules, §2 constraints)

- Presentation-only edits. Consent flags, coverage gates, mutation path, and
  provider secrecy are untouched.
- Explanations already have one canonical owner: [`src/taskpane/semantic/gates.ts`](../src/taskpane/semantic/gates.ts:33)
  (`blocker` + `remedy` per action) and [`src/taskpane/troubleshooting/checks.ts`](../src/taskpane/troubleshooting/checks.ts)
  (pure registry). New visible reasons must reuse that shape rather than inventing
  a second vocabulary.
- One live region per page (ADR-0062). Any new explanation is **static text**, not
  a new `role="status"`.
- Native `title` is legal only as _supplemental_ detail.

### 2.4 Acceptance criteria — explicit

| ID  | Criterion                                                                                                                                                                         | Source            |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------- |
| E1  | Each of the ten surfaces has a recorded audit: goal, primary action, prerequisite, consequence, remedy, feedback, return route                                                    | §15.2 audit table |
| E2  | Labels are concise; helper text gives one instruction; success says what changed; errors say cause + next action                                                                  | rule 1            |
| E3  | No `title` is the **only** source of a label, disabled reason, consent/scope disclosure, feedback, or touch interaction                                                           | rule 2            |
| E4  | Distinct blockers (provider missing, role unbound, semantic consent, consistency consent) are not merged into one message                                                         | rule 3            |
| E5  | First viewport holds purpose, state, primary action, blocker; history/diagnostics stay behind current Fluent disclosures                                                          | rule 4            |
| E6  | Stay on Fluent UI 9 and current primitives; no blanket CSS migration or routing/domain refactor                                                                                   | rule 5            |
| E7  | `docs/ux-state-matrix.md` updated when a state/action contract changes; `docs/accessibility.md` only for a new markup/keyboard contract                                           | docs 1            |
| E8  | Focused behaviour tests alongside owning components; assert transitions and accessibility, not snapshots                                                                          | docs 2            |
| E9  | Targeted tests → `typecheck` → `lint` → `format` → `docs:validate` → `git diff --check`                                                                                           | docs 3            |
| E10 | `npm run verify` green after the final edit; `word-host-evidence` remains pending                                                                                                 | docs 4            |
| E11 | Manual Word Desktop + web checklist executed at 320–480 px and wider, keyboard, screen reader, light/dark/system, forced colours; recorded as PASS/FAIL/NOT RUN with host/version | docs 5            |

### 2.5 Acceptance criteria — implicit

| ID  | Criterion                                                                            | Why it is implied                         |
| --- | ------------------------------------------------------------------------------------ | ----------------------------------------- |
| I1  | Exactly one live region per page after every copy edit                               | ADR-0062 + §2 Office/UI constraints       |
| I2  | Exactly one `<h1>` per page                                                          | existing shell contract; §15 route parity |
| I3  | Disabled controls state the reason **adjacently** — the matrix already promises this | matrix rows 44, 47, 48                    |
| I4  | No new provider secret or consent flag enters state                                  | §2 rules 9, 10; ADR-0049/0050             |
| I5  | No UI import of `word/revisionAdapter`                                               | §2 rule 5; eslint scope                   |
| I6  | Coverage thresholds unchanged; the Tabster teardown errors are fixed, not suppressed | §15.3 last paragraph                      |
| I7  | §15.3's resume snapshot is updated as each surface completes                         | §15.2 docs 1, §15.3                       |
| I8  | Deterministic-purity and Office-boundary rules still pass                            | §2 rules 1, 7                             |

## 3. Requirement-by-requirement mapping

### 3.1 §15.1 — claimed complete

| Item                          | Status                                                          | Evidence                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | Gap                                                                                                                                                                                                                                |
| ----------------------------- | --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1 Home prerequisites          | **Fully implemented**                                           | [`Home.tsx`](../src/taskpane/pages/Home.tsx:225) renders the card only when `!state.setup.complete` and filters `.filter((item) => !item.ready)` (line 231); blocker text at line 239; destination at 247. [`setupStatus.ts`](../src/taskpane/setupStatus.ts:87) builds one item per blocker with `blocked` + `destination` + `control`.                                                                                                                                                                                                                                              | None found.                                                                                                                                                                                                                        |
| 2 Semantic import naming      | **Implemented at copy level; behaviour unverified**             | [`SelectedTextStyle.tsx`](../src/taskpane/components/semantic/SelectedTextStyle.tsx:452) reads `Import identified style`; [`SemanticStyle.tsx`](../src/taskpane/pages/SemanticStyle.tsx:45) docblock states import creates a draft and publish activates.                                                                                                                                                                                                                                                                                                                             | The import handler and its post-import message were not read; confirm it never calls `setActiveSemanticProfile`.                                                                                                                   |
| 3 Provider disconnect confirm | **Fully implemented**                                           | [`LlmConnectionSettings.tsx`](../src/taskpane/components/LlmConnectionSettings.tsx:121) `confirmDisconnect` awaits `confirm`, then `if (confirmed) handleDisconnect(role)`; the shared-connection rule is preserved at lines 92-98. [`OpenRouterConnectionSettings.tsx`](../src/taskpane/components/OpenRouterConnectionSettings.tsx:153) mirrors it, including `if (!confirmed) return` and the irreversible-consequence sentence at 158-159.                                                                                                                                        | None found.                                                                                                                                                                                                                        |
| 4 Narrow-pane header          | **Implemented in code; documentation inside the file is stale** | Marker gets a full row at 370px: [`PaneHeader.tsx`](../src/taskpane/shell/PaneHeader.tsx:112) `"@container (max-width: 370px)": { flexBasis: "100%" }`; the label is pinned, not hidden: line 131 `flexShrink: 0`. But the docblock at lines 199-202 still says "the labels hide entirely".                                                                                                                                                                                                                                                                                           | Fix the docblock (see D1).                                                                                                                                                                                                         |
| 5 Route parity                | **Fully implemented**                                           | [`PaneRouterProfileResolution.test.tsx`](../tests/unit/taskpane/pages/PaneRouterProfileResolution.test.tsx:7) imports `TASKPANE_DESTINATIONS` and asserts h1 + active nav per route; first-run coverage lives in `PaneRouterNoProfile.test.tsx`.                                                                                                                                                                                                                                                                                                                                      | None found.                                                                                                                                                                                                                        |
| 6 Profile lifecycle           | **Fully implemented**                                           | One guard: [`ProfileEditor.tsx`](../src/taskpane/components/ProfileEditor.tsx:302) `confirmDiscardChanges`; called before reset (381), new profile (394), select (415-421), restore (438). First-save and dirty notices at 551-565. Saved-profile dropdown lists persisted `profiles` only (570-584).                                                                                                                                                                                                                                                                                 | None found.                                                                                                                                                                                                                        |
| 7 Duplicate/misleading copy   | **Mostly implemented; two duplications remain**                 | Consent scopes are separate and explicit: [`RedactionSettingsSection.tsx`](../src/taskpane/components/RedactionSettingsSection.tsx:28) ("selected writing" vs "whole document"), [`AiReviewSection.tsx`](../src/taskpane/components/AiReviewSection.tsx:124), [`semantic/gates.ts`](../src/taskpane/semantic/gates.ts:89); Governance remedy at [`GovernancePolicy.tsx`](../src/taskpane/pages/GovernancePolicy.tsx:52); the general LLM page banner is gone because [`LlmSettings.tsx`](../src/taskpane/pages/LlmSettings.tsx:21) is only a breadcrumb plus `LlmConnectionSettings`. | (a) Home repeats the same two profile facts twice — `profileLabel` on the cards (lines 128, 148) **and** the "Active styles" section (200-223). (b) `DebuggingPanel` still restates blockers that the owning page states (see D5). |
| 8 Documentation               | **Fully implemented**                                           | Deterministic profile states at [`ux-state-matrix.md`](../docs/ux-state-matrix.md:61); semantic states at 80-105; pending checklist at [`manual-verification.md`](../docs/manual-verification.md:273) with an explicit "No Word-host evidence has been collected" at 275 and the disclaimer at 313.                                                                                                                                                                                                                                                                                   | The matrix now overstates the overlay contract (see D2).                                                                                                                                                                           |

### 3.2 §15.2 — remaining work

| §15.2 item                                     | Status                                         | Evidence / detail                                                                                                                                                                                                                                                                                                                                                                                         |
| ---------------------------------------------- | ---------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Route-by-route audit (ten surfaces)            | **Not started as a recorded artefact**         | No audit table exists in `docs/`. The findings below are a partial Deterministic Review audit, which §15.3 names as the next action.                                                                                                                                                                                                                                                                      |
| Home audit                                     | **Partial**                                    | Three `ReviewModeCard`s + "Active styles" + setup card is a tall first viewport; the "Active styles" duplication is verified (D6).                                                                                                                                                                                                                                                                        |
| Deterministic Review audit                     | **Partial — one contract violation found**     | Disabled Accept/Accept-all explain themselves only through native `title` (D2). Matrix rows 41-42 still name a `Review` action the overlay no longer has (D3).                                                                                                                                                                                                                                            |
| Semantic Review audit                          | **Not started**                                | Gate vocabulary is already canonical and visible ([`SemanticReviewScope.tsx`](../src/taskpane/components/semantic/SemanticReviewScope.tsx:119) renders `reviewGate.blocker` + remedy), tracked-change feedback at [`SemanticReview.tsx`](../src/taskpane/pages/SemanticReview.tsx:608), Keep-original parity at 869. Audit still needs scope/warning/consent copy comparison against matrix rows 113-123. |
| Consistency Review audit                       | **Not started**                                | Preflight already carries scope, model fallibility, skipped bound, redaction list, storage note, and "Nothing in your document is changed by this review." ([`ConsistencyReviewPreflight.tsx`](../src/taskpane/components/ConsistencyReviewPreflight.tsx:68)); the consent re-check at send time is documented at [`ConsistencyReview.tsx`](../src/taskpane/pages/ConsistencyReview.tsx:60).              |
| Deterministic Style audit                      | **Not started**                                | Lifecycle guard is done; first-viewport density, field/helper verbosity, and revision list at narrow widths are unaudited.                                                                                                                                                                                                                                                                                |
| Semantic Style audit                           | **Not started**                                | Sample refusal/quality acknowledgement, editor density, provenance, inactive state, delete confirmation unaudited.                                                                                                                                                                                                                                                                                        |
| Governance audit                               | **Partial — tooltip-only explanations found**  | See D4.                                                                                                                                                                                                                                                                                                                                                                                                   |
| LLM Settings audit                             | **Partial**                                    | The duplicate general banner is gone; connecting/loading/empty/stale/error/disconnect states and screen height unaudited.                                                                                                                                                                                                                                                                                 |
| General Settings audit                         | **Not started**                                | `SettingsSectionCard` claims one live region per card and save isolation; the audit itself is unrecorded.                                                                                                                                                                                                                                                                                                 |
| Troubleshooting audit                          | **Not started**                                | Registry shape is right; ordering, empty state, and duplicate-awareness unaudited (D5).                                                                                                                                                                                                                                                                                                                   |
| Copy rule 1 (concise labels)                   | **Mostly met**                                 | No systematic violations found in the files read.                                                                                                                                                                                                                                                                                                                                                         |
| Copy rule 2 (no title-only meaning)            | **Violated in three components**               | D2, D4, D7.                                                                                                                                                                                                                                                                                                                                                                                               |
| Copy rule 3 (do not merge distinct blockers)   | **Met**                                        | Distinct strings in `gates.ts`, `setupStatus.ts`, `checks.ts`.                                                                                                                                                                                                                                                                                                                                            |
| Copy rule 4 (first viewport)                   | **Partially met**                              | Home duplication (D6).                                                                                                                                                                                                                                                                                                                                                                                    |
| Copy rule 5 (no blanket CSS/routing migration) | **Met**                                        | Edits are component-scoped; `taskpane.css` untouched by this pass as far as the tree shows.                                                                                                                                                                                                                                                                                                               |
| Docs 1 (matrix/accessibility)                  | **Pending**                                    | Matrix needs the overlay row corrected; a visible disabled reason makes the "adjacent-disabled-reason" rule explicit in `docs/accessibility.md`.                                                                                                                                                                                                                                                          |
| Docs 2 (focused tests)                         | **Scaffolding exists; new assertions missing** | All named targets exist: `PaneRouterNoProfile`, `PaneRouterProfileResolution`, `SemanticStyle`, `activeGovernance`, `ProfileEditor`, `ProfileRecordSection`, `LlmConnectionSettings`, `AiReviewSection`, `OpenRouterConnectionSettings`, `ModelPicker`, `paneHeader`, `paneHeaderSizing`, `AppHeader`, `responsive`. None assert a **visible** disabled reason.                                           |
| Docs 3 (static checks)                         | **Not run in this review**                     | No shell.                                                                                                                                                                                                                                                                                                                                                                                                 |
| Docs 4 (`npm run verify`)                      | **Known red at `coverage`**                    | §15.3 reports two post-teardown `ReferenceError: Node is not defined` callbacks from `findingsAndPending.test.tsx` and `PaneRouterProfileResolution.test.tsx`. Root-cause hypothesis and fix in D8.                                                                                                                                                                                                       |
| Docs 5 (manual host evidence)                  | **Not run**                                    | Correctly recorded as pending. Do not claim otherwise.                                                                                                                                                                                                                                                                                                                                                    |

## 4. Apparent design intentions behind the partial work

1. **Extract state, keep components presentational.** `homeState.ts`, `headerMarkers.ts`,
   `semantic/gates.ts`, and `troubleshooting/checks.ts` are pure mappers with the
   component as a projection. New copy should follow that shape so it stays
   testable without a host.
2. **One owner per fact.** `PaneHeader` refuses a `tone` prop because `StatusBadge`
   derives it (line 155-159 comment); `setupStatus` injects `providerUsable`
   rather than re-deriving it (line 78-82); `DebuggingPanel` receives the
   consistency report instead of reading it again (line 76-83). The visible-reason
   work must therefore put the reason in **one** place and pass it down.
3. **Truthful coverage over completeness.** Home's cards never claim more than the
   observer's phase (`homeState.ts:50-56`), and the setup module's rule 1 says a
   warning is not a capability grant (`setupStatus.ts:14-17`). Copy edits must not
   soften that.
4. **Lifecycle is explicit and guarded.** Deterministic: first save creates and
   activates, dirty edits are confirmed. Semantic: identify → import as draft →
   publish to activate. The uncommitted continuation appears to have finished the
   deterministic half and only started the semantic half.
5. **The tooltip habit is residual, not deliberate.** The three `title`-only
   explanations sit in older surfaces (overlay, governance, revision list) that
   predate the `gates.ts` pattern; the newer semantic pages already render the
   blocker visibly. This reads as unfinished migration, not a competing design.

## 5. Deviations, missing edge cases, inconsistencies, risks

### D1 — `PaneHeader` docblock contradicts its own styles

[`PaneHeader.tsx`](../src/taskpane/shell/PaneHeader.tsx:199) says "Below about 370px of strip width the labels hide
entirely". The implementation keeps labels visible and gives each marker a full
row (lines 112-114, 131). §15.1.4 and the manual checklist ("header marker
categories remain visible") describe the implementation, so the comment is the
outlier. **Risk:** the next reader "fixes" the styles to match the comment and
regresses the surface.

### D2 — Disabled Accept has no visible reason (contract violation)

[`FindingDetailOverlay.tsx`](../src/taskpane/components/FindingDetailOverlay.tsx:51) documents `acceptDisabledReason` as "shown as a tooltip",
and lines 194-207 pass it only to `title` on a **disabled** button. Disabled
buttons are not keyboard-focusable in Word's WebView2 and `title` is not reliably
announced, so the reason is effectively absent at exactly the moment the user
needs it. [`Dashboard.tsx`](../src/taskpane/shell/PaneRouter.tsx:2034) supplies the three reasons, and the page also renders a
`role="status"` paragraph for remaining scopes (line 2140) — but that paragraph is
**behind the overlay**, so it does not satisfy adjacency. The matrix promises
"Accept and Accept all are disabled with the reason" (row 48).
**Edge cases:** the `refreshingAfterApply` reason is transient; a static paragraph
must not announce itself on every refresh, and must not become a second live
region (I1).

### D3 — Matrix rows still describe a removed `Review` action

Matrix rows 41-42 list "Review" and "Go to text" for the finding card/overlay,
while the overlay's actions are Accept, Accept all of this type, Skip, Ignore
([`FindingDetailOverlay.tsx`](../src/taskpane/components/FindingDetailOverlay.tsx:11)) and row 47 already documents "Accept writes immediately (ADR-0141)".
Rows 41-42 were not updated with row 47. **Risk:** the audit records a mismatch
against a document that is itself wrong, so "edit only verified mismatches"
cannot be applied safely.

### D4 — Governance explains safety-critical choices only on hover

[`GovernancePolicySection.tsx`](../src/taskpane/components/GovernancePolicySection.tsx:552) renders each protection flag with `title={flag.detail}`,
and the section intro at 548-551 says "the two marked as safety-critical ask
first" — but nothing on the rows is visibly _marked_, so the sentence points at a
marker the user cannot see. Mandatory-scope checkboxes at 609-636 have the same
problem, and worse: they are `disabled` when out of scope, so the `title` cannot
be hovered or focused at all. This is a copy-rule-2 violation **and** an
information-loss risk: unchecking a safety-critical protection is a deliberate,
consequential act.

### D5 — Troubleshooting may duplicate, not distinguish

[`DebuggingPanel.tsx`](../src/taskpane/components/DebuggingPanel.tsx:73) receives `plannedCount` / `reviewedCount` "so the Apply blocker can be
reported here too", while the review page already states the same blocker.
§15.2 explicitly asks whether duplicates "add distinct information". **Risk:**
copy drift between two surfaces stating one fact, which is the failure the
`checks.ts` registry exists to prevent.

### D6 — Home repeats the profile facts

`profileLabel` is already on the deterministic and semantic cards
([`Home.tsx`](../src/taskpane/pages/Home.tsx:128), line 148); the "Active styles" section at 200-223 repeats the same two
name+revision strings. **Risk:** two renderings of one fact at different times, and
a first viewport that pushes the setup card below the fold at 320 px.

### D7 — Disabled Recall explains itself only on hover

[`ProfileRecordSection.tsx`](../src/taskpane/components/ProfileRecordSection.tsx:244) disables Recall for the current draft and explains it in
`title` (248-252). Low consequence, but it is the same pattern as D2 and D4 and
should not survive a rule-2 pass.

### D8 — The `coverage` stage failure is a teardown defect, not an assertion failure

[`tests/setup.ts`](../tests/setup.ts:30) flushes one macrotask tick after each test, with a comment naming React's
`setImmediate`. `vitest.config.ts` does **not** set `globals: true`
([`vitest.config.ts`](../vitest.config.ts:7)), so `@testing-library/react`'s
auto-cleanup does not register, and most taskpane suites never call `cleanup`
explicitly — `findingsAndPending.test.tsx` and `PaneRouterProfileResolution.test.tsx`
are two of them. Both mount the components that create Tabster instances
(`PendingChanges` and `ProfileEditor` both call `useConfirmDialog`, which renders
a Fluent `Dialog` unconditionally: [`ConfirmDialog.tsx`](../src/taskpane/components/common/ConfirmDialog.tsx:66)), and
`PaneRouterProfileResolution` mounts every route. Nothing unmounts before the
environment is destroyed, so Tabster's pending callback reads `Node` after
teardown.
**Risk of the wrong fix:** bumping the tick, silencing unhandled errors, or
lowering thresholds hides a real leak and is forbidden by §15.3.

### D9 — Audit artefact is missing

§15.2's first instruction is to _record_ goal/action/prerequisite/consequence/
remedy/feedback/return for every state. No such table exists, so "compare the live
UI with `ux-state-matrix.md`" has no durable output and §15.3 cannot be updated
truthfully per surface.

### D10 — Semantic import path is copy-verified only

Importing an identified style must create an **inactive** draft
(`ux-state-matrix.md:100`). The copy is right, but nothing in this review confirms
the handler passes `activate: false`. If it activates, the matrix row and §15.1.2
are both false.

## 6. Sequenced completion plan

```mermaid
flowchart TD
  P0[Phase 0 Baseline and harness fix] --> P1[Phase 1 Deterministic Review]
  P1 --> P2[Phase 2 Semantic Style and Review]
  P2 --> P3[Phase 3 Consistency Review]
  P3 --> P4[Phase 4 Style Governance Settings]
  P4 --> P5[Phase 5 Matrix accessibility audit record]
  P5 --> P6[Phase 6 Full verification and host checklist]
  P0 --> G[Coverage gate green]
  P6 --> H[Word host evidence pending]
```

### Phase 0 — Baseline and test-harness correctness (blocking)

Order matters: fix the harness first, or every later run reports a false red.

1. `tests/setup.ts`
   - Import `cleanup` from `@testing-library/react`.
   - Change the existing `afterEach` to unmount first, then flush:
     `cleanup(); await new Promise((resolve) => setTimeout(resolve, 0));`
     and, if the two suites still report a late callback, add a second tick chained
     after the first. Keep the comment honest about Tabster, not only React.
   - Do **not** enable `globals`, raise thresholds, or add
     `dangerouslyIgnoreUnhandledErrors`.
2. Verify in isolation: `npx vitest run tests/unit/taskpane/components/findingsAndPending.test.tsx`
   and `npx vitest run tests/unit/taskpane/pages/PaneRouterProfileResolution.test.tsx`,
   then `npx vitest run tests/unit/taskpane`, then `npm run test:coverage`.
3. If the leak persists, narrow it to the specific overlay: assert that no
   `Drawer`/`Dialog` is left open at the end of the offending tests, and fix the
   test that leaves it open rather than the global harness.

### Phase 1 — Deterministic Review

1. `src/taskpane/reviewGate.ts` — add one pure function, e.g.
   `acceptBlockerReason(input): string | null`, owning the three reason strings
   currently inlined at `Dashboard.tsx:2034-2042`. Reuse the gate shape the repo
   already uses (`allowed` + sentence). No new module.
2. `src/taskpane/components/FindingDetailOverlay.tsx`
   - Render the reason as visible `<p className="tf-sub">` above
     `.tf-finding-overlay-actions` when `acceptDisabled` and the reason is non-null.
   - Keep `title` as supplemental only; update the prop docstring.
   - No `role="status"`: the overlay already has `applyNote` as its live region.
3. `src/taskpane/shell/PaneRouter.tsx`
   - Call the new helper instead of the inline ternary.
   - Decide the duplicate-announcement question explicitly: the page-level
     `role="status"` at 2140 stays (it is the page's state); the overlay paragraph
     is static text. Add a comment recording that decision.
4. `src/taskpane/shell/PaneHeader.tsx` — correct the docblock at 199-202 to match
   the implemented narrow-width behaviour (D1).
5. `src/taskpane/pages/Home.tsx` — remove the "Active styles" section (200-223) or
   replace it with content the cards do not already show (D6). Prefer deletion:
   `profileLabel` already carries name + revision on both cards.
6. `src/taskpane/components/CoverageBanner.tsx`, `FindingTypeList.tsx`,
   `PendingChanges.tsx`, `FindingDetail.tsx`, `ReviewWithoutProfile.tsx` — read-only
   comparison pass against matrix rows 38-59; edit only verified mismatches.

### Phase 2 — Semantic Style and Semantic Review

1. `src/taskpane/pages/SemanticStyle.tsx` — confirm the import handler creates an
   inactive draft (D10); if it activates, fix it in the handler and re-state the
   draft/inactive note. Verify no-profile, deleted-profile, and post-import states.
2. `src/taskpane/components/SemanticProfilePicker.tsx` — deletion confirmation and
   row naming (already correct at 90-99) compared against matrix rows 98-105.
3. `src/taskpane/components/semantic/*.tsx` — sample refusal, quality
   acknowledgement, identification preview, preservation summary copy.
4. `src/taskpane/pages/SemanticReview.tsx` — compare against matrix rows 113-123;
   the gate already renders blockers visibly, so this is a copy/density pass only.

### Phase 3 — Consistency Review

1. `src/taskpane/components/ConsistencyReviewPreflight.tsx` — verify the preflight
   remains the last consent point and that no dense paragraph is shortened in a way
   that drops scope, model fallibility, skipped bound, redaction, or storage.
2. `src/taskpane/components/ConsistencyReviewProgress.tsx` and
   `ConsistencyReviewResults.tsx` — cancellation and skipped-comparison copy.
3. No behaviour change: the double consent check (`ConsistencyReview.tsx:60-64`)
   and the per-run redaction opt-out (76-82) stay as they are.

### Phase 4 — Deterministic Style, Governance, Settings, Troubleshooting

1. `src/taskpane/components/GovernancePolicySection.tsx` — make the
   safety-critical marker **visible** (badge or inline sentence) and render the
   protection detail as visible text, not `title`; render the out-of-scope
   mandatory-checkbox reason as visible text, since the control is disabled (D4).
2. `src/taskpane/components/ProfileRecordSection.tsx` — visible reason when Recall
   is disabled (D7), or let the row's existing prose carry it; remove the
   `title`-only path.
3. `src/taskpane/components/ProfileEditor.tsx` — first-viewport density only:
   consider collapsing the revision paragraph and history behind the existing
   disclosure; do not restore a duplicate Typography editor.
4. `src/taskpane/components/LlmConnectionSettings.tsx` / `RoleConnectionCard.tsx` /
   `ModelPicker.tsx` — connecting/loading/empty/stale/error/disconnect states and
   screen height; credentials stay out of ordinary state.
5. `src/taskpane/pages/GeneralSettings.tsx` plus the three section components —
   verify per-section save isolation and committed-versus-draft wording.
6. `src/taskpane/troubleshooting/checks.ts` + `DebuggingPanel.tsx` — remove any
   note that merely repeats an owning page's blocker; keep symptom → cause →
   named remedy ordering (D5).

### Phase 5 — Documentation and the audit record

1. Create `docs/ui-copy-audit.md` (new, small): one row per surface with goal,
   primary action, prerequisite, consequence, visible remedy, feedback, return
   route, and PASS/mismatch. This is §15.2's missing artefact (D9).
2. `docs/ux-state-matrix.md` — correct rows 41-42 to Accept/Skip/Ignore (D3),
   restate row 48 to "reason is visible above the actions", and add any state whose
   contract changed.
3. `docs/accessibility.md` — add one line recording that disabled reasons are
   visible text, not `title`-only, and that the overlay still has one live region.
4. `docs/manual-verification.md` — extend the pending checklist with the overlay
   reason and the governance safety marker at 320–480 px. Keep the "no host
   evidence" statement.
5. `plans/toneforge-modern-ux-provider-consistency-implementation-plan.md` — update
   §15.3 with per-surface status and the new targeted-test counts.

### Phase 6 — Verification

Run in this order, stopping on the first red:

```text
npx vitest run tests/unit/taskpane
npm run typecheck
npm run lint
npm run format
npm run docs:validate
git diff --check
npm run test:coverage
npm run verify
```

Then, and separately, execute the manual Word checklist. `npm run host:matrix`
still reports zero fully passing hosts; that is expected and must not be
restated as a release.

## 7. Tests to add or update

| File                                                                       | Change                            | Asserts                                                                                                                                                                                 |
| -------------------------------------------------------------------------- | --------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `tests/unit/taskpane/components/findingDetailOverlay.test.tsx`             | Add cases                         | With `acceptDisabled`, the reason text is present and visible (not only an attribute); Accept and Accept-all are disabled; the overlay still has exactly one live region (`applyNote`). |
| `tests/unit/taskpane/reviewGate.test.ts`                                   | Add cases for the new pure helper | Each of the three conditions returns its own sentence; precedence is coverage → scopes → refresh; all-null returns `null`.                                                              |
| `tests/unit/taskpane/components/GovernancePolicySection.test.tsx`          | Add cases                         | The safety-critical marker is in the accessible text; a disabled mandatory scope renders its reason as text; toggling a flag still prompts for the two safety-critical ones.            |
| `tests/unit/taskpane/components/ProfileRecordSection.test.tsx`             | Add case                          | Disabled Recall exposes its reason as visible text.                                                                                                                                     |
| `tests/unit/taskpane/pages/PaneRouterProfileResolution.test.tsx`           | Keep route parity; add one case   | The review route renders the coverage/scope blocker text when coverage is incomplete, so the visible-reason contract is covered at page level.                                          |
| `tests/unit/taskpane/shell/paneHeaderSizing.test.tsx`                      | Add case                          | At narrow width every marker label is still in the DOM and each marker occupies its own row — pins §15.1.4 against D1's regression.                                                     |
| `tests/unit/taskpane/pages/homeState.test.ts` + `shell/PaneRouter.test.ts` | Update after D6                   | Home exposes each profile fact once; removing "Active styles" does not change card labels.                                                                                              |
| `tests/unit/taskpane/pages/SemanticStyle.test.tsx`                         | Add case if D10 needs a fix       | Import creates an inactive draft; publish is what activates.                                                                                                                            |
| `tests/unit/taskpane/components/LlmConnectionSettings.test.tsx`            | Keep; extend only if copy changes | Confirm/Cancel disconnect semantics and no credential in state.                                                                                                                         |

Do not add snapshot tests. Do not lower `vitest.config.ts` thresholds. If a new
test needs a host, it is the wrong test.

## 8. Regression protection for the rest of the plan

- **Do not touch** `src/core/domain/`, `src/core/state/`, `src/ai/`, `src/word/`, or
  `src/reformat/`. §15 is presentation-only; a diff landing there is out of scope
  and needs its own justification.
- **Keep the invariants** the architecture tests already pin: one taskpane
  ([`oneTaskpane.test.ts`](../tests/unit/architecture/oneTaskpane.test.ts)), module boundaries
  ([`moduleBoundaries.test.ts`](../tests/unit/architecture/moduleBoundaries.test.ts)), disclosure guards
  ([`disclosureGuards.test.ts`](../tests/unit/architecture/disclosureGuards.test.ts)), and one h1
  ([`singleH1.test.tsx`](../tests/unit/taskpane/singleH1.test.tsx)).
- **One live region per page** after every edit; a new static explanation must not
  become `role="status"`.
- **Keep the gate vocabulary single-sourced.** If a reason string is needed on two
  surfaces, it moves into a pure mapper (`reviewGate.ts`, `gates.ts`, `checks.ts`),
  never into two components.
- **No `title` as the only carrier** of meaning: grep `title={` under
  `src/taskpane` before the final gate and re-justify every remaining hit.
- **Do not claim the pass is complete.** §15.3 stays "manual evidence pending"
  until the Word checklist is recorded.
