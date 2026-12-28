---
name: toneforge-officejs
description: Read from and write to Word through Office.js in ToneForge. Use when changing src/word, src/shared/office, tracked editing or the revision adapter, or when debugging host compatibility, ranges, selection, or behaviour that differs between Word and the tests.
---

# Office.js in ToneForge

`.claude/rules/officejs-boundary.md` holds the boundary rules. This is how to work
inside them.

## Host access

All access goes through `runInWord` in `src/shared/office/officeHelpers.ts`:

```ts
const text = await runInWord(async (context) => {
  const body = context.document.body;
  body.load("text");
  await context.sync();
  return body.text;
});
```

- Never call `Word.run` directly. `Office` has no `run`.
- `load()` queues and `sync()` executes. Read nothing before both. Load everything
  first and sync once, rather than syncing in a loop.
- Proxy objects do not outlive their `runInWord` callback. Return plain data.
- Findings and changes are half-open, and how `range.set({ start, end })` reads `end`
  is not established. Resolve an offset span with `selectVerifiedRange`
  (`src/word/verifiedRange.ts`), which reads the text back before anything uses the
  range (ADR-0174).
- Types are in `src/types/office.d.ts`. Extend that file; do not add
  `@types/office.js`. Confirm a member and its requirement set in the Microsoft
  documentation (the `microsoft-learn` MCP server) before declaring it: a name the
  host does not have fails only at run time (ADR-0084).

## Choose the reader

| Need                                       | Module                                                         |
| ------------------------------------------ | -------------------------------------------------------------- |
| Whole document for analysis                | `src/word/analysisAcquisition.ts`                              |
| Plain or structured text                   | `src/word/documentReader.ts`                                   |
| The selection only, for a selection review | `src/word/selectionScope.ts`                                   |
| Locate a finding again                     | `src/word/rangeResolution.ts`                                  |
| Caret or content change signals            | `src/word/selectionWatcher.ts`, `src/word/documentObserver.ts` |
| What this host supports                    | `src/word/capabilityProbe.ts`                                  |

Report scope that could not be read; never drop it silently.

**Which document is it?** Word gives an add-in no document id. Use `openDocumentId` in
`src/word/openDocument.ts`, never a hash of the text, which every edit changes (ADR-0210).

## Writing

1. `prepareTrackedEditing()` in `src/reformat/trackedEditing.ts` probes the host
   without changing the document, and arms the adapter only if the complete plan is
   supported.
2. `applyReviewedPlan()` in `src/reformat/orchestrator.ts` re-checks freshness,
   refuses conflicts and protected ranges, turns on managed Track Changes, applies
   in reverse offset order and reads the result back.
3. `src/word/revisionAdapter.ts` is the only module that mutates the document.

`setStage01Passed()` is called only from `prepareTrackedEditing`. Do not add a
smoke, debug or "simple" write path (ADR-0058). With tracked editing off, refuse and
offer to turn it on.

## Test, and know the limit

Use `tests/helpers/wordHost.ts`, which backs `Word.run` with Microsoft's
`OfficeMockObject`, so an unloaded scalar property fails as it would in Word. Fields
inside collection items are not gated that way: check those loads by reading.

Hosts differ in revision, selection and range behaviour, and no mock shows it. If a
change depends on the host, add the exact steps to try to
`docs/manual-verification.md` and report it as unverified. A person runs it with
`npm run start:desktop`.
