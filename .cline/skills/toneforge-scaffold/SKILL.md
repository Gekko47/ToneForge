---
name: toneforge-scaffold
description: Scaffold and extend the ToneForge Word add-in repository. Use when creating files or modules, adding configs, setting up the development environment, wiring ribbon commands or manifests, or checking stage gates against the roadmap. Apply Ponytail first — YAGNI, reuse existing code, minimal diff.
---

# ToneForge Scaffold

Use this skill when scaffolding or extending the ToneForge repository.

## When to use

- Creating new files or modules aligned to the roadmap.
- Adding configs or CI for a new stage.
- Setting up the development environment.
- Wiring a ribbon command or a manifest entry.
- Verifying stage gates before committing.

Trigger phrases: "scaffold a new module", "add a new stage", "set up ToneForge", "where do I put this file", "run stage verification".

## When NOT to use

- Deciding whether an import is allowed: use `toneforge-architecture`.
- Writing or debugging tests: use `toneforge-testing`.
- Word access or document mutation: use `toneforge-officejs`.

## Steps

1. Read `ROADMAP.md` for the current status, phase ordering, gates, and hard rules. It is the canonical plan; [`docs/project-state.md`](../../../docs/project-state.md) is an evidence index, not a second plan.
2. Read the current plan under `plans/` when the work has one. `docs/stages/` is historical: read it for the original rationale, never as the requirement.
3. Read the module boundaries in [`docs/architecture.md`](../../../docs/architecture.md); use `toneforge-architecture` when an import is in question.
4. Check for an existing helper, primitive, or pattern before adding one (the Ponytail ladder).
5. Create files under the correct `src/` subfolder (see placement guide below).
6. Add tests under `tests/` mirroring the source structure.
7. Update `ROADMAP.md` status, then `docs/project-state.md` evidence and `docs/decision-log.md` for any architectural choice.
8. Run the narrow checks for what you changed, then `npm run verify` once, before committing.
9. Commit with a conventional commit message whose scope matches the roadmap area.

## Module placement guide

Current `src/` tree (verified):

| Concern                            | Location                                                                                      |
| ---------------------------------- | --------------------------------------------------------------------------------------------- |
| Canonical types and schemas        | `src/core/domain/`                                                                            |
| Env config                         | `src/core/config/`                                                                            |
| Persistence, migrations, selectors | `src/core/state/`                                                                             |
| LLM providers and gateway          | `src/ai/providers/`, `src/ai/gateway/`                                                        |
| Prompt builders                    | `src/ai/prompts/`                                                                             |
| Semantic review and learning       | `src/analysis/semantic/`                                                                      |
| Consistency engine (exception)     | `src/analysis/consistency/`                                                                   |
| Tone engine (ADR-0160 exception)   | `src/analysis/tone/`                                                                          |
| Pure shared structure              | `src/analysis/structure/`                                                                     |
| Pure contract-only coordinator     | `src/analysis/combined/` (type-only contracts)                                                |
| Workspace action services (D14)    | `src/taskpane/workspace/services/` (per-file allowlists)                                      |
| Workspace store/provider/route     | `src/taskpane/workspace/` (`WorkspaceStoreProvider` above both shells; lazy `WorkspaceRoute`) |
| Word access boundary               | `src/word/`                                                                                   |
| Office helpers                     | `src/shared/office/`                                                                          |
| Shared utils                       | `src/shared/utils/` (`variantKey.ts` — D4 closed variant map)                                 |
| Deterministic engines              | `src/rules/`, `src/rules/variants/`, `src/formatting/`, `src/style/`                          |
| Sparse variant settings            | `src/core/domain/StyleProfileVariants.ts`, `src/taskpane/components/StyleVariantSettings.tsx` |
| Findings and planning              | `src/analysis/unifiedFindings.ts`, `src/changes/`                                             |
| Reformat and apply                 | `src/reformat/`                                                                               |
| UI task pane                       | `src/taskpane/`                                                                               |
| Ribbon commands                    | `src/commands/`                                                                               |
| Office.js types                    | `src/types/office.d.ts`                                                                       |
| Tests                              | `tests/unit/`, `tests/integration/`, `tests/fixtures/`                                        |

