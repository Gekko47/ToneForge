# ToneForge — Accessibility Checklist

## Keyboard navigation

- Interactive controls are Fluent UI v9 components (`Button`, `Checkbox`, `Switch`, `Dropdown`, `Combobox`) or native form controls where Fluent has no equivalent (the file input in `LearnSemanticStyle`). Native HTML `<button>` and `<a>` are not the universal rule: a read-only `StatePill` is a focusable `<span>` with `role="note"`.
- Tab order follows DOM order; no `tabindex` overrides that break natural flow. The navigation drawer traps Tab while open, closes on Escape, and restores focus to its trigger.
- Focus indicators are visible: a global `:focus-visible` outline in `taskpane.css` covers native and Fluent controls, and the pane's `<main>` has an inset outline when focused.

## Screen reader

- The pane keeps exactly one polite live region, owned above the shells by
  `AnnouncementProvider` (ADR-0062). Surfaces route outcome messages through
  its controller rather than rendering their own status regions. The Fluent
  `Toaster` is given an `announce` callback by `useToaster` so it does not mount
  Fluent's own assertive and polite `AriaLive` regions; toast narration uses the
  shell region (ADR-0133).
- WebView2 with NVDA does not speak a polite live region that changes away from the
  focus, so the announcer also calls `document.ariaNotify` where it exists (ADR-0193).
  The region stays for hosts without it.
- Focus never falls to the page body. When a pressed control removes itself,
  `useFocusKeeper` in the shell moves focus to the nearest control left.
- Loading states render visual busy text (`aria-busy="true"`) without adding a
  second polite live region. `role="alert"` is used only for documented
  assertive inline error/refusal states (for example a refused profile or
  governance save, semantic-review errors, and the tracked-editing host
  refusal), never for informational coverage limitations or cancellation
  notices.
- Icons used decoratively are hidden from AT (`aria-hidden="true"`).
- Headings use semantic elements: one `<h1>` per pane in `PaneHeader`, section
  headings `<h2>`–`<h4>`, and `ReviewModeCard` titles render as `<h2>`.

## Motion

- `src/taskpane/theme/FluentV9Provider.tsx` reads `prefers-reduced-motion: reduce`, tracks media-query changes, and exposes the reduced-motion state through `useTheme()`. No auto-running animations when reduced motion is set.

## Contrast

- Fluent UI theme tokens meet WCAG AA contrast ratios.
- Fluent error components (`ErrorState`, `MessageBar`) use Fluent status/danger
  tokens directly (such as `tokens.colorStatusDangerForeground1`) rather than a
  raw hex literal, so contrast follows the active Fluent theme. Legacy `.tf-*`
  error text still resolves through the raw `--tf-danger` values in
  `src/taskpane/taskpane.css` pending the legacy CSS migration, and
  `toneForgeTokens.danger` is a background token with no consumers.

## Forms

- Inputs are named through Fluent `Field` labels or explicit
  `aria-label`/`aria-labelledby` attributes; the native file input in
  `LearnSemanticStyle` has its own visible label.
- Field-level validation in Fluent `Field` controls is associated with the field
  it describes, but not every error is field-associated: section-level errors
  are section text, `OpenRouterConnectionSettings`
  links its connection error to the action buttons with `aria-describedby`
  rather than to the key or URL fields, and `ProfileEditor` associates field
  validation only for the name field.

## Deterministic review and apply readiness

- Deterministic Review opens findings in the review overlay; Accept, Accept all
  of this type, Skip, and Ignore render their outcome as ordinary visible text
  and announce the same sentence through the pane's single shell live region.
- Apply and Accept actions go through `applyReviewedPlan`, which re-checks
  freshness, conflicts, protection, tracked-editing support, and coverage. A
  refusal is rendered as visible text named by the action rather than left to a
  disabled control. A disabled control whose reason is not adjacent is
  indistinguishable from a broken one.
- Per-change previews use semantic tables and explicit text when before/after
  values are unavailable; absence is never rendered as a successful preview.
- Navigation retains initial focus, traps Tab while the modal drawer is open,
  closes on Escape, and restores focus to the navigation trigger.

## A disabled reason is visible text, not a tooltip

`title` is not an accessible description. It is invisible until a pointer hovers,
absent on touch, and — on a **disabled** control — unreachable by keyboard focus
altogether. Every disabled reason that a shared gate or blocker states is
therefore rendered as visible text that the control points at with
`aria-describedby`, so one sentence reaches the eye and the accessibility tree
at the same time. That covers the finding overlay's Accept and Accept all controls,
a mandatory governance scope excluded from the analysis, Recall on the current
draft, the AI Review trigger, the profile actions (`Save draft` and `Publish
draft` in the sticky bar, `Reset changes` and `Discard draft` above the
workspace), and the Semantic Review action buttons. A `title` may supplement a
visible label; it may never be the only carrier of a refusal or a disclosure.

**Documented limitations — disabled controls with no visible linked reason.**
This list is not exhaustive. Pre-existing busy/no-input disabled states still
disable a control without a separate `aria-describedby` reason because no
distinct visible reason is rendered beside them. Known examples are
`OpenRouterConnectionSettings`' Connect and Disconnect while a connection request
is in flight, `LearnSemanticStyle`'s Identify style when no sample is captured,
when a thin sample awaits acknowledgement, or while identification is running,
`DebuggingPanel`'s Copy diagnostics with no output, and `ModelPicker`'s Refresh
model list while loading. Their button text or adjacent labels indicate the
state; wiring them remains open until a copy pass gives each state its own
visible reason. Screen-reader evidence for the wired controls remains open in
`docs/manual-verification.md`.

