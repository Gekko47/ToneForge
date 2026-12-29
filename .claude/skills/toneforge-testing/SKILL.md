---
name: toneforge-testing
description: Write, run and debug ToneForge tests with Vitest, Testing Library and the Word and model doubles. Use when adding or fixing a test, choosing a mock, or diagnosing a flaky test, a timeout or a coverage failure.
---

# Testing ToneForge

`.claude/rules/test-coverage.md` holds the policy. This is the practical part.

## Pick the level

| Testing                             | Where                           | Double                                              |
| ----------------------------------- | ------------------------------- | --------------------------------------------------- |
| Rules, planning, metrics, structure | `tests/unit/`, mirroring `src/` | None. If it needs one, the code is not pure         |
| `src/word/`                         | `tests/unit/word/`              | `tests/helpers/wordHost.ts`                         |
| Semantic and Substance engines      | `tests/unit/analysis/`          | `MockAdapter` (`src/ai/providers/mockAdapter.ts`)   |
| Tone engine                         | `tests/unit/analysis/tone/`     | `tests/helpers/scriptedToneProvider.ts`             |
| Provider adapters                   | `tests/unit/ai/`                | The mocked `fetch`; never the network               |
| Findings workspace                  | `tests/unit/workspace/`         | Injected callbacks; `tests/fixtures/reviewItems.ts` |
| Other pane UI                       | `tests/unit/taskpane/`          | `tests/helpers/fluentV9.tsx`                        |
| Across modules                      | `tests/integration/`            | As above                                            |
| A whole user task                   | `tests/journeys/`               | `tests/helpers/journey.ts`                          |

Reuse `tests/fixtures/` before writing data inline.

## Write a test worth having

- Name the behaviour, not the function. It must fail if the behaviour is removed.
- Test the refusal, cancellation and stale-result paths. That is where this product
  fails.
- In the pane, find things by role and accessible name, act with `user-event`, and
  assert what the user reads and where focus lands. Do not assert class names.
- jsdom has no layout. Fit, wrapping and contrast need a browser; see
  `toneforge-fluent9-ux`.
- Do not put a performance assertion under coverage instrumentation.

## Run

```bash
npx vitest run tests/unit/word/documentReader.test.ts
npx vitest run tests/unit/workspace tests/journeys
npx vitest run -t "reports a stale plan"
npm run test                 # once the narrow loop is green
npm run test:coverage        # only when the threshold is in question
```

## Test the pane inside Word

For behaviour a browser cannot show, such as real Office.js reads and writes. It needs
desktop Word on Windows.

1. Check that Word is closed and ports 3000 and 9229 are free.
2. Run `npm run start:desktop`. Word opens a temporary document and a "WebView Stop On
   Load" dialog, and the pane stays blank until the dialog closes.
3. Connect the `playwright-word` MCP server (port 9229) by taking a page snapshot.
4. Run `powershell -ExecutionPolicy Bypass -File scripts/word-debug-continue.ps1`.
5. Drive the pane. Finish with `npm run stop`, which also unregisters the add-in.

The pane uses the user's real settings and consent, so ask before changing settings or
sending text, and write only to the temporary document. Ribbon buttons, menus and Word's
Review tab are out of Playwright's reach. None of this is Word-host evidence (ADR-0051).

## When it fails unexpectedly

- **A mock returns `undefined`**: `mockReset`, `clearMocks` and `restoreMocks` are all
  on. Set the behaviour in the test or `beforeEach`.
- **A Word property returns an error value**: the code read it before `load` and
  `sync`. The mock is right.
- **`findBy*` times out**: the element never appeared. Queries already wait 20 s and
  tests 30 s, so do not raise either; print the rendered roles instead.
- **A dialog button is in the DOM but has no role**: an ancestor is `aria-hidden`,
  so waiting longer cannot help. `tests/setupDom.ts` gives `body` a size so Tabster can
  focus into the dialog; check that focus really is inside it.
- **`window` or `document` is not defined**: `.ts` tests run in Node. If the test needs
  a page, start the file with `// @vitest-environment jsdom`.
- **It passes alone and fails in the suite**: shared module state or an unrestored
  global. Restore it in `afterEach`.
- **An architecture test fails**: read `toneforge-architecture`. Do not extend an
  allowlist to pass.
- **A benchmark report test fails**: the output changed. Regenerate the document with
  the command in `.prettierignore`, and review its diff as a behaviour change.
- **Coverage dropped**: `all: false` counts only files a test loaded, and
  `src/taskpane` is excluded, so check what a new import pulled in. Never lower the
  80% threshold.

A passing suite is a typed contract. It never shows that something works in Word or
with a real model.
