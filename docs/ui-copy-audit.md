# ToneForge — UI Copy Audit

This is the artefact Section 15.2 asked for: one row per surface recording the
goal, the primary action, its prerequisite, the consequence of taking it, the
remedy shown when it cannot run, the feedback the user gets, and the way back.
It is a **review record**, not a release claim.

`docs/ux-state-matrix.md` remains the state contract. Where the two disagree, the
matrix wins and this file is wrong. Manual Word-host evidence remains pending; see
`docs/manual-verification.md`.

## Method

Each surface was read against the four copy rules in §15.2:

1. Labels are concise nouns or verbs; helper text gives one necessary instruction;
   success says what changed; warning and error text states the cause and the next
   action.
2. No tooltip or native `title` is the **only** source of a label, disabled reason,
   consent or scope disclosure, system feedback, or touch interaction.
3. Repeated-looking consent or refusal text is kept until the states have been
   compared — repetition that distinguishes two states is information.
4. The first viewport carries the page purpose, the current state, the primary
   action, and any blocker with its remedy.

## Surfaces

| Surface              | Goal                                         | Primary action                 | Prerequisite                                              | Consequence                                                               | Visible remedy                                                                                              | Feedback                                           | Return route            | Status                          |
| -------------------- | -------------------------------------------- | ------------------------------ | --------------------------------------------------------- | ------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- | -------------------------------------------------- | ----------------------- | ------------------------------- |
| First run            | Get a usable profile                         | Open Deterministic Style       | None                                                      | A profile record is created and becomes active on first save              | The setup card names what is missing, the page, and the control it lands on                                 | Save message names the new revision                | Home                    | PASS                            |
| Home                 | Start a review and see all three lens states | Review document                | None                                                      | Navigation only                                                           | Three status lines show Style, Tone and Substance; the setup card lists only blockers for the chosen action | Pane live region (ADR-0062)                        | Hamburger navigation    | PASS                            |
| Deterministic Review | Review the deterministic findings            | Open a type row, then Accept   | A scan that produced findings                             | Accept writes immediately as a tracked revision (ADR-0141)                | The overlay states why Accept is unavailable above the buttons                                              | Apply note in the overlay, one live region         | Findings, then Home     | PASS                            |
| Safe Reformat        | Preview the plan before anything is written  | Preview                        | A scanned document and a readable host                    | A plan is built; nothing is written until Accept                          | A refusal names the host capability and the remedy                                                          | Preview report replaces the previous one           | Home                    | PASS                            |
| Deterministic Style  | Author the house rules                       | Save the profile, then publish | A valid edit                                              | Saving assigns the next revision; publishing activates a version          | The revision trail says why Recall is disabled on a row                                                     | Save and publish messages name the revision        | Home, Governance policy | PASS                            |
| Governance policy    | Decide what ToneForge may change             | Save governance policy         | An existing style profile record                          | Every save creates a new version; older plans are refused at apply        | Every flag's reason is visible text, and a safety-critical flag is marked in that sentence                  | Save message names the new version                 | Home                    | PASS                            |
| Semantic Style       | Create or learn a semantic profile           | Create empty profile, or learn | For learning: consent, a provider, and a sample           | Importing writes an inactive draft; publishing activates it               | The blocker is stated once above the learn control, with Open Settings                                      | Sample badge carries the count and consequence     | Home                    | PASS                            |
| Semantic Review      | Review the selected text                     | Review selection               | Selection, active profile, consent, and a provider        | A proposal is shown; Apply writes a tracked revision                      | Each disabled control states its own reason from one registry                                               | Proposal, preservation refusal, and outcome note   | Home                    | PASS                            |
| Consistency Review   | Compare the document against its profile     | Send N words and review        | Consent for the consistency engine, a decision model      | A bounded, opt-in, non-deterministic pass; findings are ordinary findings | The run panel offers inline Allow or Connect as the next real step and names the setting                    | Progress, then a coverage line above the results   | Home                    | PASS                            |
| LLM Settings         | Connect a provider                           | Connect                        | A gateway origin and, for OpenRouter, a user-supplied key | The key is held in component state, sent once, then dropped               | A missing or stale connection states the cause and the next step                                            | Connection test result, then a status message      | Home                    | PASS                            |
| General Settings     | Change project-wide behaviour                | Save one section               | None                                                      | Only that section is written; the others keep their own drafts            | Each section owns its own Save and Cancel and its own error text                                            | "{Section} settings saved." after the write only   | Home                    | PASS                            |
| Troubleshooting      | Explain why something is not working         | Read the listed blocker        | None                                                      | Nothing is configured here                                                | Every remedy names the page and the on-screen label of the control                                          | One live region; probing and copying are announced | Home                    | PASS WITH DOCUMENTED LIMITATION |

