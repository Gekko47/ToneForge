# Fluent 9 Foundations

Visual and component rules for the ToneForge Word sidepane. Read this before
styling, laying out, or choosing a control. The goal is a compact expert surface
that stays legible and predictable at any dock width.

## Contents

1. Theme root and token discipline
2. Typography
3. Color
4. Spacing and density
5. Icons
6. Controls
7. Dialogs and overlays
8. Navigation and shell
9. State visualization
10. Tooltips and the secondary channel
11. Responsive CSS rules
12. Component selection table

## 1. Theme root and token discipline

- The only theme root is
  [`FluentV9Provider`](../../../../src/taskpane/theme/FluentV9Provider.tsx). It
  supplies light/dark themes, reduced-motion state, and Fluent's token context.
  Do not wrap a subtree in a second `FluentProvider` with a new theme.
- Theme objects are module-level constants. Do not create a theme object inside a
  render; a new identity invalidates every Fluent consumer.
- Use `toneForgeTokens` from
  [`tokens.ts`](../../../../src/taskpane/theme/tokens.ts) for the small, reviewable
  set of semantic colors. Everything else comes from Fluent `tokens.*` inside
  `makeStyles`.
- Do not add a raw hex, `rgb()`, `hsl()`, or named color in a component. The
  palette is defined once in
  [`toneForgeTheme.ts`](../../../../src/taskpane/theme/toneForgeTheme.ts); that file
  is the exception, not a precedent for call sites.
- Do not introduce new `--tf-*` color tokens. The stylesheet still carries
  legacy `--tf-*` values for not-yet-migrated surfaces, but new work uses Fluent
  tokens and the semantic re-exports (ADR-0130). `--tf-font-*` and `--tf-space-*`
  remain the pane's documented type and spacing ramp.
- Use `makeStyles` and `mergeClasses` for component styles. Do not add a global
  CSS rule to reach a Fluent component's internals.
- Test light and dark. A component that only works in light mode is unfinished.
  Use the provider's theme preference; never hard-code a light surface.
- Respect `applyStylesToPortals={false}`. Do not move the provider's height or
  canvas background onto the provider itself; portals would copy it into a
  full-pane slab.

## 2. Typography

The pane uses six sizes, expressed in `taskpane.css` and mapped to Fluent `Text`
sizes in components.

| Level      | Size | Weight         | Use                                   |
| ---------- | ---- | -------------- | ------------------------------------- |
| Title      | 21px | Light/Semibold | Page title, exactly one `h1` per page |
| Subtitle   | 17px | Semibold       | Section heading                       |
| Body       | 14px | Regular        | Body copy and control labels          |
| Caption    | 12px | Regular        | Hints, metadata, secondary text       |
| Annotation | 11px | Regular        | Fieldset legends, dense badges        |

Rules:

- Use Fluent `Text` with the established sizes (`size={300}` for body,
  `size={200}` for metadata) rather than a new `fontSize` value.
- Do not add a seventh size for emphasis. Use weight, spacing, or placement.
- One `h1` per page. Section headings use `h2`/`h3` semantics, not styled divs.
- Sentence case for labels, buttons, and headings. No all-caps prose; an
  all-caps annotation is acceptable only for a short fieldset legend.
- Truncate non-essential values with ellipsis and carry the full value in
  `title`. Essential labels, disabled reasons, and error text wrap; they are
  never truncated.
- Keep prose short. A sidepane paragraph is a last resort; use a label, a
  metadata row, or a tooltip for explanation.

## 3. Color

Use color to reinforce meaning that text and icon already carry.

- **Neutrals** — canvas, surface, primary/secondary/tertiary text, borders.
- **Brand** — interactive emphasis and the current selection marker.
- **Success** — completed or approved state.
- **Warning** — needs review, stale, incomplete, advisory severity.
- **Danger** — error, destructive action, mandatory failure.
- **Focus** — the focus stroke; never remove it.

Rules:

- Never encode state with color alone. Every status has a text label and an icon
  from the status tone.
