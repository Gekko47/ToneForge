# ToneForge

A Word task-pane add-in that learns a writer's style, reviews a document for Style,
Tone and Substance, and applies approved fixes as tracked changes. TypeScript, React 19,
Fluent UI 9, Office.js, Zod, webpack and Vitest.

## Hard rules

- **Deterministic first.** If code can measure or enumerate it, code does it. Models only
  interpret, and are always optional.
- **One way to change the document.** `ChangePlan` → `applyReviewedPlan` →
  `src/word/revisionAdapter.ts`, always as tracked changes the user approved.
  **Take back** only rejects what that change has just made (`src/word/takeBack.ts`, ADR-0204).
- **No text leaves without consent** for that specific feature. Consent is never derived
  from another flag.
- **No credential is stored** by the add-in or committed. Do not read or print `.env`.
- **Never claim checks you did not run.** Mocks are not Word, scripted answers are not a
  model, and a green build is not a release (ADR-0051).
- **Do not weaken a guard to get past it:** thresholds, allowlists, ESLint scopes, size
  baselines, `--no-verify`.

## How to work

Start with the workflow skill for the task. It says which area skill to load.

| Task                                 | Skill                 |
| ------------------------------------ | --------------------- |
| Build, change or refactor            | `toneforge-implement` |
| Something is broken or a check fails | `toneforge-fix`       |
| Review a diff, branch or PR          | `toneforge-review`    |
| Close a finished batch (user runs)   | `/toneforge-close`    |

Path-scoped rules in `.claude/rules/` load when you open matching files. Edit this file,
the rules and the skills here, then copy them to `.roo/`; `npm run skills:validate` fails
on a difference.

Prefer the smallest change that solves the problem in the right place, and reuse what
exists. Implement only what was agreed, and report other problems instead of fixing them
in passing.

## Commands

```bash
npx vitest run <path>                      # narrow tests
npx tsc --noEmit                           # types
npx eslint --max-warnings 0 <files>        # lint
npx prettier --write <files>               # format
npm run verify                             # the full gate: once, at the end
npm run dev                                # pane at https://localhost:3000/taskpane.html
```

## Finding information

`ROADMAP.md` is the canonical status, and wins over other documents.
`docs/completion-outcomes.md` says what must be true, and proved, before the project is
complete.
`docs/decision-log.md` (over 500 KB), `docs/project-state.md` and `ROADMAP.md` are too
large to read whole: grep for an ADR number, module or feature. `docs/architecture.md`
holds the module boundaries and `docs/ux-state-matrix.md` the UI states. Much of `plans/`
and all of `docs/stages/` is history, so confirm it against the code.

## Open gates

No Word host has fully passed manual verification, the Tone and Substance engines are
uncalibrated and unproven on real documents with a live model, and production credential
custody is undecided. Do not write anything that implies otherwise.

## Commits

Commit only when asked, on a branch, using conventional messages with the scopes in
`commitlint.config.cjs`: `fix(ui): keep focus on the next finding`. The body says why.
Update the docs, rules and skills that a change makes untrue in the same commit.
