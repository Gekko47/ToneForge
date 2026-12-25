# ToneForge — Findings Panes: UX/UI Specification

**Status:** Proposed v2.0; UX-1 and UX-4 approved and UX-2, 3, 5, 6 and 8 built (2026-12-25); UX-7 is open · **Date:** 2026-12-25 · **Reviewed against:** `main` at `e4033b8`
**Scope:** the **Review document** workspace, its Style, Tone and Substance lenses, the pane header on those pages, and the **Review selection** result, in a narrow Word task pane.
**Goals, in order:** one consistent look and vocabulary · fewer taps · easier reading · faster response.

**What changed since v1.2.** v1.2 was written while the three-engine plan was in progress. All 62 batches have since landed and the old review pages were deleted (`ec18eb9`), so much of what v1.2 told us to keep or replace no longer runs. This version:

- restates the starting point from the code that ships today (§1), including **eight defects to fix before any redesign** (§9, phase A);
- removes proposals that contradicted accepted decisions: overriding a blocked replacement, renaming *Write a replacement*, a run-time estimate nobody has measured, and applying with tracked editing off (§2);
- replaces the modal drawer with an **in-page sheet** (§4.2), because a modal would silence the pane's only live region;
- adds the data, status and performance work the screens depend on (§6, §7), which v1.2 assumed already existed;
- replaces "applying to work in progress" with ordered, testable phases (§9).

---

## 1. Where the code is today

### 1.1 What runs

| Surface | Code |
| --- | --- |
| Review document, Style, Substance | One page, [ReviewWorkspace.tsx](../src/taskpane/workspace/pages/ReviewWorkspace.tsx), filtered by a `lens` prop |
| Tone | A **separate** page, ToneLens.tsx, over the same store |
| Findings | ToFixTray.tsx → one-at-a-time expanding ReviewItemCard.tsx → ResolutionBar.tsx |
| View-model and status | [reviewItem.ts](../src/taskpane/workspace/reviewItem.ts), [resolutions.ts](../src/taskpane/workspace/resolutions.ts), [queueStore.ts](../src/taskpane/workspace/queueStore.ts) |
| Review selection | [SemanticReview.tsx](../src/taskpane/pages/SemanticReview.tsx) |

**No longer reachable.** v1.2 named these as the base to build on. Nothing in the running pane mounts them: `FindingDetailOverlay`, `FindingDetail`, `FindingTypeList`, `IgnoredFindings`, `EvidenceSplit`, `CoverageBanner`, `StaleBanner`, `ConsistencyReviewResults` (with its "Why 72%?"), `AiReviewSection`, and the shared `CoverageSummary`, `ReviewModeCard`, `MetadataRow` and `ProfileIndicator`. Delete them (A8); do not extend them.

### 1.2 Defects to fix first

"Rendered" means confirmed by rendering the real components in a throwaway test. "Read" means established from the source.