The pane keeps exactly one polite live region (ADR-0062), owned above the shells
by `AnnouncementProvider`. The finding overlay adds no region of its own: its
apply note and the blocker reason above the actions are ordinary visible text,
and the blocker is referenced by both disabled Accept controls with
`aria-describedby` because a blocker that never changes on its own does not need
to announce itself.

## Repeated controls must name their target

A list whose rows each carry an identical control is not navigable by a screen
reader. On the semantic profile picker every row offered "Use this one" and
"Delete" with the profile named only in adjacent visible text, so a user moving
through the list by control heard the same name three times and had no way to
know which row they were on.

Every such control now carries its target in the accessible name — "Use this one
— Second voice", "Delete Learned semantic style" — while the visible label stays
short. The same applies to the "Active" marker, which reads "Active — {name}"
rather than a bare "Active" that becomes ambiguous the moment a second profile
exists. A repeated control is only acceptable when its target is in its name.

## Live regions are per pane, not per surface

The rule below is stated per pane rather than per component because it has been
broken three times on three surfaces, each time by a component that had a
legitimate reason to announce something.

## One live region per pane

The pane's document observer, apply path, and consistency review each have
their own message, and each of them used to render its own polite live region.
A scan completing while an apply refusal was still on screen updated two
regions in the same tick, and a screen reader read them in DOM order rather than
in the order the events happened.

The pane now has one live region. Which of the three messages speaks is decided
by `deriveAnnouncement` in `src/taskpane/state/announcement.ts`, in priority
order: unreachable host, scan error, review blocker, apply result, scan phase.
The surfaces themselves stay visible as ordinary text, and the announcement is
debounced by `useAnnouncement` so a burst of updates collapses into one
sentence rather than interrupting repeatedly.

Re-announcement is suppressed until the sentence actually changes, so a
rescan of an unchanged document does not repeat itself.

## Verification

`npm run lint` does not check JSX accessibility: no `jsx-a11y` plugin is
installed. The component and unit tests cover disabled reasons, status
announcements, Escape/focus restoration, and keyboard focus containment, and
source-scanning guard tests pin structural rules such as heading order, one live
region, accessible names, and theme tokens. Live screen-reader, browser, ribbon,
and Word-host evidence remains a release gate and is not claimed by unit tests.

## The two semantic pages

**One live region per pane, owned by the shell.** Semantic Review and Semantic
Style route their derived outcome sentences through `AnnouncementProvider`; neither
renders a page-owned status region. `ProfileRecordSection` never renders one:
it hands its sentence to Semantic Style's composed announcement, or directly to
the shell controller when mounted on the Deterministic Style page. So publishing
a draft and learning a style cannot speak from two places in the same tick, which
is the failure ADR-0062 was written to prevent. The header's scan time is plain
text for the same reason.

**Every disabled control states its reason beside it.** The two pages share one pure
gate module, so a button and the sentence next to it cannot disagree, and the
sentence always names the control that resolves it (ADR-0069). A greyed-out control
with no visible reason is indistinguishable from a broken one. The ribbon cannot give
a reason, so its buttons are always available.

**Consent never disables the editor.** Typing a tone into a local field sends
nothing, so a user who declined semantic consent can still write their own style.
Gating the editor on consent locked out exactly the person the permission is meant
to protect.

**Reading a selection is not gated on consent at all.** It is a local Word call. A
user who declined AI consent must still be able to see what they have selected, or
the page reads as broken rather than as private.

**The sample-quality badge is a persistent, non-transient notice.** It carries the
word count, the level and the consequence in text, and only the two thin bands ask
for an acknowledgement through a labelled checkbox. A transient warning trains
users to dismiss the one signal that would matter at 40 words.

**Structural controls, not colour.** The before/after comparison is a table (or
explicit text when values are unavailable); the assessment is a description list
with visible terms; the preservation summary separates hard from soft findings as
text as well as by weight. The sample-diagnostics disclosure was removed in R12,
so it is no longer claimed here; measured metrics are on the Deterministic Style
tab. Focus order follows the DOM order of the rendered page; no separate
per-page focus-order sequence is claimed.

**What has been heard.** See "Heard with NVDA in Word" below. Everything else in this
section is a markup or wiring claim, checked by tests.

## Combined run panel and first-run tips (Batches 57 and 62)

- Each AI engine row is a named group; its permission switch and retry button carry the engine's name, so no two
  controls read the same.
- Related-finding chips are buttons in a group named "Related findings".
- A failure is announced as an alert; a stale result is a status.
- The first-run line on Full review is a named region with one button.
- Each place has one title. Its tabs are a named tab list, and arrival is spoken as the place and the tab.

These are markup claims checked by tests. What was also heard is listed below.

## Findings list and sheet (findings UX)

- A finding opens in the page, not in a modal, so the one live region stays exposed; outcomes are spoken
  through it and refusals are alerts.
- Opening moves focus to the sheet's `h2`; **Back** and **Esc** return it to the row, or to the next one.
- **Esc** asks before discarding typed wording.
- Marked words carry underline and weight as well as colour; added and removed words have text alternatives.
- High priority is a bar plus hidden text. Every disabled decision has a visible, linked reason.

These are markup claims checked by tests. What was also heard is listed below.

## Heard with NVDA in Word

On 27 December 2026 the pane was walked with the keyboard and NVDA in Word 16.0 on Windows, in the dark theme, with 20
Style and local Tone findings in a sample document. Heard and working: the ribbon buttons and the right-click entry; the
menu; every tab of Profile and Settings; the list, a finding, choosing a form, a change, skip, **Undo**, reopen, next and
previous; the status menu; the sheets for requirements, an earlier report and what was checked; and **Esc** back to the row.

Not heard: a live AI review, a filled questions or assumptions list, saving a profile, Narrator or JAWS, a Mac, or the web.
A person who relies on a screen reader has not tried it. No host gate is closed by this.