## Three-engine navigation and Home (Batch 10)

| Surface | Change                                                                                                                                                                                                           | Record                                                                                                                                                    |
| ------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Drawer  | Plain-language labels keep route keys stable: **Style**, **Substance**, **Review selection**, **Style profile**, **Tone profile**, **AI providers and features**; Review selection is last in Review (ADR-0161). | `ROUTES` in `src/taskpane/routes.ts`; banned-terms test over drawer labels and rendered Home.                                                             |
| Home    | One primary **Review document** and secondary **Review selection**; three status lines Style/Tone/Substance with their one-line descriptions; the setup card lists only blockers for the chosen action.          | `tests/unit/taskpane/pages/Home.test.tsx`, `tests/unit/taskpane/pages/homeState.test.ts`, `tests/unit/taskpane/navigationCopy.test.ts`; no host evidence. |

## One AI run panel and inline consent (Batch 11)

| Surface        | Change                                                                                                                                                                                                                                                                  | Record                                                                                                                                                                                    |
| -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Substance page | One run panel replaces the preflight checkbox. Consent off shows an inline **Allow** switch; no provider shows **Connect an AI provider**; ready shows destination/model/size/exclusions and **Send N words and review**; running shows progress and **Cancel review**. | `src/taskpane/workspace/components/RunPanel.tsx`, `runPanelModel.ts`, `runConfirmation.ts`; `tests/unit/workspace/RunPanel.test.tsx`, `runPanelModel.test.ts`, `runConfirmation.test.ts`. |
| Consent record | Inline Allow writes the persisted flag plus the record (`via: "run-panel"`) and shows "Allowed on 19 Dec 2026 · Manage in Settings"; Settings shows "Substance review — allowed from the Review panel on 19 Dec 2026".                                                  | `tests/unit/taskpane/pages/ConsistencyReview.test.tsx`; `RedactionSettingsSection.test.tsx` (existing record display).                                                                    |
| Copy and gates | No checkbox, no "unredacted" in UI copy, no "Extraction was skipped" path reachable from the UI; revoking mid-run aborts, clears cached text and names **AI providers and features**. J2 actions measured at ≤4 first time and ≤2 afterwards.                           | `tests/journeys/J2.test.tsx` (uses `countUserEvents`); `tests/unit/taskpane/pages/ConsistencyReview.test.tsx`.                                                                            |

## Review workspace v1 (Batch 17)

| Surface           | Change                                                                                                                                                                                                                                                                                                         | Record                                                                                                                                                                                                                                                                        |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Review document   | New first entry in the Review group (route key `workspace`); Home primary **Review document** targets it. The workspace shows Style on this computer and Substance as an optional run panel over one one-card queue with **Copy log**, per-lens coverage and the “N items may have changed — Re-check” banner. | `src/taskpane/workspace/pages/ReviewWorkspace.tsx`, `WorkspaceStoreProvider.tsx`, `WorkspaceRoute.tsx`, `useWorkspaceShellState.ts`; `tests/unit/workspace/ReviewWorkspace.test.tsx`, `WorkspaceStoreProvider.test.tsx`, `tests/unit/taskpane/PaneRouter.workspace.test.tsx`. |
| Route shell       | Both pane shells render the same lazy `WorkspaceRoute` under one `WorkspaceStoreProvider` above the no-profile/profile conditional; the no-profile `review` route still renders `DocumentOnlyStyle` inside that route shell, and activating a profile keeps the store and lifted report.                       | `src/taskpane/shell/PaneRouter.tsx` (net shrink; baseline lowered); `tests/unit/taskpane/PaneRouter.workspace.test.tsx`.                                                                                                                                                      |
| Journeys and copy | J1 reaches a Style finding in 1 action; J2 reaches a Substance result in ≤4 first time and ≤2 afterwards; no “unredacted”, no disabled dead end, and no dead-end resolutions in the shared card shell.                                                                                                         | `tests/journeys/J1.test.tsx`, `tests/journeys/J2.test.tsx`, `tests/unit/workspace/ReviewWorkspace.test.tsx`.                                                                                                                                                                  |

## Mismatches found and fixed in this pass

