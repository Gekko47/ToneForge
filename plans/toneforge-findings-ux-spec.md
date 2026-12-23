# ToneForge — Findings Panes: UX/UI Specification

**Status:** Proposed v1.2 — a standalone document. It is a companion to `toneforge-three-engine-implementation-plan-v2.md` (v2.1) and **does not amend that plan**: its batches are already in progress, so §10 says how to apply this spec to work that already exists. · **Date:** 2026-12-19
**Scope:** the unified **Review document** page, the three lens views (Style, Tone, Substance) and the **Review selection** result: how findings are listed, opened, understood and resolved in a **narrow Word task pane**. Plan section and batch references (§3.9, W4.11a …) are to the v2.1 plan, whose numbering is stable.
**Evidence:** read from the `ToneForge-main` source (components, CSS, tokens, shell). Pane geometry is an **assumption** until measured in Word (§2.1); it is stated so tests and reviews have a number to hold.

**Changes in v1.2 (sizes checked against the code).** Side padding is 16 px (column 288 px, or 271 with a scrollbar). Only the add-on's real type sizes and weights are used. Button, headline, subline and excerpt limits are now measured (§2.5). The second Tone button reads **Replace it** (open decision U8). §2.4 lists where a drawn mock-up differs from what the add-on will render.

---

## 1. Review

### 1.1 What exists today and works (keep)

| # | Observation (source) | Verdict |
| --- | --- | --- |
| U1 | Style findings are a **list of type rows** (icon, rule name, parent, count — `FindingTypeList.tsx`, 67 lines) that open a **one-finding overlay** with a close button, "N remaining", previous/next, a scrolling body and a **sticky action area** (`FindingDetailOverlay.tsx`) | **Right pattern for a narrow pane.** Generalise it to all three lenses |
| U2 | Shared building blocks exist: `StickyActionBar`, `DisclosurePanel`, `StatusBadge`, `StatePill`, `CoverageSummary`, `PaneHeader` markers (scan state, counts, staleness — ADR-0138) | Reuse; do not rebuild |
| U3 | `EvidenceSplit` collapses to one column at ≤ 480 px; every apply outcome (done or refused) is shown beside the button that caused it; one shell live region (ADR-0062); status is never colour-only (criterion 27) | Keep all three rules |
| U4 | Legacy `tf-*` classes are frozen by `noNewLegacyCss` + `legacyCssAllowlist.json`; new components style with Fluent `makeStyles` and tokens | **New workspace UI must use `makeStyles`, add no `tf-*` rules** |

### 1.2 Problems in today's findings screens

| # | Problem | Evidence | Fix in this spec |
| --- | --- | --- | --- |
| U5 | **Two decision areas in one screen.** `FindingDetail` renders Skip/Ignore buttons inside the body, and the overlay adds Accept / Accept all of type in a separate sticky area | `FindingDetail.tsx` (`tf-finding-actions`), `FindingDetailOverlay.tsx` (`tf-finding-overlay-actions`) | One footer, one decision vocabulary (§5.3) |
| U6 | **Too many stacked blocks.** The Style detail stacks: category line, meta, message, "Explanation:", actual → expected, location, manual-edit note, a *Details* disclosure, Skip/Ignore, a navigation status line — ten blocks before the sticky area | `FindingDetail.tsx` | Default view limited to five blocks (§3, B3) |
| U7 | **Three different finding screens.** Consistency results use another card (`h2 "Consistency review result"`, a *Checks performed* disclosure, a *Why 72%?* disclosure, previous/next contradiction buttons inside the card, a *Dismiss* button) | `ConsistencyReviewResults.tsx` | One sheet frame for all lenses |
| U8 | **A numeric confidence ("Why 72%?")** reads as precision the engine does not have, and conflicts with the plan's words-only confidence (R:D27) | `ConsistencyReviewResults.tsx` | Words only (§5.7) |
| U9 | **No stated pane width.** CSS breakpoints exist only at 480 and 420 px; `docs/accessibility.md` states no reflow width or target-size rule | `taskpane.css`, `docs/accessibility.md` | Baseline 320 px, rules in §2–3, human gate in §9 |
| U10 | The Fluent `Drawer` is `size="medium"`; in a 320 px pane it must fill the pane, not be clipped or leave a strip of the list visible | `FindingDetailOverlay.tsx` | `ReviewSheet` is 100% of the pane width (§4.1) |

### 1.3 Problems in the v2.1 plan's own designs

The plan's workspace wireframe and card were written for a normal-width page. Measured against a content column of about 270–290 px they fail.

| # | Problem | Why it matters in a narrow pane | Fix |
| --- | --- | --- | --- |
| V1 | **Run panel, to-fix tray, filters and coverage text sit above the first finding** — roughly 300 px of a ≈ 520 px visible area | The user opens the pane and sees controls, not findings | Run panel is a start screen; after a run it is a one-line run bar (§5.1–5.2) |
| V2 | **An expanded card in a scrolling page** (header chips, headline, explanation, two passages, a resolution bar that wraps to three rows, related chips, details) is ~700 px tall | The decision buttons scroll out of view; reading and acting are separated | List → sheet with a **sticky footer** (U1 pattern) |
| V3 | **Side-by-side passages** | ≈ 140 px per column ≈ 20 characters per line; unreadable | Passages are stacked, 3 lines each, with the **differing words marked** (§5.3) |
| V4 | **Header line "Tone · High priority · Moderate confidence"** | Three facts, wraps, and it is the template-chrome pattern (dot-joined meta) rather than information | Lens is the sheet title, priority is one chip, confidence is one plain phrase (§5.3) |
| V5 | **Four to six resolution buttons** | Wrap to 2–3 rows; relative importance unreadable | Footer: row 1 = the decision (1–2 buttons), row 2 = two quiet text buttons (§5.3) |
| V6 | **Per-lens coverage paragraphs inline** | Prose above the list pushes findings down | One-line amber strip → *What was checked* sheet (§5.8) |
| V7 | **Four filters** (engine, section, priority, status) | No room; most are never used | Lens tabs + one status menu; priority is the order (§5.2) |
| V8 | **"23 open · 8 resolved" tray and progress** duplicate the header markers that already show counts and staleness (ADR-0138) | Two places for the same fact | Counts live in the header markers; the list shows one thin progress line |
| V9 | **Minor differences, Checked and explained, Related, Skipped** as separate sections | Four competing headings | Tail rows at the end of the list; related is one row inside the sheet |
| V10 | **Replacement panel needs the explanation and a text box and the footer** | Does not fit one screen | Replacement view collapses *why it differs* to one line (§5.5) |
| V11 | **"Check my wording" as a button** | An extra tap for a local, instant calculation | Live read-out under the text box, debounced, local only (§5.5) |

### 1.4 Other screens in the findings flow

