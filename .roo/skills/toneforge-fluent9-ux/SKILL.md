---
name: toneforge-fluent9-ux
description: Design and implement Fluent 9 UX/UI for the ToneForge Word sidepane add-in. Use when building or reviewing taskpane layouts, design tokens, compact density, rich tooltips, semantic review flows, finding acceptance, consistency review, accessibility, focus and keyboard behavior, empty/loading/error states, or UX acceptance criteria. Apply Ponytail first — YAGNI, reuse existing primitives, minimal diff.
---

# Fluent 9 UX for ToneForge

ToneForge is an enhanced text editor in a Word sidepane. The pane is an expert
tool, not a dashboard: it must protect drafting focus, make review decisions
fast, and stay predictable at every dock width. Every visual choice serves a
user task, and every state is actionable or explicitly blocked with a reason.

This skill is the UX contract for implementation and review. Load only the
reference file the current step needs.

## When to use

- Adding or changing any surface under `src/taskpane/`.
- Choosing Fluent v9 tokens, typography, spacing, color, icons, controls,
  dialogs, navigation, or state presentation.
- Implementing drafting, semantic review, issue surfacing, accept/reject,
  consistency review, severity, or one-click resolution.
- Reviewing command placement, terminology, density, feedback timing, focus,
  keyboard operability, or empty/loading/error states.
- Writing UX acceptance criteria or preparing a UI review.

Trigger phrases: "taskpane UI", "Fluent 9", "design token", "sidepane layout",
"compact density", "rich tooltip", "finding card", "accept finding", "review
flow", "consistency review UI", "focus management", "keyboard accessible",
"empty state", "loading state", "error state", "UX review".

## When NOT to use

- Word access, document reads, or tracked-change mutation: use
  `toneforge-officejs`.
- LLM providers, prompts, semantic profiling, or privacy gates: use
  `toneforge-llm`.
- Test runners, mocks, coverage, or fixtures: use `toneforge-testing`.
- Repository scaffolds, configs, or roadmap alignment: use
  `toneforge-scaffold`.
- Pure service behavior with no user-facing surface.

## Inputs required

Establish these before editing. If the request omits one, infer it from
[`docs/ux-state-matrix.md`](../../../docs/ux-state-matrix.md) and the existing
page; ask only when two surfaces would get contradictory behavior.

1. **Surface and route** — page, overlay, section, or shared primitive.
2. **User task** — the one thing the user is trying to finish.
3. **Primary action** — the single action that advances that task.
4. **State set** — empty, loading, ready, disabled, error, stale, success.
5. **Data scale** — typical and worst-case findings, profiles, or text size.
6. **Host constraints** — unsupported capabilities, selection limits, read-only
   or tracked-change requirements.

## Non-negotiables

1. **Fluent v9 only.** Render inside `FluentV9Provider`; use
   `@fluentui/react-components` and the repo's semantic re-exports. Do not add
   another UI library or a parallel design system.
2. **Tokens, not literals.** Colors come from
   [`src/taskpane/theme/tokens.ts`](../../../src/taskpane/theme/tokens.ts) or
   Fluent `tokens.*`. No new raw hex, `rgb()`, or `--tf-*` color token in a
   component. Spacing uses the 4px grid or Fluent spacing tokens.
3. **Compact, not cramped.** Optimize for a narrow dock: one primary action,
   flat rows, section dividers instead of stacked cards, and progressive
   disclosure for everything secondary. Legibility and 32px interaction targets
   are not negotiable.
4. **One status signal per scope.** The header marker strip owns pane status;
   a page must not repeat it as a second pill. Status is always text; color and
   icon are supplementary.
5. **Tooltips are the secondary channel, never the only channel.** Rich tooltips
   carry definitions, metadata, scope, and extended actions. They must not be the
   sole source of a label, disabled reason, consent, scope disclosure, system
   feedback, or touch-reachable action.
6. **Disabled means explained.** Put the reason in visible text and connect it
   with `aria-describedby`; do not hide it in `title`. A disabled control cannot
   be hovered or focused.
