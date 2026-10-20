# Interaction Models

Behavioral contract for drafting, reviewing, accepting, rejecting, and checking
consistency in the ToneForge sidepane. Read this before wiring a flow. The test
for every interaction is: can an expert keep their place, understand the
consequence, and take the next action without leaving the surface?

## Contents

1. Flow principles
2. Drafting and document observation
3. Home command centre
4. Deterministic review and issue surfacing
5. Safe reformat and plan preview
6. Semantic review cycle
7. Consistency review cycle
8. Accept, reject, skip, and ignore
9. Severity signaling
10. One-click resolution
11. Command placement and terminology
12. Feedback timing and announcements
13. Focus and keyboard behavior
14. Empty, loading, and error states
15. State transition checklist

## 1. Flow principles

- **Protect the writing.** The document is the user's work surface. The pane
  observes and advises; it does not steal focus, scroll the document, or open a
  modal because a background scan finished.
- **One action advances the task.** Each region has one primary action. Secondary
  actions are visibly secondary and never compete for the same weight.
- **Reversible actions happen in place.** Accept, Skip, and Ignore are in-place
  decisions. Reserve dialogs for destructive, irreversible, or consent choices.
- **Never lose the place.** Preserve scroll position, selection context, and
  focus across state changes. After a decision, move to the next decision.
- **State is explicit.** Every state has a name, a visible status, the enabled
  actions, the disabled actions with reasons, and a return route. A state that
  cannot say what to do next is incomplete.
- **Same action, same place.** A command that appears on two pages appears in
  the same relative position with the same label and behavior.
- **Stable order.** Findings, profiles, and revisions keep a stable order.
  Fingerprints and integer revisions are the identity; do not reorder on every
  render.
- **No silent change.** A mutation announces what changed and how to undo it.
  A refusal names the cause and the remedy.

## 2. Drafting and document observation

Drafting is the default state. The pane must remain quiet and fast while the
user types.

- Observe the document through the existing observer; do not add a second
  polling loop.
- Debounce scans. A scheduled re-scan inside the debounce window is a transient
  state, not "Stale". Do not flash a stale banner for it.
- Preserve the document selection and scroll position when the pane updates.
- Do not re-render the whole pane for a status tick. Keep status changes local to
  the marker strip and the affected section.
- Cancel or supersede an in-flight scan when the document changes or a new scan
  starts. Do not let an old result overwrite a newer one.
- Keep the first viewport stable: page purpose, current state, primary action,
  blocker and remedy. A status change must not push the primary action off
  screen.
- The drafting state may show a quiet "Not checked" or "In progress" marker. It
  must not show a modal, a toast stack, or a full-page loading surface.

State transitions:

```text
Not checked -> In progress -> Fresh (clean or findings)
                     |-> Incomplete (coverage gap)
                     |-> Failed (host unavailable / scan error)
Fresh -> Stale (document changed or refresh failed)
Stale -> In progress (re-scan)
```

Rules:

- "Fresh" means the last completed scan is current. It does not mean zero
  findings.
- "No findings" is only a clean claim when coverage is complete. Otherwise say
  "No findings in the inspected scope" and show the coverage state.
- "Stale" means results exist but cannot be trusted for a write. Disable Apply
  and offer re-scan. Do not silently apply a stale plan.
- "Failed" names what failed and what did not change. Offer the recovery action.
- The host-unavailable state is distinct from stale: it needs a runtime/retry,
  not a re-scan of a document the pane cannot read.

## 3. Home command centre

Home is a routing hub. It reads workflow state; it owns none.

- Each review mode is a `ReviewModeCard` with one status, two metadata lines,
  and one primary action.
- The cards are equal height and their footers align. If one card has more
  content, the extra detail goes behind a disclosure, not into the card body.
- The card that owns the destination renders the route. Do not add a second
  navigation control for the same destination.
- Empty state: both review cards read "Unavailable", name the missing style on
  the first metadata line, and offer the same enabled **Choose style** action,
  each routing to its own style page. A setup card lists every unmet item with
  the page and the control it lands on.
