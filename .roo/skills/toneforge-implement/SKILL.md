---
name: toneforge-implement
description: The coding workflow for ToneForge. Use when building, changing or refactoring anything in src/, tests/ or scripts/, including implementing a phase or item from a plan or spec in plans/. For a defect with a wrong behaviour to explain, use toneforge-fix instead.
---

# Implement a change

The best diff is the smallest one that solves the actual problem in the right
place. Understand first, then write little.

## 1. Establish the scope

- If the work comes from a spec or plan in `plans/`, read the relevant section and
  its rules, and implement only that item. Many plans there are historical; check
  the status line and `git log` before trusting one.
- `ROADMAP.md`, `docs/decision-log.md` and `docs/project-state.md` are very large.
  Grep them for the ADR number, module or feature name; never read them whole.
- If the request contradicts an accepted ADR, say so before writing code. The ADR
  is amended first, by the owner's decision.
- Trace the real flow: the entry point, every caller of what you will change, and
  the tests that pin it.

## 2. Climb the ladder

Stop at the first rung that holds.

1. Does it need to exist at all?
2. Does the codebase already have it? Look in `src/shared/utils/`,
   `src/taskpane/components/common/`, and the neighbouring module.
3. Does the standard library, the platform or an installed dependency do it?
4. Otherwise write the minimum that works: no abstraction, option or file nobody
   asked for, and no new dependency without a recorded reason.

Never economise on validation at trust boundaries, error handling that prevents
data loss, privacy gates, accessibility, or anything explicitly requested. Mark a
deliberate shortcut with a `ponytail:` comment naming its ceiling and upgrade path.

## 3. Load the one skill the area needs

| Changing                                                    | Skill                         |
| ----------------------------------------------------------- | ----------------------------- |
| Where code lives, an import, a boundary lint error          | `toneforge-architecture`      |
| Anything the user sees in `src/taskpane/`                   | `toneforge-fluent9-ux`        |
| `src/changes/`, `src/reformat/`, apply, gates, coverage     | `toneforge-findings-pipeline` |
| `src/word/`, Office.js                                      | `toneforge-officejs`          |
| `src/ai/`, prompts, consent gates, `src/analysis/semantic/` | `toneforge-llm`               |
| `src/analysis/consistency/` (Substance)                     | `toneforge-consistency`       |
| `src/analysis/tone/`                                        | `toneforge-tone-review`       |
| `src/core/state/`, persisted schemas, migrations            | `toneforge-domain-state`      |
| `src/style/`, the learned profile                           | `toneforge-style-profile`     |

## 4. Write the change and its check together

- Non-trivial logic leaves at least one test that fails without it. See
  `toneforge-testing` for doubles and placement.
- For a gate or refusal, test the refusal, not just the happy path.
- Source files are capped at 400 lines and tests at 500. A file listed in
  `scripts/file-size-baseline.json` may shrink but not grow, so put new code in a
  new or smaller module instead of raising the baseline.

## 5. Check narrow, then once in full

```bash
npx vitest run <mirrored test file or directory>
npx tsc --noEmit
npx eslint --max-warnings 0 <changed files>
npx prettier --check <changed files>
npm run size:check
```

Fix these first. For a visible change, also look at it (see `toneforge-fluent9-ux`).
Run `npm run verify` once at the end, when the change is ready to hand over; it runs
the whole suite, then the budget tests again, and builds twice, so it is not an edit loop.

## 6. Hand over

- Update the docs the change makes untrue: the state matrix, user guide, ADR, and
  any rule or skill describing the old behaviour.
- State what changed, which checks ran and their result, and what was not verified.
  Mocked Word and `MockAdapter` results are contracts, not evidence of a real host
  or model.
- Commit only when asked. `/toneforge-close` runs the full closing protocol.
