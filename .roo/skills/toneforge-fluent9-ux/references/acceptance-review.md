# Acceptance and Review

Use this file to decide whether a UI change is finished. It turns the Fluent 9
foundations and interaction models into pass/fail criteria, a review checklist,
and the evidence a reviewer should expect.

## Contents

1. Definition of done
2. Functional acceptance criteria
3. Visual and density criteria
4. Copy criteria
5. Accessibility criteria
6. Keyboard and focus criteria
7. Screen-reader criteria
8. Performance expectations
9. State-coverage criteria
10. Review checklist
11. Verification commands
12. Evidence and claims
13. Anti-patterns
14. Sign-off record

## 1. Definition of done

A UI change is done when all of the following are true:

- The surface's state-matrix row is implemented, including disabled actions and
  their visible reasons.
- The primary action, consequence, feedback, and return route are present on the
  first viewport.
- Every state is represented: empty, loading, ready, disabled, error, stale,
  success. A state that cannot occur is documented, not omitted.
- The change reuses existing primitives or Fluent v9 components; no parallel UI
  system, no new dependency without a recorded reason.
- The copy is within budget and uses the product vocabulary.
- Keyboard, focus, screen-reader names, and announcements are wired.
- The layout holds at 320px, a wide dock, 200% zoom, light/dark, and reduced
  motion.
- The relevant automated checks pass.
- Manual host and screen-reader evidence is recorded, or the limitation is stated
  plainly.
- No claim in the PR, comment, or UI exceeds what was verified.

## 2. Functional acceptance criteria

For the surface under review:

- [ ] The entry point and return route are both reachable.
- [ ] The primary action is the one that advances the user's task.
- [ ] Every secondary action is visibly secondary.
- [ ] Every disabled action states its reason in visible text and connects it with
      `aria-describedby`.
- [ ] The user never has to re-scan, re-open a page, or re-select text to continue
      the same task.
- [ ] A reversible decision is made in place; only destructive, irreversible, or
      consent decisions use a dialog.
- [ ] A mutation identifies what changed and how to undo it.
- [ ] A refusal names the cause and the next action.
- [ ] A stale plan cannot be applied.
- [ ] Coverage is stated separately from findings; "no findings" is not presented
      as "clean" when coverage is incomplete.
- [ ] The surface preserves the list scroll position and focus after a decision.
- [ ] A repeated control names its target in its accessible name.
- [ ] No flow depends on hover, a tooltip, or a native `title` to work.

## 3. Visual and density criteria

- [ ] One `h1` per page; section headings are subordinate and semantic.
- [ ] One primary action per region; action order is stable across pages.
- [ ] No nested card-on-card. Grouping uses spacing or a divider.
- [ ] Spacing is on the 4px grid or uses Fluent spacing tokens.
- [ ] The first viewport carries purpose, state, primary action, blocker, and
      remedy.
- [ ] No hard pixel floor or fixed width above 200px; two-column tracks use
      `minmax(min(100%, Npx), 1fr)`.
- [ ] Every `space-between` flex row wraps.
- [ ] Long labels wrap or truncate without pushing the pane horizontal.
- [ ] The status word is visible as text; color and icon are supplementary.
- [ ] The status pill and marker strip do not duplicate the same fact.
- [ ] Light and dark themes both render; no hard-coded light surface.
- [ ] At 320px, no horizontal scrollbar and no clipped primary action.
- [ ] At 200% zoom, text remains readable and actions remain reachable.
- [ ] With `prefers-reduced-motion`, no non-essential animation runs.
- [ ] No layout shift when a status, count, or label updates.

## 4. Copy criteria