- Configured state: each card names its profile and revision on the first
  metadata line and its last result on the second. No setup card, no page-level
  status pill.
- The header marker strip is the pane's one status signal. Do not repeat it
  below.
- Keep a status word that cannot fit truncated inside its slot with the
  untruncated value as `title`. Truncation moves text to hover; it does not
  remove it.

## 4. Deterministic review and issue surfacing

The review page presents findings as flat type rows, not nested cards.

Each row carries:

- the finding type icon,
- the type label,
- the count,
- the severity (mandatory/advisory) in text,
- a state that is visibly current when selected.

Do not show a row of per-finding cards with their own headers and actions. The
row is a summary; the overlay is the decision surface.

Finding overlay:

- Shows one finding at a time: category, source, severity, explanation,
  actual/expected, location.
- Shows `N remaining` and previous/next controls.
- Offers **Accept**, **Accept all of this type**, **Skip**, **Ignore**.
- States a disabled Accept's reason as visible text above the actions, connected
  by `aria-describedby`. Never put the reason only in `title`.
- On open, focus the heading or the first action. On close, restore focus to the
  row. On accept, advance to the next finding in the group.
- On accept-all, close the overlay and announce the count.
- On the last finding, the next action is a clear return to the list, not a
  disabled next arrow with no explanation.

Accept behavior:

- **Accept** writes one tracked revision immediately, then announces "Change
  applied." and advances.
- **Accept all of this type** applies every change of the group from the same
  plan, then announces "Applied {n} change(s) of this type." and closes.
- A stale or incomplete plan disables Accept and Accept all, with the reason
  visible above the actions.
- A failed apply states the refusal reason and offers re-run preview or retry;
  do not leave the user with a dead button.

Navigation:

- **Go to text** selects the finding's range. If the host cannot select it, log a
  safe no-op and show a message; do not throw or silently do nothing.
- Do not scroll the document on hover or focus. Only an explicit Go to text
  action moves the document.

## 5. Safe reformat and plan preview

- **Preview is not a mutation.** It builds a plan and displays the report; it
  writes nothing.
- Once a preview builds a plan, its report is the single current
  governance/findings source until Accept or a new scan supersedes it. Do not
  merge findings from two plans.
- The apply path re-checks freshness, refuses conflicts and protected ranges,
  establishes managed Track Changes, and reports mutation and verification
  outcomes separately.
- The production apply chain is `prepareTrackedEditing()` followed by
  `applyReviewedPlan()`. Do not introduce a mutation bypass or a smoke path that
  applies outside the reviewed plan.
- The sticky action bar states the consequence beside the commit action
  (`3 changes ready`, not just a button).
- If coverage is incomplete, plan-level apply is unavailable and the reason is
  visible. Per-finding review still works where the state contract allows it.
- If the host cannot apply tracked changes, render Apply unavailable with the
  same reason rather than failing on click. The capability verdict and the user
  preference are separate facts with different remedies.

## 6. Semantic review cycle

Semantic Review is the page the ribbon command opens. It reviews the current
selection, so its gates are about selection, profile, consent, provider, and
host write capability.

Flow:

```text
Arrive -> Read selection -> Gate check -> Review -> Proposal -> Apply / Keep original
```

States and behavior:

| State                | Visible state                                     | Action behavior                                                      |
| -------------------- | ------------------------------------------------- | -------------------------------------------------------------------- |
| Nothing read yet     | The scope card says nothing has been read         | **Use current selection**; Review disabled until a read              |
| Nothing selected     | "Nothing is selected. Select the paragraph…"      | Use current selection; Review and Apply disabled                     |
| No profile           | Blocker names Semantic Style with a button to it  | Review and Regenerate disabled                                       |
| Consent/provider off | Blocker states which one is missing               | Open Settings; Review and Apply disabled                             |
| Selection too long   | Cap stated with actual size                       | Review disabled; ask the user to narrow the selection                |
| Review in flight     | Button reads "Reviewing…"; other actions disabled | One request only; cancellation is safe                               |
| Proposal refused     | Hard and soft findings listed with values         | Apply disabled; Keep original and Regenerate available               |
| Partial selection    | Host cannot replace a partial range               | Apply refuses with the cause and the whole-paragraph remedy          |
| Revision applied     | "The revision was written as a tracked change…"   | Return to Deterministic Review; no further apply on the old proposal |

