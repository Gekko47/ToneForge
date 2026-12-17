# Taskpane Modern UX Refactor — Audit, Design Language, and Sequenced Plan

Status: implemented through Phase 8 item 1, with the final documentation pass
landed. Phases 0–7 are landed, including the naming cleanup, copy compaction,
action-placement sweep and Home hub; Phase 8's review document is written while
its schema changes remain gated on explicit acceptance. Still open: the legacy
`.tf-*` CSS migration is mid-flight and guarded, manual pixel/zoom/keyboard/
screen-reader/Word-host verification remains a human gate, and Phase 8's
decision gate is open. The refactor baseline was `255 test files / 3,515 tests`;
the current tree has **265 test files / 155 Markdown files** (the Markdown count
`npm run docs:validate` reports). A green automated run is not a release:
`word-host-evidence` remains pending (ADR-0051) with zero fully passing hosts in
`npm run host:matrix`. Every phase below must leave the graph green.

Priority order comes from the brief and its follow-ups: **align the names first**
(so every later diff lands on final file names), then **reduce and sharpen copy**,
then the primitives that make the reduction stick, then flow and routing.

---

## 1. What the brief asks for

Sections 1–2 are the pre-refactor audit snapshot. Every phase in §5 records what
landed, what was re-scoped, and what is superseded; the verdicts below are
audit-time wording, not a claim that those gaps remain.

| #   | Ask                                                                                                                          | Current verdict                                                                                                                                                         |
| --- | ---------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A   | Re-audit and refactor the whole pane for a narrow, dense surface                                                             | Partly done across Sections 1-15; `taskpane.css` is still a parallel design system                                                                                      |
| A2  | **Every file and function name must say what it is**                                                                         | **Not true today:** `Dashboard.tsx` is the router, both shell branches, and the review page; `LlmConnectionSettings` is the LLM page body; two competing "header" names |
| B   | Governance: no long inline paragraphs for out-of-scope rows; full explanation in an accessible tooltip plus a detail surface | Not done — nine `<p className="tf-sub">` blocks, one per row                                                                                                            |
| B2  | **Section prose and explanations across every page are too verbose**                                                         | **91 `<p className="tf-sub">` blocks across 35 files**; several run to four or five sentences                                                                           |
| C   | One visual language: section rhythm, dividers, hierarchy; pills with value + tooltip + deep link; secondary detail off-page  | No `Tooltip` or `Popover` is used anywhere; no pill primitive; dividers are ad hoc                                                                                      |
| D   | Deterministic and semantic profile flows share one deliberate stepped pattern                                                | No stepper; the two pages have different shapes                                                                                                                         |
| E   | Unify revision handling to modern practice (draft, autosave, named versions, restore, compare, conflicts)                    | Model already shared; **named versions, autosave and conflict guards are missing**                                                                                      |
| F   | Home as a routing hub with contextual, correct deep links and fresh state                                                    | State is fresh; **the remedy destination is hardcoded**, and the setup card does not name the target control                                                            |
| G   | Action, status and helper grouping on every page; status and cancel above the workspace                                      | The semantic identification area already does this; `GovernancePolicySection` puts its problem bar **below** the fields                                                 |
| H   | Compare interaction, motion, a11y, keyboard, focus, empty/loading/error against leading add-ins                              | Empty/loading/error primitives exist; motion and focus are unverified                                                                                                   |
| I   | Pill and combobox sizing with no unhandled spill                                                                             | Unverified; several flex rows lack `min-width: 0`                                                                                                                       |
| J   | A sketch of a typical pane                                                                                                   | §4                                                                                                                                                                      |

---

## 2. Audit findings with evidence

### 2.1 The visual language question is already decided

ADR-0130 chooses Fluent v9 `tokens.*` + `makeStyles` and states that after
migration `taskpane.css` shrinks to four non-component concerns with "no `--tf-*`
colour ramp". The tree is mid-migration:

- Already `makeStyles` (the shared `Section` primitive was later removed as
  unused, S15-F10): [`PageContainer`](../src/taskpane/shell/PageContainer.tsx:33),
  [`StickyActionBar`](../src/taskpane/components/common/StickyActionBar.tsx:38),
  [`AppShell`](../src/taskpane/shell/AppShell.tsx:39), `Home`,
  `SelectedTextStyle`.
- Still global CSS classes: `taskpane.css` carries **135** `.tf-*` selector lines
  and its own `--tf-*` colour, type and spacing ramp
  ([`taskpane.css:1`](../src/taskpane/taskpane.css:1)).

**Decision:** finish the decided migration rather than author a third system.
This needs no new ADR to begin; the "no new `.tf-*` class" rule stops the parallel
layer growing while components migrate opportunistically. A blanket 120-selector
rewrite is explicitly **out of scope** — it would put the green graph at risk for
no user-visible gain.

### 2.2 The revision model is already unified; the practices are not

Both flows persist one [`ProfileRecord`](../src/core/domain/ProfileRecord.ts:55)
(`kind`, `draft`, `published[]`, `revisions[]`, `activePublishedRevision`,
`nextRevision`) and both render
[`ProfileRecordSection`](../src/taskpane/pages/SemanticStyle.tsx:10), which is
where compare already lives.

Missing against leading implementations:

- **Named versions.** [`PublishedVersionSchema`](../src/core/domain/ProfileRecord.ts:24)
  has `revision`, `at`, `profile` — no label. A user can only say "r7".
- **Autosave.** A draft is written only on explicit save
  ([`updateDraft`](../src/core/domain/ProfileRecord.ts:152)), so a closed pane
  loses edits.
- **Conflict handling.** `saveProfileRecord` is last-write-wins; nothing carries
  the revision it was built from.
- **Shared language.** "Save profile"/"Publish draft" versus "Set its voice"/"publish".

### 2.3 Governance verbosity (the specific defect in the brief)

[`GovernancePolicySection.tsx:609`](../src/taskpane/components/GovernancePolicySection.tsx:609)
renders a full sentence paragraph under **every** out-of-scope mandatory row —
nine rows, nine paragraphs, most identical in shape.

Constraint: a Fluent tooltip needs a hoverable or focusable trigger, and a
**disabled** checkbox is neither. A tooltip alone is unreachable.

**Resolution — updated after the copy pass; the original tooltip/summary
collapse was superseded.** Each protection flag keeps its reason as visible text
in `GovernancePolicySection.tsx`; safety-critical rows carry the inline
`Safety-critical.` sentence in that same paragraph, and the checkbox points at
it with `aria-describedby`. The section thesis is the short registry entry, and
only supplemental rationale may move to a disclosure or tooltip — never the
per-flag reason or the safety marker. The out-of-scope mandatory row likewise
keeps a visible reason naming the scope control to turn back on, wired through
`aria-describedby`; the proposed single-suffix/section-summary tooltip collapse
(which would have turned nine paragraphs into one) is not the current design.

### 2.4 Home's remedy link is structural, not contextual

[`Home.tsx:171`](../src/taskpane/pages/Home.tsx:171) hardcodes
`onNavigate("review")` for the attention line. It is correct today only because
the attention cause is always deterministic staleness
([`homeState.ts:216`](../src/taskpane/pages/homeState.ts:216)); a second cause
would point at the wrong page.

