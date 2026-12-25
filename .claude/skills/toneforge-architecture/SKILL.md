---
name: toneforge-architecture
description: Decide where ToneForge code belongs and what it may import. Use when creating a module, adding a cross-module import, fixing a boundary lint error, adding a deterministic rule or a ribbon command, or proposing a new use of a model.
---

# Architecture and placement

Code decides what can be measured. A model is used only where interpretation is
unavoidable, and is never needed for deterministic governance.

The exact allowlists live in the "Module boundaries" table of `docs/architecture.md`
and are enforced by `eslint.config.mjs` and `tests/unit/architecture/`. The
path-scoped rule `.claude/rules/architecture-boundaries.md` explains them. Grep the
table for your module; do not work from memory.

## Where it goes

| It is                                                 | Put it in                                               |
| ----------------------------------------------------- | ------------------------------------------------------- |
| A canonical type or Zod schema                        | `src/core/domain/`                                      |
| Persisted state or a migration                        | `src/core/state/`                                       |
| A pure text or data helper                            | `src/shared/utils/`                                     |
| A deterministic check                                 | `src/rules/`, `src/rules/variants/`, `src/formatting/`  |
| Profile learning and metrics                          | `src/style/`                                            |
| Shared document structure (pure)                      | `src/analysis/structure/`                               |
| Interpretation of selected text, passages, claims     | `src/analysis/semantic/`, `tone/`, `consistency/`       |
| Coordination of engine reports (types only)           | `src/analysis/combined/`                                |
| Planning, conflicts and preconditions (pure)          | `src/changes/`                                          |
| An approved change on its way to Word                 | `src/reformat/`                                         |
| Anything that touches the Word host                   | `src/word/`, through `runInWord`                        |
| A provider or the credential gateway client           | `src/ai/`                                               |
| Mapping an engine report to list items                | `src/taskpane/workspace/presenters/`                    |
| A workspace action that reads Word, analyses, applies | `src/taskpane/workspace/services/` (per-file allowlist) |
| Other pane UI                                         | `src/taskpane/`                                         |

There is no `src/ui/`. Routes have one source, `src/taskpane/routes.ts`.

## When an import is blocked

The import is usually wrong, not the rule. In order:

1. Pass the data in as a parameter or DTO instead of importing its reader.
2. Inject the action as a callback from the layer that is allowed to hold it.
3. Move a genuinely pure helper down to `src/shared/utils/`.
4. Import a type with `import type`, where the scope allows types only.
5. Only if the design really changed: amend the ADR, the ESLint scope, the
   architecture test and the `docs/architecture.md` table together.

A barrel or directory import does not get round a scope; those are blocked too.

## Add a deterministic rule

1. Write a pure function over a DTO: no Word, model, store or UI. If its test needs
   the Office mock, it is not a rule.
2. Register it in `src/analysis/deterministic/ruleRegistry.ts` with a stable id,
   category, scope and profile paths.
3. Name its group in `src/taskpane/findingLabels.ts` (ADR-0155).
4. Decide whether it can be corrected. If so, plan it in
   `src/changes/deterministicChanges.ts`; if not, it must produce no change.
5. If it is configurable, add the setting, its registry path and its editor control
   together.
6. Use the ranges the DTO carries. Never invent an offset.

Variant rules (`language/variant*`) are report-only. Their corrections come from a
decision built by `src/rules/variants/resolutions.ts`.

## Add a ribbon command

Identity comes from `src/commands/commandDefinitions.json` through
`src/commands/commandRegistry.ts`, one command per destination. Update both
`manifest.json` and `manifest.xml`, then run `npm run validate`. Word drops the whole
add-in if a resource id is over 32 characters.

## Add a use of a model

`consistency`, `semantic` and `tone` are the only sanctioned engines (ADR-0096,
ADR-0160), with a narrow exception for `src/style/profiler.ts` and
`src/style/learnStyle.ts` (ADR-0158). None runs while the user types. Another needs
its own ADR; the existing ones are not a precedent.