| # | Screen | Problem | Evidence | Treatment |
| --- | --- | --- | --- | --- |
| H1 | **Header** (every findings page) | The header is **sticky** and, below 370 px, **each marker is a full row**. The Style review emits Last scan, Scope, Open, Freshness and more; at 320 px that is about 6 rows of permanent chrome, a quarter of the visible pane. Adding more markers (as the plan's tray/counts would) makes it worse | `PaneHeader.tsx` (container query at 370 px), `headerMarkers.ts` (`reviewHeaderMarkers`), `.tf-app-header` (`position: sticky`) | Findings pages carry **at most two markers**; everything else moves into *What was checked* (§5.10) |
| H2 | Style review page | Findings sit inside a **collapsible "Findings 23" panel** with a summary sentence before the first row; ignored findings and coverage are separate panels below; *Rescan now* is last | `DeterministicReview.tsx` | Rows are the page; ignores become the *Skipped* view; coverage becomes the *What was checked* sheet; the rescan lives in the run bar (§5.2, §5.9) |
| R1 | **Review selection** result | **Four stacked sections** (how this reads, the two paragraphs, what the revision changes, the actions), each with its own heading; the three action buttons are at the very bottom, after the text, and are not sticky | `SemanticReview.tsx` render order, `SemanticAssessmentView`, `SemanticRewriteComparison`, `PreservationSummary` | One sheet with a sticky footer (§5.11) |
| R2 | The proposed revision | `SemanticRewriteComparison` prints "Yours" and "Proposed" as **two whole paragraphs with nothing marked** — at that width it is two walls of text to compare by eye. Tone rung 4 reuses it | `SemanticRewriteComparison.tsx` | **Show what changed**: one text box with added and removed words marked, and a Changes / Final toggle (§5.11) |
| R3 | The assessment | Lists **every** observation including those that match, in the 16 dimension names ("Sentence architecture", "Evidence framing") — the vocabulary the plan bans elsewhere | `SemanticAssessmentView.tsx` (`DIMENSION_LABEL`) | Deviations first in plain words; the full list collapsed (§5.11) |
| R4 | Preservation summary | Its own `h2` and a list; important (it gates Apply) but displayed in the same weight as the rest | `PreservationSummary.tsx` | One status line ("Facts preserved"), details one tap away; a refusal replaces the footer's Apply with the reason |

---

## 2. Design constraints

### 2.1 Pane geometry (assumptions to verify in Word)

| Quantity | Design value | Note |
| --- | --- | --- |
| Pane width | **320 px baseline**; must hold from 300 px up to 600 px, and at 200–400% zoom (reflow, WCAG 1.4.10) | Word's default task pane is about 320 px; the user can resize it |
| Content column | **288 px**, or **271 px** when a classic 17 px scrollbar shows | Every surface owns **16 px** of side padding (overlay body, sticky action area, header, app header); `PageContainer` is full-bleed and adds none. `--tf-margin-page: 20px` is defined but **unused** — do not use it |
| Characters per line | ≈ **42–45** at 14 px regular | **Measured** with Selawik, Microsoft's metric-compatible stand-in for Segoe UI: average advance 6.4 px at 14 px regular, 6.7 px semibold, 5.5 px at 12 px, 7.6 px at 16 px semibold. A 3-line excerpt holds ≈ 118–131 characters. Word on a Mac falls back to the system font and will be wider (not measured) |
| Sticky chrome above content | **≈ 40 px for the title row plus ≈ 20 px per header marker**; below 370 px **each marker takes its own row** (`PaneHeader.tsx`). The Style review page can show 4–6 markers (Last scan, Scope, Open, Freshness, Policy …) → **≈ 120–160 px that never scrolls away** | Measured from source, not yet in Word (**VERIFY**, §9). The budget caps it at 90 px (§5.10) |
| Usable height | design for **520 px** below the capped chrome | Laptop Word windows give roughly 600–750 px of pane; today's chrome leaves 440–630 |

### 2.2 Type, space, colour, motion — existing tokens only

- **Type scale — only these exist.** The add-on defines `--tf-font-title` 21, `--tf-font-subtitle` 17, **`--tf-font-body` 14**, **`--tf-font-caption` 12**, `--tf-font-annotation` 11 (px); Fluent adds 14/20 (`base300`), 12/16 (`base200`), 16/22 (`base400`). **13 px and 15 px do not exist** — use 14 for anything the user acts on or reads, 12 for labels, locations and helper lines. Nothing the user must read goes below 12.
- **Sizes by role:** sheet-header lens title **14 px / 600** (as today's overlay header); the finding's title in the sheet body **16 px / 600 / 22 px line** (Fluent `base400`, not the 17 px `--tf-font-subtitle`); row headline **14 px / 600**; subline, labels, chips, locations **12 px**; passages and "what differs" **14 px / 20 px**.
- **Weights:** 400 and **600 only**. Segoe UI has no medium face, so `font-weight: 500` renders as regular (the existing row label uses 500 and shows as regular); use 600 for emphasis.
- **Headings:** the global `h1`–`h4` rules apply to every heading (`h2` = 17 px / 600 with a **20 px top margin**). New components that use a heading element set size, weight, line height and `margin: 0` explicitly in `makeStyles`.
- **Space:** side padding **16 px** on every surface; `--tf-space-1…5` = 4 / 8 / 12 / 16 / 20; Fluent `spacingVerticalS/M/L` = 8 / 12 / 16. Between related items 8, between blocks 12, around a surface 16. Sheet footer **12 px 16 px** with an 8 px gap between its two rows (as the overlay actions area does today).
- **Controls:** Fluent medium button = **32 px** tall (padding 5 px 12 px, 14/20 semibold, **min-width 96 px**, text may wrap); Fluent small = ≈ 24 px (below the 32 px target, so not used for anything the user must hit). Quiet buttons are transparent medium buttons at 14 px regular. Fluent `TabList` `size="small"` (6 px padding) — `medium` (10 px) does not fit four tabs with counts.
- **Borders and radius:** the add-on uses **1 px** borders and a 6 px radius on its own rows (Fluent controls use 4 px). Passages use a 3 px left rule; marks use `--tf-warning-bg` plus underline and semibold (with a dark-theme value), never tint alone.
- **Colour:** Fluent tokens through `toneForgeTokens`; **no new palette**. Accent = the existing brand colour. Meaning is always carried by words or shapes plus colour; forced-colors works because styles read tokens.
- **Shape:** one radius for rows and surfaces (the existing 6 px); borders only where they encode something (a passage's left rule, a row separator); no card-inside-card.
- **Motion:** only motion that answers an action — the sheet slides in/out, a resolved row collapses. Respect `prefers-reduced-motion` (already honoured in the stylesheet).
- **Styling mechanism:** Griffel `makeStyles` in each new component. **No additions to `taskpane.css`** (U4).

### 2.3 Targets and reach

Minimum interactive target height **32 px** (Fluent medium) with ≥ 8 px between neighbours; list rows ≥ 56 px; the sheet footer is reachable without scrolling in every state. Keyboard: every control reachable in reading order; visible focus ring; `Esc` closes the sheet and returns focus to the row that opened it.

### 2.4 Mock-up values against the add-on's real values

The clickable mock-up was drawn with the chat host's tokens, so it is **roomier and lighter than the add-on will be**. The scale is right; these details are not:

| Detail | Mock-up | Add-on (from the code) | Effect |
| --- | --- | --- | --- |
| Side padding | 14 px | **16 px** | Column is 288 px (271 with a scrollbar), not 292 |
| Text sizes | 12, 13, 14, 15 px | **12 and 14 only** (title 16 in the sheet body) | The 13 px tabs, quiet buttons and quick-fix button become 14 px, so they are wider |
| Emphasis weight | 500 | **600** (Segoe UI has no 500) | Headlines are slightly wider and heavier |
| Button height | 36 px | **32 px** (medium) | Footers are ≈ 8 px shorter |
| Borders | 0.5 px hairlines | **1 px** | Rows and footers read slightly heavier |
| Radius | 8–12 px | **4 px** (Fluent) / **6 px** (existing rows) | Squarer than the mock-up |
| Font | host sans | **Segoe UI** (system font on a Mac) | Different proportions; see §2.1 |
| Two-up labels | "Write a replacement", "12 weeks is right" | **do not fit** (§2.5) | They would wrap to two lines |

### 2.5 Measured fit (Selawik metrics, Segoe UI-compatible)

Two-up buttons have **140 px** available at a 288 px column, **132 px** at 271 px and **122 px** in a 300 px pane with a scrollbar (a Fluent button needs its text width plus 24 px, minimum 96 px).

| Label | Needs | Fits two-up? |
| --- | --- | --- |
| Fix it myself | 101 px | yes |
| **Write a replacement** | **155 px** | **no, in any case** |
| **12 weeks is right / 14 weeks is right** | **132 px** | only with no scrollbar |
| **Use -ise (changes 1) / Use -ize (changes 14)** | **152–161 px** | **no** |
| 12 weeks · 14 weeks · Statement A · Replace it · Write my own · Send and ask | 96–115 px | yes |

Other measured results: four tabs with counts total **240 px** at `size="small"` (fits in 271) and **272 px** at `medium` (scrolls); the quiet row "Acknowledge and skip · Not an issue" needs **255 px** at 14 px (fits at 271 and 288, wraps in a 300 px pane — allow it to wrap); a 16 px semibold title of 75 characters takes 3 lines at 271 px; a 240-character excerpt is **7 lines**, so the clamped view must window to about 110 characters. The quiet pairs used in this spec need 253–266 px ("Ask for a suggested rewrite · Cancel" 253, "Acknowledge and skip · Not an issue" 259, "Not a conflict · Acknowledge and skip" 266). Every full-width label in the wireframes fits (158–220 px). A 12 px row subline holds about 38 characters beside a scrollbar (41 without). Method and numbers are reproducible with the Selawik font and the strings above; confirm with the real font in Word (§9).

---

## 3. Principles and the clutter budget

One boldness, everywhere else quiet: **the differing words are marked in the passage** — that is the memorable element, because it answers "what is different?" before any prose is read.

| Rule | Budget |
| --- | --- |
| **B1** First screen | **Sticky header ≤ 90 px** (title row and at most two markers, §5.10); run bar + lens tabs + status row ≤ **140 px** more; at least one finding row is visible without scrolling in every state |
| **B2** Row | ≤ 3 text lines and the chevron; **no chips** except a status when the item is not open; the only inline action is one quick-fix strip, and only on Style groups that are exact and safe |
| **B3** Sheet, default view | ≤ **5 content blocks**: title with chips · what differs · passage one · passage two (or the tally) · *About this finding* (collapsed). Body ≈ 430 px with 3-line passages; with header and footer the sheet is **≈ 575 px** (estimate from the sizes above), so on a shorter pane the body scrolls and the footer stays |
| **B4** Footer | ≤ **2 rows**: row 1 = the decision (1–2 buttons, one filled); row 2 = two quiet text buttons. **No overflow menu for any decision the plan names** |
| **B5** Chips | ≤ 2 per sheet (priority, how sure); none on rows |
| **B6** Surfaces | One tinted block type (passages); no nested cards |
| **B7** Words | **Measured caps:** list headline and sheet title **≤ 60 characters** (a 68-character headline takes 3 lines in the row's 215 px text width); "what differs" ≤ 120 (3 lines); **two-up button ≤ 14 characters** (140 px available, 122–132 with a scrollbar or a 300 px pane); **full-width button ≤ 30 characters** (≈ 235 px); **the two quiet buttons together ≤ 34 characters** (≤ 266 px; they may wrap in a 300 px pane); row subline ≤ 38 characters; clamped excerpt windowed to **≈ 110 characters** around the difference (expanded view ≤ 240) |
| **B8** Reflow | No horizontal scroll at 320 px or 400% zoom; long tokens wrap (`overflow-wrap: anywhere`); `min-width: 0` on flex children |
| **B9** One of each | One live region, one footer, one back path per screen |

---

## 4. Information architecture

### 4.1 One page, three lenses, two layers

```text
Start ──Send──▶ LIST  (All · Style · Tone · Substance)      ← home of the page
                 │  tap a row                    ▲ back / Esc
                 ▼                               │
              SHEET (one finding, full pane width)
                 ├─▶ replacement view (Tone and Substance wording; same sheet, a mode)
                 │     └─▶ ask strip (swaps the footer; rung 4)
                 └─▶ Go to passage (Word selection changes; the pane stays)
List-level sheets: What was checked · Minor differences · Checked and explained
```

- The **list** is the page. The **sheet** is the only layer over it, and there is only ever one (Fluent `Drawer`, overlay, **100% of the pane width**; U10).
- The side-navigation entries *Review document*, *Style*, *Tone*, *Substance* are the **same screen**: *Style*, *Tone* and *Substance* open it with that tab selected and the tabs still visible (D40). Results are shared, so a finding produced in one lens is visible from the others.
- The pane header's existing markers carry the facts that are about the whole page — open count, scan state, stale (ADR-0138). The page body does not repeat them.

---

## 5. Screens

Wireframes are 40 characters wide, which stands for the 271–288 px column (§2.1); they show layout and order, not exact proportions. `«…»` marks the differing words, drawn bold and underlined with a tint; `⌖` is the *Go to* icon button; `▌` on the left of a row is the High-priority bar. Lens icons on rows: ▤ Style, ◔ Tone, ◐ Substance (the repository's existing `deterministicReview`, `semanticReview`, `consistencyReview` icons).

### 5.1 Start and running (replaces the plan's run panel above the list)

```text
┌ Review document ───────────────────────┐
│ Look for differences within this       │
│ document.                              │
│                                        │
│ ▣ Style      how it is written         │
│   stays on this computer               │
│ ☐ Tone       how it sounds             │
│   [Allow]  sends text to OpenRouter    │
│ ☐ Substance  what it says              │
│   Allowed 19 Dec · Manage              │
│                                        │
│ ◉ Quick (samples part)   ○ Full        │
│ About 3 min                            │
├────────────────────────────────────────┤
│ [ Send 12,400 words and review ]       │
│           Review Style only            │
└────────────────────────────────────────┘
```
```text
┌ Review document ───────────────────────┐
│ Reviewing…                      Cancel │
│ ✓ Style       9 findings               │
│ ◌ Tone        profiling 40%            │
│ ○ Substance   waiting                  │
│                                        │
│ [All 9][Style 9][Tone 0][Substance 0]  │
│ Open ▾                                 │
│ ▌▤ 14 spellings use -ise, 1 -ize     › │
│    Style · 15 places                   │
└────────────────────────────────────────┘
```

- **Start is a screen, not a panel.** It is shown only when there are no results. After a run it collapses into the **run bar**, a single line ("Reviewed 12,400 words · 3 min ago ⟳"); tapping the bar expands the same start content in place and it collapses again on Send or Cancel.
- **Consent is inline and visible.** *Allow* turns the feature on and writes the consent record (plan §3.4 rule 5); afterwards the row reads "Allowed 19 Dec · Manage" (*Manage* opens Settings › AI features). The destination ("sends text to OpenRouter") appears once, under the AI rows that are ticked.
- **Quick/Full and the time estimate appear only when an AI lens is ticked** and the document exceeds the Quick cap. Otherwise the line is just "About 2 min".
- **No provider:** the AI rows say "Connect an AI provider" (opens settings, returns here).
- **Running:** the progress block is a fixed three-row height so the list below never jumps; Style findings appear in the list as soon as Style finishes. When all lenses finish the block collapses to the run bar.
- **Review Style only** is always present and needs no consent.

### 5.2 List — the unified page and each lens

```text
┌ Review document      23 open ──────────┐
│ Reviewed 12,400 words · 3 min ago    ⟳ │
│ [All 31][Style 9][Tone 6][Substance 8] │
│ Open ▾             ━━━━━━────  8 of 31 │
│ Fix first                              │
│▌◐ Completion date differs            › │
│▌  Section 2 and 5.2 · 12 vs 14 weeks   │
│▌◔ Summary sounds more certain than   › │
│▌  section 5 · Summary, p.1             │
│ Worth a look                           │
│  ▤ 14 spellings use -ise, 1 uses     › │
│    -ize · whole document               │
│    [ Change 1 to -ise ]                │
│  ◔ Tone shifts to casual in 6.3      › │
│    Section 6.3 · “you’ll want to…”     │
│ Minor differences (4)                › │
│ Checked and explained (11)           › │
│ What was checked                     › │
└────────────────────────────────────────┘
```
```text
┌ Style                 9 open ──────────┐
│ Reviewed 12,400 words · 3 min ago    ⟳ │
│ [All 31][Style 9][Tone 6][Substance 8] │
│ Open ▾              ━━━━━━────  3 of 9 │
│  ▤ 14 spellings use -ise, 1 uses     › │
│    -ize · whole document               │
│    [ Change 1 to -ise ]                │
│  ▤ “per cent” and “%” both used      › │
│    both forms · 22 places              │
│  ▤ Dates written two ways            › │
│    8 as 12 March 2026 · 3 as 3/12/26   │
│  ▤ Heading 5.3 is mentioned but      › │
│    not found · Section 4.1             │
└────────────────────────────────────────┘
```

| Part of a row | Content | Rule |
| --- | --- | --- |
| Lens icon | 20 px icon + screen-reader lens name | **All tab only** |
| Priority | 3 px left bar on **High** items; screen-reader text "Fix first" | Medium and Low have no mark |
| Headline | The finding in plain words, ≤ 60 characters, 14 px semibold, clamps at 2 lines | Verb-first about the difference (§8) |
| Subline | Location and the evidence token, 12 px muted, one line, ellipsis, **≤ 38 characters** | "Section 5.2 · “14 weeks”" |
| Status | Only when not open: icon + word (Skipped, Fixed, Not an issue) | Replaces nothing; sits before the chevron |
| Quick-fix strip | One medium (32 px) subtle button under the text: "Change 1 to -ise", label ≤ 30 characters | **Style groups that are exact and safe only**; applies directly when tracked changes are on, otherwise opens the sheet |
| Chevron | Opens the sheet | Whole row is the target; the strip is a separate target |

**Structure.**
1. **Run bar** (one line) under the pane header, which carries the title and **at most two markers** (§5.10).
2. **Lens tabs** — *All · Style · Tone · Substance*, each with its **open** count; a Fluent `TabList` with `size="small"` (240 px with counts, §2.5) that scrolls inside its own strip only if it ever does not fit; never wraps.
3. **Status line** — a single menu (*Open · Skipped · Fixed · All*, default *Open*) and a thin progress bar with "8 of 31" (resolved = fixed + skipped + not an issue). It is progress, never a score.
4. **Groups** — *Fix first* (High), *Worth a look* (Medium). Low priority never appears here; it lives behind **Minor differences (n)**. Inside a lens tab Style keeps its existing rule-type grouping and order (`findingsByType`).
5. **Tail rows** — *Minor differences (n)*, *Checked and explained (n)*, *What was checked*. Each opens a list-level sheet. These replace the plan's separate sections, "Related" tab and inline coverage paragraphs.
6. **One strip at most** above the list: *stale* ("3 items may have changed — Re-check") or *limit* ("Tone checked 40% of the text — details"), whichever is more important. Never two.

**Performance.** The first 40 rows render; "Show 40 more" at the end; rows use `content-visibility: auto` with an intrinsic height; filtering and grouping are memoised on the store snapshot; selection changes re-render the changed row only.

### 5.3 The sheet: one frame for every finding

```text
┌ ‹ Tone                  ▲ ▼  3 of 12 ──┐
│ Summary sounds more certain than       │
│ section 5                              │
│ [Fix first] [Likely]                   │
│                                        │
│ No qualifying words here, while most   │
│ claims in this section are qualified.  │
│                                        │
│ This passage · Summary, p.1          ⌖ │
│ ▌ We «will deliver» the full system    │
│ ▌ by March and costs «will not rise».  │
│                                        │
│ Compared with · Section 5.2          ⌖ │
│ ▌ We «expect» to deliver the system    │
│ ▌ «around» March, «subject to testing» │
│ About this finding                   ▾ │
├────────────────────────────────────────┤
│ [Fix it myself]   [Replace it]         │
│ Acknowledge and skip · Not an issue    │
└────────────────────────────────────────┘
```

Every lens uses this frame. Only the **body slots** and the **footer decisions** differ.

| Block | Rule |
| --- | --- |
| **Header** | Back ‹ (closes the sheet), the lens name as the title, previous ▲ / next ▼, "3 of 12". Position is within the list that opened the sheet; previous/next move through **open** items only |
| **Title** | The finding in plain words, ≤ 60 characters, 16 px semibold, up to 2 lines |
| **Chips** | At most two: priority (*Fix first / Worth a look / Minor*) and how sure (§5.7). Nothing else |
| **What differs** | One short paragraph, ≤ 120 characters, saying *what is different*, never a verdict |
| **Passages** | Stacked, never side by side. Label line (12 px muted: role · location) with the *Go to* icon button at its right; excerpt (14 px) clamped to **3 lines**, windowed to ≈ 110 characters around the difference in the clamped view (≤ 240 when expanded), with **the differing words marked**; "Show full passage" expands in place. A passage that cannot be located shows its reason under the label and disables *Go to* |
| **About this finding** | Collapsed. Why it matters, how it was found, how sure and why, "Also flagged by …" related rows. Nothing else lives here by default |
| **Footer** (sticky) | Row 1 = the decision, 1–2 buttons, at most one filled. Row 2 = two quiet text buttons. A **confirm strip** or **result line** *replaces* the footer's content; it never stacks above it |

**After a decision.** Skip, *Acknowledge and skip* and *Not an issue* show "Skipped · Undo" in the footer for a few seconds and **advance to the next open item**. A change to the document (apply, replace) shows its result beside the button ("Changed 1 place. Tracked in Word." or the refusal sentence) with **Next item ›**; it does not advance by itself. When the list has no more open items the sheet closes to the list with "All done in this list."

### 5.4 Style sheet

```text
┌ ‹ Style                 ▲ ▼  1 of 9 ───┐
│ 14 spellings use -ise, 1 uses -ize     │
│ [Worth a look]                         │
│                                        │
│ Your profile and the rest of the       │
│ document both use -ise.                │
│ -ise ━━━━━━━━━━━━━━━━━━━━━━━━━━━  14   │
│ -ize ━                             1   │
│                                        │
│ To change (1)                          │
│ ▌ …we will «organize» the review of… ⌖ │
│   organize → organise                  │
│ Already matches (14)                 ▸ │
│ About this finding                   ▾ │
├────────────────────────────────────────┤
│ [ Change 1 to -ise ]                   │
│ Acknowledge and skip · Not an issue    │
└────────────────────────────────────────┘
```

- **Tally bar.** For a variant group the comparison is a **tally**, not a second passage: the two forms, how many of each, the profile's expectation in one sentence. This is the Style equivalent of "compared with".
- **To change (n).** Up to 3 occurrences with context, the changed token marked, and "organize → organise" beneath; "Show all n" expands in place. **Already matches (n)** is collapsed to a count.
- **Footer by situation** (rules from plan §3.3 and D5; the confirm strip is described in §5.3):

| Situation | Row 1 | Row 2 |
| --- | --- | --- |
| Profile requires one form, fix is exact and safe | **[Change 14 to -ise]** applies directly if tracked changes are on, otherwise a confirm strip | Acknowledge and skip · Not an issue |
| Profile conflicts with the document, or no dominant form | **[Use -ise] [Use -ize]**, neither filled, under a line that states the effect ("Using -ise changes 1 place; using -ize changes 14."); tapping one opens the confirm strip with a *See the changes* link and "Also set -ize in my profile" | same |
| Possible inconsistency (heuristic) | **[Go to]** — never batch-applied | same |
| Internal reference not found | **[Go to]**; a "did you mean 5.2?" hint in the body only when exactly one near match exists | same |

- **Without a profile** a one-line strip sits above the list: "Showing consistency checks only. Create a style profile to also check against your house style."

### 5.5 Tone sheet and the wording ladder

The step is still called **Write a replacement** in prose and in the plan; the *button* reads **Replace it** because the longer phrase needs 155 px and a two-up row offers 122–140 px (§2.5). The view it opens is titled **Your replacement**.

The sheet above is **rung 1**. It explains first and offers only the author's own options (plan §3.9). The four rungs map onto three views of one sheet.

| Rung | View | What the screen does |
| --- | --- | --- |
| 1 Understand | Sheet (above) | *Why it differs* and the two passages, nothing that sends text. Footer: **[Fix it myself] [Replace it]** · Acknowledge and skip · Not an issue |
| 2 Fix it myself | Sheet, editing state | *Go to* selects the passage. The body shows the passage as it is now and "Waiting for your edit" under the label; the footer is **[Re-check]** · Back. Edits in Word raise the stale strip; local re-measure runs automatically |
| 3 Write a replacement | Replacement view | See below |
| 4 Ask for a suggestion | Ask strip inside the replacement view | See below |

```text
┌ ‹ Your replacement       3 of 12 ──────┐
│ Why it differs: no qualifying words  ▸ │
│                                        │
│ Your wording                           │
│ ┌────────────────────────────────────┐ │
│ │We will deliver the full system by  │ │
│ │March and costs will not rise.      │ │
│ │                                    │ │
│ └────────────────────────────────────┘ │
│ Closer to the rest of the document.    │
│ No figures or dates change.            │
├────────────────────────────────────────┤
│ [ Apply my replacement ]               │
│ Ask for a suggested rewrite · Cancel   │
└────────────────────────────────────────┘
```

- **Collapsed explanation.** *Why it differs* shrinks to one tappable line so the text box gets the room; tapping it expands the explanation and passages in place.
- **Text box.** Prefilled with the passage; at least 5 rows, growing to 10, then scrolling inside itself. The page never scrolls sideways.
- **Live read-out** (replaces a *Check my wording* button): under the box, two short lines, updated about 600 ms after typing stops, **computed locally** — "Closer to the rest of the document." / "Further from…" / "About the same." / "This can't be measured here; Re-check will ask the AI after you apply." And "No figures or dates change." or "This changes 12 weeks → 14 weeks." as a warning, never a block.
- **Apply my replacement** writes one tracked change; the footer shows the result and **[Re-check] [Next item ›]**.
- **Ask for a suggested rewrite** swaps the footer for the ask strip. First time, the strip carries an inline *Allow* for rewrite suggestions (recorded in Settings). *Send and ask* is the affirmative send.

```text
┌ ‹ Your replacement       3 of 12 ──────┐
│ Your wording                           │
│ ┌────────────────────────────────────┐ │
│ │We will deliver the full system by  │ │
│ │March and costs will not rise.      │ │
│ └────────────────────────────────────┘ │
│ Closer to the rest of the document.    │
├────────────────────────────────────────┤
│ Send this paragraph (about 85 words)   │
│ to OpenRouter and ask for a suggestion?│
│ [ Send and ask ]            [ Back ]   │
└────────────────────────────────────────┘
```

- The suggestion arrives **in the same text box**, with a one-line banner above it ("Suggested by the model — check it before applying · Restore my text") and a one-line preservation status below ("Facts preserved · Details ▸"). A refused suggestion leaves the author's text untouched and says why in one sentence.

### 5.6 Substance sheet

```text
┌ ‹ Substance              ▲ ▼ 2 of 8 ───┐
│ Completion date differs                │
│ [Fix first] [Found by comparison]      │
│                                        │
│ Section 2 says 12 weeks; section 5.2   │
│ says 14 weeks.                         │
│                                        │
│ A · Section 2                        ⌖ │
│ ▌ …delivery takes «12 weeks» from…     │
│ B · Section 5.2                      ⌖ │
│ ▌ …a «14 week» programme starting…     │
│ Also stated in 2 other places        ▸ │
│ About this finding                   ▾ │
├────────────────────────────────────────┤
│ Which is right?                        │
│ [12 weeks]            [14 weeks]       │
│ Not a conflict · Acknowledge and skip  │
└────────────────────────────────────────┘
```

- **Two statements, stacked**, labelled A and B (a third is shown if the cluster has one; more go under *Also stated in n other places*, one line each with *Go to*). The differing values are marked.
- Under the caption "Which is right?" the two buttons are **named by the value** when both statements are typed values ("12 weeks" / "14 weeks"), otherwise "Statement A" / "Statement B".
- **After deciding**, the sheet shows what changes and one filled button that names the change:

```text
┌ ‹ Substance              ▲ ▼ 2 of 8 ───┐
│ You chose: 14 weeks is right.  Change  │
│ Section 2 needs to change.             │
│                                        │
│ Section 2 now                        ⌖ │
│ ▌ …delivery takes «12 weeks» from…     │
│ Would become                           │
│ ▌ …delivery takes «14 weeks» from…     │
│ Totals that use this figure are not    │
│ recalculated.                          │
├────────────────────────────────────────┤
│ [ Change Section 2 to 14 weeks ]       │
│ Fix it myself · Acknowledge and skip   │
└────────────────────────────────────────┘
```

  *Change* beside "You chose" undoes the choice. **Make this match** exists only when the value can be located exactly (plan §3.6). When it cannot, or the conflict is not a typed value, the footer becomes the wording ladder: **[Fix it myself] [Replace it]** · Acknowledge and skip (rung 4 only inside the replacement view).
- **Differs from the rest:** title "One statement differs from six others"; the odd statement and a representative of the majority; footer **[Change to match the others]** when it is an exact typed value, otherwise **[Fix it myself]**.
- **Possible conflict:** a lower-prominence version of the same sheet; footer **[Decide which is right]** · Not a conflict · Acknowledge and skip. "Neither: investigate" is dropped; *Acknowledge and skip* takes an optional note.

### 5.7 Words for priority and confidence

| Internal value | Chip / list wording |
| --- | --- |
| priority high · medium · low | **Fix first** · **Worth a look** · **Minor** (Minor items are listed under *Minor differences*) |
| Tone confidence high · moderate · low | **Clear** · **Likely** · **Possible** |
| Substance: direct comparison | **Found by comparison** |
| Substance: distinct second model | **Two models agree** |
| Substance: same-model self-consistency | **Checked twice** |
| Substance or Style: low / heuristic | **Possible** |

The fuller sentence ("Checked twice by the same model — not independent evidence") lives in *About this finding*. **No percentages anywhere** (U8); the existing "Why 72%?" disclosure is removed when the Consistency Review moves to the sheet.

### 5.8 List-level sheets

```text
┌ ‹ What was checked ────────────────────┐
│ Examined                               │
│ ✓ Style: all 12,400 words              │
│ ✓ Tone: 40% of the text (sampled)      │
│ ✓ Substance: all statements            │
│                                        │
│ Not examined                           │
│ • Text inside tables (Style, Tone)     │
│ • Footnotes and headers                │
│ • Tone: sections 8–11 (sampled out)    │
│                                        │
│ Details                                │
│ Last scan   16:04                      │
│ Policy      Finance · r3               │
│ Protected   12 ranges                  │
│                                        │
│ Check all of the text?  [ Run Full ]   │
└────────────────────────────────────────┘
```

- **What was checked** states what was and was not examined, with the one action that widens it ("Run Full"), and holds the **details the header no longer shows** — last scan, policy, protected ranges, provider (§5.10). It reuses the content model of the existing `CoverageBanner`/`CoverageSummary`.
- **Minor differences (n)** is the same row list for Low-priority items.
- **Checked and explained (n)** lists what was compared and found fine, each with the one-line reason ("Both dates are 12 March 2026"); read-only, no footer.

### 5.9 States

| State | Behaviour |
| --- | --- |
| Nothing found in a lens | "No differences found in Style." with *What was checked* beneath; never a blank list |
| Nothing run yet | The start screen |
| Running, one lens failed | The run bar shows "Tone could not finish — Try again"; other lenses' findings stay |
| Cancelled | Findings so far stay; the run bar says "Stopped. Review again" |
| Stale | One strip: "3 items may have changed — Re-check"; the header marker reads Stale; local re-checks run without a tap |
| Document changed while a sheet is open | The sheet's passages refresh; if the passage no longer matches, the sheet shows "This text has changed" and **[Re-check]** in place of the decision buttons |
| Passage cannot be found | Reason under the label; *Go to* disabled; decisions that need a location are disabled with the reason |
| Very long passage or headline | Clamped excerpt windowed to ≈ 110 characters (expanded ≤ 240); headline clamps at 2 lines; the full text is one tap away; nothing overflows horizontally |
| Skipped / Fixed view | Rows show their status; the sheet footer is **[Reopen]**. Style's persisted ignores appear under *Skipped* (replacing the *Ignored findings* panel); *Reopen* is the existing restore |
| Consent revoked | Running work stops; the AI rows on the start screen show *Allow* again |

### 5.10 Header markers on findings pages

```text
┌ Today, Style review at 320 px ─────────┐
│ ☰  Review document                     │
│    Last scan   16:04                   │
│    Scope       whole document          │
│    Open        23 findings             │
│    Freshness   Stale                   │
│    Policy      Finance · r3            │
│─ 6 rows of sticky header ──────────────│
│ Findings 23                           ▾│
│ 23 open · 12 warnings / Language 9 …   │
│ ▤ Spelling                        9  › │
└────────────────────────────────────────┘
```
```text
┌ Proposed, findings pages ──────────────┐
│ ☰  Review document                     │
│    Stale                               │
│    Open        23 findings             │
│─ 3 rows of sticky header ──────────────│
│ Reviewed 12,400 words · 3 min ago   ⟳  │
│ [All 31][Style 9][Tone 6][Substance 8] │
│ Open ▾              ━━━━━━────  8 of 31│
│ ▌◐ Completion date differs           › │
└────────────────────────────────────────┘
```

- **Rule.** On the findings pages the pane header carries the title and **at most two markers**, chosen in this order: a state that blocks trust (*Word unavailable*, *Scan error*), then *Stale* or *In progress*, then **Open N findings** (tone as today: danger, warning or neutral).
- **Moved, not removed.** Last scan, Scope, Policy, Protected ranges and Provider appear under **Details** in the *What was checked* sheet (§5.8). Nothing the user can see today becomes unreachable.
- **How.** A pure mapper (`workspaceHeaderMarkers`) for the workspace routes, tested for the two-marker cap. The existing `reviewHeaderMarkers` is left as it is until its page migrates, so current tests and pages keep working.
- **Why not make the header scroll away?** A non-sticky header is the alternative, but the title row and the *Stale* signal are exactly what should stay visible. Capping the strip keeps both and costs about 40 px instead of 120–160.

### 5.11 Review selection (rewrite a passage)

The same sheet frame serves the single-passage flow. The result becomes one screen:

```text
┌ ‹ Review selection ────────────────────┐
│ This reads differently from your       │
│ style                                  │
│ [Worth a look]                         │
│                                        │
│ It is more formal, and it states       │
│ claims more firmly.                    │
│                                        │
│ Proposed revision      [Changes|Final] │
│ ┌────────────────────────────────────┐ │
│ │We «expect» to deliver the system   │ │
│ │‹will deliver› «around» March,      │ │
│ │«subject to testing».               │ │
│ └────────────────────────────────────┘ │
│ You can edit this text first.          │
│ Facts preserved · Details ▸            │
│ How this reads against your style    ▾ │
├────────────────────────────────────────┤
│ [ Apply revision ]                     │
│ Skip                                   │
└────────────────────────────────────────┘
```
```text
┌ ‹ Review selection ────────────────────┐
│ Nothing to change                      │
│ This reads in line with your style.    │
│                                        │
│ How this reads against your style    ▾ │
├────────────────────────────────────────┤
│ [ Done ]                               │
└────────────────────────────────────────┘
```

- **What differs** is the assessment summary reduced to the **deviations**, in plain words, at most two sentences; the full observation list (including those that match) is the collapsed *How this reads against your style*. No dimension names in the visible text.
- **Proposed revision** is the editable text box (the same `ReplacementView` box as Tone), with a **Changes | Final** toggle. *Changes* (the default) marks what the model added «…» and removed ‹…› so the author sees the edit without reading two paragraphs; *Final* shows the clean text. The marking is a local word-level diff (`diffWords`): linear in the text, capped at 600 words per side, falling back to "Changed — show both" above the cap.
- **Footer:** **[Apply revision]** and a quiet **Skip**. If preservation refused the revision, Apply is replaced by the one-sentence reason and **[Edit it yourself]**; the existing refusal text is reused.
- **Minimum change** for the current page if the full sheet is not adopted: mark the changes in `SemanticRewriteComparison`, move the action buttons into `StickyActionBar`, collapse the observations that match, and drop the page's extra headings. Because Tone rung 4 reuses these components, the same improvements must land in the shared ones.

---

## 6. Components and data

All new components live in `src/taskpane/workspace/components/`, are styled with `makeStyles` and Fluent tokens (no `tf-*` additions), and respect the plan's file caps. They reuse `StickyActionBar`, `DisclosurePanel`, `StatusBadge`/`StatePill`, `CoverageSummary` and the shell announcer.

| Component | Responsibility | Cap (lines) |
| --- | --- | --- |
| `RunBar` | One-line run summary; expands to the start content; hosts the fixed-height progress block while running | 200 |
| `StartPanel` (was `RunPanel`, W2.2) | Lens rows, inline *Allow* and consent line, Quick/Full, send button, *Review Style only* | 300 |
| `LensTabs` | Fluent `TabList` `size="small"` with open counts; scrolls inside its own strip as a fallback | 120 |
| `StatusLine` | Status menu and the thin progress bar | 120 |
| `ReviewList` | Groups, tail rows, windowing, one strip slot (stale or limit) | 250 |
| `ReviewRow` | The row anatomy of §5.2, incl. the optional quick-fix strip | 150 |
| `ReviewSheet` | Drawer frame: header, body slot, footer slot, focus management, previous/next, auto-advance | 250 |
| `PassageBlock` | Label line, windowed excerpt, marks, *Go to*, clamp and expand, unlocatable reason | 150 |
| `TallyBar` | Two-form proportion bar with counts (Style) | 100 |
| `DecisionFooter` | Two rows, confirm strip, result line, busy state | 200 |
| `StyleSheetBody`, `ToneSheetBody`, `SubstanceSheetBody` | The lens-specific slots of §5.4–5.6 | 250 each |
| `ReplacementView` | Text box, live read-out, apply, ask strip, suggestion banner (W4.11a/b) | 250 |
| `ListSheets` | What was checked (with **Details**) · Minor differences · Checked and explained · Document style (Style tab) | 200 |
| `ChangeMarks` | `diffWords` word-level diff, **Changes / Final** toggle, accessible text for added/removed words; shared by Tone rung 4 and Review selection | 150 |
| `workspaceHeaderMarkers` (in `shell/`) | Pure mapper: at most two markers on findings pages (§5.10) | 150 |

**Model additions** (these extend the `ReviewItem` of plan §3.2; engines are unchanged, presenters fill the new fields):

```ts
interface ReviewItem {
  // list row
  headline: string;                   // ≤ 60 characters
  subline: string;                    // ≤ 38: location · evidence token (one line at 12 px)
  quickFix?: { label: string /* ≤ 30 */; run(): Promise<void> };   // Style, exact and safe only
  // sheet
  whatDiffers: string;                // ≤ 120
  chips: readonly { text: string; kind: "priority" | "confidence" }[];   // ≤ 2
  passages: readonly Passage[];       // ≤ 3 shown; the rest are "Also stated in n places"
  tally?: { forms: readonly { label: string; count: number }[] };       // Style groups
  about: { whyItMatters?: string; howFound?: string; howSure?: string; related?: readonly ItemRef[] };
  decisions: {
    primary: readonly ResolutionOption[];   // 1–2; at most one filled; two-up labels ≤ 14, a lone one ≤ 30
    quiet: readonly ResolutionOption[];     // ≤ 2, together ≤ 34 characters
  };
}
interface Passage {
  role: "this" | "compared" | "other"; label: string;     // "Section 5.2"
  excerpt: string;                                         // ≤ 240 expanded; the clamped view shows ≈ 110 around the difference
  marks: readonly (readonly [start: number, end: number])[];
  locator: LocatorRef; unlocatableReason?: string;
}
```

`decisions` partitions the `resolutions` of plan §3.2 (the invariants stand: at least one enabled-or-explained option, a re-check, `suggest` only inside `replace`). Presenters compute `marks` from what each engine already knows: Style — the variant token; Substance — the value span (`locateValueSpan`, W5.6) or the quoted phrase; Tone — measured markers (hedges, contractions, person) where the dimension is measured, otherwise none (the passage is shown unmarked).

## 7. Interaction, focus and accessibility

- **Focus.** Opening a sheet moves focus to its title; closing returns focus to the row that opened it, with the scroll position unchanged. After auto-advance, focus goes to the new title. The confirm strip and the result line take focus on appearance only when they replace the control that was just pressed.
- **Reading order** inside the sheet: title → chips → what differs → passage one → passage two → *About* → footer. Marks are exposed to screen readers as "differs: …" so the difference is not colour or weight alone.
- **Live region.** The pane's single shell live region announces: results arrived ("Review finished. 23 open."), the position on navigation ("Finding 3 of 12"), and every outcome ("Skipped. 11 left in this list.", "Changed 14 places, tracked."). Nothing else announces.
- **Keyboard.** `Esc` closes the sheet; `Alt+↑ / Alt+↓` previous/next (also the visible buttons); everything else is reachable in order with a visible focus ring.
- **Forced colors and dark mode.** Marks use underline plus a tint that maps to `Highlight` in forced-colors; the High bar maps to `CanvasText`; no meaning is carried by colour alone.
- **Reduced motion.** The sheet appears without sliding.

## 8. Content rules and copy

- **One name per action through the whole flow.** "Change 14 to -ise" → "Changed 14 places. Tracked in Word." · "Apply my replacement" → "Replacement applied. Tracked in Word." · "Acknowledge and skip" → "Skipped." · "Not an issue" → "Marked not an issue."
- **Titles** state the difference, verb-first, in the document's terms: Style "14 spellings use -ise, 1 uses -ize" · "Dates are written two ways" · Tone "Summary sounds more certain than section 5" · "Section 6.3 turns casual" · Substance "Completion date differs" · "One statement differs from six others".
- **What differs** says what is different and where, never who is wrong: "No qualifying words here, while most claims in this section are qualified."
- **Sentence case; no all-caps labels; no arrows in button text; no dot-joined strings of chips.** A dot between a location and an evidence token in a subline is allowed (two different kinds of fact).
- **Never in the pane:** baseline, dimension, adjudication, fingerprint, cluster, deterministic, semantic (as a nav term), rule or check IDs, percentages for confidence, "error", "wrong", "unredacted".
- **Errors and empties give a next step:** "Tone could not finish. Try again." · "No differences found in Style. See what was checked."

## 9. Verification

1. **DOM-budget tests** (Vitest + Testing Library, per lens × state): the sheet body shows ≤ 5 blocks by default; the footer has ≤ 2 rows and ≤ 4 buttons (≤ 2 non-quiet); ≤ 2 chips; a row has ≤ 1 inline button; no `role="menu"` in the footer; button labels within the §3 B7 caps (two-up ≤ 14, full-width ≤ 30, quiet pair ≤ 34 characters); headlines and titles ≤ 60; sublines ≤ 38; exactly one live region; `suggest` renders nowhere outside the replacement view.
2. **Style guard test:** scans `src/taskpane/workspace/**` for fixed pixel widths above 256 (the narrowest column, a 300 px pane with a scrollbar), `white-space: nowrap` without ellipsis, missing `min-width: 0` on flex children, and any new `tf-` class.
3. **Copy tests:** banned terms (§8) over every template and fixture; length budgets (B7) over the title and what-differs templates with long fixture values.
4. **Journey tests** (plan §2.1) assert tap counts through the real components.
5. **Human pane checklist** — `docs/pane-layout-checklist.md`, a **human gate** the agent never marks passed: Word desktop; pane widths 320 / 400 / 600 px; zoom 100 / 200 / 400%; light, dark, high contrast; keyboard-only run of J1–J6; one screen-reader smoke pass; no horizontal scroll; footer visible without scrolling on every sheet; chrome height measured and recorded against §2.1.
6. **Header and diff tests:** the workspace header mapper never returns more than two markers and orders them as §5.10; `diffWords` marks added and removed words correctly, runs within 5 ms for 300 words per side, and falls back above the cap.
7. **Fit check with the real font:** in Word on Windows (or the harness on a Windows machine) measure every label, headline and excerpt in the templates with `canvas.measureText` in Segoe UI at the token sizes and assert the §2.5 figures; repeat on a Mac. The character caps above are the proxy that runs everywhere.
8. **Optional visual harness** (plan batch W2.3d): a local harness page rendering the screens above with fixture items at 320 × 640 and screenshot capture (`npm run ui:shots`, Playwright as a dev dependency, opt-in). If browsers are not installable the agent records `not run`; screenshots go to `docs/ui-shots/` for the owner's review.

## 10. Applying this spec to work already in progress

The implementation plan is not edited. Its batches (W2.2, W2.3, W2.7, W3.5, W4.9–W4.11, W5.5, W6.3) may be partly built, so this section states, **per artefact the plan names**, what to do whether it exists or not. Engines, consent, the wording ladder, statuses and decisions are **unchanged**; this spec changes presentation and the shape of the view-model only.

| If the plan's artefact exists (or is about to be built) | Treatment |
| --- | --- |
| Type, spacing and button sizes of any new component | Follow §2.2 and the B7 caps, whatever has already been built |
| `RunPanel` (W2.2) and its model | Keep the model, gates and consent record. Split the view into `StartPanel` (before the first run) and `RunBar` (after) per §5.1; no logic change |
| `ReviewItemCard`, `ResolutionBar` (W2.3) with one card expanded at a time | Replace with `ReviewRow` (list) + `ReviewSheet` + `DecisionFooter` (§5.2–5.3). The accordion is dropped; the store, statuses and invariants stay |
| `PassagePair` (side by side / stacked under 360 px) | Replace with two stacked `PassageBlock`s with marks; no side-by-side layout |
| `ToFixTray` | Remove. The open count is a header marker, progress is the status line, *Copy review log* is a status-menu item; `ReviewLog` is kept |
| `CoverageNotice` | Becomes the one-line list strip plus the *What was checked* sheet (§5.2, §5.8) |
| `ReviewItem.resolutions` | Partition into `decisions.primary` (1–2) and `decisions.quiet` (≤ 2) and add the presentation fields of §6; keep the invariants and the schema tests, extend them with the budgets |
| Style presenter (W2.4) and Substance presenter (W2.7a) | Fill `headline`, `subline`, `marks`, `tally`, `decisions`; their delegation to existing handlers is unchanged |
| `ReplacementPanel` (W4.11a) | Becomes `ReplacementView` inside the sheet. The **Check my wording** button becomes the live local read-out; the before → after step is dropped because the box is the preview (the original stays one tap away under *Why it differs*) |
| `StyleDocumentSummary` (W3.5) | Becomes a read-only list-level sheet opened from a *Document style* tail row on the Style tab |
| Header markers for the workspace routes | Use `workspaceHeaderMarkers` (≤ 2). Do not add counts to `reviewHeaderMarkers` |
| `FindingDetailOverlay`, `FindingDetail`, the Consistency results card | Retire when their last caller moves to the sheet; migrate their tests; their `tf-finding-*` classes may leave `legacyCssAllowlist.json` in the same commit |
| `SemanticRewriteComparison`, `PreservationSummary`, `SemanticAssessmentView` | Apply the §5.11 minimum changes (marks, sticky actions, collapsed matches) because Tone rung 4 reuses them; adopt the full sheet later (U7) |

**If time is short, adopt in this order** (each step is useful on its own):

1. **Cap the header at two markers** on the workspace routes (§5.10) — the cheapest change and the largest gain in visible space.
2. **Sticky footer with two rows** and one decision vocabulary on whatever finding screen exists (§5.3).
3. **Mark the differing words** in passages and replace side-by-side layouts with stacked blocks (§5.3).
4. **List → sheet** pattern with lens tabs and the status line (§5.2).
5. **Collapse the run panel** into the run bar after a run (§5.1).
6. **Replacement view with live read-out and change marks** (§5.5, §5.11).
7. **Add the DOM-budget and style-guard tests** (§9) as soon as steps 2–4 exist, so the budgets hold from then on.

**Acceptance for adopted work:** the §9 tests pass; no numeric confidence appears in any lens; the pane layout checklist is reported open or recorded as passed by the owner (an agent never marks it passed).

## 11. Decisions for the owner

| ID | Decision | Recommendation |
| --- | --- | --- |
| **U1** | A **quick-fix strip** on Style rows ("Change 1 to -ise"), applying directly when tracked changes are on, so an exact safe fix is one tap from the list | **Yes**; with tracked changes off the strip opens the sheet instead |
| **U2** | After *Skip*, *Acknowledge and skip* and *Not an issue*, the sheet **advances to the next open item** with an *Undo* in the footer (never after a document change) | **Yes** |
| **U3** | Remove the numeric **"Why 72%?"** confidence from the existing Consistency results and use words only | **Yes** |
| **U4** | Fold **"Neither: investigate"** into *Acknowledge and skip* (optional note) | **Yes** |
| **U5** | Add Playwright as an opt-in dev dependency for the screenshot harness | **Yes**, opt-in; never part of `npm run verify` |
| **U6** | Cap the header at two markers on the findings pages and move Last scan, Scope, Policy, Protected and Provider into *What was checked* | **Yes** |
| **U8** | Label the second Tone button **Replace it** (fits a two-up row) instead of "Write a replacement" (does not), or keep the long label and stack the two buttons (+ ≈ 40 px of footer) | **Replace it**, with the view titled "Your replacement" |
| **U7** | Adopt the full sheet for **Review selection** (§5.11), or only the minimum changes now | **Minimum now**, full sheet when that page is next touched |