- [ ] Page or section thesis is one sentence, ≤ 10 words.
- [ ] Field hint is ≤ 12 words.
- [ ] Refusal or warning is cause + next action, ≤ 20 words.
- [ ] Pill value is ≤ 3 words.
- [ ] Button labels are verbs in sentence case, with no trailing punctuation.
- [ ] One term per concept; the same control has the same label everywhere.
- [ ] The visible label is the accessible name (or is contained in it).
- [ ] No tooltip is the only source of a label, disabled reason, consent, scope,
      feedback, or touch action.
- [ ] Success says what changed; error says what failed and what did not change.
- [ ] Empty states say what is empty and offer the action that fills it.
- [ ] Loading states name the operation, not "Loading".
- [ ] No "OK", "Cancel", "Success", or "Done" as the only copy.

## 5. Accessibility criteria

Target: WCAG 2.2 AA for the pane surfaces, plus the repo's accessibility rules.

- [ ] **1.3.1 Info and relationships** — headings, lists, tables, and
      descriptions use semantic elements.
- [ ] **1.4.3 Contrast** — body text meets 4.5:1; large text and UI boundaries
      meet 3:1.
- [ ] **1.4.4 Resize text** — 200% zoom does not lose content or function.
- [ ] **1.4.10 Reflow** — the pane reflows at 320 CSS px without horizontal
      scrolling.
- [ ] **1.4.11 Non-text contrast** — focus, controls, and status boundaries meet
      3:1.
- [ ] **1.4.13 Content on hover or focus** — tooltips are dismissible, hoverable,
      and persistent while needed; they do not obscure the trigger.
- [ ] **2.1.1 Keyboard** — every action is operable by keyboard.
- [ ] **2.2.2 Pause, stop, hide** — auto-updating status or progress can be
      paused, stopped, or does not run indefinitely.
- [ ] **2.4.3 Focus order** — visual order and DOM order agree.
- [ ] **2.4.6 Headings and labels** — headings describe the section; labels
      describe the control.
- [ ] **2.4.7 Focus visible** — the focus indicator is always visible.
- [ ] **2.5.3 Label in name** — the accessible name contains the visible label.
- [ ] **2.5.8 Target size** — targets are at least 24×24 CSS px; primary actions
      target 32px.
- [ ] **3.3.1 Error identification** — errors are identified in text and
      associated with the field or action.
- [ ] **3.3.2 Labels or instructions** — every input has a visible label and the
      instruction it needs.
- [ ] **4.1.2 Name, role, value** — custom controls expose their role, state, and
      name.
- [ ] **4.1.3 Status messages** — status changes are announced without moving
      focus.
- [ ] Repeated controls name their target in the accessible name.
- [ ] Icon-only controls have an accessible name; decorative icons are hidden.
- [ ] Disabled reasons are visible text, not `title`.
- [ ] The editor remains usable when AI consent is absent; reading a selection is
      not gated on consent.
- [ ] Reduced motion is respected.

## 6. Keyboard and focus criteria

- [ ] Tab order follows the visual order; no positive `tabIndex`.
- [ ] Every focusable control has a visible focus indicator.
- [ ] The navigation drawer traps focus while open, closes on Escape, and
      restores focus to the trigger.
- [ ] An overlay traps focus while open, closes on Escape, and restores focus to
      the row that opened it.
- [ ] A destructive dialog's initial focus is the safe choice (Cancel or Keep).
- [ ] After Accept, focus moves to the next finding; after the last finding, to
      the return control.
- [ ] No action moves focus into the Word document unless the action is explicitly
      Go to text.
- [ ] Arrow-key navigation is limited to a focused list or overlay and does not
      hijack typing.
- [ ] No keyboard trap in a long list; pagination or incremental loading has a
      visible control.
- [ ] Shortcut keys use modifiers and are discoverable in the action's tooltip.

## 7. Screen-reader criteria

- [ ] Each page has one live region; it announces the highest-priority change
      once, not every component's message in DOM order.
- [ ] A scan, review blocker, apply result, host error, and progress state use the
      agreed priority order, not competing regions.