| Surface           | Mismatch                                                                                                                             | Fix                                                                                                       |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------- |
| Finding overlay   | A disabled Accept explained itself only through `title`                                                                              | The reason is visible text above the actions, still carried by `aria-describedby`                         |
| AiReview          | The disabled trigger's `aria-describedby` pointed at an id that did not exist                                                        | The blocker carries the id the trigger references                                                         |
| Governance policy | The intro said "the two marked as safety-critical" while four flags were marked                                                      | The count is derived from the flags, and the marker is an inline sentence on each row                     |
| Governance policy | Protection details and the out-of-scope mandatory reason lived only in `title`                                                       | Both are visible text, and each disabled row names the control that resolves it                           |
| Profile record    | A disabled Recall explained itself only through `title`                                                                              | The reason is visible text in the row                                                                     |
| Troubleshooting   | The remedy told the reader to press a **Review** control that does not exist                                                         | The remedy and its target now name **Accept**, the control the finding overlay actually offers            |
| Home              | The empty Deterministic card offered a disabled **Run review** while the Semantic card beside it offered an enabled **Choose style** | Both empty cards render the same state and guidance, and the same enabled action, each with its own route |
| Home              | A **Ready** pill above the cards repeated the header marker strip                                                                    | The pill is gone; the header is the one status signal, and each card carries its own mode status          |

## Copy budget

Section prose was the pane's largest defect: ninety-one `tf-sub` paragraphs, several
running to five sentences. The budget is now enforced by
`tests/unit/taskpane/copy/sectionCopy.test.ts`, and the theses live in
`src/taskpane/copy/sectionCopy.ts` (26 entries, each one sentence within the
thesis budget), so a page cannot re-inflate one without failing a test rather than
a review. The test also checks that every referenced registry key resolves, that
no entry is orphaned, and that every `SettingsSectionCard` description resolves to
a registry entry. Arbitrary JSX prose outside the registry is not
statically budget-checked; the notes and hints compacted in this pass are pinned
only where a component test already asserts them.

| Element                | Budget                          |
| ---------------------- | ------------------------------- |
| Page or section thesis | one sentence, ≤ 10 words        |
| Field hint             | ≤ 12 words                      |
| Refusal or warning     | cause + next action, ≤ 20 words |
| Pill value             | ≤ 3 words                       |

### Compacted in Phase 2