7. **One live region per page.** Announce the state change that matters, once.
   Do not stack toasts, alerts, and status regions for the same event.
8. **Focus is preserved.** Opening an overlay moves focus in; closing restores
   it to the trigger; accepting a finding advances focus to the next finding.
   Never drop focus to the document body.
9. **Flow over ceremony.** Reversible actions happen in place. Reserve dialogs
   for destructive, irreversible, or consent decisions. Do not make the user
   re-scan or re-open a page to continue a review.
10. **Copy is budgeted.** Page thesis ≤ 10 words; field hint ≤ 12 words; refusal
    or warning states cause + next action in ≤ 20 words; pill value ≤ 3 words.
11. **Accessibility is a gate, not a polish pass.** WCAG 2.2 AA, full keyboard
    operability, visible focus, 200% zoom, reduced motion, and no color-only
    meaning.
12. **No unverified claims.** A passing unit test or mocked host is not Word
    evidence. Record manual host and screen-reader results in
    [`docs/manual-verification.md`](../../../docs/manual-verification.md).

## Workflow

1. **Read the surface contract.** Open the relevant row in
   [`docs/ux-state-matrix.md`](../../../docs/ux-state-matrix.md) and the surface
   row in [`docs/ui-copy-audit.md`](../../../docs/ui-copy-audit.md). Note the
   goal, primary action, prerequisite, consequence, remedy, feedback, and return
   route.
2. **Run the Ponytail ladder.** Before writing UI, check for an existing
   primitive in [`src/taskpane/components/common/index.ts`](../../../src/taskpane/components/common/index.ts),
   an existing page pattern, or a Fluent component that already covers it. Reuse
   before adding.
3. **Map the state machine.** List every state, the enabled and disabled
   actions, the visible reason for each disabled action, the feedback event, and
   where focus goes. A state with no next action is incomplete.
4. **Choose the density and disclosure.** Decide what is always visible, what is
   one click away, and what is tooltip-only. Read
   [`references/fluent9-foundations.md`](references/fluent9-foundations.md) before
   styling or laying out the surface.
5. **Implement with Fluent v9.** Use the provider, semantic tokens, the icon
   map, and the shared primitives. Keep the diff small and local.
6. **Wire the interaction.** Read
   [`references/interaction-models.md`](references/interaction-models.md) before
   implementing review, acceptance, rejection, consistency, or focus behavior.
7. **Validate copy and states.** Apply the copy budgets, the status vocabulary,
   and the empty/loading/error primitives. Remove any second status signal or
   tooltip-only essential information.
8. **Run the checks for the surface you touched.** The mirrored taskpane tests,
   the relevant guards, `npx tsc --noEmit`, and `npx eslint` over the changed
   paths. Add a test only where the behavior is not already pinned.
9. **Review against the gate.** Read
   [`references/acceptance-review.md`](references/acceptance-review.md) and
   complete its checklist before claiming the surface is done.

## Core placement rules

| Concern             | Rule                                                                                      |
| ------------------- | ----------------------------------------------------------------------------------------- |
| Page title          | Exactly one `h1` per page, in the pane header. Section titles are subordinate.            |
| Primary action      | One per region, in the same relative position on every page.                              |
| Secondary actions   | Overflow menu or tooltip, never a row of equal-weight buttons.                            |
| Destructive action  | Confirmed in a dialog that names the consequence; cancel is the default focus.            |
| Long lists          | Flat type rows with count and severity, opening one-finding detail. Do not nest cards.    |
| Commit actions      | `StickyActionBar` with the consequence stated beside the action.                          |
| Status              | `StatusBadge` / `StatePill` vocabulary; text first, tone second.                          |
| Metadata            | `MetadataRow`; label left, value right, wrap rather than widen.                           |
| Empty/loading/error | `EmptyState`, `LoadingState`, `ErrorState`; one action or one recovery path each.         |
| Tooltip             | `Tooltip` with `relationship="description"`; never the sole carrier of an essential fact. |

## Shell map