- Body text meets 4.5:1 contrast; large text and UI boundaries meet 3:1.
- Disabled text is not the only carrier of a fact. A disabled control states its
  reason in visible text beside it.
- Do not use the brand color for decoration or for a non-interactive heading.
- Do not use success green for "no findings" when coverage is incomplete.
  "Incomplete" is a warning, not a success.
- Dark mode is a first-class theme: verify surfaces, borders, status tints, and
  focus rings in both themes.

## 4. Spacing and density

The grid is 4px. Compact density means tight, consistent spacing, not zero
spacing.

| Context                | Default                          |
| ---------------------- | -------------------------------- |
| Page padding           | 12–20px, consistent across pages |
| Section gap            | 12px                             |
| Row gap                | 8px                              |
| Metadata row padding   | 2–4px vertical                   |
| Button group gap       | 8px                              |
| Icon-to-label gap      | 6–8px                            |
| Divider-to-content gap | 8–12px                           |

Rules:

- Use Fluent spacing tokens (`spacingVerticalXS/S/M/L`,
  `spacingHorizontalXS/S/M/L`) in `makeStyles`, or the `--tf-space-*` ramp in
  legacy CSS.
- Use section dividers and spacing for grouping. Do not put a bordered,
  background-filled card inside the pane's already-surfaced content. The pane is
  the card.
- Prefer a flat row with a leading icon, a label, and a trailing count/action
  over a nested card with its own header and footer.
- Progressive disclosure is the default for secondary detail: a disclosure
  panel, an overflow menu, or a rich tooltip. Do not hide the primary action.
- The first viewport carries the page purpose, current state, primary action, and
  any blocker with its remedy. A user should not scroll to discover why a button
  is unavailable.
- Use 32px targets for primary and frequent actions; 24px is the absolute floor
  for a dense secondary target, with adequate spacing. Do not rely on a 24px
  target for touch-first use.
- Avoid layout shift: reserve space for the status pill and marker strip; do not
  let a changing label reflow the header.

## 5. Icons

- Use only [`toneForgeIcons`](../../../../src/taskpane/theme/icons.ts). The map is
  semantic (`success`, `warning`, `stale`, `goToText`) so a glyph can change
  without touching call sites.
- Do not use Unicode glyphs, emoji, or a raw SVG for a standard action.
- Match the icon to the meaning, not the mood. Reuse the same icon for the same
  concept on every page.
- Decorative icons are `aria-hidden="true"`. An icon-only button carries an
  `aria-label`; the repo guard fails a `Button` with an `icon` prop and no text
  child unless it has `aria-label`, `aria-labelledby`, or `title`.
- Prefer icon + visible label for primary actions. Icon-only is for dense,
  repeated, well-understood actions (previous/next, close, expand).
- Status icons come from the tone map: neutral `info`, success `success`,
  warning `warning`, danger `error`. Do not pick a status icon ad hoc.

## 6. Controls

Use Fluent v9 components. Do not recreate a Fluent control with raw HTML unless
Fluent has no equivalent and the accessibility work is explicit.

| Need                 | Control                                                |
| -------------------- | ------------------------------------------------------ |
| Command              | `Button` (`primary`, `secondary`, `outline`, `subtle`) |
| Toggle command       | `ToggleButton`                                         |
| Single choice        | `RadioGroup` or `Dropdown`                             |
| Multiple choices     | `Checkbox` group                                       |
| On/off setting       | `Switch`                                               |
| Free text            | `Input` / `Textarea`                                   |
| Searchable selection | `Combobox`                                             |
| Short list           | `Dropdown`                                             |
| Long list            | `Menu` or a paginated list                             |
| Status               | `Badge` (`StatusBadge` / `ToneBadge`)                  |
| Detail on demand     | `Tooltip` or `DisclosurePanel`                         |
| Confirmation         | `Dialog` (`ConfirmDialog`)                             |

Rules:

- One primary button per region. Secondary actions are `outline` or `subtle`;
  destructive actions use the danger appearance and a confirmation.