| # | Defect | Evidence |
| --- | --- | --- |
| **F1** | **The header contradicts the list.** The Style page header says "Open: No findings" in green while the list says "2 open". Every caller passes `openSummary: null` | Rendered. [PaneRouter.tsx:988](../src/taskpane/shell/PaneRouter.tsx#L988) |
| **F2** | **Individual Style findings cannot be fixed.** *Fix* is always the first, primary-styled button and always disabled; *Next* is disabled too. `useStyleQueue` never supplies `accept`, `acceptAllOfType` or `next`. This is a **regression**: the page removed in `ec18eb9` could apply them. Style *groups* still apply | Rendered. [useStyleQueue.ts:43](../src/taskpane/workspace/useStyleQueue.ts#L43) |
| **F3** | **Skipping cannot be undone** on Review document, Style or Substance. Only the Tone page passes `onRestore` | Read. [ReviewWorkspace.tsx](../src/taskpane/workspace/pages/ReviewWorkspace.tsx) |
| **F4** | **Tracked editing off leads to a refusal.** The confirmation says "Apply these changes anyway?", but the apply path always refuses while the preference is off (ADR-0005, ADR-0058). Two taps, no result | Read. [trackedEditing.ts](../src/reformat/trackedEditing.ts); deviation 23 |
| **F5** | **The list is not in priority order.** Items follow engine order, so low-priority items appeared above a high-priority one | Rendered |
| **F6** | **Fixed work disappears.** After a group is fixed the re-scan drops it and its status, so "resolved" never counts it. Journey J4 asserts the item is gone | Read. [queueStore.ts](../src/taskpane/workspace/queueStore.ts) `setItems` |
| **F7** | **"Not an issue" overpromises.** It says "Dismiss this finding for this document" but lasts only while the pane is open. A status can also be lost sooner, because the item key contains the text offset and any edit above moves it | Read. [occurrenceIdentity.ts](../src/taskpane/occurrenceIdentity.ts) |
| **F8** | **Several live regions.** `EngineRunPanel`, `ReplacementPanel` and `ToneLens` each render `role="status"`, against the one-region rule (ADR-0062) | Read |

### 1.3 Friction and inconsistency

| # | Problem | Evidence |
| --- | --- | --- |
| P1 | **Findings start far down the page.** With no profile and no AI run there are **11 controls and five sections** before the first finding. AI results add two coverage boxes and a tone overview | Rendered |
| P2 | **The workspace has no side padding.** The shell is full-bleed and expects each surface to inset itself; neither workspace page does, so text meets the pane edge | Read. [PageContainer.tsx](../src/taskpane/shell/PageContainer.tsx) |
| P3 | **Each option carries a visible helper sentence**, and Substance offers up to 11 options in one wrapping row, several disabled | Read. [substanceOptions.ts](../src/taskpane/workspace/presenters/substanceOptions.ts) |
| P4 | **Same task, different behaviour.** Style reports success in a toast; Tone and Substance close their panel without a message. Restore, *More* and Quick/Full exist only for Tone. Two run panels (`RunPanel`, `EngineRunPanel`) describe the same act | Read |
| P5 | **Style locations are unreadable.** Items say "Characters 70–79" and quote only the bare token, with no surrounding words and no section | Rendered |
| P6 | **Chevrons are reversed** against the disclosure panels on the same page: a closed card points down and an open one points right. The Substance icon is a tick, which reads as "passed" beside a conflict | Read. [icons.ts](../src/taskpane/theme/icons.ts) |
| P7 | **Passages are side by side** at 360 px and wider, about 20 characters a line | Read. PassagePair.tsx |
| P8 | **Two scans per visit.** With auto-scan on, opening the Style page runs the whole deterministic review twice: the observer's, used only by the header and Home, and the page's own | Rendered (2 acquisitions) |
| P9 | **Changing lens loses work.** Tone is a different component, so moving to or from it re-scans Style and **aborts a running AI review** | Read. [useWorkspaceToneRun.ts](../src/taskpane/workspace/useWorkspaceToneRun.ts) cleanup |
| P10 | **Review selection** stacks four headed sections, prints both paragraphs with nothing marked, and puts the buttons last | Read. [SemanticReview.tsx](../src/taskpane/pages/SemanticReview.tsx) |

### 1.4 Keep

The `ReviewItem` contract and its no-dead-end rules; the session store above both shells; consent, Send and session-grant gates; the reviewed-apply path; the wording ladder; plain-word confidence; `StickyActionBar`, `DisclosurePanel`, `StatusBadge`, `LoadingState` and the shell announcer.

---

## 2. Rules this spec must respect

v1.2 broke the first five. If an owner wants a different answer, amend the ADR first.

| Rule | Source | Consequence here |
| --- | --- | --- |
| A changed protected fact **blocks** Apply; a possible one needs a tick | ADR-0164 | The live read-out explains a block; it never turns it into a warning |
| The author's options come first, and *Ask for a suggested rewrite* exists only inside the replacement view | ADR-0164 | Label stays **Write a replacement**. It fits (§3.3) |
| Every document change is a managed tracked change | ADR-0005, ADR-0058 | With tracked editing off, offer to turn it on instead of offering Apply |
| Send states destination, model and size | ADR-0163 | These stay visible beside Send, with what is excluded |
| Unmeasured durations are not claimed | [perf-baselines.md](../docs/perf-baselines.md) | Show passages and requests, never "About 3 min" |
| Engine proposals are previewed before they are applied | ADR-0161 | The sheet shows before and after beside the button, so no separate *Preview* tap is needed |
| Engine results are not merged, scored or ranked against each other | ADR-0161, ADR-0162 | *All* groups by each engine's own priority and labels every row with its lens (UX-1, approved) |
| An apply that succeeds advances | ADR-0141 | One rule for every decision (§5.3) |
| One h1, in the pane header; one parent link per page | ADR-0137, ADR-0138 | The sheet title is an `h2`; the parent link moves into the header (§4.3) |
| No percentages for confidence, no composite score | ADR-0165 | "8 of 31" is progress, not a grade |
| Components and presenters cannot import Word, reformat or stores | `eslint.config.mjs`, D14 | New actions arrive as callbacks through `workspace/services/` |

---

## 3. One visual system

### 3.1 Tokens

New and migrated components use Griffel `makeStyles` with **Fluent tokens only** (ADR-0130). v1.2 specified `--tf-*` values; those belong to the frozen legacy stylesheet.

| Role | Token | Value |
| --- | --- | --- |
| Sheet title | `fontSizeBase400`, `lineHeightBase400`, semibold | 16/22 |
| Row headline, buttons, anything read or acted on | `fontSizeBase300`, `lineHeightBase300` | 14/20 |
| Labels, locations, helper text | `fontSizeBase200`, `lineHeightBase200` | 12/16, the minimum |
| Weights | `fontWeightRegular`, `fontWeightSemibold` | 400, 600 |
| Side padding of every surface | `spacingHorizontalL` | 16 |
| Between related items / between blocks | `spacingVerticalS` / `spacingVerticalM` | 8 / 12 |
| Corners | `borderRadiusMedium` | 4 |
| Lines | `colorNeutralStroke2`, 1 px | |
| Marked words | `colorStatusWarningBackground1`, **plus** underline and semibold | Never colour alone |
| High-priority bar | `colorStatusDangerForeground1`, 3 px, plus hidden text | |

Headings set size, weight and `margin: 0` themselves, because the global `h2` rule adds a 20 px top margin.

### 3.2 One pattern per job

This table is the consistency contract. A screen in scope may not introduce a second way to do any of these.

| Job | The one pattern | Replaces |
| --- | --- | --- |
| Open a finding | Row → sheet | Expanding card |
| Decide | Sheet footer: decision row, then quiet row | Wrapping option bar, helper sentence per option, *More* menu, *Preview changes* + *Apply* |
| Report an outcome | Result line in the footer, spoken by the shell announcer | Toast, silent close, local `role="status"` |
| Undo a skip | *Undo* in the result line; *Reopen* in the Skipped view | *Restore*, on Tone only |
| Say why something is unavailable | One visible sentence beside the control, linked with `aria-describedby` | A sentence under every option |
| Quote the document | `PassageBlock`: section name, words in context, marks, *Go to* | Side-by-side pair, "Characters 70–79", bare tokens |
| Collapse detail | `DisclosurePanel` (right when closed, down when open) | Card toggle with the reverse meaning |
| Describe coverage | *What was checked* sheet | Up to three coverage boxes |
| Start or repeat AI work | One start panel for every lens | `RunPanel`, `EngineRunPanel`, *Re-check tone* |
| Warn about the whole list | One strip above the list | Message bar, status paragraph and button in different places |

**Icons.** Style `DocumentBulletList`, Tone `TextGrammarWand`, Substance `BranchCompare` or `ArrowSwap` (both are in the installed icon package), never a tick. Rows use the 20 px variants, added to [icons.ts](../src/taskpane/theme/icons.ts).

### 3.3 Width and measured fit

Design at **320 px**; hold from 300 to 600 px and at 200–400% zoom. The content column is 288 px, or 271 with a classic scrollbar. The pane width and scrollbar are assumptions until checked in Word (§10).

Widths below were measured with the installed Segoe UI fonts on Windows, adding 26 px for a Fluent button's padding and border.

| Content | Width | Result at 271 px |
| --- | --- | --- |
| Fix it myself + Write a replacement (102 + 155 + 8 gap) | 265 | **Fits**, if buttons take their natural width. v1.2 assumed equal halves and so renamed the button |
| I’ll fix it myself + Write a replacement | 281 | Wraps with a scrollbar; use *Fix it myself* |
| Acknowledge and skip + Not an issue, standard button padding | 275 | **Wraps**. With 8 px side padding: 255, fits |
| Not a conflict + Acknowledge and skip, 8 px padding | 262 | Fits |
| Four tabs, `size="small"`: All 31, Style 9, Tone 6, Substance 8 | 244 | Fits; `medium` is 276 and does not |
| Same tabs with larger counts (131, 99, 16, 18) | 269 | Just fits; at 300 px the strip scrolls |
| Send 12,400 words and review | 217 | Fits |
| Average characters per line: 14 px / 14 px semibold / 16 px semibold | | 45 / 43 / 38 |

So: footer buttons are **natural width with an 8 px gap**, wrapping when they must; quiet buttons use `spacingHorizontalS` side padding and no minimum width.

### 3.4 Budgets

| # | Budget |
| --- | --- |
| **B1** | On the list, pane header ≤ 90 px; run bar, tabs and status line ≤ 120 px more (≤ 160 while Send is offered). At 320 × 640 at least two rows are visible without scrolling once a review has run |
| **B2** | A row has at most three text lines and one optional inline button; a chip appears only when the item is not open |
| **B3** | A sheet shows at most five blocks before anything is expanded |
| **B4** | A footer has at most two rows and four buttons, one of them filled. No overflow menu |
| **B5** | At most two chips per sheet: priority and confidence |
| **B6** | No box inside a box; no horizontal scrolling at 320 px or 400% zoom |
| **B7** | Headline ≤ 60 characters, what differs ≤ 120, row location ≤ 38, single button ≤ 30. **Presenters aim for these; the layout never depends on them.** Engine text can be longer, so it wraps or clamps with the full text one tap away, and is never cut mid-fact |
| **B8** | Targets ≥ 32 px high (≥ 24 for a tab), 8 px apart. Today's `size="small"` buttons on Home and in the workspace move to medium |

---

## 4. Structure

### 4.1 One page, four tabs

```text
LIST   All · Style · Tone · Substance      one component, always mounted
  │ tap a row                 ▲ Back or Esc: same scroll position, focus on the row
  ▼                           │
SHEET  one finding            replaces the list area inside the page
  └─ replacement view         a mode of the same sheet
List-level sheets: What was checked · Minor differences · Checked and explained · Document style
```

- `ToneLens` is folded into `ReviewWorkspace`. The lens becomes page state, initialised from the route, so **switching tab never unmounts a run controller, re-scans or cancels a review** (P9).
- *Style*, *Tone* and *Substance* stay in the side navigation (D40) and select the matching tab. Route keys and ribbon arrivals do not change. Choosing a tab updates the active route, so the drawer highlight and the page title stay true.
- The start panel's ticked lenses follow the entry point: all ready lenses from *Review document*, only that lens from *Tone* or *Substance*. This preserves today's single-engine runs.

### 4.2 The sheet is in the page, not a modal

v1.2 used a Fluent overlay `Drawer`. A Fluent modal marks everything outside itself `aria-hidden`, and the shell's one live region sits outside it ([announcementContext.tsx](../src/taskpane/shell/announcementContext.tsx)). Outcomes announced while a finding was open could go unspoken, and adding a second region would break ADR-0062.

Instead the sheet is a `<section>` that takes the place of the list. The list stays mounted under `hidden`, so its state and scroll position survive. The footer uses `StickyActionBar`. There is no portal or focus trap, and no Drawer code to load. `Esc` closes the sheet unless the navigation drawer is open or a text box holds unsaved wording; in that case focus stays and the footer asks *Discard your wording?*

### 4.3 Header

```text
┌ ☰  Review document                  ‹ ┐
│    Open   23 findings                  │
└────────────────────────────────────────┘
```

- **At most two markers**, chosen in this order: Word unavailable or scan error → In progress or Stale → Open N findings. While a sheet is open only the first two kinds show.
- **The number is the list's number.** It comes from the workspace store, not from the observer (F1). Home's lens rows use the same summary.
- Last scan, scope, profile, coverage and provider move to *What was checked*. A missing provider is stated in the start panel, where it matters.
- The *Back to Home* row becomes an icon button in `PaneHeader`'s existing `actions` slot, with the same accessible name and destination (ADR-0137). This returns about 48 px and costs no extra tap.

---

## 5. Screens

`«…»` marks differing words. `⌖` is *Go to*. `▌` is the High-priority bar.

### 5.1 Start, running and run bar

```text
│ ✓ Style      how it is written         │
│   Checked on this computer             │
│ ☑ Tone       how it sounds             │
│   Allowed 19 Dec · Manage              │
│   ◉ Quick, a sample   ○ Full           │
│ ☐ Substance  what it says              │
│   [ Allow ]                            │
│                                        │
│ To OpenRouter · model-name             │
│ Exact text is sent, nothing is stored. │
│ Headers, footers, notes and comments   │
│ are left out.                          │
│ [ Send 12,400 words and review ]       │
```

- **Style runs on arrival**, as now (J1: one action). It has no tick box and needs no *Review Style only* button; v1.2 would have added a tap here.
- On *Review document* the list is the page and AI work sits in the **run bar**. Before any consent it is one line, "Add Tone and Substance ›", which opens this panel in place. **Once a lens is allowed** it is two lines, "To OpenRouter · model-name" and **[Send 12,400 words and review]**, so a repeat run stays at two actions (J2) and Send still states destination, model and size (ADR-0163). *Options* opens the full panel.
- On the Tone and Substance tabs the full panel is open until that lens has a result.
- **Quick/Full appears here for Tone whenever sampling applies.** Today it exists only on the Tone page, so a combined run cannot choose Full. The line beneath gives passages and requests.
- *Allow* writes the consent record as today. *Stop AI re-checks* stays available in this panel while a session grant exists.
- **Running** is a fixed-height block, one line per lens with a stage and count, plus *Cancel*. Findings stay usable below. Afterwards the bar reads "Reviewed 12,400 words · 16:04 ⟳".
- A lens that fails shows "Tone did not finish: *reason*. Try again" in the bar; other results stay.

### 5.2 List

```text
│ Reviewed 12,400 words · 16:04        ⟳ │
│ [All 23][Style 9][Tone 6][Substance 8] │
│ Open ▾              ━━━━━━────  8 of 31│
│ Fix first                              │
│▌ Completion date differs             › │
│▌ Substance · Section 2 and 5.2         │
│▌ Summary sounds more certain than    › │
│▌ section 5                             │
│▌ Tone · Summary                        │
│ Worth a look                           │
│  Spelling: 14 use -ise, 1 uses -ize  › │
│  Style · whole document                │
│  [ Change 1 to -ise ]                  │
│ Minor differences (4)                › │
│ Checked and explained (11)           › │
│ Document style                       › │
│ What was checked                     › │
```

- **Order.** *Fix first* (high), then *Worth a look* (medium). Within a group: Substance, Tone, Style, then document position. Lens tabs omit the lens name and use the same order. Low and information items are in *Minor differences*, whichever engine they come from; today only Tone does this.
- **Tab counts are open items** and match the header. The bar shows resolved of all.
- **Status menu:** Open (default), Skipped, Fixed, All, and *Copy review log*. Resolved items leave the Open view; today they stay in place. If the last open item is resolved: "All done here. 8 fixed or skipped."
- **Quick fix** appears only when a group is exact and safe, the profile expects one form, and tracked editing is on. It makes the change named on the button. A single finding with an exact correction gets the same strip.
- **One strip** above the list, first that applies: tracked editing off ("Changes are made as tracked changes, and tracked editing is off. **Turn on**"), stale ("3 items may have changed. **Re-check**"), limited coverage ("Tone read 40% of the text. **Details**"), no profile ("Showing consistency checks only. **Create a style profile**").
- **Document style** holds today's `StyleDocumentSummary`, including *Update your profile to match the document*. It moves off the page, not out of the product.
- An empty lens says "No differences found in Style" and links to *What was checked*.

### 5.3 Sheet

```text
│ ‹ Tone                     ▲ ▼  3 of 12│
│ Summary sounds more certain than       │
│ section 5                              │
│ [Fix first] [Likely]                   │
│ No qualifying words here, while most   │
│ claims in this section are qualified.  │
│                                        │
│ This passage · Summary               ⌖ │
│ ▌ We «will deliver» the full system    │
│ ▌ by March and costs «will not rise».  │
│ Compared with · Section 5.2          ⌖ │
│ ▌ We «expect» to deliver the system    │
│ ▌ «around» March, «subject to testing» │
│ About this finding                   › │
├────────────────────────────────────────┤
│ [Fix it myself] [Write a replacement]  │
│ Acknowledge and skip · Not an issue    │
```

| Block | Rule |
| --- | --- |
| Header | Back, lens, previous and next over **open** items in the current list order, position |
| Title, chips | `h2`; priority and confidence in words (§5.7) |
| What differs | What is different and where, never who is wrong |
| Passages | Stacked at every width; section name, not character offsets; three lines, windowed around the marks; *Show full passage* expands to the stored 240 characters |
| About this finding | Collapsed: why it matters, what was checked, how sure, related findings in other lenses, technical details, *Copy summary* |
| Footer | The decision, then the quiet row. A result line or a question **replaces** the footer; it never stacks above it |

**After any decision, one rule.** On success the sheet **advances to the next open item** and the footer's top line reports the last outcome for that item: "Skipped. **Undo**" or "Changed 1 place, tracked in Word. **View**". On refusal it stays put and shows the refusal sentence. *Undo* is offered only for status changes; document changes are undone in Word. The line remains until the next decision and does not time out.

### 5.4 Style

```text
│ Spelling: 14 use -ise, 1 uses -ize     │
│ Your profile expects -ise.             │
│ -ise ━━━━━━━━━━━━━━━━━━━━━━━━━━━  14   │
│ -ize ━                             1   │
│ To change (1)                          │
│ ▌ …we will «organize» the review of… ⌖ │
│   organize becomes organise            │
```

| Situation (existing data) | Decision row |
| --- | --- |
| Preselected and safe (`preselectedOptionId`) | **[Change 14 to -ise]** |
| `profile_conflict`, `no_dominant`, or mixed with no profile preference | One option per form, up to four, nothing preselected. Choosing one updates *To change* in place, and the filled button becomes **[Change 14 to -ize]**. *Update your profile to match the document* sits under the options when available |
| Single finding with an exact correction | **[Fix]**, plus **[Fix all 9]** when its group allows batch approval |
| Report-only or possible inconsistency | **[Go to]** and the reason there is no automatic fix |

Where some places need hand editing, the button gives the number it will change and the body lists the rest: "2 more need editing by hand". Today's *Preview changes* and *Apply* pair is removed because the preview is already on screen.

### 5.5 Tone and the wording ladder

| Step | What the sheet does |
| --- | --- |
| Understand | §5.3. Nothing is sent |
| Fix it myself | Selects the passage in Word. Footer: **[Re-check]** · Back |
| Write a replacement | Replacement view |
| Ask for a suggested rewrite | Only inside the replacement view |

```text
│ ‹ Your replacement                     │
│ Why it differs: no qualifying words  › │
│ ┌────────────────────────────────────┐ │
│ │We expect to deliver the full       │ │
│ │system by March.                    │ │
│ └────────────────────────────────────┘ │
│ Closer to what is expected.            │
│ No figures or dates change.            │
├────────────────────────────────────────┤
│ [ Apply my replacement ]               │
│ Ask for a suggested rewrite · Cancel   │
```

- **Live check.** The existing local `onCheck` runs 600 ms after typing stops and again on Apply, so *Check my wording* goes. Three outcomes: fine; **needs a tick** ("I have checked these changes and they are intended"); **blocked**, with the reason and Apply disabled.
- **Asking.** The footer becomes "Send this paragraph (about 85 words) to OpenRouter? **[Send and ask]** Back", with *Allow* first if needed. The suggestion lands in the same box with *Restore my text* and marked changes (§5.9). It is never applied by itself.
- *Update standard*, currently always disabled because no handler is supplied, is not shown until it works.

### 5.6 Substance

```text
│ A · Section 2                        ⌖ │
│ ▌ …delivery takes «12 weeks» from…     │
│ B · Section 5.2                      ⌖ │
│ ▌ …a «14 week» programme starting…     │
│ Also stated in 2 other places          │
├────────────────────────────────────────┤
│ Which is right?                        │
│ [12 weeks] [14 weeks]                  │
│ Not a conflict · Acknowledge and skip  │
```

Buttons show the values when both are short and distinct; otherwise *Statement A* and *Statement B*. The accessible name always includes the section ("14 weeks, section 5.2, is right").

After choosing, the sheet prepares the alignment at once and shows **Section 2 now** and **Would become**, the note about dependent totals, and:

- exact value located: **[Change section 2 to 14 weeks]**, with *Write a replacement* and *Change my choice* in the quiet row;
- not exact or not confirmed: **[Fix it myself] [Write a replacement]**, with the reason, and *Change my choice* in the quiet row.

This merges *Statement*, *Make this match* and *Apply this change* into two taps with the preview still shown. *Re-check with AI* takes the decision row once a statement has been edited. *Neither: investigate* becomes *Acknowledge and skip* with an optional note (UX-4, approved).

Offer the change only when the existing service returns a proposal; do not predict it in the presenter.

### 5.7 Words

| Internal value | Shown |
| --- | --- |
| Priority high / medium / low, info | Fix first / Worth a look / Minor |
| Tone and Style confidence high / moderate / low | Clear / Likely / Possible |
| Substance: direct comparison / distinct model / same model twice / unconfirmed | Found by comparison / Two models agree / Checked twice / Possible |
| Status acknowledged / fixed / notAnIssue / needsRecheck | Skipped / Fixed / Not an issue / Needs re-check |

*About this finding* carries the full sentence, including "checked twice by the same model". One name per action throughout: *Change 14 to -ise* → "Changed 14 places, tracked in Word". Never shown: baseline, dimension, adjudication, fingerprint, cluster, group key, rule IDs outside technical details, percentages for confidence.

### 5.8 States

| State | Behaviour |
| --- | --- |
| Tracked editing off | Strip with *Turn on*; decisions that write are replaced by the same sentence. Skip, dismiss and *Go to* still work |
| Text changed while a sheet is open | "This text has changed" and **[Re-check]** in place of the decision |
| Passage cannot be located | Reason under its label; *Go to* disabled; decisions that need it say so |
| Stale after a run | One strip for all engines. *Re-check* runs local checks and uses AI only within the session grant |
| Cancelled | Findings so far stay; the bar says "Stopped" |
| Skipped / Fixed view | Skipped items offer *Reopen*. Fixed items are read-only |
| Consent withdrawn | As today: work stops and that lens's results clear |

### 5.9 Review selection

Use the same sheet frame: what differs in plain words, one editable revision box with **Changes / Final**, a one-line preservation status, the full assessment collapsed, and a sticky footer **[Apply revision]** · Keep original · Regenerate.

- *Changes* marks added and removed words with text alternatives, from a pure word-level `diffWords`. Above 600 words a side it shows both texts.
- Observations that match go inside the collapsed section; deviations lead, without dimension names.
- The preservation gate is unchanged: hard failures disable Apply, soft warnings need the tick.
- **Editable text is new behaviour.** The current page applies the model's exact revision. Edited text must pass the same preservation check before Apply, so it ships separately (D3).

---

## 6. Data the screens need

| Need | Today | Change |
| --- | --- | --- |
| Section and context for Style passages | Bare token and character offsets | Pass presenters a `place(nodeId, start, end)` callback returning section heading, windowed text and mark range. Build it from the document structure the workspace already reads for its stale baseline |
| Marked words | None | `marks: [start, end][]` on `ReviewPassage`. Style: the token. Substance: the value span. Tone: measured markers only; otherwise unmarked, never guessed |
| Tally | Sentence only | `tally` from `VariantGroupSummary` forms and counts |
| Short button labels | "Change 14 occurrences to use "-ise" throughout" | `shortLabel` on `ResolutionOption`; the long label becomes the accessible description |
| Footer partition | Flat `resolutions`, `overflow` flag | `placement: "decision" \| "quiet" \| "about" \| "passage"`; schema rejects more than two filled-row actions (four for form choices) or more than two quiet ones. Remove `overflow` and the per-card *Next* |
| Fixed items | Dropped on re-scan | The store keeps an item it marked *fixed* after a **verified apply**, in a session-only settled list. An item that merely vanishes is not counted as fixed |
| Stable status | Key includes offset | On `setItems`, carry a status to the unmatched item with the same rule, node and text at the nearest offset within the existing 400-character tolerance; if two match equally well, leave it open |
| Applying one finding | Lost in `ec18eb9` | `src/reformat/findingApply.ts` on the pattern of [styleResolutionApply.ts](../src/reformat/styleResolutionApply.ts) (`planChanges` → `applyReviewedPlan`), called through one narrow workspace service with an exact ESLint allowlist entry |
| Shared summary | Header reads the observer | `WorkspaceSummary { open, phase, stale, finishedAt }` in the shell state |

`resolutions` keeps its invariants: at least one option, a visible reason for every disabled one, a preview for every write, `suggest` only under `replace`. Nothing new is persisted.

### Components

| Component | Replaces | Target lines |
| --- | --- | --- |
| `RunBar`, `StartPanel` | `RunPanel`, `EngineRunPanel`, `AiRunArea` | 150, 300 |
| `LensTabs`, `StatusLine` | Drawer-only lens switching, tray header | 100, 120 |
| `ReviewList`, `ReviewRow` | `ToFixTray`, card header | 250, 150 |
| `ReviewSheet`, `DecisionFooter` | `ReviewItemCard`, `ResolutionBar` | 250, 250 |
| `PassageBlock` | `PassagePair` | 150 |
| `StyleSheetBody`, `ToneSheetBody`, `SubstanceSheetBody` | `WhyItDiffers`, `PositionSummary`, `AlignmentPreview` | 200 each |
| `ReplacementView` | `ReplacementPanel` | 250 |
| `ListSheets` | `CoverageNotice`, `ToneOverview`, `ExplainedDifferences`, inline `StyleDocumentSummary` | 250 |
| `ChangeMarks` | `SemanticRewriteComparison` | 150 |

Every new file stays under the 400-line guard. Do not keep old and new versions side by side after a phase ends.

---

## 7. Performance

| # | Cause | Change | Check |
| --- | --- | --- | --- |
| R1 | Two full scans per visit (P8) | The workspace owns the scan while one of its routes is open. The observer keeps its cheap content check, to signal *stale*, but does not run its own review | One acquisition on opening each route with auto-scan on |
| R2 | Leaving and returning re-scans | Lift the Style report beside the Tone and Substance results; on return, compare the content hash and re-scan only if it changed | Return with no edit: no new acquisition |
| R3 | Changing lens remounts | One page (§4.1) | Four tab changes: no scan, no abort |
| R4 | Several document reads at once: preflights, stale baselines and links each take a snapshot | Share one in-flight snapshot between readers that ask at the same moment. **Never** reuse one for the pre-Send, at-write or freshness checks | Read count per open recorded before and after; not higher |
| R5 | Each progress tick re-renders the page and every card | Progress lives in `RunBar`; rows are `React.memo` with stable callbacks | A progress tick renders no `ReviewRow` |
| R6 | Every item is rendered | First 40 rows, then *Show 40 more*. Only one sheet body is mounted | 500 items: ≤ 40 rows in the DOM |
| R7 | Dead components, two run panels | Delete (A8, B2) | Initial task pane no larger than the 647,903-byte baseline. It is 893 bytes over today |

R4 to R6 come from reading the code and have not been profiled. Record a before figure first and drop any item that does not show a gain. R1 must keep *Scan now* working: today the ribbon command drives only the observer, so pressing it with the Style page open does not refresh the list. It should re-scan the workspace.

---

## 8. Taps

Counted from the visible list with results present and tracked editing on.

| Task | Today | Target |
| --- | ---: | ---: |
| Fix an exact, safe group | 1 for the one opened automatically, 2 for others | **1** |
| Fix one exact finding | Not possible (F2) | **1** |
| Decide between two forms | 3 | 3 |
| Skip ten items in a row | 20 | **11** |
| Align one value with another | 4 | **3** |
| Apply my own wording | 3 | 3 |
| Change lens | 2 | **1** |
| Undo a skip | Not possible outside Tone | **1** |
| Turn on tracked editing when it blocks a change | Refused after 2, then a trip to Settings | **1** |
| First result with Tone and Substance, from Home | 4 | 5 (UX-5) |
| Repeat run, from Home | 2 | 2 |

Two rows stay at 3 on purpose: choosing a form and writing wording are real decisions. The very first AI run of both lenses rises by one because the full panel no longer sits above the findings; with one lens it is 4, still within J2's limit.

---

## 9. Delivery

Each phase ships on its own and leaves no half-migrated screen. Run `npm run verify` before each commit.

### Phase A — Correct what is there (no redesign, no decisions needed)

| Step | Work | Accept when |
| --- | --- | --- |
| A1 | Header and Home read the workspace summary (F1) | A router test shows the same count in the header and list; the header never says "No findings" while items are open |
| A2 | Restore applying a single exact finding, and *Fix all* where batch approval holds (F2). Report-only findings lead with *Go to* | A journey test applies one finding through `applyReviewedPlan`; no item leads with a disabled button |
| A3 | Restore skipped items in every lens (F3) | J5's restore case runs on all three |
| A4 | Replace the tracked-off confirmation with *Turn on tracked editing*, sharing the Settings control's enable path (F4) | No path offers Apply and then refuses because of the preference |
| A5 | Priority order; minor items collapsed for every engine (F5) | Order test over mixed engines |
| A6 | Keep fixed items; carry statuses across shifted text; "for this session" in the dismiss copy (F6, F7) | Fixing a group gives "1 resolved"; an edit above a skipped item keeps it skipped |
| A7 | Route local status text through the shell announcer (F8); 16 px side padding (P2); correct the card chevrons (P6) | One `role="status"` in the pane; `role="alert"` only for errors |
| A8 | Delete the unreachable components in §1.1 with their tests, copy keys and CSS allowlist entries. `inlineType.test.ts` names two of them as fixtures, so update it | Repository search finds no reference |

### Phase B — One list, one sheet

| Step | Work |
| --- | --- |
| B1 | Data fields and store changes (§6), with schema tests. No visual change |
| B2 | Fold Tone in; `LensTabs`, `StartPanel`, `RunBar`; scan ownership and lifted Style report (R1–R3) |
| B3 | `ReviewList`, `ReviewRow`, `StatusLine`, list-level sheets, two-marker header, parent link in the header |
| B4 | `ReviewSheet`, `DecisionFooter`, `PassageBlock` and the three bodies; delete the card, tray and option bar |

B3 and B4 must ship together: rows without a sheet have nowhere to go.

### Phase C — Wording

C1 `ReplacementView` with the live check, for Tone and Substance. C2 `ChangeMarks` for suggested rewrites.

### Phase D — Review selection

D1 sticky footer, collapsed matches, one-line preservation status. D2 marked changes. D3 editable revision with re-validation.

### Phase E — Measure

E1 rendering work R4–R6, each with before and after figures. E2 Word-host checklist (§10).

**With each phase,** update the [user guide](../docs/user-guide.md), [state matrix](../docs/ux-state-matrix.md), [accessibility notes](../docs/accessibility.md) and journey tests, and record ADR amendments for decisions taken in §11.

---

## 10. Verification

1. **Budget tests** for each lens and state: B2–B5; every disabled control has a visible linked reason; exactly one polite live region; `suggest` renders only in the replacement view.
2. **Journey tests** assert the *Target* column of §8 through the real components.
3. **Rule tests:** a blocked replacement cannot be applied; tracked editing off never reaches the apply service; no provider call without both consent gates; tab changes do not abort a run.
4. **Focus tests:** opening moves focus to the title; Back returns it to the row, or to the next row if that one has gone; advancing moves it to the new title; unsaved wording is not lost to `Esc`.
5. **Style guard:** extend the existing source-scanning tests so `workspace/` contains no `tf-` class (`RunPanel` has several today) and no `whiteSpace: "nowrap"` without an ellipsis. `controlSizing.test.ts` already rejects fixed widths above 200 px.
6. **Read and render counts** from §7.
7. **Human check in Word — an agent never marks this passed.** Record in [manual-verification.md](../docs/manual-verification.md): real pane width and scrollbar; 320, 400 and 600 px; 100, 200 and 400% zoom; light, dark and high contrast; keyboard only; a screen reader speaking outcomes with a sheet open; Word on Mac and web.

jsdom has no layout, so heights in B1 and fit in §3.3 can only be proved by item 7 or a browser harness. A Playwright screenshot harness is optional and not proposed here.

---

## 11. Decisions for the owner

Phase A needs none of these.

| ID | Decision | Recommendation |
| --- | --- | --- |
| **UX-1** | May *All* group items from three engines under *Fix first* and *Worth a look*? ADR-0161 forbids a "flattened finding stream" | **Approved 2026-12-25**, with the lens named on every row and no cross-engine score. ADR-0161 and ADR-0162 are amended |
| **UX-2** | One-tap fix from a list row for exact, safe changes, without opening the preview | **Built 2026-12-25.** **Yes.** The button names the change and Word tracks it. J4 already allows one tap |
| **UX-3** | Advance after every successful decision, including document changes | **Built 2026-12-25.** **Yes**, as in ADR-0141 |
| **UX-4** | Fold *Neither: investigate* into *Acknowledge and skip* with an optional note | **Approved 2026-12-25.** These items now count as resolved, where *investigate* left them open |
| **UX-5** | On *Review document*, before any AI consent, show the full AI panel or one line | **Built 2026-12-25.** **One line.** Findings come first, at the cost of one tap on the first AI run only |
| **UX-6** | Shorten *I’ll fix it myself* to *Fix it myself* | **Built 2026-12-25.** **Yes**; it lets both author options share one row. Amend the wording in ADR-0164 |
| **UX-7** | Make *Not an issue* survive closing the pane | **Not now.** ADR-0162 defers stored status. A6 corrects the promise first |
| **UX-8** | Move *Back to Home* into the header as an icon on these pages | **Built 2026-12-25.** **Yes** |