> UI lives in `src/taskpane/` (not `src/ui/`). Its subfolders are `shell/`,
> `pages/`, `components/` (with `common/`), `theme/`, `settings/`, `state/`,
> `workflow/`, `copy/`, `semantic/`, and `troubleshooting/`. `routes.ts` is the
> single source for destinations. Do not create `src/ui/`. A new deterministic
> module must be pure: if it needs Word, a model, or the screen, it does not
> belong in `src/rules/`, `src/formatting/`, or `src/style/`.

## Commands and manifests

Ribbon identity has one source: [`commandRegistry.ts`](../../../src/commands/commandRegistry.ts:1)
over [`commandDefinitions.json`](../../../src/commands/commandDefinitions.json:1). One command per
destination, enforced by `duplicateNavigationTargets()`.

- JSON actions are `executeFunction`; XML controls are `ExecuteFunction` with
  the default pane target. Both manifests must agree; `npm run validate` checks
  destinations and labels.
- Pane-only commands (Governance, Pending Changes, Troubleshooting) are reached
  from the drawer or a page, not the ribbon.
- Adding a command: definition and handler in `src/commands/`, a destination in
  `TaskpaneTarget` and [`routes.ts`](../../../src/taskpane/routes.ts:1), both
  manifests if it is a ribbon control, then a registry test and `npm run validate`.
- Labels follow the Home vocabulary, not internal page names (ADR-0134).

## Verification

Narrow first, full once. Do not open with `npm run verify`: `test` and
`coverage` both run the whole suite, and `build-artifacts` and `package` both
build, so a single broken unit test costs a full multi-stage cycle.

| You changed          | Run first                                                                        |
| -------------------- | -------------------------------------------------------------------------------- |
| A source module      | its mirrored test file, then `npx tsc --noEmit` and `npx eslint <changed paths>` |
| A taskpane surface   | the mirrored `tests/unit/taskpane/` suites, then `npx tsc --noEmit`              |
| Only docs or skills  | `npm run docs:validate` or `npm run skills:validate`                             |
| The manifest         | `npm run validate`                                                               |
| Dependencies/configs | `npm run clean-install:check`, then the narrowest failing stage above            |

Fix the narrow loop first. Only then run `npm run verify` **once**. It executes
the ordered `toneforge-repository-v1` graph in
`scripts/verification-graph.mjs`; read that file for the current stage list
rather than keeping a copy here.

**The graph is not the whole gate.** A green automated run is never a release
claim. The Word-host evidence gate is human, recorded in
`docs/manual-verification.md`, and stays open until a person runs the add-in
(ADR-0051).

Each stage records an owner in [`verification-graph.mjs`](../../../scripts/verification-graph.mjs:21):
`repository-code`, `dependency-install`, `build-package`, or `external-evidence`.
A failure names the owner so the first question is "whose problem is this".
`npm run host:matrix` currently reports 0 fully passing hosts; `npm run
release:check` stays blocked until the human evidence exists.

## Tools and permissions

This skill is an instruction package — it registers no new executable tools.
It uses standard agent file-edit, search, and terminal tools. The Roo MCP
configuration is machine-local and gitignored, so it is intentionally untracked
and must never be committed.

Live Word verification requires sideloading (`npm run sideload`) and cannot run
headless. Live LLM calls require a credential in the gitignored `.env` consumed
by the Node-side development broker. Unit tests must stay offline: use
`MockAdapter` and the injected `fetch` doubles.

## Referenced resources

- `ROADMAP.md` — canonical stage ordering and status
- `docs/architecture.md` — module boundaries and data flow
- `docs/decision-log.md` — ADRs; update when making architectural choices
- `docs/onboarding.md` — setup, verification, and troubleshooting
- `docs/privacy-security.md` — privacy posture
- `docs/manual-verification.md` — the human host gate
- `.cline/rules/toneforge.md` — governance hard rules
- `scripts/verification-graph.mjs` — the ordered graph