- Keep action order stable: primary/commit on the trailing edge, cancel/skip
  before it. A sticky action bar owns the commit action on long pages.
- Every input has a visible label. A placeholder is not a label.
- Disabled actions state why in visible text. Do not disable a control without a
  remedy or a named prerequisite.
- Validate on blur or submit, not on every keystroke. Show the error next to the
  field and move focus to the first invalid field on submit.
- A loading button disables itself and changes its label (`Reviewing…`,
  `Applying…`); it does not leave the old label clickable.
- Prefer `size="small"` for dense row actions and `size="medium"` for the page's
  primary action. Do not mix sizes within one action group.

## 7. Dialogs and overlays

- Use a dialog only for a destructive action, an irreversible decision, or an
  explicit consent choice. Routine accept/skip is an in-place action, not a
  dialog.
- `ConfirmDialog` owns the destructive pattern: name the consequence, make
  Cancel the default focus, close on Escape, restore focus to the trigger.
- A finding overlay is a focused decision surface, not a modal settings page. It
  shows one finding at a time with the category, source, severity, explanation,
  actual/expected, location, and the actions: Accept, Accept all of this type,
  Skip, Ignore. It shows the remaining count and previous/next controls.
- A disabled Accept in the overlay states its reason as visible text above the
  actions, connected by `aria-describedby`. Do not rely on a tooltip on a
  disabled button.
- Do not stack dialogs. If a decision needs a second confirmation, close the
  first surface or use an inline warning with an explicit confirmation control.
- On overlay open, focus the heading or the first action. On close, restore focus
  to the row that opened it. On accept, advance focus to the next finding; do not
  dump the user back to the page top.

## 8. Navigation and shell

- The fixed header owns the hamburger navigation and the pane header: one page
  title as the `h1`, the marker strip of pane metadata, and an optional warning.
- The marker strip is the pane's one status signal. Do not add a second
  page-level status pill that repeats it.
- Navigation labels are stable nouns: Home, Deterministic Review, Semantic
  Review, Consistency Review, Deterministic Style, Semantic Style, Governance
  Policy, LLM Settings, General Settings, Troubleshooting.
- Keep the active destination visibly and programmatically current.
- First-run setup must not lock the user out of settings or the AI consent
  surfaces. The header and settings navigation remain available.
- Use breadcrumbs only when the route has depth; they supplement the title, not
  replace it.
- Every page states a return route. A dead end is a UX defect.

## 9. State visualization

Use the single status vocabulary from
[`StatusBadge.tsx`](../../../../src/taskpane/components/common/StatusBadge.tsx):

`Ready`, `Not checked`, `In progress`, `Needs review`, `Approved`, `Skipped`,
`Complete`, `Incomplete`, `Stale`, `Unavailable`, `Unsupported`, `Error`.

Tone map:

| Tone    | Use                                                                | Icon      |
| ------- | ------------------------------------------------------------------ | --------- |
| neutral | Ready, Not checked, In progress, Skipped, Unavailable, Unsupported | `info`    |
| success | Approved, Complete                                                 | `success` |
| warning | Needs review, Incomplete, Stale                                    | `warning` |
| danger  | Error                                                              | `error`   |

Rules:

- Status is text first. The badge's tone and icon reinforce the word; they do not
  replace it.
- Distinguish the four failure-adjacent states:
  - **Stale** — results exist but the document changed or a refresh failed; offer
    re-scan.
  - **Unavailable** — the host/runtime is not present; offer retry or explain.
  - **Unsupported** — the host cannot perform the operation; offer the supported
    path.
  - **Error** — the operation failed; offer recovery and a diagnostic ID.
- Do not show "Stale" for a scheduled re-scan inside the debounce window. A
  banner that appears and clears is a transient state, not a problem.
- Coverage is separate from findings. "Coverage Complete" means the requested
  scope was inspected; "No findings" does not mean the document is clean if
  coverage is incomplete.