State freshness is **already correct**:
[`Dashboard.tsx:1840`](../src/taskpane/shell/PaneRouter.tsx:1840) recomputes
`HomeState` from `usePersistedState` on every render. That part of the brief is
verification, not a fix.

The setup card never renders [`SetupItem.control`](../src/taskpane/setupStatus.ts:46),
the string that already names the exact target control.

### 2.5 Status placement is inconsistent

`GovernancePolicySection` renders its `problem` and `error` message bars **after**
the fields and before the actions. Every other surface puts status above the
workspace.

### 2.6 Copy volume is the largest defect in the pane

Ninety-one `className="tf-sub"` prose blocks across 35 files. The worst are not
field hints but section theses that explain the product rather than the choice:

| File                                | Line                              | What it does                                                   |
| ----------------------------------- | --------------------------------- | -------------------------------------------------------------- |
| `LearnSemanticStyle.tsx`            | 155                               | Five sentences on what leaves the machine, above the controls  |
| `SemanticProfileEditor.tsx`         | 412                               | Explains semantic-vs-punctuation instead of saying what to set |
| `RedactionSettingsSection.tsx`      | 27                                | Multi-sentence consent essay on the settings page              |
| `TrackedEditingSettingsSection.tsx` | 88                                | Three sentences to say "apply records tracked changes"         |
| `GovernancePolicySection.tsx`       | 469, 477, 609, 635                | Four multi-sentence section theses                             |
| `DeterministicStyleSections.tsx`    | 895, 1003, 1407, 1426, 1441, 1632 | Six two-to-three-sentence notes                                |
| `TerminologyBulkAdd.tsx`            | 128                               | One run-on sentence with a colon rule buried inside it         |

The pattern is consistent: the first clause is the instruction and every clause
after it is rationale. The rationale is worth keeping; it does not belong on the
page.

### 2.7 The names do not match the things

[`shell/PaneRouter.tsx`](../src/taskpane/shell/PaneRouter.tsx:490) is three things
in one 2,100-line file: the pane **router** (lazy-loaded by
[`App.tsx:21`](../src/taskpane/App.tsx:21)), two whole-pane branches
(`PaneShellWithoutProfile` at :520, `PaneShellWithProfile` at :726), and the
Deterministic Review page it renders.

The mismatch is not confined to that file:

| Current name                           | What it actually is                             | Evidence                                                                                                                                             |
| -------------------------------------- | ----------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `shell/PaneRouter.tsx`                 | Router + both shell branches + the review page  | [:490](../src/taskpane/shell/PaneRouter.tsx:490), [:520](../src/taskpane/shell/PaneRouter.tsx:520), [:726](../src/taskpane/shell/PaneRouter.tsx:726) |
| `PaneInitialPage`, `DashboardPage`     | Pane destinations                               | [:139](../src/taskpane/shell/PaneRouter.tsx:139), [:153](../src/taskpane/shell/PaneRouter.tsx:153)                                                   |
| `components/LlmConnectionSettings.tsx` | The **LLM Settings page body**                  | [`LlmSettings.tsx:24`](../src/taskpane/pages/LlmSettings.tsx:24) renders it                                                                          |
| `settings/llmSettingsModel.ts`         | Role labels, fallback options, connection views | Imported by `RoleConnectionCard`, `DecisionFallbackPolicyControl`                                                                                    |
| `shell/AppHeader.tsx`                  | The **app header plus navigation drawer**       | [:27](../src/taskpane/shell/AppHeader.tsx:27); `shell/PaneHeader.tsx` is the page header                                                             |
| `pages/DeterministicStyle.tsx`         | The **Deterministic Style** page                | `ROUTES` labels `profile` as "Deterministic Style" ([`routes.ts:79`](../src/taskpane/routes.ts:79))                                                  |

Blast radius, verified:

- **A negative lint fixture pins the path.**
  [`moduleBoundaries.test.ts:123`](../tests/unit/architecture/moduleBoundaries.test.ts:123)
  asserts that `src/analysis/deterministic` may not import
  `../../taskpane/shell/PaneRouter`. Left unchanged after a rename, the fixture
  would prove nothing about the real module.
- Tests importing the misnamed modules: `singleH1.test.tsx:68`,
  `shell/PaneRouter.test.ts:13`, `PaneRouterAutoScan.test.tsx:98`,
  `PaneRouterNoProfile.test.tsx:44`, `PaneRouterProfileResolution.test.tsx:131`,
  `shell/AppHeader.test.tsx:4`, `components/LlmConnectionSettings.test.tsx:4`,
  `pages/LlmSettings.test.tsx:17`, and two `vi.mock` entries for `pages/DeterministicStyle`.
- **Roughly a hundred documentation links** point at `shell/PaneRouter.tsx`,
  `LlmConnectionSettings.tsx`, `AppHeader.tsx` and `pages/DeterministicStyle.tsx` across
  `ROADMAP.md`, `docs/project-state.md`, `docs/decision-log.md`,
  `docs/stages/**` and `plans/**`. `npm run docs:validate` fails on a dangling
  path, so link migration is part of the rename phase, not an afterthought.
- Doc comments in about fourteen modules say "the Dashboard" when they mean the
  pane or a specific page (`state/announcement.ts`, `findingGroups.ts`,
  `FindingCard.tsx`, `DebuggingPanel.tsx`, `checks.ts`, `batchApproval.ts`,
  `ScanningSettingsSection.tsx`, `providerComposition.ts`, `SemanticReview.tsx`,
  `ConsistencyReview.tsx`, `AppShell.tsx`, `semantic.tsx`, `routes.ts`,
  `ReviewWithoutProfile.tsx`).

---

## 3. Design language to adopt

**Rhythm.** Every page is a `PageContainer` of sections (the shared `Section`
primitive that composed them was later removed as unused, S15-F10). That
primitive owned an optional divider, a heading row (title, one-line summary,
right-aligned actions or pills) and a body. Sections are separated by one
divider, never by arbitrary `margin-top` on cards. Reading stays continuous
because the divider is a rule, not a gap.

**Density.** One visible line per fact. Anything longer than one clause becomes a
tooltip on a named element, a collapsed `DisclosurePanel`, or a detail page. The
first viewport carries purpose, state, primary action and any blocker with its
remedy — nothing else.

**Copy budget.** Enforced, not aspirational:

| Element                | Budget                              | Where the rest goes                                                                                                              |
| ---------------------- | ----------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Page or section thesis | one sentence, **≤ 10 words**        | a disclosure titled "About this section"                                                                                         |
| Field hint             | **≤ 12 words**                      | tooltip on the field label                                                                                                       |
| Refusal or warning     | cause + next action, **≤ 20 words** | linked detail page                                                                                                               |
| Pill value             | **≤ 3 words**                       | `meaning` in the accessible name or hidden description, `impact` as the accessible description; the tooltip is supplemental only |

A section thesis is the _instruction_, not the rationale. "Check what ToneForge
may change" is a thesis; "Checked items are never changed, unchecking one is a
deliberate decision, and four ask first…" is three facts and a rationale.

