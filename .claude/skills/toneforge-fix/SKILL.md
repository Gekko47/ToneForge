---
name: toneforge-fix
description: Find and fix the root cause of a ToneForge defect. Use when something behaves wrongly, a test or npm run verify stage fails, a user reports a bug from Word, or a review finding needs fixing.
---

# Fix a defect

A report names a symptom. Fix the cause, once, where every caller benefits.

## 1. Reproduce it

Write the smallest failing test through the public entry point, and see it fail for
the reported reason. If it cannot be reproduced under jsdom because it depends on
the real Word host, say so, and gather the host facts instead: Word version,
manifest used, and the text or error shown in Settings, Help.

## 2. Find the cause

- Follow the data from the symptom back to where it first becomes wrong.
- Grep every caller of the function you intend to change. A guard in one caller
  leaves its siblings broken.
- `git log -S '<symbol>'` and the decision log often explain why the code is odd.
  Odd code citing an ADR is usually deliberate.
- State the cause in one sentence before editing. If you cannot, keep looking.

Known causes in this codebase, worth checking first:

| Symptom                                              | Look at                                                                                                            |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| One character too many or too few selected           | An offset span not resolved by `selectVerifiedRange` (`src/word/verifiedRange.ts`)                                 |
| A deletion leaves a space behind                     | `insertOoxml` with an empty run; delete with `insertText("", "Replace")` (ADR-0177)                                |
| A quote is replaced with the wrong direction         | `src/shared/utils/quoteDirection.ts`                                                                               |
| A finding sits on a table cell boundary              | `src/analysis/deterministic/ruleScope.ts`                                                                          |
| A rescan misses words later in an edited paragraph   | Node text and offsets in different views (`src/word/paragraphView.ts`)                                             |
| A correct change is reported as not matching         | A raw view that still holds the deleted words (`src/word/acceptAllText.ts`, ADR-0175)                              |
| A fix is offered and then always refused             | Review and apply disagree: `src/shared/utils/preservation.ts`, `src/reformat/applyGovernance.ts` (ADR-0179)        |
| A decision, status or skip is lost after an edit     | Item keys that contain text offsets (`src/taskpane/occurrenceIdentity.ts`, `src/taskpane/workspace/queueStore.ts`) |
| An old result replaces a newer one                   | A missing abort or run-identity check after an `await`                                                             |
| The header, tabs and list disagree on a count        | More than one source for it instead of the workspace store                                                         |
| Values appear as `undefined` or a load error in Word | A property read before `load()` and `context.sync()`                                                               |
| Settings lost or defaulted at startup                | A failed schema parse after a migration (`src/core/state/persistence.ts`)                                          |
| Model output rejected or an extra provider call      | An optional field the model returned as `null`; the schema needs `.nullish()`                                      |
| Coverage collapsed without a code reason             | Case-duplicated paths (ADR-0034)                                                                                   |
| Works in tests, refused after every edit in Word     | Word gives no document id, and the text hash changes: `src/word/openDocument.ts` (ADR-0210)                        |
| Every suggestion refused with a live model           | The model copies the JSON quotation marks: `src/analysis/semantic/readProposal.ts` (ADR-0211)                      |
| A mock works once, then returns `undefined`          | `mockReset` and `restoreMocks` are on; set behaviour per test                                                      |

## 3. Fix and prove

1. Make the smallest change at the cause. Do not refactor around it.
2. The new test passes, and still fails if you revert the fix.
3. Look for the same mistake in sibling code. Fix it if it is the same defect;
   otherwise report it.
4. Never make a check pass by weakening it: no lowered threshold, skipped test,
   widened allowlist, raised size baseline, or lint disable without a reason the
   owner has accepted.

If a `verify` stage failed, the summary names an owner. `repository-code` is ours;
`dependency-install` usually means the registry or lockfile moved.

## 4. Report

Give the cause, the fix, the test that pins it, and anything still unproven. A bug
reported from Word stays unconfirmed until someone retries it in Word.
