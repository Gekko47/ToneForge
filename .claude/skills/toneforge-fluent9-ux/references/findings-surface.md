# The findings surface

How Review document works today (ADR-0170). The full specification is
`plans/toneforge-findings-ux-spec.md`; its §3.2 and §5 are the consistency contract.

## Shape

- One page, `src/taskpane/workspace/pages/ReviewWorkspace.tsx`, with four tabs: All,
  Style, Tone and Substance. Changing tab never unmounts a run, re-scans or cancels.
- A row opens a **sheet**: a `<section>` in the page, not a modal or drawer. A modal
  would hide the pane's live region. The list stays mounted, so its place survives.
- Every lens maps to `ReviewItem` (`src/taskpane/workspace/reviewItem.ts`) through a
  presenter. Fix the mapping there, not with a special case in a component.

## One pattern per job

| Job                       | Pattern                                                     | Component                          |
| ------------------------- | ----------------------------------------------------------- | ---------------------------------- |
| Open a finding            | Row to sheet                                                | `ReviewRow.tsx`, `ReviewSheet.tsx` |
| Decide                    | Footer: decision row, then quiet row                        | `DecisionFooter.tsx`               |
| Report an outcome         | Result line in the footer, spoken by the shell. No toast    | `DecisionFooter.tsx`               |
| Undo a skip               | **Undo** in the result line, **Reopen** in the Skipped view | same                               |
| Quote the document        | Section name, words in context, marks and _Go to_           | `PassageBlock.tsx`                 |
| Warn about the whole list | One strip, the first that applies                           | `ListStrip.tsx`                    |
| Start or repeat AI work   | One start panel and run bar for every lens                  | `StartPanel.tsx`, `RunBar.tsx`     |
| Say what was checked      | The _What was checked_ list sheet                           | `ListSheets.tsx`                   |

Components are in `src/taskpane/workspace/components/`. Do not add a second way to do
any of these.

## Behaviour

- **Order:** Fix first, Worth a look, then Minor behind its own link. Within a group:
  Substance, Tone, Style, then document position. `orderItems` in
  `src/taskpane/workspace/words.ts` is the only ordering.
- **Counts** are open items, from the workspace store, everywhere they appear.
- **After a decision:** on success go to the next open item, with the last outcome in
  the footer. On refusal stay, and show why. The line stays until the next decision.
- **After a write:** further writes wait until it is checked. Offsets move, so open
  items and skips must survive a change of key.
- **Undo** is for status only. Document changes are undone in Word.
- **Tracked editing off:** offer **Turn on tracked editing** instead of a change.
- **Text changed:** offer **Re-check** instead of the decision.
- **Unsaved wording:** Esc or Back asks "Discard your wording?".
- **Quick fix on a row** only when the change is exact and safe, on a button naming it.

## Words

| Internally                         | Shown                                      |
| ---------------------------------- | ------------------------------------------ |
| Priority high, medium, low or info | Fix first, Worth a look, Minor             |
| Confidence high, moderate, low     | Clear, Likely, Possible                    |
| `acknowledged`                     | Skipped (the action: Acknowledge and skip) |
| `notAnIssue`                       | Not an issue, for this session only        |
| consistency engine                 | Substance                                  |

Use `src/taskpane/workspace/words.ts` and `src/taskpane/workspace/statuses.ts`. Never
show: baseline, dimension, adjudication, fingerprint, cluster, group key.

## Limits

At most two chips on a sheet; five blocks before anything is expanded; two footer rows
and four buttons, one filled; three lines in a row. At 320 × 640 at least two rows are
visible after a review.

## The wording ladder (ADR-0164)

Understand → Fix it myself → Write a replacement → Ask for a suggested rewrite. The
suggestion exists only inside the replacement view, needs its own permission and Send,
and is never applied by itself. A changed protected fact blocks Apply; a possible one
needs a tick.