**Pills.** A pill shows one condensed value and is actionable only when it has
somewhere to go:

- with a destination → a Fluent `Button` (`shape="circular"`) whose inner
  `span` carries the value, inside a `Tooltip` whose content states the impact;
  the accessible name is `value: meaning` and the tooltip is the description;
- without a destination → a plain `ToneBadge` inside a focusable wrapper, with
  `meaning` and `impact` as real (visually hidden) DOM text linked by
  `aria-describedby`, so keyboard and assistive-technology users reach the
  detail without hover;
- a destination with no handler falls back to the read-only shape, so there is
  never a dead pill.

The tooltip is supplemental and is never the only carrier of value, meaning, or
impact.

**Action order.** Primary progression is the only thing in the sticky bar.
Destructive actions sit apart on the far side. Status, validation and Cancel sit
directly above the workspace they affect — the pattern the semantic identification
area already uses.

---

## 4. Sketch of a typical pane

### 4.1 Deterministic Style — the densest page

```text
┌────────────────────────────────────────────────────┐
│ ☰   Deterministic Style        [ House r4  ▾ ]     │ sticky header
│                                                    │ h1 + profile pill (tappable)
├────────────────────────────────────────────────────┤
│ ‹ Home                                             │ breadcrumb
│                                                    │
│  House                                    ● Draft  │ stage header + state pill
│  ① Create ─ ② Draft ─ ③ Review ─ ④ Publish        │ step rail, aria-current
│                                                    │
│  ┌── status, above the workspace ────────────────┐ │
│  │ Unsaved changes  Resetting or switching will  │ │
│  │ discard them.                        [Cancel] │ │
│  └───────────────────────────────────────────────┘ │
│  ───────────────────────────────────────────────── │ divider
│  Language                              [ 2 open ]  │ ≤ 10-word thesis + count pill
│  ▸ Typography                                      │
│  ▸ Formatting                                      │
│  ▸ Structure                                       │
│  ───────────────────────────────────────────────── │
│  Revision history                     [ r4 · 12 ]  │ collapsed by default
│  ───────────────────────────────────────────────── │
│  ▸ Governance policy                  [ 4 locked ] │ one pill, deep link
├────────────────────────────────────────────────────┤
│ [Discard draft]              Draft r4 · 3 changed  │ sticky bar
│                                       [ Save ]     │ primary alone on the right
└────────────────────────────────────────────────────┘
```

### 4.2 Home — the routing hub

```text
┌────────────────────────────────────────────────────┐
│ ☰   Home                              ● Ready      │
├────────────────────────────────────────────────────┤
│ ┌────────────────────────────────────────────────┐ │
│ │ Deterministic Review          ● Needs review   │ │ pill: value + meaning
│ │ House r4 · 12 findings                         │ │ condensed metadata
│ │ [ Continue review ]                            │ │ one primary action
│ └────────────────────────────────────────────────┘ │
│ ┌────────────────────────────────────────────────┐ │
│ │ Semantic Review               ○ Not checked    │ │
│ │ Select text in Word to review its style.       │ │
│ │ [ Review selection ]                           │ │
│ └────────────────────────────────────────────────┘ │
│ ────────────────────────────────────────────────── │
│ Setup                                         2/3  │
│  AI provider        Connect a provider   [ Set up ]│
│                     ▸ LLM Settings → Connect       │ remedy names the control
└────────────────────────────────────────────────────┘
```

The `● Ready` marker in the sketch is the sticky header's marker strip, which is
the pane's single status signal; it is not a page-level pill. Home carries **no
page-level status pill** — repeating the header marker strip below it read as a
separate opinion on the same fact and is an explicit non-goal. When setup is
complete the whole Setup section disappears and the header marker strip reads
`Ready`. When it is incomplete the header marker reads `2 of 3 set up` and the
outstanding rows carry the exact page and control label from `SetupItem.control`.

### 4.3 The shared profile stage machine

```mermaid
flowchart LR
  A[Stage 1 Create or Identify] --> B[Stage 2 Edit draft]
  B --> C[Stage 3 Review changes]
  C -->|conflict detected| B
  C --> D[Stage 4 Publish and activate]
  D --> E[Active version]
```

Stage labels are identical on both pages; only stage 1's body differs.

### 4.4 Home routing decision

```mermaid
flowchart TD
  H[Home] --> S{Setup complete}
  S -->|no| M[Outstanding items with exact remedy]
  M --> P1[Deterministic Style]
  M --> P2[Semantic Style]
  M --> P3[LLM Settings]
  S -->|yes| R[Ready state]
  R --> C1[Deterministic Review]
  R --> C2[Semantic Review]
  R --> C3[Consistency Review]
```

### 4.5 What the copy change looks like

Governance, protection intro.

Before, four facts and a rationale on the page:

> Checked items are never changed. Unchecking one is a deliberate decision, and
> 4 of them ask first because they are safety-critical.

After — the thesis change landed, but the proposed tooltip/summary collapse was
**superseded**. The section thesis is one registry instruction, while each flag
keeps its reason as visible text, the safety-critical rows keep the inline
`Safety-critical.` marker in that paragraph, and each checkbox links to it with
`aria-describedby` (`GovernancePolicySection.tsx`). Only supplemental rationale
may move to a disclosure or tooltip. The superseded sketch was:

> **Protection** — Check what ToneForge may change. `4 safety-critical ⓘ`

The `ⓘ` tooltip carried: "Unchecking a flag lets a previewed plan change that
content. The four marked safety-critical ask before they are switched off."

Current: "Check what ToneForge may change." — then each flag's visible reason
paragraph, prefixed with `Safety-critical.` where applicable.

Semantic Style, redaction block.

Before:

> Semantic style learning and Semantic Review send writing text to your provider.
> Consistency Review sends the document. Nothing is sent until you allow it…

The sketched `Sending text — Off until you allow it. 2 permissions ⓘ` tooltip
collapse was **superseded**. Shipped (`RedactionSettingsSection.tsx`): the
visible thesis "Each permission covers one feature and sends only its text."
(`sectionCopy.ts`), two independent switches — **Allow semantic analysis** and
**Allow Consistency Review** — and the persistent visible explanation that
Consistency Review sends the whole document and is separate from Semantic
Review. No permission count or consent state is tooltip-only.

---

## 5. Sequenced implementation

Every phase ends with `npm run typecheck`, `lint`, `format`, `docs:validate`,
the owning tests, and `git diff --check`. `npm run verify` runs at the end of
each group, not only once.

**Commit protocol.** Commit before Phase 0 and after every phase. Each commit is
green on its own and is never amended to hide a later regression.

| Point          | Message                                                                              |
| -------------- | ------------------------------------------------------------------------------------ |
| before Phase 0 | `chore: capture pre-refactor baseline`                                               |
| after Phase 0  | `test: guard the pane against new legacy CSS classes`                                |
| after Phase 1  | `refactor(ui): name every taskpane module for what it renders`                       |
| after Phase 2  | `refactor(ui): compact section copy behind a budget`                                 |
| after Phase 3  | `feat(ui): add actionable state pills and a stage frame`                             |
| after Phase 4  | `feat(ui): make the home hub route to the exact remedy`                              |
| after Phase 5  | `refactor(ui): one stepped flow for both profile kinds`                              |
| after Phase 6  | `refactor(ui): place status and cancel above the workspace`                          |
| after Phase 7  | `fix(ui): size and reflow every control for narrow panes`                            |
| after Phase 8  | `docs(profile): record revision-practices review; schema change gated on acceptance` |
| after Phase 9  | `docs: record the refactor with real evidence`                                       |

