# UI acceptance checklist

Use it before calling a UI change done, or when reviewing one. Skip what the change
cannot affect, and say what you skipped.

## Task

- [ ] The primary action moves the user's task forward and names its effect.
- [ ] The user never has to re-scan, re-select or reopen to continue.
- [ ] Every unavailable action has a visible reason and a remedy.
- [ ] Every state is handled: empty, loading, running, partial, cancelled, stale, error,
      done.
- [ ] Refusals say what happened, that nothing changed, and what to do.

## Truth

- [ ] Counts match in the header, tabs, list and Home.
- [ ] Partial, cancelled and failed runs do not read as clean.
- [ ] Before Send: destination, model, size and exclusions are visible.
- [ ] Success appears only after readback.

## Layout

- [ ] At 320 px and 600 px: no sideways scroll, clipped text or hidden action.
- [ ] Long section names, long findings and large counts wrap or clamp safely.
- [ ] Light and dark both work. Nothing depends on colour alone.
- [ ] Nothing jumps when a status or count changes.

## Keyboard and screen reader

- [ ] Everything works by keyboard, with visible focus in reading order.
- [ ] Focus is right after open, close, decide, refuse, the last item, and undo.
- [ ] Esc closes the top surface, and does not lose typed text.
- [ ] One `h1`, headings in order, and useful names on repeated and icon buttons.
- [ ] Each outcome is announced once, by the shell's live region.

## Large documents

- [ ] Long lists load in steps, and typing and scrolling stay responsive.
- [ ] Long work shows progress and can be cancelled.

## Evidence

| Claim                      | Needs                                              |
| -------------------------- | -------------------------------------------------- |
| Behaves correctly          | Component or journey test                          |
| Fits at a width            | A browser at that width                            |
| Works in Word              | A person in Word, in `docs/manual-verification.md` |
| Works with a screen reader | A recorded walkthrough with one                    |
| Fast enough                | A measurement in `docs/perf-baselines.md`          |

Report what was checked, what was not, and any known limit.