Rules:

- The consent and provider gates are independent. Do not treat one as covering
  the other.
- The editor below a consent blocker stays usable. Consent gates the request,
  not local editing.
- The gate registry is the single source of disabled reasons. Do not hand-write a
  different reason in a second component.
- The proposal shows original and proposed text side by side or stacked, with a
  clear label for each. On a narrow pane, stack them; do not squeeze prose.
- Preservation warnings are listed in two tiers: hard (refuses apply) and soft
  (asks for acknowledgement). Do not hide either behind a tooltip.
- After applying, tell the user the change is a tracked revision they can reject
  in Word. Do not claim the document is permanently changed.
- **Keep original** discards the proposal and writes nothing. **Regenerate**
  discards the old proposal before requesting a new one. Never apply a proposal
  that was regenerated from a different selection.

## 7. Consistency review cycle

The consistency review is a bounded, opt-in, non-deterministic pass. It returns
ordinary findings; it does not get a separate result vocabulary.

Preflight:

- State the consent requirement and the decision model/provider.
- State the profile and document scope.
- If a prerequisite is missing, name the page and control that resolves it.
- Do not start a run that cannot finish; a disabled start with a visible reason
  is better than a failed run.

Progress:

- Show batch progress and a cancel action.
- Keep deterministic findings available while the consistency pass runs.
- On failure, keep the previous deterministic results and state that the
  consistency pass did not complete.
- Do not announce partial consistency results as complete.

Results:

- Render consistency findings through the same `Finding` surface as deterministic
  findings. Do not invent a second severity or status vocabulary.
- Show a coverage line above the results. "Coverage Incomplete" means the
  requested scope was not fully inspected; it is not a clean result.
- A canceled run reports cancellation, not success.
- The consistency engine is the one sanctioned non-deterministic engine
  (ADR-0052). Do not add a second engine or a second review pipeline in the UI.

## 8. Accept, reject, skip, and ignore

| Action                  | Effect                                               | Reversible?                            | Feedback                              | Next state                    |
| ----------------------- | ---------------------------------------------------- | -------------------------------------- | ------------------------------------- | ----------------------------- |
| Accept                  | Writes one tracked revision from the current plan    | Yes, by rejecting the revision in Word | "Change applied."                     | Advance to next finding       |
| Accept all of this type | Writes every change of the group from the same plan  | Yes, by rejecting revisions in Word    | "Applied {n} change(s) of this type." | Close overlay, return to list |
| Skip                    | Writes nothing; records the decision for this review | Yes, by revisiting the finding         | No mutation message; advance          | Next finding                  |
| Ignore                  | Suppresses the finding from future reviews           | Yes, by un-ignoring it                 | "Finding ignored."                    | Next finding / ignored list   |
| Keep original           | Discards a semantic proposal; writes nothing         | Yes, by regenerating                   | "Kept original."                      | Proposal cleared              |
| Regenerate              | Discards the current proposal and requests a new one | No, the old proposal is gone           | "Reviewing…"                          | New proposal or refusal       |

Rules:

- Accept and Apply are different verbs: Accept a finding, Apply a reviewed plan.
  Do not use them interchangeably.
- A destructive or irreversible action (disconnect, delete profile, turn off a
  safety-critical protection) uses a confirmation dialog that names the
  consequence. A reversible tracked revision does not.
- Do not ask "Are you sure?" for a routine accept. Ask only when the user cannot
  undo it in Word or in the pane.