A phase that cannot commit green is fixed or reverted; it is not skipped.

### Phase 0 — Baseline and a guard against growth

1. **Baseline recorded** at commit `bdb8816` (`chore: capture pre-refactor
baseline`). `npm run verify` passed every stage on this tree: **255 test files
   and 3,515 tests**, with `word-host-evidence` the one open external gate. The
   legacy stylesheet declares **116** `.tf-*` classes.
2. Added `tests/unit/architecture/noNewLegacyCss.test.ts` plus
   `tests/unit/architecture/legacyCssAllowlist.json`: the stylesheet may declare
   nothing outside the allowlist, and the allowlist may list nothing the
   stylesheet no longer declares. The second half is what forces a migrated class
   out of the list instead of leaving it as a record of everything ever written.

   Regenerate the allowlist after a migration; the extraction and the command
   live in the test's own docblock, where a maintainer will look for them.

### Phase 1 — Naming alignment

Mechanical and behaviour-preserving. Landed in one commit because `docs` fails on
a dangling link, so the file moves and the ~100 link updates cannot be split.

**Target ledger — landed.** Every row records the original name and the current
name. The renames landed in `ba09245`; the review-page split followed in
`a3e71b2`. The right-hand column is what the tree contains now, not a proposal.

| Original name                                                                                            | Landed/current name                                                                                   | Why                                                         |
| -------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| `pages/Dashboard.tsx` (router + shells + review page)                                                    | `shell/PaneRouter.tsx` + `pages/DeterministicReview.tsx`                                              | A router is not a page; the review page owns its own module |
| `Dashboard`, `DashboardProps`, `DashboardInitialPage`, `DashboardWithoutProfile`, `DashboardWithProfile` | `PaneRouter`, `PaneRouterProps`, `PaneInitialPage`, `PaneShellWithoutProfile`, `PaneShellWithProfile` | Names state what each thing is                              |
| `DashboardPage` alias                                                                                    | deleted in favour of `TaskPaneDestination` in `routes.ts`                                             | It duplicated the destination union                         |
| `components/SettingsDashboard.tsx`                                                                       | `components/LlmConnectionSettings.tsx`                                                                | It is the LLM Settings page body                            |
| `settings/llmDashboardModel.ts`                                                                          | `settings/llmSettingsModel.ts`                                                                        | Role labels and views, not a dashboard                      |
| `components/TaskPaneHeader.tsx`                                                                          | `shell/AppHeader.tsx`                                                                                 | App header + nav drawer; sits beside `shell/PaneHeader`     |
| `pages/Profile.tsx`                                                                                      | `pages/DeterministicStyle.tsx`                                                                        | The route label is "Deterministic Style"                    |
| `TaskPaneDestination` / `TASKPANE_DESTINATIONS` re-export in `AppHeader.tsx`                             | removed; consumers import `TaskPaneDestination` from `routes.ts`                                      | One destination vocabulary                                  |

