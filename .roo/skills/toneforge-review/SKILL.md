---
name: toneforge-review
description: Review a ToneForge diff, branch, commit or pull request against the project's safety, privacy, boundary and truthfulness rules. Use when asked to review changes, check work before a commit or merge, or judge whether an implementation matches its spec.
---

# Review a change

Find defects that would reach a user or break a promise the product makes. Lint,
types, formatting and file sizes are machine-checked; do not spend review on them.
The review is read-only: report first, and fix only if asked.

The built-in `/code-review` covers generic correctness. This skill adds what it
cannot know about ToneForge.

## 1. Set the scope

```bash
git status --short
git diff --stat main...HEAD     # a branch
git diff HEAD                   # uncommitted work
```

Include untracked files. Read the spec, plan item or ADR the change claims to
implement, and the commit messages. For each changed function read its callers and
its tests, not just the hunk.

## 2. Ask these questions

Work through the passes the diff touches, most dangerous first.

**The document is safe**

- Does every write go `ChangePlan` → `applyReviewedPlan` → `src/word/revisionAdapter.ts`?
- Can anything be applied when the plan is stale, conflicting, protected, or built
  from incomplete coverage? Is each refusal explicit and shown?
- Can a double click, a second decision, or a re-scan during a write apply twice or
  to the wrong text?
- Are ranges half-open everywhere, and resolved with `selectVerifiedRange`?
- Is `replacesValue` still set only by `src/reformat/valueAlignmentApply.ts`, from the
  author's choice and never from model output?

**Text stays private**

- Can any path send document text without that feature's own consent flag, or Tone
  without its per-run confirmation too?
- Does each prompt builder still throw unless `includeRawText === true`?
- Could document text, prompts, model output or a key reach a log, error, URL,
  persisted state or export?
- Does withdrawing consent stop the running work and clear its results?
- Is document text encoded as data, so it cannot act as instructions?

**What the user is told is true**

- Is partial coverage, a cancelled run or a failed engine ever shown as clean or
  complete?
- Do counts agree between header, tabs, list and Home?
- Does success appear only after readback, and does the wording match what happened?
- Do comments, docs or messages claim Word, live-model or screen-reader
  verification nobody performed?

**Async work ends correctly**

- After every `await`: is the run still current, the component still mounted, the
  document unchanged?
- Does `AbortSignal` reach the provider? Is a caller's abort never retried?

**State survives**

- Does every previously shipped state version still load? Is the migration a new
  step rather than an edit to an old one?
- Do new consent flags default to `false`, without being derived from another?

**Boundaries hold**

- Did `eslint.config.mjs`, an architecture test, an allowlist, a threshold or
  `scripts/file-size-baseline.json` change to let the code through? That needs a
  recorded reason, normally an ADR.
- Is a rule still pure, and is each new model use inside a sanctioned engine?

**The pane works** (for `src/taskpane/`)

- Use the checklist in `.claude/skills/toneforge-fluent9-ux/references/acceptance.md`.
  Focus loss, unexplained disabled buttons and a second live region are the usual
  defects.

**The tests prove it**

- Would the new test fail if the change were reverted? Is the refusal tested?
- Was an existing assertion loosened to pass?

**It is the right size**

- Is there an existing helper this duplicates, or code nothing calls?
- Does the change match its spec, with nothing missing and nothing extra?
- Which docs, rules or skills does it make untrue?

## 3. Prove each finding

Try to refute it before reporting it. Trace the exact input or sequence, look for a
guard upstream, and where cheap run a throwaway test, then delete it. Drop what you
cannot support, or label it as a question. Say when a problem existed before the
change.

## 4. Report

Order by severity. For each finding give the location, what goes wrong in a concrete
scenario, and the smallest fix.

| Severity    | Meaning                                                                                    |
| ----------- | ------------------------------------------------------------------------------------------ |
| **Blocker** | Wrong document write, text sent without consent, leaked secret, lost settings, false claim |
| **Major**   | A user-visible defect, a dead end, a bypassed boundary, or an untested gate                |
| **Minor**   | Limited impact, or upkeep that will cause a defect later                                   |

Finish with a verdict (ready, ready after fixes, or not ready), the checks you ran,
and what you did not look at. If nothing survived, say so; do not pad the list.