- Bulk actions are limited to one finding type and one plan. Never apply a mix
  of types or a mix of plans in one click.
- After a bulk action, state the count and the unit. Do not say "Done" without
  saying what changed.

## 9. Severity signaling

- Use two severity levels in the UI: **mandatory** and **advisory**, in text.
- Show counts per type and per severity. A total alone hides the decision.
- Order mandatory findings before advisory findings, then by stable type order.
- Use the warning tone for advisory/needs review and the danger tone for
  mandatory failure. Reuse the status icon map; do not invent a new severity
  icon.
- Never encode severity with color alone. A monochrome print or a screen reader
  must still get the severity word.
- Coverage incomplete is a warning state, not a finding. It blocks plan-level
  apply where the state matrix says so.
- "Needs review" is not an error. "Error" means the operation failed; "Needs
  review" means a decision is waiting.

## 10. One-click resolution

One-click resolution means the primary action is in the decision surface, not
that every consequence is hidden.

- Put the primary action on the finding or proposal. Do not route through a
  settings page to accept a finding.
- Apply as a tracked revision; the user can reject it in Word. State that.
- Show the result immediately, then advance. Do not require a second click to
  dismiss a success message.
- If the action cannot run, the button is disabled with a visible reason and a
  remedy link or control.
- If the action is long-running, keep the button disabled and change its label;
  do not allow a double submit.
- Preserve the list scroll position and the current group after a single accept.
  The user should not have to find their place again.
- Do not auto-accept. Do not batch-apply without an explicit user action.

## 11. Command placement and terminology

Placement:

- **Header** — navigation, page title, marker strip. No page-level commit action
  in the header.
- **Section** — one primary action at the section's trailing edge, or the
  section's own action row if the section is a card.
- **Long page** — `StickyActionBar` at the bottom with the summary; the same
  action must not also appear twice in the body.
- **Row** — one obvious action or an overflow menu. Do not put four equal-weight
  buttons on every row.
- **Overlay** — the decision actions at the bottom, with the disabled reason
  above them.

Terminology:

Use the state matrix and copy audit as the vocabulary source. One concept, one
word. Do not introduce a synonym because it reads better in one sentence.

| Concept                     | Use                                        | Do not use                         |
| --------------------------- | ------------------------------------------ | ---------------------------------- |
| Run a deterministic check   | Scan now / Scan                            | Analyze, Check, Validate           |
| Review deterministic issues | Deterministic Review                       | Findings page, Issues              |
| Review selected text        | Semantic Review                            | AI Review (for the page title)     |
| Compare against profile     | Consistency Review / Run consistency check | Consistency check (as a page name) |
| Build a change plan         | Preview                                    | Generate, Prepare                  |
| Apply a reviewed plan       | Apply                                      | Commit, Write, Fix all             |
| Accept one finding          | Accept                                     | Approve, Resolve, OK               |
| Accept a group              | Accept all of this type                    | Fix all, Apply all                 |
| Leave a finding             | Skip                                       | Next, Later                        |
| Suppress a finding          | Ignore                                     | Dismiss, Hide                      |
| Discard a proposal          | Keep original                              | Cancel, Reject                     |
| Ask for a new proposal      | Regenerate review                          | Retry, Try again                   |
| Change a style record       | Save / Publish                             | Update, Commit                     |

Rules:

- Button labels are verbs in sentence case, with no trailing punctuation.
- Do not use "OK" or "Cancel" as the only label. Name the action and the
  consequence (`Keep it protected`, `Yes, turn it off`).
- The same control has the same label everywhere. If the code and the matrix
  disagree, the matrix wins and the copy is a defect to fix.
- Do not rename a control in a tooltip. The visible label is the name.

## 12. Feedback timing and announcements

- Respond visually within one frame of an action. A button that looks inert for
  a second invites a second click.
- If an operation can exceed 100ms, show a busy state immediately. If it can
  exceed one second, show progress or a determinate count.
- Announce a mutation only after the write is verified. Do not announce
  optimistic success.
