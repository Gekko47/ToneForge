---
name: toneforge-fluent9-ux
description: Design, build and check ToneForge's task-pane UI with Fluent UI 9. Use when changing anything the user sees in src/taskpane - layout, copy, states, focus, accessibility, the findings list and sheet, settings pages - or when reviewing a UI change.
---

# Task-pane UI

The pane is a narrow tool beside someone's document. It keeps their place, shows one
clear next step, and never overstates what was checked.

## Read first

- Findings list, sheet, run bar or Selection:
  `references/findings-surface.md`, then the matching section of
  `plans/toneforge-findings-ux-spec.md` (ADR-0170).
- Any other page: its section in `docs/ux-state-matrix.md`.
- Finishing or reviewing: `references/acceptance.md`.

The state matrix still has older passages describing a finding _overlay_ with Accept,
Skip and Ignore. For findings, ADR-0170 and the matrix sections marked "(findings UX)"
are current.

## Before writing UI

Name the user's task, the one primary action, and every state: empty, loading, ready,
unavailable, running, error, stale, partial, done. For each, decide what is shown, what
can be done next, and where focus goes. A state with no next step is unfinished.

## Building blocks

| Need                                   | Use                                                                                     |
| -------------------------------------- | --------------------------------------------------------------------------------------- |
| Theme                                  | `src/taskpane/theme/FluentV9Provider.tsx`, once at the root                             |
| Styles                                 | `makeStyles` with Fluent `tokens`; semantic colours from `src/taskpane/theme/tokens.ts` |
| Icons                                  | `src/taskpane/theme/icons.ts` only                                                      |
| Status, loading, error, disclosure     | `StatusBadge`, `LoadingState`, `ErrorState`, `DisclosurePanel`                          |
| Icon-only button, optional explanation | `IconButton`, `explained()`                                                             |
| Commit bar, confirmation               | `StickyActionBar`, `useConfirmDialog`                                                   |
| Page frame and title                   | `PageContainer`, `PaneHeader` in `src/taskpane/shell/`                                  |
| Speaking an outcome                    | `src/taskpane/shell/announcementContext.tsx`, the pane's one live region                |
| Places, tabs and page titles           | `src/taskpane/routes.ts`                                                                |

Shared components are exported from `src/taskpane/components/common/index.ts`. Check
there and in `src/taskpane/workspace/components/` before creating one.

## Rules

**Layout**

- Design at 320 px; hold from 300 to 600 px and at 400% zoom with no sideways scroll.
- No fixed width or minimum above 200 px. `space-between` rows also wrap. Comparisons
  stack.
- Group with space or a divider. No box inside a box. The pane is already the card.
- Each colour has one meaning (ADR-0192), named in `meaning` in `src/taskpane/theme/tokens.ts`.
  Use it as a bar, a word or a highlight beside text, never as a filled panel.
- No raw colours, no new `--tf-*` tokens and no new legacy CSS (ADR-0130).
- Text people read or act on is 14 px, labels 12 px. Targets are at least 32 px high.

**Actions**

- One filled button per region. It says what will happen: "Change 14 to -ise", not
  "Apply".
- When something is unavailable, say why in visible text tied with
  `aria-describedby`, and offer the remedy. Never only in a tooltip or `title`.
- Do reversible things in place. Dialogs are for destructive or consent decisions;
  the safe choice has initial focus.
- Block double submission. Show success only after the change has been read back.

**Status and wording**

- Status is text first, with colour and icon as support. Do not repeat the header's
  status on the page.
- Sentence case, plain words, one name per action everywhere. A thesis is at most 10
  words, a hint 12, a warning 20 with its next step.
- "No findings" is not "clean" when coverage is partial. Cancelled is not finished.
- No confidence percentages, no unmeasured durations, no internal terms.

**Focus and assistive technology**

- One `h1` per page, in the header. Tab order follows reading order.
- Opening a surface moves focus into it, closing returns it to where it was, and
  finishing an item moves to the next. Focus never falls to the page body.
- One live region per pane (ADR-0062). Do not add `role="status"` to a component.
- Every icon-only button has a name; repeated buttons name their target.

**Boundaries**

- Workspace components and presenters take data and callbacks. They do not import
  engines, Word, `src/reformat/` or stores.

## Look at it

jsdom has no layout, so check visible work in a browser:

1. Start `npm run dev` in the background, unless port 3000 is already serving it.
2. With the `playwright` MCP server open `https://localhost:3000/taskpane.html`. The
   window opens at 320 px wide; resize to 600 too.
3. Check light and dark, keyboard order, focus after each action, and the
   accessibility snapshot.
4. Stop the dev server if you started it.

A plain browser has no Word document, so pages show their "Word is unavailable" states
and findings cannot be produced. Check those with component tests, and leave the rest
as a Word check in `docs/manual-verification.md`. Never send text to a provider, or
enter a key, from this browser.

## Check

`npx vitest run tests/unit/taskpane tests/unit/workspace tests/journeys`. It includes
guards for widths, wrapping, names, headings, copy budgets and dead ends. If a guard
fails, fix the UI rather than the guard. Update `docs/ux-state-matrix.md` when a state
changes.