| Concern                     | Source                                                                                               |
| --------------------------- | ---------------------------------------------------------------------------------------------------- |
| Destinations                | [`routes.ts`](../../../src/taskpane/routes.ts:1) — the single source; do not add a second route list |
| Router and shells           | [`PaneRouter.tsx`](../../../src/taskpane/shell/PaneRouter.tsx:1)                                     |
| Page title and marker strip | [`PaneHeader.tsx`](../../../src/taskpane/shell/PaneHeader.tsx:1) — owns the pane's single `h1`       |
| Page container              | [`PageContainer.tsx`](../../../src/taskpane/shell/PageContainer.tsx:1)                               |
| Section heading             | [`Section.tsx`](../../../src/taskpane/shell/Section.tsx:1)                                           |
| Parent navigation           | [`Breadcrumb.tsx`](../../../src/taskpane/shell/Breadcrumb.tsx:1)                                     |

## Responsive and density guardrails

- The pane can be docked below 320px. Never add a hard pixel floor wider than
  200px. Use `minmax(min(100%, Npx), 1fr)` for negotiable tracks.
- Every `justifyContent: "space-between"` row must also set `flexWrap: "wrap"`.
- Prefer vertical flow at narrow widths. A two-column comparison collapses to
  one column; it does not squeeze prose into unreadable columns.
- Use section dividers and spacing for grouping. A border plus background plus
  padding is a card; the pane already has a surface, so nested cards read as a
  second pane.
- Keep body text at the established 14px control/body level, captions at 12px,
  and annotations at 11px. Do not introduce a new size for emphasis; use weight
  or placement.

## Commands

Narrow first, full once:

```bash
npx vitest run tests/unit/taskpane/   # the guards for the surface you changed
npx tsc --noEmit
npx eslint src/taskpane/<path> tests/unit/taskpane/<path>
```

Fix those, then run `npm run verify` a single time before a commit. It re-runs
the suite for coverage and rebuilds for packaging, so it is a finish line, not
an edit loop. A green automated run does not close the Word-host gate.

## Files

- [`references/fluent9-foundations.md`](references/fluent9-foundations.md) —
  tokens, typography, color, spacing, icons, controls, dialogs, navigation,
  density, tooltips, and state visualization.
- [`references/interaction-models.md`](references/interaction-models.md) —
  drafting, semantic review, issue surfacing, accept/reject, consistency review,
  severity, one-click resolution, command placement, terminology, feedback,
  focus, keyboard, and empty/loading/error behavior.
- [`references/acceptance-review.md`](references/acceptance-review.md) —
  acceptance criteria, accessibility and performance expectations, review
  checklist, evidence, and anti-patterns.

## Referenced resources

- [`docs/ux-state-matrix.md`](../../../docs/ux-state-matrix.md) — state contract
- [`docs/ui-copy-audit.md`](../../../docs/ui-copy-audit.md) — copy and surface audit
- [`docs/accessibility.md`](../../../docs/accessibility.md) — accessibility posture
- [`docs/perf-baselines.md`](../../../docs/perf-baselines.md) — measured performance notes
- [`src/taskpane/theme/FluentV9Provider.tsx`](../../../src/taskpane/theme/FluentV9Provider.tsx) — the one theme root
- [`src/taskpane/theme/tokens.ts`](../../../src/taskpane/theme/tokens.ts) — allowed semantic tokens
- [`src/taskpane/theme/icons.ts`](../../../src/taskpane/theme/icons.ts) — the one icon map
- [`src/taskpane/components/common/index.ts`](../../../src/taskpane/components/common/index.ts) — shared primitives
- [`src/taskpane/taskpane.css`](../../../src/taskpane/taskpane.css) — existing pane styles and legacy tokens
- [`tests/unit/taskpane/controlSizing.test.ts`](../../../tests/unit/taskpane/controlSizing.test.ts) — pixel-floor guard
- [`tests/unit/taskpane/responsive.test.ts`](../../../tests/unit/taskpane/responsive.test.ts) — wrap guard
- [`tests/unit/taskpane/accessibleNames.test.ts`](../../../tests/unit/taskpane/accessibleNames.test.ts) — icon-only button names
- [`docs/manual-verification.md`](../../../docs/manual-verification.md) — human host gate