- Use one live region per page. Use `polite` for status and success; use an
  alert only for an error that needs immediate attention.
- Do not announce a transient state that clears within the debounce window.
- Keep the success message until the next user action. Do not auto-dismiss a
  message the user may need to read.
- A toast is supplemental. A critical refusal or a consent blocker must also be
  visible in the surface.
- State what changed and what did not: "3 changes applied." not "Success."
- Warning and error copy states the cause and the next action, in ≤ 20 words.

## 13. Focus and keyboard behavior

- Tab order follows visual order. Do not use positive `tabIndex`.
- Every interactive element is reachable and operable by keyboard.
- The focus ring is always visible. Do not remove Fluent's focus stroke.
- An overlay traps focus while open, closes on Escape, and restores focus to the
  trigger.
- A destructive dialog's initial focus is Cancel or the safe choice.
- After accepting a finding, move focus to the next finding's heading or
  primary action. After the last finding, move focus to the return control.
- Do not move focus into the document or scroll the document on a pane-only
  action.
- Arrow-key navigation is allowed only inside a clearly focused list or overlay
  and only when documented. Do not hijack arrows while the user is typing.
- Global single-key shortcuts conflict with Word. Use modifier combinations, and
  show the shortcut in the action's tooltip.
- Icon-only controls have an accessible name. Decorative icons are hidden from
  assistive technology.
- Disabled controls are not focusable by default. If a control must remain
  focusable to explain itself, use `aria-disabled` and keep the reason visible;
  do not fake a disabled state with color only.
- Long lists must not create a keyboard trap. Paginate or virtualize, and keep a
  visible "load more" or page control.

## 14. Empty, loading, and error states

Use the shared primitives; do not hand-roll a second empty/loading/error pattern.

| State                  | Message shape                                                 | Action                                      |
| ---------------------- | ------------------------------------------------------------- | ------------------------------------------- |
| No profile             | Plain-language setup message naming the missing style         | Open the style page                         |
| No scan yet            | "No scan has run, so there is nothing to report."             | Scan now                                    |
| No findings            | "No open governance findings." plus coverage qualification    | Scan now                                    |
| Initial loading        | "Loading…" with a status announcement                         | None                                        |
| Scanning               | "Scanning the document…" plus last scan time                  | View findings when results exist            |
| Review in flight       | "Reviewing…"                                                  | Cancel or wait; no second submit            |
| Coverage incomplete    | "Coverage Incomplete" and the reason                          | Re-scan, inspect exclusions                 |
| Stale findings         | "Findings are stale" and re-scan prompt                       | Re-scan now                                 |
| Host unavailable       | "Word is unavailable" and "The document has not been changed" | Scan again                                  |
| Provider missing       | Deterministic-only message                                    | Open LLM Settings                           |
| Consent absent         | Consent explanation naming the feature                        | Open LLM Settings                           |
| Apply refused          | Plain-language refusal reason                                 | Re-run preview, retry                       |
| Selection unsupported  | Capability explanation                                        | Use paragraph/document scope when available |
| Navigation unsupported | Host cannot select the range                                  | Return to findings                          |

Rules:

- A loading state names the operation, not "Loading".
- An empty state names what is empty and, when the user can act, offers the one
  action that fills it.
- An error state states what failed, what did not change, and the recovery
  action. It is never a dead end.
- A disabled action's reason is visible text. Do not make the user hover a
  disabled control.
- The first viewport contains the blocker and its remedy. Do not hide the
  remedy below a long explanation.

## 15. State transition checklist

Before implementing a flow, write down:

1. Every state and the user-visible name of the state.
2. The primary action and the prerequisite for each state.
3. The disabled actions and the visible reason for each.
4. The feedback event, the live-region message, and the timing.
5. The focus target on entry, on success, and on failure.
6. The return route and the preserved scroll/selection.
7. The stale/canceled/failed behavior.
8. The one test or guard that pins the behavior.

If any row is blank, the flow is not ready to implement.