Deliberately **not** renamed, so the ledger is a decision rather than a wish:
`ProfileEditor`, `ProfileRecordSection`, `ProfileSection`, `ProfileSubsection`
(they edit or describe a `ProfileRecord`, the domain name), `ReviewModeCard`
(the three review _modes_ is the product's own vocabulary), and every domain
module under `src/core/`.

**Steps**

1. **Landed** in a later pass (`a3e71b2`). The Deterministic Review surface moved
   out of `PaneShellWithProfile` into `pages/DeterministicReview.tsx`: six guarded
   blocks became one component that takes the shell's state and handlers as props
   and owns none of its own. It was held back from the rename commit because a
   structural diff does not belong beside a mechanical one; ADR-0157 records both
   the rule and the follow-up. The router test that covered router helpers moved
   to `tests/unit/taskpane/shell/`, and the review page got its own
   `tests/unit/taskpane/pages/DeterministicReview.test.tsx`.
2. Move and rename `pages/Dashboard.tsx` → `shell/PaneRouter.tsx` with its route
   symbols (`Dashboard` → `PaneRouter`, `DashboardProps` → `PaneRouterProps`,
   `DashboardInitialPage` → `PaneInitialPage`, and the two shell branches).
   Update `App.tsx`, `bootstrap.tsx`, `semantic.tsx`. **Landed.**
3. Rename `components/SettingsDashboard.tsx` → `components/LlmConnectionSettings.tsx`
   and `settings/llmDashboardModel.ts` → `settings/llmSettingsModel.ts` with
   their test file. **Landed.**
4. Rename `components/TaskPaneHeader.tsx` → `shell/AppHeader.tsx`, keeping the
   `TASKPANE_DESTINATIONS` re-export until its importers move to `routes.ts`.
   **Landed cleanup:** the re-export is removed, and `PaneRouter.tsx`,
   `PaneRouterNoProfile.test.tsx`, `Home.tsx` and `homeState.ts` import
   `TaskPaneDestination` from `routes.ts`.
5. Rename `pages/Profile.tsx` → `pages/DeterministicStyle.tsx` and update the
   two `vi.mock` entries. **Landed.**
6. Rename the test files to follow their subjects: `DashboardNoProfile` →
   `PaneRouterNoProfile`, `DashboardProfileResolution` →
   `PaneRouterProfileResolution`, `DashboardAutoScan` → `PaneRouterAutoScan`.
   `PaneRouter.test.ts` covers router helpers, so it followed its subject to
   `tests/unit/taskpane/shell/` rather than to the page. **Landed.**
7. **Update the negative lint fixture** at
   `tests/unit/architecture/moduleBoundaries.test.ts:123` to the new router path,
   and assert the old path is no longer importable. **Landed:** the test now
   asserts `src/taskpane/pages/Dashboard.tsx` does not exist ("retires the old
   Dashboard path rather than keeping a second router").
8. Retarget the ~100 doc links and the fourteen "the Dashboard" doc comments.
   `npm run docs:validate` must pass in the same commit. **Landed:** residual
   "Dashboard" prose was replaced across `src/taskpane/`; the user-facing "AI
   roles dashboard" remedy string and the existing `tf-settings-dashboard` CSS
   class are intentionally kept.
9. Recorded ADR-0157: "A router is not a page, and a page is named for what it
   renders" — the split, the ledger, the untouched names, and the doc-link
   obligation that makes the `docs` stage the proof.

### Phase 2 — Copy compaction across every page

The priority content phase, deliberately mechanical because the defect is uniform.

1. **Landed.** Add `src/taskpane/copy/sectionCopy.ts`: every page-level and
   section-level thesis as a `thesis` entry keyed by `page.section`, so prose is
   data rather than JSX literals. Section components read from it.
2. **Landed.** Apply the §3 budgets to all audited `tf-sub` blocks, worst first:
   `LearnSemanticStyle`, `SemanticProfileEditor`, `RedactionSettingsSection`,
   `TrackedEditingSettingsSection`, `GovernancePolicySection`,
   `DeterministicStyleSections`, `TerminologyBulkAdd`, `SemanticProfilePicker`,
   `ProfileRecordSection`, `ReviewWithoutProfile`, `DebuggingPanel`,
   `CoverageBanner`, `PendingChanges`, `IgnoredFindings`, then the remainder.
3. Keep the instruction and move rationale to exactly one of a disclosure, a
   tooltip on a focusable trigger, or the owning detail page. Nothing is deleted
   without landing somewhere — a deleted explanation is a lost safety claim.
   **Landed**, with the coverage-report exclusion claim and the Track Changes
   non-bypass claim folded into shorter theses. **Corrected in the final review:**
   the Consistency Review preflight had dropped the subject-based comparison and
   per-subject first-N explanation; it now states both compactly alongside that
   skipped comparisons are reported in the results and the clean-results caveat
   rather than only "capped at N".
4. Governance is the worked example — **the tooltip/summary collapse proposed
   here was superseded (§2.3)**. The section thesis is compacted to one registry
   line, while each protection flag keeps its visible reason text, the inline
   `Safety-critical.` marker, and the checkbox's `aria-describedby` wiring; only
   supplemental rationale may move to a tooltip or disclosure.
5. **Landed with a narrower scope than originally sketched.** Add
   `tests/unit/taskpane/copy/sectionCopy.test.ts`: every registry entry is within
   the thesis word budget, one sentence, and non-empty; every
   `SECTION_COPY["key"]` reference resolves and no entry is orphaned; and a
   TypeScript AST scan resolves every `SettingsSectionCard`
   `description` prop to a registry entry with a non-vacuous reach assertion. It
   does **not** statically budget-scan arbitrary free-standing JSX prose, field
   hints, or refusals; those were compacted by hand.
6. **Landed.** Extend `docs/ui-copy-audit.md` with the budget table, per-surface
   before/after column, truthful statuses (Troubleshooting is `PASS WITH
DOCUMENTED LIMITATION`), and the budget-automation scope.

**Landed.** `sectionCopy.ts` holds 26 section theses within budget; the
worst-offender blocks named in this phase are compacted; and the prior "Still to
compact" list in `docs/ui-copy-audit.md` is closed. Enforcement is registry-scoped
(section-copy budget plus the AST description scan), not a tree-wide static prose
budget scan.

### Phase 3 — Foundation primitives

1. `components/common/StatePill.tsx` — `{ value, tone, meaning, impact,
destination?, onNavigate? }`. `Tooltip` around a `Button` (`shape="circular"`)
   when a destination exists, otherwise a `ToneBadge` in a focusable `role="note"`
   wrapper whose visually hidden detail is linked with `aria-describedby`.
   Accessible name is `value: meaning` for both shapes; the read-only pill exposes
   meaning + impact as DOM text/description, with the tooltip supplemental only.
   `maxWidth: 100%`, `minWidth: 0`, ellipsis on the inner span.
2. The same file also exports `StepFlow` — `{ stages, onSelect?, children }`,
   where each `Stage` carries `state: "done" | "current" | "upcoming" |
"blocked"`. A per-stage 3 px marker with `data-stage-state`, `aria-current="step"`
   on exactly one stage, and a `Step {n} of {m}: {label}` sentence for a reader
   who cannot see the markers.
3. Extend the shared section primitive with `divider?: boolean` and
   `aside?: React.ReactNode` (later removed as unused, S15-F10).
4. Export both primitives from `components/common/index.ts`.
5. Tests: a pill without a destination is not a button; a destination with no
   handler is still not a button; a read-only pill exposes value, meaning, and
   impact as DOM text/description and is keyboard-reachable without hover; a
   pill with one has `value: meaning` as its accessible name and `impact` as its
   `aria-describedby` target; the stepper exposes `aria-current="step"` on
   exactly one stage, carries every stage's state as an attribute, and renders
   stages as controls only when a select handler exists.

**Landed.**

- `src/taskpane/components/common/StatePill.tsx` — **one file, two primitives.**
  `StepFlow` is fifteen lines of the same `makeStyles` block and neither is
  useful without the other, so a second file would have bought a directory entry
  and nothing else.
- `Stage` carries its own `state` rather than the caller passing a separate
  `current` index. One source for "where this stage stands" means a rail cannot
  show a `done` marker on the stage it also calls current.
- **`summary` was dropped.** `Section` already has `description`, and a second
  string prop that renders into the same slot is two names for one thing — the
  defect this refactor is removing, not adding. `aside` earns its place because
  it renders a _node_ in the header's action slot, which is where a pill goes.
- `tests/unit/taskpane/components/common/StatePill.test.tsx` — 11 tests.
  The tooltip test does not assert "absent before hover": Fluent renders the
  tooltip eagerly and hides it, so the real guarantee is that the impact is the
  trigger's own `aria-describedby`, which is what the test asserts.
- `tests/unit/taskpane/shell/Section.test.tsx` — 6 tests, including that `aside`
  is the _only_ thing in a header row when it is all there is, and that a
  section draws no rule unless asked.
- The pane's responsive guard (`tests/unit/taskpane/responsive.test.ts`) caught
  the stage button on its first full run: it requires `flexWrap` of **every**
  style block that positions content on the main axis, not only `space-between`
  ones. That is stricter than its own docblock, and stricter is right — a
  `flex-start` row overflows just as readily. The primitive declares `flexWrap`,
  and the guard was not relaxed.

**Still open in this phase.** Nothing. The three primitives are unused until
Phases 4–6 wire them; that is deliberate, so the wiring review is about the
call sites rather than about the primitive and the call site at once.

### Phase 4 — Home as routing hub

1. `homeState.ts`: `attention: { text, destination, control } | null`, derived
   with the cause.
2. `Home.tsx`: render the attention remedy against `attention.destination`.
3. Setup rows: render `item.control` as the remedy text and label the button with
   the target control, not `Set up {label}`.
4. **Obsolete / superseded — no page-level status pill.** The ready state keeps
   no setup section and no stale attention text. Home deliberately carries no
   page-level `Ready` pill: the header marker strip is the single status signal,
   and a second pill below it read as a separate opinion on the same fact
   (`Home.test.tsx` asserts no page-level `Ready`). Non-goal: no page-level
   status pill repeating the header marker strip.
5. Tests: every `SetupItem.destination` resolves to a route; the remedy changes
   with the cause; Home re-reads after a store write.

**Landed, with item 4 superseded and two items deliberately not built.**

- **Setup rows now name the page and the control.** `SetupItem.control` was
  already written as `Page → Control` — the exact string Troubleshooting cites —
  and Home simply did not render it. A `setupControl()` split puts the page in
  the row and the control on the button: the row reads "Deterministic style
  profile", then the blocked sentence, then "Deterministic Style Profile", then
  a **Save profile** button whose accessible name is
  `Save profile: Deterministic Style Profile`. "Set up Deterministic style
  profile" named an act and no destination; this names the press.
- **The ready state is the cards only — no page-level `Ready` pill.** The
  duplicate pill was dropped in `d7b2c4b` because the header marker strip is the
  single status signal; `Home.test.tsx` asserts that no page-level `Ready` text
  renders in either the configured or incomplete state, and the setup card
  disappears when complete. Each review card keeps its own mode status.
- **`attention` was left as a string.** Its only cause today is deterministic
  staleness, and its only destination is `review`, which the adjacent "Run review
  again" button already names. A `{ text, destination, control }` shape whose
  every field is constant is a schema for a second cause that does not exist yet
  — the honest move is to add the shape with the second cause, not before it.
  `homeState.test.ts` pins the one cause that exists.
- **"Every destination resolves to a route" was already guarded** by
  `oneTaskpane.test.ts`'s pane-page resolution and by the manifest stage, which
  compares JSON and XML destinations. A third copy of that check inside a Home
  test would be a third thing that can disagree; the new test asserts what the
  others cannot — that the three rows navigate to three _different_ pages.
- `tests/unit/taskpane/pages/Home.test.tsx` — 8 tests: the three accessible
  names, three distinct destinations, no page-level `Ready` pill and no setup
  card when complete, setup card with no `Ready` while incomplete, identical
  Choose style actions on both empty cards, equal-height metadata placeholders,
  and the attention line paired with the review.
- `tests/unit/taskpane/pages/PaneRouterNoProfile.test.tsx` and
  `docs/manual-verification.md` were updated where they named the old
  "Set up …" label, rather than leaving a manual step that no longer matches the
  screen.

### Phase 5 — One stepped profile flow

1. `pages/DeterministicStyle.tsx`: wrap in `StepFlow` with
   `Create → Draft → Review → Publish`; stage 3 renders the existing compare.
2. `pages/SemanticStyle.tsx`: same four stages; the identified-style panel
   becomes stage 1's result; the editor is stage 2.
3. Unify the vocabulary: `Save draft` / `Publish draft` / `Discard draft`.
4. Status + Cancel above each stage body; primary progression in
   `StickyActionBar`.
5. Tests: both pages expose the same stage labels in the same order; both render
   `ProfileRecordSection`; both use the same save labels.

**Landed, and one item re-scoped rather than faked.**

- `pages/profileStages.ts` (new, pure) is the single derivation of where a
  record stands: `profileStageIndex()` then `profileStages()`. Both pages import
  it, so they cannot disagree — that is the whole requirement, and a second copy
  on the second page is exactly how the two pages would drift apart.
- **The stages are derived, not tracked.** There is no persisted "is reviewing"
  flag and adding one would be a second source of truth for a fact the record
  already holds. The rules, in the docblock: no draft → **Create**; a draft with
  nothing published → **Draft** (there is no baseline, so claiming "Review" would
  be a claim about a comparison that cannot happen); a draft newer than the
  latest published revision → **Review**; the draft _is_ the published revision →
  **Publish**. Exactly one stage is current, always.
- **The rail is read-only progress, not a stage switcher.** `StepFlow` renders
  spans when no `onSelect` is given. Splitting `ProfileEditor` (696 lines) and
  `SemanticProfileEditor` (1,043) into three independently-rendered stage bodies
  is a different piece of work with its own risks, and a rail that offered to
  jump to a stage whose body was still part of one form would be offering a
  transition it cannot perform. The rail states position; the form below it is
  the workspace. Recorded in Phase 9 as debt, not as done.
- **Vocabulary unified: `Save profile` became `Save draft`.** The record section
  already said `Publish draft` / `Discard draft`, so the old label was the odd one
  out — every edit writes a draft, and publishing is the separate act that
  activates it. Touched `ProfileEditor` (label and its blocking sentence),
  `setupStatus.control` (the Home remedy now reads "Save draft: Deterministic
  Style Profile"), and 11 assertions in `ProfileEditor.test.tsx`.
- `tests/unit/taskpane/pages/profileStages.test.ts` — 9 tests, including that
  exactly one stage is current for every record shape, that no stage is ever
  `blocked`, and that the four labels never reorder.
- `tests/unit/taskpane/pages/DeterministicStyle.test.tsx` — 5 tests driving the
  real page with the two heavy children stubbed, asserting the four labels in
  order and the `Step n of 4` position for each record shape.

**Status and action placement (Phase 6 rule).** Item 4 landed in the Phase 6
sweep rather than in the two page files: `ProfileEditor` puts status and
non-commit actions above the workspace and the primary `Save draft` in
`StickyActionBar` with a consequence/status summary; `ProfileRecordSection`
puts error/announcement/hint and `Discard draft` above the body and
`Publish draft` in `StickyActionBar` with a status summary and hint association.
The read-only stage-rail debt stays recorded above.

### Phase 6 — Status and action placement sweep

Apply the Phase 5 rule to `LlmSettings`, `GeneralSettings`, `SemanticReview`,
`ConsistencyReview`, `GovernancePolicySection` and `DebuggingPanel`.

Tests: one architecture test asserting no page renders a `MessageBar` with
`intent="error"` after its final form control in DOM order.

**Landed across the audited surfaces; the broad architecture test remains
declined in favour of targeted position tests.**

- `GovernancePolicySection` rendered the blocking `problem` warning and the
  `error` bar under the whole form, directly above the Save button they disable.
  Both now render under the section thesis, above the first field. The `savedAt`
  success line stays with the actions, because it is feedback about the press
  rather than a condition on the form. Its position test asserts the warning
  precedes the first scope control in document order.
- The one refusal this touched was also 29 words, so it is now
  "A scan would report clean over a document nothing looked at; keep one
  category." — and its test pins the 20-word budget rather than the old phrasing.
- `SemanticReview.tsx`: the Apply blocker moved above the action group, was given
  an id, and the disabled Apply/Regenerate/Keep controls link to it with
  `aria-describedby`.
- `SemanticReviewScope.tsx`: the review blocker sits above Read/Review, and the
  disabled buttons link to it with `aria-describedby`.
- `OpenRouterConnectionSettings.tsx`: the error `MessageBar` sits above
  Connect/Disconnect and is linked via `aria-describedby`; the safety copy stays
  visible.
- `ProfileEditor.tsx`: status and non-commit actions sit above the workspace;
  primary `Save draft` is in `StickyActionBar` with a consequence/status summary.
- `ProfileRecordSection.tsx`: error/announcement/hint and `Discard draft` sit
  above the body; primary `Publish draft` is in `StickyActionBar` with a status
  summary and hint association.
- `LearnSemanticStyle.tsx`: the existing blocker is linked to disabled
  `Identify style` via `aria-describedby`; placement was already compliant.
- The remaining surfaces were inspected and found compliant: `LlmSettings`,
  `LlmConnectionSettings`, `RoleConnectionCard`, `RedactionSettingsSection`,
  `GeneralSettings`/`SettingsSectionCard`, `ConsistencyReview`/`AiReviewSection`,
  `DebuggingPanel`, `Scanning`/`Styling`/`TrackedEditing` settings,
  `SemanticProfileEditor`, and `SelectedTextStyle`. Deterministic Style and
  Semantic Style have no page-level commit actions; they inherit sticky commit
  actions through shared components.
- Targeted DOM-position tests were added for `SemanticReview`,
  `SemanticReviewScope` (new `SemanticReviewScope.test.tsx`),
  `OpenRouterConnectionSettings`, `ProfileEditor`, `ProfileRecordSection`, and
  `SemanticStyle`. The proposed broad cross-page architecture test was not
  written: it would have flagged several surfaces at once, and the targeted
  position tests are the accepted substitute rather than reordering several
  pages in one unreviewable diff.

### Phase 7 — Control sizing, reflow, and positioning

Two defects share one cause: a layout that only looks right once it wraps.

**7a — control sizing.** `Dropdown`, `Combobox`, `Input`, `Textarea`, `Badge`
and every pill.

| Context                    | Rule                                                            |
| -------------------------- | --------------------------------------------------------------- |
| Stacked form field         | `width: 100%`, `min-width: 0`, no fixed pixel width             |
| Inline row beside a button | intrinsic width, `min-width: 0`, the button never shrinks       |
| Long value                 | ellipsis on the inner `Text`, full value in the accessible name |
| Numeric or identifier      | no ellipsis; wrap instead                                       |

No control sets a fixed pixel `width`. No control sets a pixel `min-width` above
200: the pane can be narrower than 320 px, and a hard floor overflows instead of
reflowing.

**7b — positioning.** Every row that puts two entities on one line gets an
explicit decision. Inventory found:

| Site                             | Today                                                                         | Decision                                                                      |
| -------------------------------- | ----------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| `Home.tsx:58` setup item         | `space-between` + `flex 1 1 220px`; the button drops below only once it wraps | stack the remedy button under the text at every width; 220 px is a hard floor |
| `SelectedTextStyle.tsx:42` field | `flex 1 1 280px` + `minWidth 240px`                                           | `min-width: 0`, reflow to one column by container query                       |
| `.tf-editor-grid:641`            | `repeat(auto-fit, minmax(240px, 1fr))`                                        | `minmax(0, 1fr)` plus a single-column container query                         |
| `.tf-setup-row-head:1215`        | `wrap` + `baseline` + `space-between`                                         | keep the pair, drop `space-between`, wrap deliberately                        |
| `.tf-finding-card-header:130`    | `space-between` with a long rule name                                         | the name truncates, the count keeps its width                                 |
| `.tf-nav-panel-header:1077`      | `space-between`                                                               | keep                                                                          |

`PaneHeader.tsx:108-114` is the reference shape: `maxWidth: 100%`,
`minWidth: 0`, and a container query that gives the marker its own row at
370 px.

**Rule.** Wrapping is a fallback, not a layout. A row must read correctly
unwrapped at the narrowest supported width; if it does not, its default is wrong.

**Tests.** Render every page root at 260, 320, 360 and 480 px and assert
`scrollWidth <= clientWidth`; assert no pill or control exceeds its container;
assert a truncated value keeps its full text in the accessible name.

**Landed: three fixes, one guard, and two rows decided against.**

- `Home` setup rows stack the remedy button under its text at every width.
  Beside-the-text needed a `flex: 1 1 220px` basis, and a 220 px floor is wider
  than a docked pane — so the row only looked right where wrapping had already
  happened, which is the defect the brief names.
- `SelectedTextStyle` fields: `flex: 1 1 280px` + `minWidth: "240px"` became
  `flex: 1 1 0` + `minWidth: 0`, so two fields share a wide line and one field
  fills a narrow one instead of overflow.
- `.tf-editor-grid` track: `minmax(240px, 1fr)` became
  `minmax(min(100%, 240px), 1fr)` — two columns when there is room, one that can
  shrink below 240 px when there is not, with no container query.
- `tests/unit/taskpane/controlSizing.test.ts` is the durable rule: no pixel
  `min-width`, flex basis, or `width` above 200 px anywhere in `src/taskpane`,
  and no bare `minmax(Npx, …)` grid track. It ignores `@media (min-width: …)`,
  which asks for a wide pane rather than refusing a narrow one — that false
  positive was the guard's first finding, and the guard was corrected rather
  than the media query.
- **`set-up-row-head` was not changed to drop `space-between`.** It already
  wraps, and moving the count off the right edge is a restyle the brief did not
  ask for and no jsdom assertion can see. `finding-card-header` and
  `nav-panel-header` were kept for the same reason.
- **The multi-viewport render test was not written.** `scrollWidth <=
clientWidth` is always `0 <= 0` in jsdom, so the proposed assertion would pass
  vacuously and read as evidence it is not. The structural guard is what jsdom
  can actually check; the pixel behaviour stays in
  `docs/manual-verification.md` for the human host gate.

### Phase 8 — Revision practices (gated on a written review)

1. **Landed.** Write `docs/profile-revision-practices.md`: compare Word, Google
   Docs, Figma and Notion on draft, autosave, named version, restore, compare and
   conflict, and state what ToneForge adopts and why.
2. **Blocked on explicit acceptance.** Only after that review is accepted: an
   optional `label` on `PublishedVersion` and an `expectedRevision` guard that
   refuses a stale write with a visible remedy. Autosave is refused by the
   review, not deferred.
3. **Blocked on the same acceptance; separate migration task.** Bump the state
   schema, add the migration, add the previous key to `LEGACY_STORAGE_KEYS`.

Changes persisted shape, so it is last and separately approvable.

**Landed: item 1 only, which is what the gate permits.**

**Gate status.** Item 1 is landed; items 2 and 3 are blocked on an explicit
acceptance decision. The persisted state remains version **15**
(`ToneForge.State.v15`) and no migration was added in this pass; any accepted
schema change — an optional `label` and the `expectedRevision` compare-and-set —
is a separate migration task. Autosave and a general two-version compare surface
are explicitly refused by [`docs/profile-revision-practices.md`](../docs/profile-revision-practices.md),
not merely deferred.

- `docs/profile-revision-practices.md` is written. It records today's model
  (one draft, immutable published versions, an append-only audit capped at 20,
  recall-into-draft, first-versus-latest compare, no conflict guard), compares
  it with Word, Google Docs, Figma and Notion, and proposes two additions and
  two refusals:
  - **Adopt** an optional `label` on a published version — the practice every
    compared product converges on, metadata on an immutable entry, and the
    record already has the array.
  - **Adopt** an `expectedRevision` compare-and-set on draft writes — the same
    shape the `ChangePlan` already uses when it cites the revision it was built
    from.
  - **Refuse autosave.** Every product that autosaves treats the open document
    _as_ the draft; here the draft is a separate record whose every write
    appends an audit revision, so a timer would fill the trail the user reads
    with entries they never asked for, make `Discard draft` ambiguous, and add a
    second write path beside `Save draft` — the defect class ADR-0126 exists to
    prevent.
  - **Refuse a general compare surface.** The existing first-versus-latest diff
    answers the real question, and none of the compared products expose a
    free-form two-version picker.
- **Items 2 and 3 are blocked, deliberately.** They change the persisted shape,
  and the document that authorises that change is a proposal, not an accepted
  decision. Writing the class and its migration while the review is unaccepted
  would be the exact behaviour ADR-0051 warns about: reporting a decision as
  taken because the work around it was done. State remains version 15 and no
  migration was added.
- The document ends with the three questions that belong to acceptance — whether
  a label is editable after publish, whether a stale write retries or stops, and
  whether autosave to a scratch field would answer the audit objection — so
  acceptance can be a decision rather than a reread.

### Phase 9 — Documentation and final verification

Update `docs/ux-state-matrix.md`, `docs/accessibility.md`,
`docs/ui-copy-audit.md`, `docs/manual-verification.md` and this file with real
counts, then run the full graph.

---

## 6. Regression protection

- Do not touch `src/ai/`, `src/word/`, `src/reformat/` or `src/rules/`.
- One live region per pane stays (ADR-0062); a new pill or tooltip may not
  introduce one.
- One disclosure primitive stays (ADR-0136): a new collapsible renders through
  `DisclosurePanel`.
- One `.tf-section` surface rule stays (ADR-0140): no new bordered box.
- No `title` may become the only carrier of a value, a refusal or a disclosure.
- No new `.tf-*` class (Phase 0 guard).
- No registry-backed section thesis over budget or unresolved
  (`sectionCopy.test.ts`: word/sentence budget, key resolution, no orphaned
  entries, and an AST scan of `SettingsSectionCard` descriptions).
  Free-standing JSX prose is not statically budget-scanned; it was compacted
  manually and recorded in `docs/ui-copy-audit.md`.
- No fixed pixel width, and no pixel `min-width` above 200, on a control.
- A row may not depend on wrapping to look correct: the narrowest supported
  width is the design width.
- Every phase commits green and independently; a phase commit is never amended to
  hide a later regression.
- Copied rationale is relocated, never deleted: a shortened paragraph must name
  where its explanation went.
- **A rename phase migrates the documentation links in the same commit.** The
  `docs` stage is what proves the rename is complete; a dangling link fails the
  graph.
- **A rename phase updates every negative lint fixture.** A test that asserts the
  old path is forbidden stops proving anything once the path changes.
- Every phase ends with the graph green; a failing stage blocks the next phase.

## 7. What this plan does not claim

- A green automated run is not a release. `word-host-evidence` remains pending
  (ADR-0051) with zero fully passing hosts in `npm run host:matrix`.
- The sketch is a layout contract, not a rendering guarantee; it must be checked
  in a real Word pane at 320 px.
- Phase 8 is a proposal with a prerequisite write-up, not an approved change; its
  schema change remains gated on acceptance.
- Shortening copy is not a licence to drop a safety claim; the Phase 2 test
  checks registry budgets and description resolution, safety claims were folded
  into shorter theses per `docs/ui-copy-audit.md`, and the manual checklist must
  still confirm the relocated text is reachable in the real pane.
- Renaming is not refactoring. Phase 1 moves and renames; it does not change
  behaviour, and any behaviour change found while doing it becomes its own item
  rather than being smuggled into the rename.

## 8. What this refactor actually changed

Measured against the graph, not remembered:

| Phase         | Commit                   | What it left behind                                                                                                                                                                                    |
| ------------- | ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 0             | `6cdd05e`                | a 116-class allowlist and a test that fails on the 117th `.tf-*` class                                                                                                                                 |
| 1             | `ba09245`                | 11 files renamed, 72 files touched, ADR-0157, a negative lint fixture moved                                                                                                                            |
| 1b            | `a3e71b2`                | `pages/DeterministicReview.tsx`: 176 router lines became one page, 7 tests                                                                                                                             |
| 2             | `6483414`                | `sectionCopy.ts` and `sectionCopy.test.ts`; the final registry has 26 theses, with registry budget + AST description enforcement and the audited copy compacted                                        |
| 3             | `7a9e64c`                | `StatePill` + `StepFlow`, `Section.aside`/`divider`, 16 tests                                                                                                                                          |
| 4             | `bf7abc7`, `d7b2c4b`     | Home remedies name page and control; the duplicate `Ready` pill was later dropped, so the header marker strip is the one status signal; 8 tests                                                        |
| 5             | `f2e3ddc`                | `profileStages.ts`, the rail on both style pages, `Save draft`, 14 tests                                                                                                                               |
| 6             | `ed95c86` + working tree | governance blocking reason above its fields, then the action-placement sweep across the listed surfaces and targeted position tests; broad cross-page test declined                                    |
| 7             | `ae1c321`                | three pixel floors removed, a sizing guard over every `.tsx` and `.css`                                                                                                                                |
| 8             | `660d6a9`                | the revision-practices review; autosave and general compare refused, schema change still gated, state remains version 15                                                                               |
| 1/2/6 cleanup | working tree             | `TaskPaneDestination` imports moved to `routes.ts`; old `Dashboard.tsx` path asserted absent; residual Dashboard prose replaced; copy compaction completed to 26 theses; targeted position tests added |
| 9             | working tree             | documentation corrections for the plan and stale UX docs; final verification pass                                                                                                                      |

Test files went from 255 at the refactor baseline to **265** on the current tree,
and `npm run docs:validate` now counts **155** Markdown files (the review
measured 264 test files / 155 Markdown files before one new test file was
added). The prior refactor pass recorded the full graph green at every commit
(typecheck, lint, format, secret scan, docs, skills, test, coverage, build,
built-secret scan, manifest, package, package-check); the final pass re-runs the
full graph. `word-host-evidence` remains pending with zero fully passing hosts.

**Still open, and named rather than implied:**

- The Semantic Review gates do not check the in-flight `reviewing` state for
  `Apply revision` or `Keep original` (only `Regenerate review` checks it), so a
  quick Apply or Keep during a regenerate can race the in-flight review. Not
  changed in this pass; recorded for follow-up.

- ~~The review page is still a branch of `PaneShellWithProfile`~~ — extracted to
  `pages/DeterministicReview.tsx` with seven tests of its own. ADR-0157 records
  the split and the reason it followed the rename rather than riding with it.
- The legacy `.tf-*` CSS migration remains mid-flight and guarded by
  `tests/unit/architecture/noNewLegacyCss.test.ts` and its allowlist; it is not a
  completed migration.
- The stage rail is read-only progress. Splitting the two editors into three
  independently-rendered stage bodies is a separate piece of work.
- The status/action placement sweep landed with targeted DOM-position tests; the
  broad cross-page architecture test remains declined, so a new page could still
  introduce a misplaced status without a shared guard catching it.
- `set-up-row-head`, `finding-card-header` and `nav-panel-header` still use
  `space-between` behind a wrap; that is a restyle nobody asked for, not a bug.
- Manual verification remains a human gate: pixel behaviour at 260/320/360/480 px,
  zoom, keyboard/focus, screen-reader behaviour, and Word-host evidence
  (`docs/manual-verification.md`), because jsdom computes no layout and a mocked
  host is not host evidence.
- Named-version `label` and the `expectedRevision` compare-and-set wait on
  [`docs/profile-revision-practices.md`](../docs/profile-revision-practices.md)
  being explicitly accepted; autosave and a general two-version compare surface
  are explicitly refused by that document. State remains version 15 and no
  migration has been added.