- [ ] Re-announcement is suppressed until the sentence changes.
- [ ] Loading states announce themselves and set `aria-busy`.
- [ ] Error states use an alert role only when immediate attention is required.
- [ ] Status text is part of the accessible content, not a visual-only badge.
- [ ] A status pill's accessible name includes the value and its meaning; its
      impact can ride as the description.
- [ ] The sample-quality badge is persistent and carries count, level, and
      consequence in text.
- [ ] Hard and soft preservation findings are distinguishable in text, not only
      by color or weight.
- [ ] Before/after evidence uses a table or definition list, not a visual-only
      split.
- [ ] The disabled reason is static text; a blocker that never changes does not
      need to announce itself.
- [ ] Live screen-reader verification is recorded in
      [`docs/manual-verification.md`](../../../../docs/manual-verification.md); unit
      tests do not claim it.

## 8. Performance expectations

The pane must stay responsive while the document is large and while a review is
running. These are process expectations, not invented host benchmarks.

- [ ] A scan is debounced; the pane does not scan on every keystroke.
- [ ] A new scan supersedes an in-flight scan; an old result cannot overwrite a
      newer one.
- [ ] AI review is bounded into batches; cancellation propagates through
      `AbortSignal`.
- [ ] The finding list is paginated or incrementally rendered. It does not render
      an unbounded list of findings in one pass.
- [ ] The 500-finding list test remains the large-list guard.
- [ ] Status updates do not re-render the entire pane; the marker strip and the
      affected section update locally.
- [ ] User-visible feedback begins within 100ms of an action; if the operation can
      exceed one second, progress or a determinate count is shown.
- [ ] A long operation has a visible cancel or stop path.
- [ ] A 50k-word document remains usable: progress is visible, the pane responds,
      and cancellation works.
- [ ] Measured scan duration, peak memory, edit-to-finding latency, and
      cancellation latency are recorded in
      [`docs/perf-baselines.md`](../../../../docs/perf-baselines.md) when a host run is
      available.
- [ ] No performance claim is made from a unit test alone.

## 9. State-coverage criteria

For the surface, verify each state that applies:

| State                  | Required evidence                                                       |
| ---------------------- | ----------------------------------------------------------------------- |
| Initial / no data      | Empty state names what is missing and offers the action that fills it   |
| Loading                | Operation-specific label, `aria-busy`, one live region                  |
| Ready / configured     | Primary action enabled, status visible, metadata current                |
| Disabled               | Visible reason plus `aria-describedby`; remedy named                    |
| Error                  | What failed, what did not change, recovery action, diagnostic ID if any |
| Stale                  | Re-scan prompt; Apply unavailable; no silent stale write                |
| Incomplete coverage    | Coverage reason; plan-level Apply unavailable; no clean claim           |
| Success                | What changed and how to undo it; focus advances                         |
| Cancelled              | Cancellation stated as cancellation, not success                        |
| Unsupported capability | Host limitation named; supported alternative offered                    |

## 10. Review checklist

### Before implementation

- [ ] Read the state-matrix row and copy-audit row.
- [ ] Identify the existing primitive or Fluent component to reuse.
- [ ] Write the state machine: states, actions, disabled reasons, feedback, focus.
- [ ] Identify the data scale and the host constraint.
- [ ] Decide what is always visible, what is disclosed, and what is tooltip-only.

### During implementation

- [ ] Use `FluentV9Provider`; do not add a second theme root.
- [ ] Use semantic tokens; no new raw color.
- [ ] Use `toneForgeIcons`; no ad-hoc glyph.
- [ ] Use the shared empty/loading/error/status/metadata/sticky-action primitives.
- [ ] Keep one primary action per region.
- [ ] Keep the first viewport actionable.
- [ ] Wire focus entry, success, failure, and restore.
- [ ] Wire one live region and the announcement priority.
- [ ] Apply the copy budgets.
- [ ] Check 320px, wide dock, 200% zoom, dark/light, reduced motion.

