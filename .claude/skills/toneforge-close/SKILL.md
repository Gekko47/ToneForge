---
name: toneforge-close
description: Run ToneForge's closing protocol for a finished batch, phase or stage - verify, record evidence, update status and commit. Use when the implementation is complete and ready to close.
disable-model-invocation: true
---

# Close a batch

Work to close: $ARGUMENTS

If nothing is named above, infer it from the branch and diff, and state it.

1. **Check the scope.** Compare `git status` and the diff with the plan item. Flag
   unrelated or unfinished work rather than sweeping it in.
2. **Run the narrow checks** for the changed files and fix what fails.
3. **Run `npm run verify` once.** It takes several minutes, so run it in the
   background. The result is in `summary.json` under `build/verification/`. If a stage
   fails, fix it with `toneforge-fix` and run it again. Do not continue on a
   partial or failed run.
4. **Record it where it belongs:**
   - `ROADMAP.md`: the canonical status row. Use PASS, PASS WITH DOCUMENTED
     LIMITATION, IMPLEMENTED, PARTIAL, BLOCKED or NOT STARTED.
   - `docs/project-state.md`: the evidence, without copying the status table.
   - `docs/decision-log.md`: an ADR for a new boundary, schema, dependency or
     contract. Take the next free number, or amend the ADR being revisited.
   - `docs/CHANGELOG.md` and `docs/user-guide.md`: anything a user will notice.
   - Rules in `.claude/rules/` and skills in `.claude/skills/` the change made untrue.
5. **Check the documents** with `npm run docs:validate`, `npm run skills:validate`
   and `npx prettier --check` on the edited files.
6. **Commit** on a branch other than `main`, with a conventional message. Types and
   scopes are in `commitlint.config.cjs`; the body says why and cites the ADR or
   plan item. Never use `--no-verify`. Do not push or open a pull request unless
   asked.
7. **Report** the status, commit hash, checks run and what remains open.

`word-host-evidence` always stays pending: only a person testing in Word can close
it, in `docs/manual-verification.md`. Live-model and screen-reader checks are the
same. A green run is never described as released or verified in Word (ADR-0051).
