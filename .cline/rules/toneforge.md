# ToneForge Cline Rules

These rules govern how Cline (and other AI coding assistants) interact with the ToneForge repository. They are always active. The path-scoped rules in this directory add detail when you touch the relevant files, and the skills in `.cline/skills/` load on demand.

## Read before changing anything

1. [`ROADMAP.md`](../../ROADMAP.md) — the canonical stage ordering, status ledger, hard rules, and release gates. When another document disagrees with it, it wins.
2. The current plan under [`plans/`](../../plans/) when the work has one. [`docs/stages/`](../../docs/stages/) is historical: read it for the original rationale, never as the requirement.
3. [`docs/architecture.md`](../../docs/architecture.md) — module boundaries, before adding any import.
4. [`docs/decision-log.md`](../../docs/decision-log.md) — so you do not repeat a rejected decision.

## Stage protocol

1. Read the canonical roadmap, and the current plan when one exists.
2. Load only the skills the work actually needs.
3. Inspect the current implementation before modifying it.
4. Implement only the agreed scope.
5. Run the narrow checks for the files you changed.
6. Run `npm run verify` once, after those are green.
7. Update [`docs/project-state.md`](../../docs/project-state.md) evidence and the ROADMAP status.
8. Record architectural decisions in [`docs/decision-log.md`](../../docs/decision-log.md).
9. State the result as PASS / PASS WITH DOCUMENTED LIMITATION / IMPLEMENTED / PARTIAL / BLOCKED / FAIL, and name what remains open.
10. Commit only after the gate passes.

## Hard rules

- **Deterministic first.** Anything measurable or safely enumerable is code.
- **AI only where interpretation is necessary.** A model is for tone, voice, rhetorical style, semantic flow, register, and meaning-preserving rewrites. AI is optional and never required for deterministic governance.
- **One canonical profile.** The same `StyleProfile` drives both Reformat and Consistency Review; `GovernanceProfile` is an additive envelope, not a replacement.
- **One mutation path.** Rules and UI never mutate Word. Everything flows through `ChangePlan` → revision adapter → `applyReviewedPlan`.
- **No credential is ever persisted by the add-in.** Not in `Office.roamingSettings`, not in `localStorage`, not in the bundle. Keys live in the gitignored `.env` read by the Node-side development broker, or in the local gateway's memory. `ProviderConnection` has no secret-capable field.
- **Never commit secrets.**
- **Never claim verification you did not perform.** The Word-host gate is human and currently open. A mocked result is a typed contract, not an integration.

## Known open gates

- `npm run host:matrix` reports hosts with **0 fully passing**. Real Word verification is manual and recorded in [`docs/manual-verification.md`](../../docs/manual-verification.md).
- Production credential custody is unresolved. The local dev broker is a development stand-in, not a release component.
- The consistency engine (C1–C10) has never run against a real document or a real model; its checks are uncalibrated heuristics.

A green automated run is never a release claim (ADR-0051).

## Skills

Skills live in [`.cline/skills/`](../skills/) and [`.roo/skills/`](../../.roo/skills/).
`npm run skills:validate` asserts that both roots hold the same set, so a skill
cannot exist for one tool only. Load only the skill the work needs; every skill
states when not to use it and which skill to use instead.

## Commit conventions

```text
feat(word): add native revision adapter
feat(style): add deterministic style metrics
feat(ai): add resilient provider adapters
spike: verify Word revision and document capabilities
chore: scaffold ToneForge Office add-in
test: complete regression and review pass
```

## Before committing

- [ ] Run the narrow checks for the files you changed, then `npm run verify` once.
- [ ] `docs/project-state.md` evidence updated.
- [ ] `docs/decision-log.md` updated if an architectural decision was made.

`npm run verify` runs the ordered graph defined in
[`scripts/verification-graph.mjs`](../../scripts/verification-graph.mjs); read it
there rather than keeping a second copy of the stage list.