### Before merge

- [ ] `npm run typecheck` passes.
- [ ] `npm run lint` passes with zero warnings.
- [ ] `npm run test` passes.
- [ ] The taskpane guards pass: control sizing, responsive wrap, accessible names.
- [ ] `npm run skills:validate` passes if a skill changed.
- [ ] No new failed or skipped test without a documented reason.
- [ ] The diff contains no unrelated refactor.
- [ ] The state matrix or copy audit is updated if the contract changed.
- [ ] The performance baseline is updated if the change affects a measured path.
- [ ] Manual evidence is recorded or the limitation is stated.

### Before release

- [ ] `npm run verify` passes.
- [ ] The Word-host matrix and manual verification are checked; zero fully passing
      hosts is not a release.
- [ ] The release notes do not claim accessibility, host support, or performance
      that was not verified.
- [ ] The pane has been reviewed in a real Word host at a narrow dock.

## 11. Verification commands

```bash
npm run typecheck
npm run lint
npm run test
npm run test:coverage
npm run skills:validate
npm run verify
```

Targeted evidence:

```bash
npm run test -- tests/unit/taskpane
npm run test -- tests/unit/taskpane/controlSizing.test.ts
npm run test -- tests/unit/taskpane/responsive.test.ts
npm run test -- tests/unit/taskpane/accessibleNames.test.ts
```

## 12. Evidence and claims

| Claim                     | Minimum evidence                                               |
| ------------------------- | -------------------------------------------------------------- |
| "Keyboard accessible"     | Keyboard-only walkthrough in a browser and Word, recorded      |
| "Screen-reader friendly"  | Screen-reader walkthrough recorded in `manual-verification.md` |
| "Works in Word"           | Real Word host run, not a jsdom or mocked host                 |
| "No horizontal scroll"    | 320px dock check plus the responsive guard                     |
| "Fast on large documents" | Measured host baseline in `perf-baselines.md`                  |
| "Tracked changes only"    | Managed apply path plus host evidence; no mutation bypass      |
| "Accessible"              | WCAG 2.2 AA review plus manual assistive-technology evidence   |

Rules:

- A unit test is a typed contract, not an integration.
- A mocked Office host is not Word.
- A green automated run is not a release.
- Record what was not verified. "PASS WITH DOCUMENTED LIMITATION" is an honest
  status; an unsupported PASS is a defect.
- Do not put a claim in a comment or a UI string that the evidence does not
  support.

## 13. Anti-patterns

Reject these on sight:

- A disabled button whose only reason is a `title` or a tooltip.
- An icon-only button with no accessible name.
- A second status pill repeating the header marker strip.
- A card inside a card inside the pane.
- A row of four equal-weight buttons for Accept, Accept all, Skip, and Ignore.
- Color as the only severity, status, or error signal.
- A modal for a reversible accept.
- A full-page reload or route change to continue a review.
- An optimistic success message before the write is verified.
- A stale plan applied because the freshness check was skipped.
- "No findings" presented as "clean" while coverage is incomplete.
- A toast as the only carrier of a critical error.
- Two live regions announcing the same event.
- Focus lost to the document body after closing an overlay.
- A hard pixel floor or a fixed width that overflows a narrow dock.
- A raw hex color, a new `--tf-*` color token, or an ad-hoc icon.
- A new UI dependency for a control Fluent already provides.
- "OK", "Cancel", "Success", or "Done" as the only copy.
- A performance or accessibility claim based on tests alone.

## 14. Sign-off record

Use this shape in the PR or review note:

```text
Surface:
State-matrix row:
Copy-audit row:
States covered:
Automated evidence:
Manual evidence:
Known limitations:
Status: PASS | PASS WITH DOCUMENTED LIMITATION | BLOCKED
Reviewer:
Date:
```

A sign-off without manual evidence must say so and must not claim a host or
assistive-technology pass.