- Severity uses mandatory/advisory text plus counts. Never use color as the only
  severity signal.
- Loading names the operation (`Scanning the document…`, `Reviewing…`), shows a
  determinate bar when progress is known, and sets `aria-busy`.
- Empty states name what is empty and offer the one action that fills it.
- Error states state what failed, what did not change, and the recovery action.
  Include a diagnostic ID when available.

## 10. Tooltips and the secondary channel

Rich tooltips are essential in a constrained pane: they carry definitions,
rationale, metadata, scope, shortcuts, and extended actions without spending
layout space. They are never the only carrier of an essential fact.

Use a tooltip for:

- A term's definition or the reason a rule exists.
- Supplemental metadata (source, location, revision, model, timing).
- A keyboard shortcut for a visible action.
- An extended action that is also reachable from an overflow menu.

Do not use a tooltip for:

- The only label of an icon-only button (use `aria-label`).
- The only explanation of a disabled control (use visible text plus
  `aria-describedby`).
- Consent or scope disclosure (use visible text).
- System feedback or an error (use the live region and the error state).
- The only route to an action on touch (use a visible control or menu).

Rules:

- Prefer Fluent `Tooltip` with `relationship="description"` and `withArrow`.
  Keep the content to a short title plus one or two lines.
- The trigger must be keyboard focusable. Do not attach a tooltip to a disabled
  button and expect the user to reach it.
- Interactive content inside a tooltip is fragile. If the user must click an
  action, put it in a `Menu` or a disclosure, not inside the tooltip.
- `title` is supplemental only. Use it for truncated non-essential values; never
  for a label, disabled reason, consent, or error.
- Show after a short delay (about 400–500ms), hide promptly (about 100ms), and
  never auto-dismiss while the user is reading a definition. Respect
  `prefers-reduced-motion`.

## 11. Responsive CSS rules

- The pane can be docked below 320px. No `min-width`, fixed `width`, or flex
  basis above 200px in a component. The guard in
  [`controlSizing.test.ts`](../../../../tests/unit/taskpane/controlSizing.test.ts)
  fails a hard floor above 200px.
- Use `minmax(min(100%, Npx), 1fr)` for a two-column track that should collapse.
  Do not use a bare `minmax(Npx, 1fr)`.
- Every `justifyContent: "space-between"` style block also declares
  `flexWrap: "wrap"`. The guard in
  [`responsive.test.ts`](../../../../tests/unit/taskpane/responsive.test.ts) fails
  otherwise.
- Collapse side-by-side comparisons to one column below 480px. Do not squeeze
  prose into two 200px columns.
- Use `min-width: 0` and `overflow-wrap: anywhere` on flex/grid children that
  carry long labels or document text.
- Avoid fixed heights for content that can wrap. If a header must stay fixed,
  reserve its height and let the content scroll beneath it.
- Verify at 320px, 480px, and a wide dock; verify at 200% browser zoom; verify
  with reduced motion.

## 12. Component selection table

| Surface need                 | Use                                                               |
| ---------------------------- | ----------------------------------------------------------------- |
| Page shell                   | `AppShell`, `PaneHeader`, `PageContainer`, `Section`              |
| Page title                   | `PaneHeader` (one `h1`)                                           |
| Breadcrumb                   | `Breadcrumb` only for depth                                       |
| Primary commit               | `StickyActionBar` + `Button appearance="primary"`                 |
| Finding row                  | flat row/button with icon, label, count, severity                 |
| Finding detail               | `FindingDetailOverlay` / `FindingDetail`                          |
| Status                       | `StatusBadge` or `StatePill`                                      |
| Metadata                     | `MetadataRow`                                                     |
| Empty                        | `EmptyState`                                                      |
| Loading                      | `LoadingState`                                                    |
| Error                        | `ErrorState`                                                      |
| Confirmation                 | `ConfirmDialog`                                                   |
| Advanced detail              | `DisclosurePanel`                                                 |
| Success/failure announcement | the page's one live region (`useAnnouncement`/`useToast` pattern) |