| Surface                             | Before                                                                                                                                                  | After                                                                                                                                                                                                                                                                          |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Governance, protection              | "Checked items are never changed. Unchecking one is a deliberate decision, and 4 of them ask first because they are safety-critical."                   | "Check what ToneForge may change." — the marking is now the marker on each safety-critical row, so the count is enumerated rather than narrated                                                                                                                                |
| Governance, scope                   | "Unchecked categories are excluded from analysis. Excluded content is named in the coverage report, so a narrower scope is visible rather than silent." | "Unchecked categories are not analysed; the report names them."                                                                                                                                                                                                                |
| Governance, required scopes         | three sentences on unreadable scopes, limitations, and body text                                                                                        | "Unreadable required scopes refuse Apply; body text is always required."                                                                                                                                                                                                       |
| Governance, out-of-scope row        | "This category is not in the analysis scope, so it can never be examined. Turn on Tables in the analysis scope above."                                  | "Not in the analysis scope; turn on Tables above."                                                                                                                                                                                                                             |
| Governance, rules                   | "A rule binds to one kind of finding. With auto-fix off the category is still reported; it simply produces no change to apply."                         | "One rule per finding kind; auto-fix off still reports."                                                                                                                                                                                                                       |
| Settings, tracked editing           | three sentences on the document, revisions, and bypass                                                                                                  | "Changes are Word revisions; Track Changes is never bypassed."                                                                                                                                                                                                                 |
| Settings, consent                   | three sentences naming each feature's payload                                                                                                           | "Each permission covers one feature and sends only its text."                                                                                                                                                                                                                  |
| Semantic Style, identify            | five sentences on what leaves the machine and what is stored                                                                                            | "Identifying sends only your sample, and never stores it."                                                                                                                                                                                                                     |
| Semantic Style, profiles            | "A semantic profile says how the writing should sound. The rewrite is asked to match whichever one is active here."                                     | "A profile is the voice review matches."                                                                                                                                                                                                                                       |
| Deterministic Style, editor         | "These rules define what Deterministic Review checks in your documents."                                                                                | "These rules define what Deterministic Review checks."                                                                                                                                                                                                                         |
| Review, no profile                  | three sentences on what "no findings" does and does not mean                                                                                            | "No scan has run, so there is nothing to report."                                                                                                                                                                                                                              |
| Deterministic Style, language notes | six two-to-three-sentence notes and over-budget field hints                                                                                             | Six registry theses of one sentence each; hints at or under 12 words, safety claims retained                                                                                                                                                                                   |
| Deterministic Style, summaries      | long enumerations of every convention in each section                                                                                                   | One-sentence section summaries at or under 10 words                                                                                                                                                                                                                            |
| Terminology bulk add                | one run-on hint burying the colon rule                                                                                                                  | "One \"term: replacement\" per line; colon terms need a row."                                                                                                                                                                                                                  |
| Semantic Style, editor              | 35-word paragraph explaining semantic versus deterministic rules                                                                                        | "How the writing sounds, not how it is punctuated." (registry)                                                                                                                                                                                                                 |
| Profile revisions                   | 17-word two-sentence thesis, long empty and recall notes                                                                                                | "Published versions are immutable; reviews use the active version." (registry); notes shortened                                                                                                                                                                                |
| Debugging panel                     | 23-word intro and a 60-word enumerated healthy-state paragraph                                                                                          | "Current blockers only, with the setting behind each." (registry); compact honest status                                                                                                                                                                                       |
| Coverage banner                     | four verdict details over 20 words and a 26-word limitation sentence                                                                                    | Verdict details and limitation cause + next action under 20 words                                                                                                                                                                                                              |
| Pending changes / ignored           | long counts and ignore explanation                                                                                                                      | Compact count lines; "Ignored findings are not fixed, leave the count, remain detectable." (registry)                                                                                                                                                                          |
| Settings sections                   | literal Scanning/Styling descriptions, long provider, role and key hints, over-budget refusal copy                                                      | Registry descriptions; auth notes, hints, role descriptions, confirmations and refusal/error copy within budget                                                                                                                                                                |
| Consistency Review                  | long page thesis, preflight disclosure and coverage/refusal text                                                                                        | Registry intro and scope theses; compact preflight keeps subject-based comparison, the first-N per-subject cap, that skipped comparisons are reported in the results, the clean-results caveat, and coverage/gate/failure copy with consent and protected-fact claims retained |
| Deterministic Review                | long unchecked-scope and missing-occurrence warnings                                                                                                    | Compact cause + next action within 20 words, pinning tests still pass                                                                                                                                                                                                          |
| Semantic Review                     | long scope/tracking notes, preservation flag note and gate/failure copy                                                                                 | Registry selected-text thesis; compact scope/tracking notes and refusal copy retaining "not evidence, not clearance" semantics                                                                                                                                                 |

Two claims were folded in rather than dropped, because they appear nowhere else:
the coverage report names the excluded content, and Track Changes cannot be
bypassed. A thesis that is shorter because a safety claim disappeared is a
regression, not a tidy-up.

### Remaining copy surface

The Phase 2 "Still to compact" list is closed: every block it named has been
compacted or moved into the registry, and no audited surface is marked PASS while
carrying a tracked over-budget thesis, field hint, or refusal/warning.

Troubleshooting is the documented exception. `src/taskpane/troubleshooting/checks.ts`
keeps its multi-sentence cause and remedy explanations on purpose: it is the
owning detail surface that Phase 2 relocates rationale to, not a page thesis, so
its surface is marked PASS WITH DOCUMENTED LIMITATION rather than PASS.

## Documented limitations

- **No host evidence.** Every PASS above is a copy and contract review against the
  source and the unit tests. None of it is screen-reader or real-Word evidence.
  `npm run host:matrix` still reports zero fully passing hosts.
- **Troubleshooting detail lengths.** The Troubleshooting page is the owning
  reference surface for long cause and remedy text, so it is the one surface
  marked PASS WITH DOCUMENTED LIMITATION rather than PASS.
- **Budget automation is registry-scoped.** `sectionCopy.test.ts` enforces the
  registry budgets, resolved and non-orphaned keys, and registry-backed
  `SettingsSectionCard` descriptions. It does not statically scan every JSX
  string, field hint, or refusal sentence; those were compacted by hand.
- **`(s)` pluralisation.** `ModelPicker` and `ProfileEditor` still render
  "`{n}` model(s)" and "`{n}` revision(s)". This is machine-flavoured copy, not a
  hierarchy or repetition defect, so it was recorded rather than changed in a pass
  that is meant to leave unverified surfaces alone.
- **Semantic import path.** The matrix requires importing an identified style to
  create an _inactive_ draft. The copy and the code agree, and the unit tests for
  the create-empty and publish paths pass; the import handler was not re-traced in
  this pass.
