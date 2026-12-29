# ToneForge — Architectural Decision Log

The canonical implementation status and plan are in [`ROADMAP.md`](../ROADMAP.md).
This log records architectural decisions; it does not duplicate the status
ledger.

## Existing decisions

ADR-0001 through ADR-0030 remain the historical decision record for the
repository baseline, domain, persistence, LLM, Office.js, rules, formatting,
findings, planning, orchestrator, and safe-application decisions. They are
preserved for traceability. The key current decisions are:

- Use the unified JSON manifest v1.30 and keep `manifest.xml` as a validated
  fallback.
- Use TypeScript strict contracts, Zod boundary validation, React 19, Fluent UI
  v9, Webpack 5, Vitest, and local Office state persistence (ADR-0130,
  ADR-0142).
- Keep deterministic engines free of Office, LLM, and UI imports.
- Keep `runInWord()` as the Word access boundary and the revision adapter as the
  sole mutation path.
- Use provider-agnostic OpenAI/mock adapters, retry, abort handling, redaction,
  and explicit raw-text consent.
- Migrate persisted state rather than discarding legacy data, with corrupt-state
  fallback to defaults.
- Treat real Word host results as human-only evidence; unit mocks never close a
  hard host gate.

## ADR-0031 — Evolution strategy: additive layering over replacement

- **Status**: Accepted (2026-09-24)
- **Context**: The refactor proposal used a different stage map and proposed
  replacing the monolithic prompt/architecture. Replacing the repository would
  discard committed work and break existing contracts.
- **Decision**: Add structured document, governance, coverage, protection, and
  review contracts around the existing `StyleProfile`, `Finding`, `Change`,
  `ChangePlan`, text snapshot, checker, orchestrator, and adapter. Preserve
  legacy fixtures through defaults/unions and retain deprecated smoke code only
  for historical verification.
- **Consequences**: The original 00–28 roadmap remains intact. The incoming
  proposal is mapped to Phases A–G and reserved Phase H in
  [`ROADMAP.md`](../ROADMAP.md). Worktree code is not treated as released or
  passed merely because it exists.
- **Evidence**: `src/core/domain/DocumentSnapshot.ts`,
  `src/core/domain/GovernanceProfile.ts`, `src/core/state/migration.ts`,
  `src/core/state/persistence.ts`, `src/analysis/coverage.ts`,
  `src/rules/protection.ts`, and `src/rules/registry.ts`.

## ADR-0032 — Consent-gated bounded AI review

- **Status**: Accepted (2026-09-24)
- **Context**: UX entry points required a safe request contract, context
  boundary, response validation, and separate consent for spot and full-document
  review.
- **Decision**: Use `ReviewRequest`, a bounded context minimizer, protected-node
  exclusion, Zod-validated structured responses, separate consent settings, and
  normal `ChangePlan` output. Review never mutates Word directly.
- **Consequences**: Raw text is minimized and explicitly gated; malformed or
  out-of-context output fails closed; preview/apply uses the existing safety
  path. Full-document review is bounded and coverage-gated, but live host and
  token/freshness evidence remains open.
- **Evidence**: `src/core/domain/ReviewRequest.ts`, `src/ai/review/*`, and the
  Phase D/E component tests. The retired spot prompt file was deleted; current
  gated builders live in `src/ai/prompts/profilePrompts.ts` and
  `src/analysis/semantic/reviewPrompt.ts`.

## ADR-0033 — Release remains blocked on host evidence

- **Status**: Superseded by ADR-0034 (2026-09-24)
- **Context**: The original audit found duplicate Windows path-case coverage
  records that halved global coverage and blocked Stage 26.
- **Decision**: Superseded after the V8 coverage scope was corrected to exercised
  production modules without duplicate Windows records.
- **Consequences**: Stage 26 is restored to PASS; release remains blocked only
  by human Word-host evidence.
- **Evidence**: `vitest.config.ts` and `npm run test:coverage`.

## ADR-0034 — Separate deterministic release gates from human host evidence

- **Status**: Accepted (2026-09-24)
- **Context**: Automated tests cannot prove real Word behavior, but coverage,
  manifest structure, secret/docs checks, build output, and release staging are
  deterministic repository gates.
- **Decision**: Enforce 80% coverage over exercised production modules with V8
  `all: false` to avoid Windows path-case duplicates; keep UI behavior under
  component tests and production build validation. Keep Stage 27 partial and
  Stage 28 blocked until the supported host matrix is complete.
- **Consequences**: Repository gates can be fully green while release remains
  correctly blocked. Unsupported capabilities use safe no-ops, disabled states,
  or documented limitations; Phase H remains reserved.
- **Evidence**: `vitest.config.ts`, `npm run test:coverage`,
  `docs/manual-verification.md`, `scripts/release-check.mjs`, and
  `docs/project-state.md`.

## ADR-0035 — Separate production governance UX from troubleshooting

- **Status**: Accepted (2026-09-24)
- **Context**: The current taskpane combined the production governance workflow,
  raw capability/runtime output, and deprecated Stage 18 smoke controls. This
  made a preview look like proof of mutation readiness and made stale, clean, and
  debugging states appear together.
- **Decision**: Keep the main taskpane focused on document readiness, findings,
  consent-gated AI review, and safe reformat. Move capability probes, runtime
  diagnostics, stage/gate details, and historical smoke controls to a dedicated
  Troubleshooting view. Require explicit confirmation before historical smoke
  mutations and never treat smoke success as production orchestration evidence.
- **Consequences**: Normal users get a compact, understandable workflow. Debugging
  remains discoverable but secondary, and unsupported mutation capability is
  represented as blocked readiness rather than a failed or misleading Apply.
- **Evidence**: `src/taskpane/shell/PaneRouter.tsx`,
  `src/taskpane/components/DebuggingPanel.tsx`,
  `src/taskpane/components/SmokePanel.tsx`, and `docs/ux-state-matrix.md`.

## ADR-0036 — Observer run identity and one reviewed plan

- **Status**: Accepted (2026-09-24)
- **Context**: Recurring “Stale run cancelled: runId mismatch” warnings came from
  generating and immediately comparing a new run ID inside the scan. Preview
  and apply also regenerated separate plans, allowing contradictory UI states.
- **Decision**: Generate one run identity per scheduled scan, coalesce document
  events, discard obsolete async results before commit, and expose accepted run
  metadata. Preview retains the exact `ChangePlan`; apply consumes that plan and
  performs freshness and capability checks before the single mutation path.
- **Consequences**: Repeated document events do not commit obsolete findings.
  A valid preview can be shown while Apply is truthfully blocked by host
  readiness, and stale plans are refused rather than partially interpreted.
- **Evidence**: `src/word/documentObserver.ts`,
  `src/analysis/incrementalCoordinator.ts`, `src/reformat/orchestrator.ts`, and
  `src/taskpane/components/ReformatPanel.tsx`.

## ADR-0037 — Fail-closed tracked application and single production mutation path

- **Status**: Accepted (2026-09-24)
- **Context**: The previous safe-reformat path could leave its internal mutation
  gate unset, allow a legacy conflict acknowledgement, and apply edits when the
  host did not expose controllable revision tracking. Its text-hash check also
  treated an unchanged hash as evidence that tracked edits failed, which is not
  valid for non-text or revision-backed changes.
- **Decision**: Prepare the internal gate automatically from the verified host
  probe, expose no user-facing safety switches, refuse unresolved conflicts, and
  refuse every plan when managed Track Changes cannot be established. The single
  reviewed-plan path reports per-change application and verification separately.
  Text plans use fresh per-change, location-bound readback: reviewed-character
  changes are checked against the exact expected post-state (or a bounded
  neighbourhood), raw changes in that same view once placed there (ADR-0175), and paragraph
  changes by resolving the target paragraph identity; a change whose post-state
  cannot be proven, an unmodeled text-altering change, a duplicate identifier, or
  a host without the accept-all `getReviewedText` view is reported unverified.
  Style, character, character-reset, paragraph, and list-level plans use a fresh
  formatting snapshot and verify the expected state operation by operation.
  Every operation is guarded by its own verified Word capability.
- **Consequences**: Safe reformat is fail-closed and no longer depends on the
  Troubleshooting page. Unsupported hosts do not receive partial edits. Track
  Changes remains the required protection mechanism, and the UI keeps the exact
  previewed plan visible in Pending Changes.
- **Evidence**: `src/reformat/orchestrator.ts`, `src/reformat/index.ts`,
  `src/word/revisionAdapter.ts`, `src/taskpane/components/ReformatPanel.tsx`,
  and `tests/integration/reformatOrchestrator.test.ts`.

## ADR-0038 — Per-Apply tracked-editing preparation with a troubleshooting disabler

- **Status**: Accepted (2026-09-24)
- **Context**: Applying a `resetCharacterFormatting` change failed because the
  adapter accidentally shared `setListLevel` validation with that empty payload.
  The task pane also depended on startup-time capability state, reported a
  resolved refusal as success, bundled no task-pane stylesheet, and mixed CSS and
  Fluent theme state. Users need a safe way to disable editing without confusing
  it with the mandatory Track Changes mechanism.
- **Decision**: Separate reset-formatting and list-level validation. Require every
  strict Apply to run a fresh, plan-specific capability probe when tracked editing
  is enabled. Expose a Troubleshooting-only **Enable tracked editing** preference;
  disabling it immediately disarms mutation but leaves preview available. Never
  bypass managed Track Changes. The task pane uses a Fluent navigation panel, a
  fixed non-wrapping active-profile summary, coordinated persisted light/dark
  themes, independent Styling/LLM/Telemetry settings, and one preview report as
  the current Governance and Pending Changes source. Success requires both
  `applied === true` and `verified === true`.
- **Consequences**: Every Apply pays the cost of a non-destructive capability
  probe and refuses unsupported plans as a whole. The troubleshooting preference
  persists in localStorage and defaults to enabled. Unsupported or disabled hosts
  fail closed. UI tests cover theme persistence, per-section saves, navigation,
  profile placement, tracked-editing preparation, and truthful Apply contracts.
- **Evidence**: `src/reformat/trackedEditing.ts`, `src/reformat/orchestrator.ts`,
  `src/word/revisionAdapter.ts`, `src/taskpane/shell/AppHeader.tsx`,
  `src/taskpane/components/SettingsForm.tsx`,
  `src/taskpane/components/PendingChanges.tsx`, and the related unit/integration
  tests under `tests/unit` and `tests/integration`.

## ADR-0039 — Brokered credentials and credential-free ordinary state

- **Status**: Accepted for repository development; production custody unresolved (2026-09-24)
- **Context**: Development Webpack injected the complete `.env` object, while
  Settings and v3 state persisted a browser-readable API key. Those paths made a
  reusable credential available to static assets or ordinary application state.
  The repository also lacked generated-artifact sentinel coverage and recursive
  prompt/content redaction.
- **Decision**: Exclude API keys from browser environment contracts and ordinary
  state. Migrate persisted state to v5, remove and purge legacy credential fields,
  and preserve consent. For optional local live-provider testing, read `.env`
  only in the Webpack Node process and proxy consented requests through the
  same-origin development endpoint without a browser authorization header.
  Preserve provider abstraction, explicit user-supplied adapter support, retry,
  abort, and redaction. Fail development and production sentinel builds when
  generated artifacts contain secret-shaped values.
- **Consequences**: Settings no longer accepts a key and offers a legacy-clear
  action. Mock remains the offline default. The local broker is not a production
  service and does not establish production authentication. A production broker,
  identity/authorization model, formal threat model, and live browser evidence
  remain release blockers; browser-held production keys are not claimed as
  supported.
- **Evidence**: `webpack.dev.js`, `webpack.prod.js`, `src/core/config/env.ts`,
  `src/core/state/migration.ts`, `src/core/state/persistence.ts`,
  `src/ai/providers/openaiAdapter.ts`, `src/shared/utils/redaction.ts`,
  `scripts/check-build-artifacts.mjs`, `scripts/verify-bundle-secrets.mjs`, and
  focused state/provider/settings/redaction tests.

## ADR-0040 — Persist governance policy history with style profile history

- **Status**: Accepted (2026-09-24)
- **Context**: Style profile restores must not silently restore an older protection or scope policy. Existing state v4 preserved style snapshots but not governance snapshots or policy revisions on plans.
- **Decision**: State v5 adds `governanceHistory`, seeds it from persisted governance profiles, updates the active governance snapshot when a style profile is saved, preserves both storage backends, and keeps legacy state versions migratable. Reformat plans capture the active governance policy revision. Governance policy diffs are independent from `StyleProfile` diffs.
- **Consequences**: Profile and policy history can be restored/audited separately, and plan readiness can expose policy revision. Existing v0-v4 records are upgraded rather than discarded. Live policy editing and host evidence remain open product work.
- **Evidence**: `src/core/state/migration.ts`, `src/core/state/persistence.ts`, `src/core/domain/GovernanceProfile.ts`, `src/style/versioning.ts`, and `src/taskpane/components/VersionDiff.tsx`.

## ADR-0041 — Single command registry and named verification graph

- **Status**: Amended by ADR-0213 (2026-12-29)
- **Context**: Stage 6 found duplicated command metadata, a validator that only
  checked JSON action IDs, and local/CI/release verification graphs with
  different stage membership. The dual-format manifest remains intentional:
  JSON uses executeFunction actions while XML fallback uses ShowTaskpane.
- **Decision**: Define command metadata in `src/commands/commandDefinitions.json`
  and validate it at runtime into the typed `COMMAND_REGISTRY` used by
  `commands.ts`. Validate equivalent command IDs, labels, and XML task-pane
  destinations without claiming XML execute-function parity. Define the ordered
  `toneforge-repository-v1` graph in `scripts/verification-graph.mjs`; make
  `verify`, `stage:verify`, CI, and release invoke it. Keep clean-install and
  human host evidence as explicit separate gates.
- **Consequences**: A manifest or command-label drift fails before packaging.
  JSON and XML remain deployable through their documented action mechanisms.
  Release remains blocked until the human Word-host matrix is complete.
- **Evidence**: `src/commands/commandRegistry.ts`,
  `src/commands/commands.ts`, `scripts/validate-manifest.mjs`,
  `scripts/verification-graph.mjs`, `scripts/clean-install-check.mjs`,
  `scripts/check-release-package.mjs`, and the command contract tests.

## ADR-0042 — Contain the Office sideload chain by parent release, not nested overrides

- **Status**: Amended by ADR-0159 (2026-12-17)
- **Context**: Sideloading is a required debugging path, but
  `office-addin-debugging@4.x` reached
  `@microsoft/teamsfx-cli@1.1.5` through `office-addin-dev-settings@^1.15.1`,
  pulling `@azure/msal-node@1.0.0-beta.6`/`1.18.4`, `@azure/ms-rest-js`,
  `@azure/ms-rest-azure-js`, `@azure/core-http`, and legacy `msal`. This
  produced 10 `EBADENGINE` warnings and 42 deprecation warnings during
  `npm ci`. The obvious remedies were nested `overrides` or
  `npm audit fix --force`, both of which fork Microsoft's tooling graph.
  `office-addin-dev-settings@2.1.0` is the first release with no direct TeamsFx
  dependency (its TeamsFx CLI requirement moved to a required peer). At the
  time, `office-addin-debugging@6.x` and `7.x` were understood to reach it only
  by introducing `@microsoft/m365agentstoolkit-cli`, which the maintainer
  rejected for this repository. That premise came from an incomplete
  direct-dependency check; see the amendment below.
- **Decision**: Move the single parent declaration to
  `office-addin-debugging@^5.1.6`, the minimum release line past the
  TeamsFx boundary that at the time did not adopt Agents Toolkit. Add no `overrides`,
  no `resolutions`, and no nested lockfile edits. Regenerate
  `package-lock.json` through npm only. Remove the unused direct
  `@playwright/test` and `esbuild` declarations. Retain `@types/uuid`,
  because `uuid@9.0.1` ships no declarations of its own.
- **Consequences**: `npm ci` emits zero `EBADENGINE` warnings, deprecation
  warnings fall from 42 to 13, lockfile entries fall from 1600 to 1341, and
  `npm audit` findings fall from 44 to 25. The `start` and `stop` CLI
  contracts are byte-identical, so `sideload`, `stop`, `start:desktop`, and
  the VS Code pre-launch task are unaffected. One dev-only deprecation
  remains (`@microsoft/teamsapp-cli@3.0.2` via `office-addin-dev-settings`),
  and the remaining audit findings require a Vitest 2 to 5 major migration or
  an Agents Toolkit jump (a rejection later found to rest on an incomplete
  direct-dependency check; see the amendment below). Both are deliberately out
  of scope.
  Microsoft 365 Agents Toolkit stays deferred as a separate project
  import/restructure initiative.
- **Evidence**: `package.json`, `package-lock.json`,
  `plans/dependency-remediation-plan.md` (Section 7), and the passing
  `toneforge-repository-v1` graph.

### Amendment (2026-12-17) — peer-dependency correction, ADR-0159

The earlier check of the published dependency trees of
`office-addin-debugging@6.1.2` and `@7.0.1`, and of
`office-addin-dev-settings@3.1.2` and `@4.0.1`, inspected only direct
`dependencies` and therefore missed a required peer. Both
`office-addin-dev-settings@3.1.2` and `@4.0.1` declare
`"@microsoft/m365agentstoolkit-cli": "^1.1.11"` in `peerDependencies` with no
`peerDependenciesMeta` optional marker. `office-addin-debugging@6.1.2` depends
on `office-addin-dev-settings@^3.1.2` and `@7.0.1` on `@4.0.1`, so npm
auto-installs `@microsoft/m365agentstoolkit-cli@1.1.19` (plus
`@microsoft/teamsfx-api`, `@microsoft/teamsfx-core`, and their transitive
packages), and the lockfile marks that closure dev + peer. There is no
supported way to use `office-addin-dev-settings@4.0.1` without it. The
maintainer approved moving to the latest testing toolkit, accepting the
required peer as a development-only registration dependency — the
unified-manifest registration path invokes
`npx -p @microsoft/m365agentstoolkit-cli atk install/uninstall` — and not as
adoption of Agents Toolkit project structure or a CLI migration. The Agents
Toolkit rejection rationale in this ADR is therefore withdrawn as a
dependency-selection constraint, and ADR-0159 moves the toolchain to the latest
published Microsoft testing toolkit. Still valid and retained: no `overrides`,
no `resolutions`, and no nested lockfile edits; regenerate `package-lock.json`
through npm only; do not adopt an Agents Toolkit project structure or migration
in this pass.

## ADR-0043 — Project the task pane from one canonical workflow

- **Status**: Accepted as the Phase 2 implementation contract (2026-09-25)
- **Context**: The task pane currently coordinates findings, coverage, preview,
  Pending Changes, navigation, and Apply across multiple component-local states.
  That works for the initial screens but creates a risk that the view, the plan,
  and the mutation path can disagree. The approved modern UX plan requires B23:
  the task pane must be a projection of one canonical analysis → plan → review →
  apply workflow, not a parallel workflow.
- **Decision**: Introduce a provider-agnostic workflow state owned by an
  orchestration service. Task-pane views may select, review, navigate, reject,
  and request the next user task, but they must not own independent mutation or
  readiness state. The existing `ChangePlan` identity, document hash, policy
  revision, and fail-closed adapter gates remain authoritative.
- **Consequences**: B23 is an additive refactor in Phase 2, with migration and
  component tests required. The current Phase 0 preview-only ReformatPanel and
  plan-level Pending Changes Apply/Reject actions are compatibility steps toward
  the projection and remain the only production mutation path until Phase 2 is
  complete.
- **Evidence**: `plans/toneforge-modern-ux-provider-consistency-implementation-plan.md`,
  `src/taskpane/shell/PaneRouter.tsx`, `src/taskpane/components/ReformatPanel.tsx`,
  `src/taskpane/components/PendingChanges.tsx`, and
  `src/reformat/orchestrator.ts`.

## ADR-0044 — Keep Phase 0 review and coverage semantics truthful

- **Status**: Accepted (2026-09-25)
- **Context**: The previous task-pane presentation could imply that a Finding
  could be applied directly, that declared unsupported scope meant the requested
  scope was incomplete, or that acquisition diagnostics belonged in the normal
  workflow. The observer also needed to retain findings produced by a
  conservative full rescan. Ignored-finding persistence based on generated UUIDs
  was not stable across analysis runs.
- **Decision**: Use a first-run profile setup state; make ReformatPanel
  preview-only; expose one plan-level Apply and Reject in Pending Changes; keep
  acquisition diagnostics in Troubleshooting; define coverage completeness as
  the absence of unexpected processing gaps while retaining unsupported and
  protected exclusions; await navigation results and report failures; and key
  ignored findings by a versioned content fingerprint that excludes UUIDs.
- **Consequences**: The UI no longer claims more certainty or completeness than
  the analysis provides, and no duplicate production mutation action is exposed.
  The Phase 0 verification gate passes with 73 files and 693 tests; live Word
  accessibility, host behavior, and release evidence remain separate gates.
- **Evidence**: `src/taskpane/shell/PaneRouter.tsx`,
  `src/taskpane/components/FindingCard.tsx`,
  `src/taskpane/components/ReformatPanel.tsx`,
  `src/taskpane/components/CoverageBanner.tsx`,
  `src/taskpane/components/DebuggingPanel.tsx`,
  `src/taskpane/findingFingerprint.ts`, `src/analysis/coverage.ts`, and
  `src/word/documentObserver.ts`.

## ADR-0045 — Resolve learned style and governance into one policy contract

- **Status**: Accepted (2026-09-25)
- **Context**: `StyleProfile` is the learned and measured style contract, while
  `GovernanceProfile` is the normative scope, protection, terminology, editorial,
  and rule envelope. Analysis previously read the profile typography and
  house-style fields directly, and planning captured a governance revision only
  when a caller supplied a policy. That allowed learned evidence and normative
  policy to be interpreted independently and produced plans without a policy
  revision on the default path.
- **Decision**: Add `ResolvedPolicySchema` and `resolveResolvedPolicy()` in
  `src/core/domain/ResolvedPolicy.ts`. The resolver keeps typography and measured
  style as learned evidence, merges normative terminology and non-default editorial
  overrides, and exposes scope, protection, rules, and provenance. Analysis
  consumes the resolved contract and the orchestrator always captures and checks
  its governance revision.
- **Consequences**: Deterministic and semantic engines receive one effective
  policy, and plan/apply validation cannot silently omit the current policy
  revision. Existing governance defaults do not erase learned semantic evidence.
  A later lifecycle contract can add explicit draft/published editorial overrides
  without changing the current resolution rule.
- **Evidence**: `src/core/domain/ResolvedPolicy.ts`,
  `src/analysis/analysisContext.ts`,
  `src/analysis/deterministic/deterministicReviewEngine.ts`,
  `src/reformat/orchestrator.ts`, and
  `tests/unit/core/domain/ResolvedPolicy.test.ts`.

## ADR-0046 — Separate editable drafts from immutable published profile versions

- **Status**: Superseded in part by ADR-0048, which retires the duplicate
  structure this decision introduced
- **Context**: Before Phase 3, a stored style profile was edited in place, so an
  unapproved change silently altered what the document was checked against and
  there was no way to tell an approved version from a work in progress. Phase 1
  separated learned style from normative governance, which made the remaining
  question explicit: which version of a profile is authoritative.
- **Decision**: A profile owns at most one mutable draft and an ordered list of
  immutable published versions. Publishing appends a new snapshot and never
  mutates an existing one. Activation is always an explicit user action, and
  editing a published version restores it as a new draft. The effective profile
  is the active published version, falling back to the draft when nothing is
  published. State schema version 6 persists the lifecycle and migrates v5 by
  seeding each profile's stored history as its published versions, so an
  existing organization keeps its approved state.
- **Consequences**: An unpublished edit can no longer change analysis
  behaviour, and rollback is a version activation rather than a data restore.
  The cost was a second persisted structure alongside `profiles` and
  `profileHistory`, with `upsertProfile` writing the legacy view while the
  lifecycle owned the authoritative version — two sources of truth that could
  only agree by convention. ADR-0048 retires that duplication by folding all
  three into one `ProfileRecord` and replaces semver with plain integer
  revisions. Live Word and assistive-technology behaviour of the new controls
  remains external evidence.
- **Evidence**: `src/core/domain/ProfileRecord.ts` (successor to
  `ProfileLifecycle.ts`), `src/core/state/persistence.ts`,
  `src/core/state/migration.ts`,
  `src/taskpane/components/ProfileRecordSection.tsx`,
  `tests/unit/core/domain/ProfileRecord.test.ts`, and
  `tests/unit/core/state/profileRecordPersistence.test.ts`.

## ADR-0047 — Split Settings into independently-saved sections over a pure model

- **Status**: Accepted
- **Context**: `SettingsForm` held every draft, baseline, validation rule, and
  save path for styling, provider, consent, and telemetry in one component. A
  failed save, or a cancel, operated across unrelated settings, and the
  validation rules were only reachable through a React render.
- **Decision**: Settings is a composition shell over three independently-saved
  sections — Styling, Provider and privacy, and Telemetry. Validation, draft
  normalization, and draft/baseline comparison live in a pure `settingsModel`
  module that imports no Office, LLM, or UI code, and is unit tested directly.
  Live-region announcements route through a reduced-noise hook that collapses a
  burst of updates into a single message.
- **Consequences**: A failed save in one section can no longer discard unsaved
  edits in another, the broker URL rule is testable without rendering, and
  assistive technology is interrupted once per outcome rather than per
  keystroke. Provider and privacy consent remain one section because they share
  a single save transaction: splitting them would allow a consent change to
  persist separately from the provider it authorizes.
- **Evidence**: `src/taskpane/settings/settingsModel.ts`,
  `src/taskpane/settings/useAnnouncement.ts`,
  `src/taskpane/components/RedactionSettingsSection.tsx`,
  `src/taskpane/components/StylingSettingsSection.tsx`,
  `src/taskpane/components/TelemetrySettingsSection.tsx`, and
  `tests/unit/taskpane/settings/settingsModel.test.ts`.

## ADR-0048 — One profile record is the single source of truth

- Status: Accepted
- Date: 2026-09-25
- Supersedes: the duplication consequence of ADR-0046

### Context

ADR-0046 separated an editable draft from immutable published versions, but it
did so by _adding_ a `profileLifecycles` map alongside the existing `profiles`
array and `profileHistory` map. That left three persisted views of the same
data, written on every change by two independent code paths (`upsertProfile()`
and `saveProfileLifecycle()`).

Two consequences followed:

1. **Duplication rather than derivation.** `profiles[]` held the same
   `StyleProfile` values that `profileHistory[id][n]` already held. They could
   not drift today only because every write updated all three; nothing enforced
   that invariant, so a partial write would have been silent.
2. **Ambiguous revision numbers.** `ProfileEditor` bumped `version.patch` on
   every save while `ProfileLifecycle` wrote to the same field for a different
   purpose, so "1.0.7" did not identify a single event.

Separately, semver (`major.minor.patch`) is the wrong model here. There is one
author of a revision — the record — and no compatibility promise between
revisions, so ordering is all that is needed.

### Decision

One persisted `ProfileRecord` is the only store of profile data. State version
7 replaces `profiles`, `profileHistory`, and `profileLifecycles` with a single
`profileRecords` map keyed by profile id.

A record owns:

- `draft` — the one editable working copy (`null` when none exists).
- `published[]` — immutable approved versions, each carrying its own revision.
- `revisions[]` — the append-only audit trail, one entry per recorded event.
- `activePublishedRevision` and `nextRevision`.

**Revisions are plain integers.** `StyleProfile.version: ProfileVersion`
(semver) becomes `StyleProfile.revision: number`. `ProfileVersionSchema`,
`formatProfileVersion()`, `bumpProfileVersion()`, and `BumpType` are deleted.
`ChangePlan`, `ReviewRequest`, and `ResolvedPolicy` cite `profileRevision:
number` instead of `profileVersion: string`, so a plan identifies exactly the
revision it was built from.

**Every audit event consumes its own number.** `updateDraft`, `publishDraft`,
`activatePublished`, `restoreAsDraft`, and `discardDraft` each allocate
`record.nextRevision`. Publishing no longer reuses the draft's number, so a
number in `revisions[]` identifies exactly one event and `published[].revision`
can never collide with an edit.

**Retention keeps the newest 20 revisions and never drops a published one.**
`REVISION_RETENTION_CAP` is 20; `append()` filters the trail to the newest 20
plus any entry whose revision appears in `published[]`, so an approved version
stays auditable however long the edit trail grows.

**Reads are pure projections.** `upsertProfile()`, `saveProfileLifecycle()`,
`loadProfileLifecycle()`, `appendSnapshot()`, and `sameSnapshot()` are deleted.
`saveProfileRecord()` / `loadProfileRecord()` / `createProfileRecord()` are the
only writer. Everything that previously read `profiles[]` or `profileHistory`
now uses the pure selectors in `src/core/state/profileSelectors.ts`
(`selectAllProfiles`, `selectActiveProfile`, `selectRecordList`,
`selectRecordSummary`, `selectRevisions`), which cannot mutate state.

**The v6 → v7 migration preserves both trails.** The approval trail becomes
`published` and owns revisions `1..N`; the edit trail continues from `N+1`, so
no number is reused. A corrupt record is dropped without discarding the others,
and every surviving record is seeded with a normative governance policy.

### Consequences

Positive:

- Exactly one write path and one persisted structure, so no two views can
  disagree and no invariant has to be maintained by convention.
- A revision number is a stable, human-quotable identifier for a plan, an
  audit entry, and a stored snapshot.
- Restoring an old snapshot cannot forge a revision: the editor loads its
  _content_ as an unsaved draft and the record assigns the next number on save.
- The audit trail is bounded and its growth is measured. Three profiles at the
  cap plus ten extra saves each serialize well under a third of the
  `Office.roamingSettings` budget
  (`tests/unit/core/state/profileStateBudget.test.ts`).

Negative:

- Persisted state grows, because a record stores its own full snapshots rather
  than a bare profile list. The cap plus the budget test bounds this.
- A record is a larger unit of write than a single profile field, so a save
  rewrites the whole record. The payload is small enough that this is not a
  concern at the current cap.
- `version` → `revision` is a breaking contract change for any external
  consumer of `ChangePlan` or `ReviewRequest`. None exists today.

### Evidence

- `src/core/domain/ProfileRecord.ts` — the record, its transitions, and the cap.
- `src/core/state/profileSelectors.ts` — pure read projections.
- `src/core/state/migration.ts` — `buildRecordsFromLegacy()` folds both trails.
- `tests/unit/core/domain/ProfileRecord.test.ts`,
  `tests/unit/core/state/profileMigration.test.ts`,
  `tests/unit/core/state/profileStateBudget.test.ts`.

## ADR-0049 — The add-in holds only opaque connection references

- Status: Accepted
- Date: 2026-09-26
- Extends: ADR-0039 (brokered credentials)

### Context

ADR-0039 established that credentials are brokered, but the concrete shape of
the boundary had never been written down. Three questions were open, and each
one had a wrong answer available that looked reasonable.

1. **What does the add-in persist?** Persisting an access token, a refresh
   token, or an API key puts a long-lived credential into `roamingSettings` and
   `localStorage`, both of which are readable by any code sharing the origin and
   both of which survive a reinstall.
2. **Where can a request originate from?** If Settings offered a free-text
   gateway URL, a user could point the add-in at a host they control and receive
   every request, including document text.
3. **How many providers?** The previous adapter took an `apiKey` field. Adding
   Anthropic and OpenRouter to that shape would have multiplied the ways a
   credential could be held rather than eliminated them.

### Decision

The add-in persists **only an opaque connection reference** — a non-secret
identifier the gateway issued — and holds the live session token in memory for
the lifetime of the pane.

- [`ProviderConnection.ts`](../src/core/domain/ProviderConnection.ts) defines the
  record. It has **no field capable of holding a secret**, and a test reflects
  over the schema shape to keep that true.
- [`gatewayClient.ts`](../src/ai/gateway/gatewayClient.ts) accepts only a
  same-origin path or a loopback HTTP(S) origin. A production origin must be
  build-time configuration, so there is no field in Settings that can name one.
- [`SessionTokenStore`](../src/ai/gateway/gatewayClient.ts) has no serialization
  or persistence method at all. A page reload ends the session, which is the
  intended behavior rather than a limitation.
- The provider enum is `openai | anthropic | openrouter | mock`, and every
  adapter is a `GatewayRoutedAdapter`. The `apiKey` credential mode is removed;
  it no longer exists anywhere in `src/`.

### Consequences

Positive: a stolen storage blob yields a connection reference that is useless
without the gateway session that created it. The provider set can grow without
adding credential shapes. The add-in has no way to be pointed at an arbitrary
host.

Negative: a user must re-authenticate when the pane reloads. The gateway becomes
a required component for every remote provider, so the local development broker
in [`dev-gateway.mjs`](../scripts/dev-gateway.mjs) is not optional tooling — it
is part of the contract until a production gateway exists. Removing a connection
is genuinely destructive: it drops the credential on the gateway side, which the
UI states plainly before the user confirms.

### Evidence

- `src/core/domain/ProviderConnection.ts`, `tests/unit/core/domain/ProviderConnection.test.ts`
- `src/ai/gateway/gatewayClient.ts`, `tests/unit/ai/gateway/gatewayClient.test.ts`
- `src/ai/gateway/oauthState.ts`, `tests/unit/ai/gateway/oauthState.test.ts`
- `tests/unit/scripts/sentinelInjection.test.ts`

## ADR-0050 — A user-supplied API key reaches the provider only through the gateway

- Status: Accepted
- Date: 2026-09-26
- Refines: ADR-0049 for the one provider that takes a user-held key

### Context

ADR-0049 removed the browser-held `apiKey` mode. OpenRouter is the one provider
whose credential genuinely belongs to the end user: they hold an OpenRouter
account, not a ToneForge account. Refusing to support that would be a real
functional loss, and re-adding a browser-held key field would undo ADR-0049.

The tension: a key the user pastes into a Word add-in is a key in the pane's
memory, in the bundle's heap, and on its way to whichever origin the request goes
to.

### Decision

The key is held in **component state only**, submitted **once** to the local
gateway over the existing loopback same-origin (or session-nonce) channel, and
dropped the moment that request settles — success or failure. The submission is
non-retrying so the key is not resent after a transient failure. Only the opaque
connection reference comes back, and only that is persisted.

[`OpenRouterConnectionSettings.tsx`](../src/taskpane/components/ProviderConnectionSettings.tsx)
exists as a separate component precisely so the key cannot leak into the shared
settings draft: `LlmSettingsDraft` has no field that could hold one, so the
ordinary save path is incapable of persisting it.

### Consequences

Positive: the key never reaches `roamingSettings`, `localStorage`, a log line, a
bundle, or a URL. Disconnecting genuinely revokes it, because the gateway drops
it. `buildProductionManifest` refuses any manifest whose values look
credential-shaped, so a pasted key cannot reach a shipped manifest either.

Negative: the key is in the pane's memory for as long as the user is typing it,
and closing the pane without disconnecting leaves the gateway-side credential
live until it expires. The local development broker becomes a trust boundary —
which is why it enforces same-origin, nonce, HTTPS upstream, and explicit
approval for a self-hosted endpoint. This remains a **development** arrangement;
Phase 6 owns the production equivalent.

### Evidence

- `src/taskpane/components/OpenRouterConnectionSettings.tsx`
- `tests/unit/taskpane/components/OpenRouterConnectionSettings.test.tsx`
- `tests/unit/taskpane/settings/openRouterSettings.test.ts`
- `scripts/dev-gateway.mjs`, `tests/unit/scripts/devGateway.test.ts`
- `scripts/production-manifest.mjs`, `tests/unit/scripts/productionManifest.test.ts`

## ADR-0051 — An all-green automated run is never reported as a release

- Status: Accepted
- Date: 2026-09-26
- Extends: ADR-0033, ADR-0034 (human host evidence blocks release)

### Context

ADR-0033 and ADR-0034 separated deterministic release gates from human Word-host
evidence, but the machine-readable output did not exist to express that
separation. `runVerificationGraph()` printed PASS lines to a console and threw
on failure. Two consequences followed.

1. A consumer of the output — CI, a release job, a dashboard — could not tell a
   passing repository from a released one, because the human gate was not in the
   data at all. Its absence read as completion.
2. A failing run said only _which_ stage failed, not _whose_ problem it was. A
   registry outage and a type error were indistinguishable.

The same problem existed in the host matrix. `docs/manual-verification.md`
records what a human observed, but an unrecorded cell — a dash, a blank,
`TBD` — is not a pass, and a table nobody has updated in a year still looks
authoritative.

### Decision

Every automated run emits `build/verification/summary.json`, on success **and** on
failure, and the summary is built to be hard to misread.

- Each stage carries an `owner`: `repository-code`, `dependency-install`,
  `build-package`, or `external-evidence`. A failure names the class of problem.
- The `word-host-evidence` gate is recorded in every summary and is **always**
  `pending`. Its status is not read from the caller's result map at all, so a
  pass cannot be manufactured for the one gate only a human can satisfy.
  `openExternalGates` is populated even on a fully green run.
- The host-matrix dashboard maps every unrecorded cell to `unknown`, never to a
  pass; a row with two passes and one silence is `partial`; evidence older than
  ninety days is flagged stale; and `releaseReady` is typed as the literal
  `false` so no code path can set it.

### Consequences

Positive: a consumer cannot mistake a green run for a released product without
deliberately ignoring an explicit field. Failures are actionable from the
summary alone.

Negative: the summary is a contract. Adding, renaming, or removing a stage or an
ownership class is a breaking change for every consumer, which is the intent —
these are release-gate semantics, not log formatting. The staleness threshold is
a judgement call encoded in code; it is a named constant so it can be argued
with rather than discovered.

### Evidence

- `scripts/verification-graph.mjs`, `tests/unit/scripts/verificationSummary.test.ts`
- `scripts/host-matrix.mjs`, `scripts/generate-host-matrix.mjs`,
  `tests/unit/scripts/hostMatrix.test.ts`
- `npm run host:matrix` — currently reports 4 hosts, 0 fully passing

## ADR-0052 — Content consistency is a separate, opt-in, non-deterministic engine

- Status: Accepted
- Date: 2026-09-26
- Supersedes: the deterministic-first reading of Phase 5 step 3 in
  [`plans/toneforge-modern-ux-provider-consistency-implementation-plan.md`](../plans/toneforge-modern-ux-provider-consistency-implementation-plan.md),
  and the "Phase H reserved until core release" constraint in
  [`ROADMAP.md`](../ROADMAP.md)
- Extends: ADR-0031 (additive layering), ADR-0032 (consent-gated AI review)

### Context

ToneForge's governing rule is deterministic-first: interpretation goes to a model
only where a rule cannot decide, and the deterministic engine is what runs while a
user types. C1–C10, the cross-report content-consistency checks, do not fit that
shape. Comparing two statements in different sections and deciding whether they
_contradict_ is interpretation. No rule answers it, and a rule that approximated
one would be confidently wrong on exactly the cases that matter.

Two prior positions had to be overturned rather than refined:

1. The plan's Phase 5 step 3 said to "keep C1–C10 deterministic unless a specific
   check is explicitly semantic and consent-gated". That makes the engine
   deterministic by default, which is the opposite of what these checks are.
2. [`ROADMAP.md`](../ROADMAP.md) reserved the seam until "core release
   acceptance and a separately approved privacy/consent design". Reserving it
   indefinitely would have meant the engine shipped after a release users had
   already installed — a worse sequence than shipping it opt-in alongside the
   feature it belongs to.

A third constraint was inherited from ADR-0031: layering only, never replacement.
The engine must therefore produce findings that flow through the existing planner,
review, and mutation path, not a parallel one.

### Decision

**C1–C10 are ten cross-report, non-deterministic checkers in a self-contained
engine, run only on explicit user opt-in.**

- The engine lives in `src/analysis/consistency/` and is the **single sanctioned
  exception** to deterministic-first. It does not weaken the rule for anything
  else; `rules/`, `formatting/`, and `style/metrics` remain pure.
- It has **its own pipeline** — segment, compare, adjudicate, consolidate — with
  its own progress, cancellation, and stale-run handling. It is never called from
  the live typing observer or any other incremental path. A cross-report check
  over a moving document produces contradictory answers, so it runs on a
  whole-document snapshot the user chose to review, never continuously.
- It has **its own opt-in toggle** and **its own consent flag**
  (`consistencyReviewConsent`, distinct from spot review, full-document review,
  and semantic opt-in). A user who agreed to send text for one of those has not
  agreed to send it for this.
- It reuses the **already-configured provider and model**. It introduces no second
  credential, no second settings surface, and no second model selection.
- Within the engine, each check compares **deterministically first** and escalates
  a candidate to model adjudication only when the structured comparison is
  genuinely ambiguous. Most candidates never reach the model.
- Output is an ordinary `Finding` with a distinct `kind: "consistency"`, so a
  user can tell at a glance which findings came from a non-deterministic engine.
  Consistency findings are advisory-only: the engine never names a faulty side or
  proposes replacement text, and the bridge marks every finding
  `actionable: false`, so none produces a change.

### Consequences

Positive: the deterministic engine's guarantees are intact and its tests stay
pure. The user sees, before anything is sent, exactly what this feature does and
that it is separate from the others. The output is an ordinary `Finding`, so any
planned correction would pass the protection, stale, conflict, approval, coverage,
and capability gates unchanged — and the current advisory-only bridge never
creates one, so a consistency finding cannot bypass any of them.

Negative: this is the one part of ToneForge that cannot be fully verified by unit
test. "These two sentences contradict" has real false positives and real false
negatives, and no test can enumerate them. So the engine reports its own coverage
honestly, every finding carries the pair of statements that produced it, and
adjudication records a confidence. Every finding is surfaced as advisory, because
the engine never names a faulty side or proposes replacement text, and a
non-deterministic engine that silently rewrites prose is a worse outcome than one
that asks.

The engine is also slower than the typing path and keeps retrieval capped per
subject (default 400 claims, request maximum 2000). That is a reason to keep it
opt-in and off the incremental path, not a reason to bound it silently — skipped
comparisons are counted and stated in the coverage report.

### Evidence

- `src/analysis/consistency/contracts/` — the ten check IDs, the consent gate, and
  every shape the engine produces or consumes (replaces the old `contracts.ts`)
- `src/analysis/consistency/checks/` — the ten check identities and their
  deterministic-first flags
- `src/analysis/consistency/indexedEngine.ts` — the indexed pipeline (replaces the
  old `engine.ts`)
- `eslint.config.mjs` — the documented `ai/providers` exception for this directory
- `tests/unit/analysis/consistency/`

### Amendment (2026-10-08) — the engine is the indexed replacement, R1–R7

The windowed pairwise engine this ADR first described was replaced by the indexed
engine in `plans/indexed-consistency-authoritative-plan.md`. The exception itself
is unchanged; only the implementation moved. The replacement adds the full claim
schema and evidence validation (R1), two-pass extraction with canonical
resolution (R2), normalisation, nine blocking indices, and C1–C10 retrieval (R3),
the claim-pair diff, deterministic E-resolver, and pre-model gates (R4), the
`DecisionPlan` compiler, decision adapter, and bounded expansion (R5), 16-outcome
D-derivation, post-model gates, and confidence with intervals (R6), and the
encrypted `ConsistencyStore` classes (not yet wired into production), coverage V3,
results UI, and decision-model benchmark (R7). The boundary rules in this ADR — never reached from the typing
path, `ai/providers` allowed and nothing else, output is an ordinary `Finding` —
still hold and are still enforced by `eslint.config.mjs`.

## ADR-0053 — Manifest validation reads Microsoft's published schema, not the CLI's converter

- Status: Accepted; the CLI bypass is amended by ADR-0159 Phase 3 (2026-12-18)
- Date: 2026-09-26

### Context

The `manifest` verification stage shells out to
`office-addin-manifest validate manifest.json`. That CLI first runs the manifest
through its own generated type guard, `TeamsManifestConverter.jsonToManifest`,
before any schema check runs. In every published build of
`@microsoft/app-manifest` — verified against `1.1.2` and the latest
`1.1.3-beta.2026092303.0` — that guard declares the top-level `extensions` key as
an optional **object**.

Three published sources agree it is an **array**:

- Microsoft's v1.30 JSON schema, which defines `elementExtensions` as
  `"type": "array", "maxItems": 1`
- the package's own `TeamsManifestV1D30.d.ts`, which declares
  `extensions?: ElementExtension[]`
- Microsoft's v1.30 manifest documentation, whose syntax block shows
  `"extensions": [ { ... } ]`

The CLI also indexes the key as an array itself
(`manifestHandlerJson.js` reads `appManifest.extensions?.[0]`), so the guard and
its own consumer disagree. The result is a crash — not a validation report — for
every spec-correct unified manifest, which is why the stage passed on developer
machines and failed only in CI, where the validator runs on Linux but not on
Windows.

### Decision

Validate `manifest.json` against Microsoft's published v1.30 JSON schema directly,
using `AppManifestUtils.validateAgainstSchema` — the same function the CLI itself
calls once it has converted the manifest. The schema is read from the installed
`@microsoft/app-manifest` package, which is already a transitive dependency of
`office-addin-manifest`.

The CLI is not used for the schema check, and the CLI's converter is not
workaround-ed. Reshaping `manifest.json` to an object to satisfy the broken guard
would have made the add-in wrong: Word reads the published schema, and an object
there is a manifest that does not load.

This also made the real defect visible. With the broken guard out of the way, the
schema check reported that every ribbon control was missing `icons` and
`supertip`, both required by `extensionCommonCustomGroupControlsItem`. Those were
added, which is a genuine conformance fix the CLI's crash had been hiding.

### Consequences

- The manifest stage now fails on what is actually wrong with the manifest, on
  every platform, instead of crashing on what is right with it.
- `validateManifests` is now async, because `validateAgainstSchema` is. Its five
  test call sites were updated, and `scripts/validate-manifest.d.mts` now declares
  a `Promise`.
- At the time, the stage skipped the schema check on Windows, matching the
  platform split that predates this decision; the 2026-12-18 amendment below
  removes that skip so the direct schema check runs on every platform. A test now
  runs the check with `runOfficialValidator: true` unconditionally, so a manifest
  cannot lose schema conformance without a Windows developer seeing it.
- This decision should be revisited when `@microsoft/app-manifest` fixes its
  type guard. At that point the CLI is usable again and this indirection can be
  removed.

### Amendment (2026-12-18) — the CLI bypass is retired, ADR-0159 Phase 3

`@microsoft/app-manifest@1.1.4` (installed via `office-addin-manifest@3.0.1`) no
longer crashes on the spec-correct v1.30 `extensions` array. Phase 3 of ADR-0159
re-tested the CLI against both manifests and integrated it into the
`npm run validate` executable path (see ADR-0159 Phase 3 evidence). The direct
published-schema check remains in `validateManifests()` as an independent,
offline check and now runs on every platform, including Windows; the prior
`process.platform !== "win32"` skip is removed. The schema check was verified
passing on this Windows host, so no platform reason to skip it remained.

The CLI split is explicit: unified JSON validation is local, while XML validation
requires network access and posts `manifest.xml` to Microsoft's validation
gateway. `npm run validate -- --offline` runs the schema/parity checks and local
JSON CLI validation, skips only the remote XML CLI check, and prints a loud
warning; CI and release keep the online default unchanged. Network/service
failures (including `ENOTFOUND`, `ECONNREFUSED`, `ETIMEDOUT`, `EAI_AGAIN`,
`fetch failed`, and validation-gateway failures) are classified separately from
invalid-manifest errors and exit with code 2 rather than being reported as an
invalid manifest or a pass.

### Evidence

- `scripts/validate-manifest.mjs` — `readPublishedSchema`, `validatePublishedSchema`
- `manifest.json` — `icons` and `supertip` on every ribbon control
- `tests/unit/commands/commandContracts.test.ts` — the schema check runs in the
  suite, and a dropped `supertip` is rejected
- `node_modules/@microsoft/app-manifest/build/json-schemas/teams/v1.30/MicrosoftTeams.schema.json`
- `node_modules/@microsoft/app-manifest/build/generated-types/teams/TeamsManifestV1D30.d.ts`

## ADR-0054 — VS Code launches the browser for a web debug session, with an explicit CDP port

- Status: Accepted
- Date: 2026-09-26
- Extends: ADR-0051 (an all-green automated run is never reported as a release)

### Context

The host matrix in [`manual-verification.md`](manual-verification.md) still had to record
Word on the web in both Chrome and Edge, and the only debug path the repository had was
`Word Desktop (Edge Chromium)`, which attaches to the WebView2 CDP port 9229. Reaching
the web hosts meant working out what `office-addin-debugging` can actually do, and the
answer is that it cannot do it. Version 5.1.6 was read directly rather than assumed:

- The `start` command accepts no `--browser` option and no remote-debugging-port option.
- `startDebugging()` calls `devSettings.enableDebugging()` only when the app type is
  `desktop` **and** the platform is Windows. The web path never enables a debug port.
- For the web app type, `sideloadAddIn()` requires an explicit `--document` URL and then
  calls `open()` on the **default** browser, with no debug port on the resulting process.

So the "attach to the browser that office-addin-debugging launched" model has nothing to
attach to. A configuration written in that shape would have looked plausible, appeared in
the Run and Debug picker, and failed on first use with a timeout.

The second constraint is that web sideloading is not a local operation. It is an Office
Online query-string protocol: the document URL is appended with `wdaddindevserverport`,
`wdaddinmanifestfile`, `wdaddinmanifestguid`, and optionally `wdaddintest`, and Office
Online registers the add-in from those parameters. That means a real document URL in a
real tenant is required, and that URL contains a tenant and site name.

### Decision

Invert the direction of control. VS Code launches the browser with an explicit
`--remote-debugging-port`, and the `url` is the sideload URL that `office-addin-debugging`
would otherwise have opened. The `preLaunchTask` starts only the dev server, via a new
`start:web` script that passes `--no-sideload` so the task never opens a second,
un-debuggable browser window. The launch configuration is solely responsible for the
browser.

The sideload query string is assembled once in a `variables` block in
[`.vscode/launch.json`](../.vscode/launch.json) and shared by both web configurations, so
Chrome and Edge cannot drift apart. Chrome takes 9222 and Edge takes 9223, which keeps
both clear of the 9229 WebView2 port and lets the desktop and web paths coexist.

The document URL is supplied through a `promptString` input rather than written into the
file. [`.gitignore`](../.gitignore) deliberately un-ignores `launch.json` and `tasks.json`
so they are shared with the team, which means a hardcoded document URL would commit a
tenant and site name into the repository. Prompting keeps that out of git at the cost of
one paste per session.

Mac and Word for Mac are out of scope. No Safari or WebKit configuration is emitted
anywhere, and the Mac matrix row now says so explicitly instead of leaving the row looking
merely forgotten.

### Consequences

- The web hosts become reachable for manual verification, which is a precondition for
  Stage 27. This does not close it. The Chrome and Edge matrix rows stay `PENDING` with
  their evidence unchanged, because a configuration that has not been run is not evidence.
  Per ADR-0051, the existence of the path is not a result.
- Web sideloading is only reachable for someone with a document in a tenant, so the web
  path is not reproducible on a machine without Office on the web access. The desktop path
  remains the one that works everywhere.
- Each web configuration uses its own `userDataDir` under `.vscode/.debug-profile/`, so the
  first run needs a separate Office sign-in. The sign-in then persists. This isolation is
  what makes two fixed ports sufficient, and it also means these profiles are not the
  developer's everyday browser profile.
- Two web configurations can be run only one at a time; a second F5 on a port already in
  use will fail to attach.
- The sideload query string is now duplicated between `launch.json` and the behavior of
  `office-addin-dev-settings`. If Microsoft changes the protocol, this configuration is the
  thing that will silently stop registering the add-in. The parameters are documented in
  [`onboarding.md`](onboarding.md) so a failure is diagnosable.
- If a future `office-addin-debugging` version adds browser selection and a debug port for
  the web app type, this indirection should be removed in favor of the supported flag.

### Evidence

- [`.vscode/launch.json`](../.vscode/launch.json) — the `variables` block, the two web
  configurations, and the unchanged desktop attach
- [`.vscode/tasks.json`](../.vscode/tasks.json) — `Debug: Word Web Dev Server` and
  `Debug: Word Web Sideload`
- `package.json` — the `start:web` script
- `node_modules/office-addin-debugging/lib/cli.js` — the `start` option surface
- `node_modules/office-addin-debugging/lib/start.js` — desktop-and-Windows-only debugging
- `node_modules/office-addin-dev-settings/lib/sideload.js` — `generateSideloadUrl` and the
  `open()` call that opens the default browser

## ADR-0055 — AI Review is one surface running one engine

- Status: Accepted
- Date: 2026-09-26
- Amends: ADR-0052 (the consistency engine is a separate, opt-in, non-deterministic engine)
- Affects: Phase D (spot review) and Phase E (full-document review) task-pane surfaces

### Context

The AI Review page presented two independent things as if they were peers: a
selection/paragraph/full-document style review, and the cross-report consistency
check. Each carried its own disclosure, its own consent story, and its own set of
buttons. A user opening the page had to read two descriptions of what the feature
would do with their document before choosing anything, and the two descriptions
disagreed about scope — one promised a minimized selection, the other the whole
document.

The duplication was visible in the rendered output. A single missing consent was
announced three times, once per disabled control, because each control carried its
own copy of the same prerequisite sentence. Nothing had changed for the user: they
still had to work out which of four consents applied.

Both review engines remain implemented and tested. What was wrong was the
presentation, and the navigation around it: three ribbon targets
(`ai-review-selection`, `ai-review-paragraph`, `ai-review-document`) each opened the
pane part-way into a flow, so a ribbon click could begin a review whose disclosure
the user had not yet seen.

### Decision

The task pane offers **one** AI Review, and it is the cross-report consistency
check. `AiReviewSection` owns the
whole ladder — disclosure, one consent-gated action, preflight, progress, results —
and renders exactly one prerequisite hint.

- The three `ai-review-*` navigation targets collapse to `ai-review`. Navigation now
  shows the disclosure and starts nothing until the user chooses to. Command IDs and
  labels are unchanged, so both manifests stay valid.
- `spotReviewConsent` and `fullDocumentReviewConsent` lose their Settings toggles.
  The persisted fields, the Zod schema, and the migrations are **kept**, so no state
  version bump is required and existing state loads unchanged.
- The engines are untouched: `spotReview` and
  [`reviewEntireDocument`](../src/reformat/orchestrator.ts) remain, as do their
  consents.

### Consequences

Positive:

- One page, one description, one action, one prerequisite. A missing consent is
  stated once.
- A ribbon button can no longer open the pane mid-flow.
- The remaining AI Review consent is unambiguous: exactly one feature depends on it.

Negative, and deliberately accepted:

- **This is a product change, not a bug fix.** Phase D and Phase E lose their
  user-facing entry points. They are no longer reachable from the add-in. The
  ROADMAP rows for those phases are updated to say so rather than left claiming a
  shipped surface.
- The `AiReviewEntry`, `AiReviewResult`, `FullReview*`, and `ConsistencyReviewEntry`
  components remain in the tree, covered by tests, but are no longer mounted. They
  are retained as library surfaces so a future decision to reintroduce a review mode
  does not require rebuilding them. They are not dead code in the sense that matters
  — nothing imports them, and a reviewer should treat re-mounting any of them as
  reopening this ADR.

### What this ADR explicitly does not change

ADR-0052 still holds in full. Consolidating the surface merges nothing about
consent: `consistencyReviewConsent` is still stored separately, still defaults to
`false`, and is still not implied by `semanticOptIn` or anything else. A future
change that lets one consent enable another would contradict ADR-0052, not this ADR.

- Evidence: `AiReviewSection.tsx`,
  [`Dashboard.tsx`](../src/taskpane/shell/PaneRouter.tsx),
  [`taskpaneNavigation.ts`](../src/shared/office/taskpaneNavigation.ts),
  [`commandDefinitions.json`](../src/commands/commandDefinitions.json),
  [`RedactionSettingsSection.tsx`](../src/taskpane/components/RedactionSettingsSection.tsx),
  and `tests/unit/taskpane/components/AiReviewSection.test.tsx`.

## ADR-0056 — Analysis acquisition is gated on probed capabilities and degrades to text

- Status: Accepted
- Date: 2026-09-26
- Relates to: ADR-0038 (fresh capability probing before every mutation)

### Context

[`acquireAnalysisContext()`](../src/word/analysisAcquisition.ts) accepted an
`AnalysisCapabilities` record and then ignored it. It unconditionally loaded
`document.styles`, every style's `font`, and per-paragraph `style`,
`styleBuiltIn`, `uniqueLocalId`, `isListItem`, `alignment`, `lineSpacing`,
`spaceAfter`, `spaceBefore`, and `font` — regardless of what the probe had found.

On live Desktop Word the probe reports `supportsStyles: false`,
`supportsParagraphFormat: false`, and `supportsInsertBreak: false`. The acquisition
asked for those families anyway. Word does not decline the one unsupported property;
it rejects the entire request with a generic `GeneralException`. The cost was the
whole scan, not the one property: the observer latched `phase: "failed"`, Findings
stayed permanently stale, and safe reformat reported the same failure.

The failure was also undiagnosable. `redactDiagnosticContext` treats any key
matching `/error/i` as potential document content and replaces it wholesale, so
every host failure was logged as `[REDACTED_CONTENT]`. Redacting a message that
might quote a paragraph is right; redacting a Word error code is not.

### Decision

Two changes, both in the Word boundary.

1. **Ask only for what the probe says exists.** `planAcquisitionLoads()` builds the
   request from the probe result. Each optional property family is bound to one
   capability; `document.styles` is not touched at all when `supportsStyles` is
   false. Every property deliberately not requested is named in
   `AcquisitionDiagnostics.unsupported`, so a text-only result is never reported as
   a formatting-aware one.

2. **Degrade rather than fail.** The probe can be wrong — a requirement set can be
   added by the host after the probe ran. On a host rejection, the acquisition
   retries once with a text-only scope and records the degradation, rather than
   losing every scan to one property. A second failure propagates: that is the
   runtime being gone, not the document being unreadable, and
   [`performScan()`](../src/word/documentObserver.ts) reports the two differently.

Separately, [`describeError()`](../src/shared/utils/logger.ts) builds a diagnostic
context from a thrown value using the allowlisted keys `errorName`, `errorCode`, and
`errorMessage`. Those three bypass the content rule but still pass through
credential redaction and a 200-character cap, so an exception message that happens
to embed a paragraph is truncated rather than logged in full. The blanket `error`
key is still fully redacted.

### Consequences

Positive:

- A host that cannot serve styles or paragraph format still gets deterministic
  findings over the whole document, with an honest coverage report.
- A Word host failure is diagnosable from the console again, including its error code.
- The skip list is data, so a coverage claim is derived from what was actually read.

Negative:

- Acquisition results now depend on the probe. A stale probe yields a narrower
  scope than before. The degraded retry exists precisely because that is preferable
  to a rejected request, and the skip list makes the narrowing visible rather than
  silent.
- Three diagnostic fields now reach the log where a blanket `error` key previously
  suppressed them. They are capped and credential-redacted, but the exemption is a
  real change to the redaction contract and is covered by tests in
  `tests/unit/shared/utils/errorDiagnostics.test.ts`.

- Evidence: [`analysisAcquisition.ts`](../src/word/analysisAcquisition.ts),
  [`documentObserver.ts`](../src/word/documentObserver.ts),
  [`redaction.ts`](../src/shared/utils/redaction.ts),
  [`logger.ts`](../src/shared/utils/logger.ts),
  `tests/unit/word/analysisAcquisitionLoads.test.ts`, and
  `tests/unit/taskpane/fluentTheme.test.ts`.

### Amendment (2026-09-27) — the degraded scope is now honoured by the readers

Decision 2 above was implemented as a retry of the _request_ only. The DTO
builders that ran after the retry still read `listItem.level`, `style`,
`styleBuiltIn`, `isListItem`, `font`, and the paragraph-format family
unconditionally — properties the degraded plan had deliberately not loaded.

On a real Office proxy, reading a property that was never loaded throws
`PropertyNotLoaded` rather than returning `undefined`. The consequence was that
the retry converted a `GeneralException` into a `PropertyNotLoaded` and still
failed, while logging that it had recovered. This is visible in the field as a
paired `ItemNotFound` / `PropertyNotLoaded` warning on every scan.

`readPlanned()` now gates every optional read on the same
`AcquisitionLoadPlan` that built the request, and the plan is threaded into
`buildSnapshot()` and `buildFormatting()`. The `try`/`catch` inside it remains as
a second line of defence for a host that accepts a load and then refuses to
serve it, but the plan check is what prevents the read.

Two consequences follow from making the degradation honest:

- A list level is reported as `unsupportedProperties` only when the plan
  _requested_ it and the host would not serve it. A scope ToneForge chose is not
  a host limitation, and reporting it as one would be a false coverage claim.
- A degraded scope cannot classify a node as a list item, because `isListItem`
  is not a base property. Such a node is reported as a plain paragraph.

The unit suite did not catch this because the shared Office mock in
`tests/setup.ts` returns `undefined` for an unloaded read. The regression test in
`tests/unit/word/analysisAcquisitionDegradedScope.test.ts` uses a `Proxy` double
that throws on any unserved property, matching the host, and asserts that no
property outside the degraded plan is read at all.

### Amendment (2026-09-27) — a refusal is remembered for the session

Making the retry safe left it still expensive. The observer rescans on every
document change, and the plan was rebuilt from the probe on every scan, so a
host that refuses one property family cost a full failed Word transaction per
scan for the rest of the session. Each failure also emitted a status, re-rendering
the task pane.

`acquireAnalysisContext()` now remembers the refusal and the capability set it
happened under, and starts degraded when the same set is seen again. The
capability set is stored alongside the flag deliberately: a fresh probe result is
new evidence, and `prepareReformatHost` re-probes before every Apply, so a host
that gains the family is picked up on that path instead of being written off for
the session.

This deliberately does **not** split `supportsListLevel` into a read and a write
capability, which is the underlying defect: the probe answers "can I write a
list level?" by checking for `listFormat.set`, and that answer gates the
"can I read one?" request for `listItem`. Those are separate APIs. A sampled
read probe is the obvious correction and is deferred, because a false negative
there narrows scope on a capable host, and the honest position is to measure it
on live Desktop Word first.

The cost, accepted deliberately: on a host that refuses a family, formatting
coverage is reduced for the session rather than recovered by a later
successful scan. The alternative was paying a guaranteed failed transaction on
every scan, and the skip list still reports the narrowing rather than hiding it.

## ADR-0057 — A Fluent theme is inverted, and the token scope is the document element

- Status: Superseded by ADR-0130 (2026-10-09)
- Date: 2026-09-26

### Context

Two independent defects made the task pane look broken in dark mode.

First, `createDefaultTheme()` set only a
`palette`. Fluent v8 decides whether a component paints itself against light or dark
neutrals from `theme.isInverted`; the palette only supplies the values it paints
_with_. A dark palette on a non-inverted theme therefore produces light-bodied
`Dropdown`, `TextField`, `Toggle`, and `MessageBar` controls sitting on a dark page.

Second, the theme class was applied to an inner wrapper `<div>`, while the CSS custom
properties are consumed by `html` and `body`. A wrapper cannot supply variables to its
own ancestors, so `background: var(--tf-bg)` on `body` resolved to nothing and fell
through to the user-agent default of white — the white frame around the content card.
Native `<input>`, `<select>`, and `<textarea>` elements are not Fluent components and
are never painted by the theme object at all.

### Decision

- `createDefaultTheme(dark)` sets `isInverted: dark` and writes the dark palette the
  way Fluent expects an inverted theme to be written: light foregrounds, a
  dark-to-light surface ramp. The page canvas is owned by CSS, not by the palette —
  `IPalette` has no `backgroundColor`, and a shell that paints its own background is
  the only way the area around the card stops falling back to UA white.
- `ThemeProvider` applies the theme class to `document.documentElement`, so `html`
  and `body` resolve the custom properties.
- `color-scheme` is declared per theme, and native form controls are given explicit
  `background-color` and `color`.

### Consequences

Fluent controls and native controls now follow the same theme as the rest of the
page, and the canvas is owned in one place. The dark palette is coupled to Fluent's
inverted-theme conventions, so a future Fluent upgrade that changes the ramp will
need this function revisited; `tests/unit/taskpane/fluentTheme.test.ts` pins the
`isInverted` contract so a regression there is caught immediately.

- Evidence: `fluentTheme.ts`, `theme.tsx`,
  [`taskpane.css`](../src/taskpane/taskpane.css), and
  `tests/unit/taskpane/fluentTheme.test.ts`.

### Amendment (2026-09-27) — the theme object is built once, not per render

`ThemeProvider` called `createDefaultTheme(isDark)` inline in its JSX, so every
render produced a new theme object and handed `FluentThemeProvider` a new
identity. Each new identity invalidates the theme for every Fluent consumer in
the pane, forcing a full restyle of every `Dropdown`, `TextField`, `Toggle`, and
`MessageBar` on every render.

On an idle pane that is waste. Under the scan failure described in the ADR-0056
amendment it was worse: a failing scan emits a new status on every attempt, and
each of those emissions restyled the whole pane. The user-visible symptom was
the task pane locking up during a theme change.

Both themes are now built once with `useMemo` and selected by reference, so the
identity is stable across re-renders that do not change the theme and changes
exactly once when the preference does.

This is deliberately not observable through Fluent's own `useTheme`, which
returns a stable reference even when the provider is handed a new object.
`tests/unit/taskpane/theme.test.tsx` therefore counts calls to
`createDefaultTheme` through a module mock — the construction count is the
property under test, and it is the thing that was actually wrong.

## ADR-0058 — The Stage 18 smoke path is removed, and readiness is decided once

- Status: Accepted
- Date: 2026-09-26
- Affects: `word/`, `reformat/`, `taskpane/`, and the Stage 18 and Phase F documentation
- Amends: ADR-0038 (per-Apply tracked-editing preparation)

### Context

`word/smokeApply.ts` exported `enableSmokeMutations()`, which called
`setStage01Passed(true, capabilities)` directly, bypassing
`prepareTrackedEditing`. Nothing in `src/` imported the component that called it,
so the path was dead — but shipping it meant the user-facing statement "Track
Changes can never be bypassed", made in two places in the UI, was a claim about
the bundle rather than about the running add-in.

Separately, apply readiness was computed in two places that did not agree.
`PendingChanges` computed `canApply` from plan-level gates only and was never
given its own `applyDisabledReason`, so a user on a host without revision support
saw an enabled Apply and only learned otherwise from the refusal message. The
tracked-editing preference also reported "Enabled" before any probe had run: the
flag defaults to on, while `STAGE_01_PASSED` stays false until
`prepareTrackedEditing` probes the real host.

### Decision

1. `SmokePanel`, `smokePlan`, and `smokeApply` are deleted. `setStage01Passed` is
   called from `prepareTrackedEditing` only. The Stage 18 live evidence in
   `docs/manual-verification.md` is retained as a record, not as a tool.
2. Apply readiness is computed once, in the pure `applyReadiness` helper, from
   the same facts the apply gate checks: the preference, the probe result, and
   the change types in the plan. One call feeds both the disabled reason on the
   Apply button and the host-readiness verdict on the governance page.
3. The preference and the readiness are separate concepts. A host that has not
   been probed is `probePending`, not "ready" and not "blocked": Apply still
   works, because it re-probes at the gate, but nothing may be claimed about
   that host yet.

### Consequences

A disabled Apply always carries its reason, computed from the same inputs that
will refuse it. The user learns their host's capability before planning rather
than after clicking. The smoke path can no longer be revived without adding a new
production caller for `setStage01Passed`, which is now a single obvious call site.

- Evidence: [`applyReadiness.ts`](../src/taskpane/settings/applyReadiness.ts),
  [`trackedEditing.ts`](../src/reformat/trackedEditing.ts),
  `PendingChanges.tsx`,
  `tests/unit/taskpane/settings/applyReadiness.test.ts`.

## ADR-0059 — The retired review surfaces are removed, and the batcher is salvaged

- Status: Accepted
- Date: 2026-09-26
- Affects: `ai/review/`, `taskpane/components/`, `taskpane/shell/PaneRouter.tsx`
- Implements: the decision recorded in ADR-0055

### Context

ADR-0055 removed the Phase D and Phase E task-pane entry points, and did so
deliberately: there is one review surface running one engine. What remained was
the engines, their orphaned components (`FullReviewPreflight`, `FullReviewProgress`,
`FullReviewResults`, `AiReviewEntry`, `AiReviewResult`, `AiUnavailable`,
`ConsistencyReviewEntry`), `buildRewritePrompt`, and `navigationController` — all
imported only by their own tests.

`Dashboard.resolvePendingPlan` also still accepted a full-document result and a
spot result, and the call site passed `null` for both. Two of its three branches
were unreachable while reading as live capability.

### Decision

The orphaned components and the two dead `resolvePendingPlan` parameters are
deleted, and the components are deleted rather than kept warm on the theory that
a future review surface will want them.

`ai/review/batcher.ts` is the exception: `partitionReviewBatches` is a working
partitioning primitive that the consistency engine needs for long documents. Its
logic is moved into `analysis/consistency/` rather than imported, because that
module may not reach `ai/` by ADR-0052.

### Consequences

`src/` no longer contains a symbol whose only caller is a test, so coverage
reflects reachable behaviour. A maintainer reading `ai/review/` no longer finds
what looks like a second live review path. The review pipeline that wrapped the
batcher is gone; nothing in the product runs it.

- Evidence: [`PaneRouter.tsx`](../src/taskpane/shell/PaneRouter.tsx),
  `tests/unit/taskpane/pages/PaneRouter.test.ts`.

## ADR-0060 — Provider availability is stated from what the runtime can reach

- Status: Accepted
- Date: 2026-09-26
- Affects: `ai/gateway/`, `taskpane/settings/`, `core/config/`
- Amends: ADR-0049 and ADR-0050 (credential custody)

### Context

Two sources of truth contradicted each other. `ai/gateway/oauthState.ts` resolves
Anthropic to `"oauth"` and OpenAI to `"featureGated"`, while the Provider dropdown
in Settings told the user both were "Deployment-managed. The gateway holds the
credential; the add-in never sees it."

Only one is true, and a user acting on the wrong one is told to expect a
connection flow that does not exist.

### Decision

Provider availability is derived from what the runtime can actually reach, and
the dropdown renders every provider in that set with its reason. A provider that
is not reachable is shown disabled with a sentence explaining why, rather than
offered and failing at request time.

The OAuth state machine stays as pure, unit-tested validation scaffolding for a
future Phase 6 connection surface, but no runtime deployment flag is wired to it
and no UI consumes it. The misleading `ANTHROPIC_OAUTH_ENABLED` env field is
removed until a real connect surface exists. Whether Anthropic OAuth can be
turned on is a credential-custody decision, not a UI decision.

### Consequences

Every option the dropdown offers is one the add-in can use. A user selecting an
unavailable provider learns why in one sentence instead of after a failed
request. Enabling provider OAuth later is a one-flag change plus a connect
surface, not a rewrite.

- Evidence: [`providerComposition.ts`](../src/taskpane/settings/providerComposition.ts),
  [`settingsModel.ts`](../src/taskpane/settings/settingsModel.ts),
  [`oauthState.ts`](../src/ai/gateway/oauthState.ts).

## ADR-0061 — Governance policy is authorable, and takes precedence over learned evidence

- Status: Accepted
- Date: 2026-09-26
- Affects: `core/state/`, `core/domain/`, `changes/`, `taskpane/pages/DeterministicStyle.tsx`
- Implements: Phase 3 of [`implementation-plan.md`](../plans/implementation-plan.md)

### Context

`GovernanceProfile` models `rules`, `terminology`, `scope`, `protection`, and
`editorial`, and `resolveResolvedPolicy` gives them precedence over learned
evidence. But `saveProfileRecord` overwrites only `style`, and no UI could author
any of the rest — so the entire normative half of the policy contract was
permanently at its schema defaults, and "Mandatory / Advisory" in the governance
dashboard was a label derived from a finding's severity rather than a policy a
user had set.

`VersionDiff` already had a governance-diff branch that had never been rendered
with both arguments.

### Decision

Governance policy becomes authorable: rules bind to finding categories so
`autoFix` and `severity` mean something at plan time; scope and protection become
explicit controls; terminology reuses the existing `term: replacement` parser.
Every policy change bumps the version and appends to history, so a `ChangePlan`
cites the exact policy revision it was built under and an older one is refused.

Protection defaults that are safety properties — quoted text, captions, tracked
deletions — require an explicit confirmation to disable, because a protection
preference is a safety downgrade and must read as one.

### Consequences

A governance author can state intent rather than thresholds, and the dashboard
counts reflect authored policy. Making scope editable means a user could narrow
analysis to nothing, so the coverage banner names the excluded set and a test
refuses a scope policy that excludes all body content.

- Evidence: [`GovernanceProfile.ts`](../src/core/domain/GovernanceProfile.ts),
  [`persistence.ts`](../src/core/state/persistence.ts),
  [`ResolvedPolicy.ts`](../src/core/domain/ResolvedPolicy.ts).

## ADR-0062: One live region per pane, with an explicit announcement priority

**Status:** Accepted

**Context.** The Dashboard has three independent message sources: the document
observer reports scan phase and failures, the apply path reports results and
refusals, and the consistency review reports blockers and outcomes. Each rendered
its own `role="status"` element. A scan that completed while an apply refusal
was still on screen updated two live regions in the same tick, and a screen
reader read them in DOM order rather than in the order the events happened. The
plan also found `useAnnouncement` written and unit-tested but never adopted by
any component.

**Decision.** The pane owns exactly one polite live region. Which of the three
messages speaks is decided by `deriveAnnouncement`
(`src/taskpane/state/announcement.ts`), a pure function with a fixed priority:
unreachable host, then scan error, then review blocker, then apply result, then
scan phase. The visible surfaces stay visible as ordinary text. The region is
fed through `useAnnouncement`, so a burst collapses into one sentence, and
re-announcement is suppressed until the sentence actually changes.

**Consequences.**

- The priority order is now testable without rendering anything, which is why it
  lives in a pure module rather than inside the effect.
- A new message source must be added to the priority list rather than given its
  own live region, or the singular-region test fails.
- The review blocker outranks the apply result. The two are not simultaneous in
  practice, and when they are, the thing blocking the current view is the one
  worth speaking.
- `useAnnouncement` is no longer dead code, and its existing tests cover the
  debounce half of the behaviour this ADR describes.

**Rejected.** Leaving the regions per surface and relying on debounce alone. It
fixes the interruption count but not the ordering, and three regions still means
three places for a future change to add a fourth.

## ADR-0063: Incremental scanning narrows the examined scope and retains nothing

**Status:** Accepted

**Context.** `wordParagraphEvents.ts` normalises Word paragraph events,
computing `uniqueLocalIds` and `requiresFullRescan`, and the Dashboard wired the
adapter with a callback that discarded the payload and called
`onDocumentChanged()`. Every triggered scan therefore examined every acquired
node, and the coverage diagnostic hardcoded `incremental: false` with a reason
saying no verified changed-range event existed. The event adapter was wired and
its output thrown away.

**Decision.** Forward the payload. When the host reports a local event with a
complete set of ids, examine only those nodes and say so in the coverage report
— including the exact examined count against the acquired count.

Five cases force a conservative full rescan: an event that could not name every
id, a deletion, a remote edit, an event naming no paragraphs, and an event whose
ids are not present in the freshly acquired document.

**No cross-run retention.** A narrowed run reports only what it re-derived and
carries nothing over from the previous run. Growing one paragraph shifts every
character offset after it, so a finding retained in an untouched paragraph can
point at the wrong sentence while looking entirely normal. Re-anchoring is the
fix, not retention, and re-anchoring is not available here.

**Consequences.**

- Scopes accumulate across a debounce burst rather than replacing one another.
  Two paragraphs edited inside one window both need examining, and keeping only
  the most recent would silently skip the first. A full rescan clears any
  pending narrow scope, so an imprecise event is never narrowed by a precise one
  that arrived earlier in the same burst.
- A narrowed run is visibly partial, which is a behaviour change for anyone who
  reads the coverage banner. That is the point.
- The performance claim is host-dependent and remains ungated by these tests.
  The scope _decision_ is unit tested exhaustively; whether Word actually reports
  complete local ids is a live-host question recorded in
  `docs/manual-verification.md`.

**Deviation from the implementation plan.** The plan proposed retaining findings
from unscanned nodes. That is not implemented, for the offset reason above, and
the deviation is deliberate rather than an omission.

## ADR-0064: Semantic findings are anchored to a verified span, or refused

**Status:** Accepted

**Context.** Every semantic deviation carried `range: { start: 0, end:
text.length }`, `nodeIds: []`, `actionable: false`, and the reason "full-document
semantic deviation has no locally verified target span". The planner could
therefore never produce a change from one, and the `semanticOptIn` toggle could
only ever produce advisory text. That was honest, and it also made the toggle
close to pointless.

**Decision.** Outcome A of the implementation plan. The model must return a
verbatim `anchor` alongside each deviation, and that anchor is resolved against
the acquired nodes by `resolveAnchor`. A unique match produces a finding that is
`actionable`, carries the node id, a document-absolute range, and an exact
`actual`/`expected` pair so the change has a real precondition. The anchor is
required in the response schema rather than optional, because a deviation that
cannot be quoted describes nothing the product could act on.

Three refusals, and each is a way a model can be wrong:

- **Absent.** A quote that is not in the document means the model paraphrased.
  Fuzzy matching is refused, not offered: it produces a finding pointing at a
  sentence that says something else.
- **Ambiguous.** A quote appearing more than once has two possible targets and no
  way to choose, and an edit to the wrong one is a silent corruption.
- **Unaddressable.** A node with no document offset offers nothing to point at.
  A node-relative offset would address whatever text happens to sit there in
  someone else's document.

A refused finding still appears, with the specific reason as its
`advisoryReason`, so the user sees why it cannot be acted on.

**Consequences.**

- An anchored semantic finding is plannable but still AI-sourced and medium-risk,
  so the change still requires approval. Being plannable is not being safe.
- The planner now prefers `finding.expected` over parsing a quoted replacement
  out of the message prose for semantic findings. The suggestion has already been
  verified against a real offset; re-deriving it from prose would discard that
  verification and would fail on any suggestion not phrased as `Use "x" instead
of "y"`. The prose parser remains for unanchored findings.
- `detectSemanticDeviations` now takes the acquired nodes. With none, every finding
  stays advisory, which is the correct answer rather than a crash.
- The prompt states the quoting rule explicitly, including that a deviation the
  model cannot quote is one it should not report.

**Amendment (2026-12-15) — current target mechanism.** ADR-0097 now governs the
live semantic path: the target is the locally captured selection anchor
(`src/word/selectionScope.ts`, `SemanticSelectionAnchor` in
`src/core/domain/SemanticReviewSession.ts`), re-checked against the live
document by the apply preconditions. The model-returned quote resolved by
`resolveAnchor` described above had no production caller after the deviation
and rewrite engines were retired, and the module was deleted in the S08 review
follow-up. The three refusal principles still hold — an absent or mismatched
target, an ambiguous target, and a node with no document offset are refused
rather than guessed — now enforced on the selection anchor and its exact-text
preconditions.

## ADR-0065: Apply writes only the findings the user has reviewed

- **Status**: Accepted (2026-09-28)
- **Context**: `reviewOne()` added a finding id to `reviewedFindingIds` and
  changed nothing else. The plan handed to Apply was the whole auto-previewed
  plan, so Review was decorative: the user could mark three of forty findings
  and Apply would write all forty. Worse, the marking was invisible — the
  pending-changes table did not indicate which rows had been reviewed, so the
  control read as a no-op.
- **Decision**: Apply receives a plan filtered to reviewed findings, and the
  button says so: `Apply {n} reviewed change{s}`. The duplicate "Apply all
  changes" path is removed rather than kept as a shortcut, because a shortcut
  around the review gate is the exact affordance the gate exists to prevent.
- **Consequences**:
  - A finding id cannot be the review key. The observer's scan and the preview
    that builds the plan are separate runs issuing separate UUIDs, so an id
    recorded against one is absent from the other. `reviewKey` is
    `fingerprint@range.start` instead, which both runs compute identically.
  - Offsets are compared exactly, not with the 400-character
    `POSITION_TOLERANCE` that `isIgnoredFinding` uses. The difference is
    deliberate: an ignore should survive the user typing above the finding, but
    a review was given for specific text in a specific plan, and carrying it to
    different text at a different offset is not the same consent.
  - A re-scan invalidates reviews whose text has moved. That is correct — the
    plan it was given for no longer exists — but it means reviewing is work
    that a scan can undo, which is stated on the empty state rather than left
    to be discovered.

## ADR-0066: Coverage completeness is a discovery claim, not a type requirement

- **Status**: Accepted (2026-09-28)
- **Context**: `buildCoverage` defaulted `requiredNodeTypes` to
  `["body", "paragraph/heading"]` and required at least one acquired node of
  each, reporting `Required in-scope node type inaccessible: paragraph/heading`
  otherwise. A document consisting entirely of list items therefore reported
  itself incomplete forever, and because an incomplete plan blocks Apply, the
  document could never be written to. The `body` alternative made it worse: it
  is satisfied by every document, so the check could only ever produce a false
  alarm, never a true one.
- **Decision**: `requiredNodeTypes` defaults to `[]` — callers declare node
  types they specifically need, and nothing is inferred. Completeness is
  instead decided by a shape-independent question: were any in-scope nodes with
  actual text acquired? Zero means the acquisition failed, which is the only
  condition the check can honestly detect.
- **Consequences**:
  - A caller that genuinely needs a node type must now say so. This is the
    honest direction: the previous default asserted a requirement nobody had
    established.
  - The check can no longer detect "we read the document but skipped a
    construct we should have handled". That is a per-rule concern, not a
    coverage one, and is reported by the rule's own diagnostics.
  - Three existing tests encoded the old default. They were retargeted rather
    than deleted, because they were testing real behaviour — the type
    requirement still works when declared.

## ADR-0067: Staleness is not declared while a re-scan is already scheduled

- **Status**: Accepted (2026-09-28)
- **Context**: `scheduleScan()` set `stale = true` on the first change event,
  before the debounce elapsed. With a 300 ms debounce the findings list flashed
  "findings are stale" on essentially every keystroke, then cleared — a banner
  that appears and vanishes faster than it can be read and that described a
  transient state rather than a problem.
- **Decision**: Scheduling a scan does not mark findings stale. Staleness is
  declared only when a refresh genuinely fails, in which case the phase becomes
  `stale` rather than `failed`: the document did not break, the refresh did.
  The debounce is raised to 1200 ms, and the Dashboard no longer overrides it.
- **Consequences**:
  - The banner now means one thing — the findings you are looking at cannot be
    refreshed — instead of two, one of which was self-cancelling.
  - A failed refresh is reported as staleness rather than failure because the
    findings on screen remain valid; they are simply not current. Calling it a
    failure implied the scan had produced nothing.
  - A narrowed incremental scan that cannot plan from its own scope now triggers
    a follow-up full scan. Previously the user could be left with findings from
    a partial scope and no plan, which read as the product having found nothing.

## ADR-0068: Semantic profiles are managed on the tab that edits them

- **Status**: Accepted (2026-09-28)
- **Context**: `selectKindRecordList`, `setActiveSemanticProfile`,
  `createSemanticProfileRecord`, and `removeSemanticProfile` all existed in the
  persistence layer and none had a caller. The Semantic tab could display the
  one profile Learn Style had just created, so there was no way to hold a
  second voice, no way to start from a blank profile, and no way to remove one.
  Learn Style requires a sample passing the quality gate, so a user whose
  document is too short had no route onto the tab at all.
- **Decision**: `SemanticProfilePicker` manages the list on the Semantic tab:
  switch, create empty, delete. Create-empty takes no sample and no provider.
- **Consequences**:
  - The picker holds the record list and the active id as state rather than
    deriving them from the page's one-time state snapshot. Deriving left the
    list showing a deleted profile and still marking the previous one active
    after a switch — telling the user their rewrite matched a voice they had
    just left.
  - Each row's control names its target in the accessible name. Three buttons
    all reading "Use this one" is not a list a screen reader user can navigate.
  - Switching or deleting drops any pending proposal. A rewrite made against
    the previous profile must not survive a switch, and nothing is silently
    re-pointed at a profile the user did not choose.
  - Consent does not gate this. Declining semantic consent withholds sending
    text to a provider; typing a tone into a local field sends nothing, so
    disabling the editor locked out exactly the user who had declined. The
    editor's `disabled` prop was removed.

## ADR-0069: Every refusal names the control that resolves it

- **Status**: Accepted (2026-09-28)
- **Context**: Blockers were explained in prose, or not at all. Apply refused
  by an unreviewed plan rendered as a disabled button with no reason anywhere
  near it. The troubleshooting page answered "what does this host support" and
  could only be consulted if the user had already found it, and its diagnostics
  function was private to it, so no other surface could reuse or contradict it.
- **Decision**: `src/taskpane/troubleshooting/checks.ts` is a pure registry —
  state in, notes out — and every remedy carries a `remedyTarget` naming the
  actual control by its on-screen label and the page it lives on, e.g.
  "Settings → Scanning → Scan automatically as the document changes". Only
  situations that are currently true are returned.
- **Consequences**:
  - A target is a label, not a navigation destination. The pane's destinations
    and the command layer's targets are different unions with no mapping
    between them, and a link landing the user one screen early — where they
    must still find the control — is not better advice than naming it.
  - Returning only true situations is what keeps the one relevant line
    distinguishable on a page people arrive at _because_ something is wrong.
  - Because the registry reads no store, no two surfaces can state a different
    reason for the same blocker. The Dashboard passes the live plan and review
    counts it already holds, rather than the panel re-deriving them.
  - A test pins every remedy label, so renaming a control without updating the
    remedy that points at it fails the build.

## ADR-0070: A manifest change requires re-registration, and the two manifests must agree

- **Status**: Accepted (2026-09-28)
- **Context**: The ribbon tab and context-menu entry were both absent from a
  live Word after being added correctly to both `manifest.json` and
  `manifest.xml`. The likely explanation at the time was a missing LLM
  configuration, which is wrong: both are declared statically and exist whether
  or not a provider is set. The real causes are documented in
  `manual-verification.md` and are properties of Word, not of this repository.
- **Decision**: Record the procedure rather than change the code. `npm run stop`
  then close every Word window then `npm run sideload`, in that order, because
  both npm scripts operate on `manifest.xml` and a background Word process
  holds the old registration.
- **Consequences**:
  - `npm run sideload` reads `manifest.xml`, not the unified `manifest.json`.
    The JSON is the deployment manifest, validated in CI, and a local sideload
    never sees it — so a control added to only one file passes every check in
    this repository and produces a Word that has never heard of it. This is the
    single most likely cause and it fails silently.
  - The semantic ribbon button ships `enabled: false` and is enabled at runtime
    through `Office.ribbon.requestUpdate`, which needs the shared runtime
    (`SharedRuntime`, `RibbonApi`, `ContextMenuApi`, with `CommandsRuntime` at
    `lifetime: "long"`). If any of that is shortened or dropped, the call
    rejects and the button stays greyed out with no error shown — which looks
    identical to a missing tab, and is why the shared-runtime requirement is
    stated explicitly rather than left to the manifest.
  - `probeWordCapabilities` previously checked `Office.contextMenus` and
    `Office.ui.contextMenus`, neither of which exists; the runtime API is
    `Office.contextMenu.requestUpdate`. The probe answered `false` on every
    host and had no test. It now probes the namespace that exists, and
    `supportsRibbonUpdate` was added for the same reason.

## ADR-0078: The semantic rewrite is applied on its own path, sharing only the writer

- Amends: ADR-0005 (one mutation path) and ADR-0065 (Apply writes only reviewed
  findings)
- Status: Accepted (2026-09-28)
- **Context**: The Semantic tab offered one control — hand the proposal to the
  deterministic review gate. That gate resolves a finding against a deterministic
  plan, and a semantic proposal is not in one, so it refused every rewrite with
  "the planner proposes no correction for this finding". The user received a
  paragraph they could neither apply nor refine, and no message naming a control
  that would have worked.
- **Decision**: `src/reformat/semanticApply.ts` builds the single `replaceText`
  change a rewrite is and hands it to the same `applyReviewedPlan` the
  deterministic flow uses. The tab shows the original and the proposal side by
  side, with **Apply revision** and **Regenerate review**. Regenerate re-sends
  the identical prompt and selection — it closes over the same state rather
  than re-reading anything.
- **Consequences**:
  - The review experience is separate; the writer is not. ADR-0005 admits exactly
    one writer, and `taskpane/` may not import `word/revisionAdapter`, so
    sharing `applyReviewedPlan` is a requirement rather than a convenience. What
    is kept apart is the gate, the projection, and the pending-changes section —
    none of which can express a prose rewrite.
  - The change's range and its exact text precondition both come from the
    verified proposal. Recomputing either would discard the anchor check that
    makes an AI-supplied offset safe to use, and the precondition is what stops a
    user who edited the paragraph in between from having the rewrite written into
    whatever now occupies those offsets.
  - The `target` rides inside `range`, not beside it. `ChangeSchema` has no
    top-level `target` field, so a sibling key is not rejected — it is stripped.
    The anchored node would have silently never reached the plan, and the write
    would have fallen back to offsets alone.
  - Apply re-reads the document rather than reusing the hash from when the model
    was asked. The two are separated by however long the user spent reading the
    result, and the precondition is only meaningful against the document as it is
    now.
  - The confirmation outlives the proposal. A successful apply clears the
    proposal, because it described text that no longer exists; the message was
    first rendered inside the proposal card, so clearing it removed the only
    sentence saying the write had happened.
  - A throw is reported as a fault and a refusal as a refusal. Collapsing the two
    is what left the old flow with a button that failed silently.

## ADR-0079: A ribbon command is delivered whenever it is pressed

- Amends: ADR-0063 (incremental scanning narrows scope) and the target list in
  ADR-0071 (the first run reports rather than locks)
- Status: Accepted (2026-09-28)
- **Context**: The task pane read its navigation instruction once, on mount. A
  ribbon or context-menu command pressed while the pane was already open wrote
  its instruction to storage and nothing read it: the button did nothing, with no
  error, and the next mount picked up a stale instruction from whenever the user
  happened to reopen the pane. Separately, the instruction the "Scan Now" command
  wrote named a target the arrival mapping no longer handled, so that command ran
  its scan and opened no page at all.
- **Decision**: `subscribeToTaskpaneTarget` listens for the `storage` event and
  consumes on delivery, and the mount-time consumption and the subscription share
  one `applyArrival`. The target is named `review`, matching the destination the
  header calls Deterministic Review.
- **Consequences**:
  - The commands run in a different document from the task pane, which is
    exactly the case `storage` events exist for: the event fires in the _other_
    same-origin document, so the pane learns of a command without polling. A
    `setInterval` would have been a second thing to keep running and to stop.
  - The listener checks the key, because `storage` fires for every key the other
    document writes.
  - Sharing one `applyArrival` is what stops the two from drifting again. Two
    copies of a mapping is how a renamed destination ended up handled in one and
    not the other, and the failure is silent by construction: an unmatched
    target simply opens nothing.
  - The consumed instruction is still cleared, so a delivered command cannot
    re-fire on the next mount.

## ADR-0085: One navigation guard, owned by the pane, shared by every surface

- Amends: ADR-0064 (semantic findings are anchored to a verified span)
- Status: Accepted (2026-09-28)
- **Context**: `navigationGuard` documented five rules — one attempt in flight,
  one queued and replaceable, the superseded attempt aborted and forbidden from
  claiming the result, a repeated jump coalesced, a replayed attempt id stale —
  and had a full test suite. It had **no callers**. Every finding card called
  `navigateToFinding` itself, so clicking one card and then another started two
  host navigations, and because `office.run` cannot be cancelled whichever
  finished last won: the card that reported "selected" was the one that happened
  to resolve last, not the one the user had most recently asked for.
- **Decision**: `src/taskpane/findingNavigation.ts` owns one guard for the whole
  pane. Every surface — Deterministic Review's findings, Consistency Review's
  results, the Semantic tab's proposal — goes through `goToFinding`.
- **Consequences**:
  - One guard, not one per card. A guard per surface would have left two cards
    on the same page racing each other, which is the original defect.
  - It is module state rather than context, because the guarantee is about a
    host shared between components: a card that unmounts mid-navigation must
    not cancel it, and a card that mounts must not get a guard that knows
    nothing about the attempt already running.
  - The superseded caller is told it was superseded. Reporting success would
    contradict what the pane had just done, and reporting a failure would blame
    the host for a decision the pane made.
  - Two sequential jumps to the _same_ finding are still coalesced, and that is
    the guard working rather than a missing call — the user gains nothing from
    a second selection change to the place they are already at. `reportHostMoved`
    exists so a click elsewhere in the document releases that.

## ADR-0081: A style can be learned from pasted text, attributed as pasted

- Status: Accepted (2026-09-28)
- **Context**: Learn Style read the open document. A document too short to pass
  the sample-quality gate therefore left someone with no way to create a profile
  from their own writing at all: the one control on the tab that could create a
  profile was the one that could not fire. `createSemanticProfileRecord`
  already offered an empty-profile route, but that is an empty profile — the
  user still had no way to get their own measured metrics in.
- **Decision**: The Semantic tab gains a paste box beside Learn Style. It is the
  same `learnStyleDraft` call with a sample from `captureFromText`, so the
  quality gate, the profiler and the provider consent are identical.
- **Consequences**:
  - Pasting is not a way around the quality gate or around consent. The control
    is disabled with an empty box, so the empty case never reaches the gate and
    reports a confusing "sample too short" instead.
  - `CapturedSample["source"]` gained `pasted`, and `captureFromText` now
    defaults to it. The default was `document`, which is a different claim: text
    the user pasted is neither their selection nor the document they have open,
    and the learned profile is attributed to this value in the evidence it
    shows. That is the record of where a profile came from, not a label.
  - The source is a parameter rather than a post-hoc assignment, so a caller
    cannot attribute a sample to a source the function did not read it from.

## ADR-0077: One palette, one exemption, and no rule that reaches into Fluent

- Amends: ADR-0057 (a Fluent theme is inverted; the token scope is the document
  element)
- Status: Accepted (2026-09-28)
- **Context**: Drop boxes and input sections were reported as not following the
  global theme. The palette was never wrong: `taskpane.css` declares a complete
  token set under two theme classes, and `createDefaultTheme` sets
  `isInverted`. Three things had gone wrong around it. `ProfileEditor` had a
  literal `#edebe9` — the light theme's own neutral, pasted in — so its section
  frames stayed light in dark mode. An unscoped `input, select, textarea` rule
  carrying `background-color` also applied to Fluent's own fields, because
  every Fluent component renders a real `<input>` underneath carrying an `ms-`
  class. And two components still held hardcoded colours.
- **Decision**: `npm run lint` rejects any colour literal under
  `src/taskpane/`, with `fluentTheme.ts` exempt because it _defines_ the values
  the tokens carry. The native-control rules are scoped with
  `:not([class*="ms-"])`. `ReformatPanel` and `GovernanceDashboard` are
  deleted rather than restyled.
- **Consequences**:
  - Deleting rather than restyling is the point for the two components. Neither
    had a production importer — `GovernanceDashboard` was reachable only from
    its own test — and both carried hardcoded colours. A theme rule for a
    component no user can reach is a rule with nothing to keep consistent, and
    the fact that nothing rendered them is why nothing looked wrong.
  - `manual-verification.md` previously claimed the inline hex values had
    already been replaced. That claim was false and is now corrected, because a
    verification document asserting something untrue is worse than one with no
    claim.
  - Focus rings deliberately still apply to Fluent's inputs. They are an
    outline rather than a palette, and keyboard focus is not something Fluent
    should be the only owner of.
  - **This does not establish that the rendering is correct.** jsdom cannot
    compute styles, so whether Word paints a Dropdown dark is a manual
    verification step and is recorded as one. What the tests pin is that the
    token sets match, the scoped selectors are present, and the lint rule is
    still scoped to the files it is meant to cover.

## ADR-0076: The semantic tab owns the semantic profile and its measured context

- Amends: ADR-0068 (semantic profiles are managed on the tab that edits them)
- Status: Accepted (2026-09-28)
- **Context**: The deterministic profile editor rendered a read-only **Measured
  style** list of all eight metrics and a read-only **Semantic style** list,
  under its own `<h1>Style Profile</h1>`, directly beneath the page's `<h1>
Deterministic Style Profile</h1>`. Neither list was editable, so the
  deterministic tab looked like it owned a semantic profile and a metrics view
  it could not change. The Semantic tab already owned the semantic editor but
  displayed only four of the eight measured metrics.
- **Decision**: Measured style moves to the Semantic tab, complete — all eight
  metrics, not the four it already showed. The deterministic editor keeps a
  sentence naming where they went, and gives up its own heading; the page owns
  the one `h1`.
- **Consequences**:
  - A move is not a deletion. Removing those blocks from the deterministic tab
    without moving the other four metrics would have left em dash, en dash and
    curly quote frequency and capitalization consistency displayed nowhere —
    numbers the engine still uses and no one could see. A test pins all eight
    by label, so a partial move fails the build.
  - The two surfaces never both showed the same list, so there was no second
    copy to keep in step. That is the reason this was safe to do at all, and
    the reason a test asserting the count matters.
  - Measured values are still _written_ by `learnStyleDraft`, which computes
    them from the sample and stores them on the semantic record the editor
    reads. A blank profile has none, and says "not measured yet" rather than
    printing a zero.
  - `capitalizationConsistency` is a proportion between 0 and 1, not a
    percentage. It needs a formatter of its own: rendering it with the
    integer-rounding used for word counts printed `1` for 96.5%, and the
    per-100-words rates need one decimal or 0.4 reads as none at all.
  - The semantic settings are saved through `saveSemanticProfileRecord`, and
    the rewrite and the ribbon command both read that same record, so an edit
    is the input the engine reasons about. A write to the deterministic record
    under the same id would leave the two namespaces silently divergent.

## ADR-0074: A protection exclusion is not an acquisition failure

- Amends: ADR-0066 (coverage completeness is a discovery claim) and
  ADR-0065 (Apply writes only reviewed findings)
- Status: Accepted (2026-09-28)
- **Context**: Apply was permanently unavailable, with
  `Coverage is incomplete; apply is blocked` and
  `Unprocessed: No in-scope document content was acquired` — on a document the
  pane was visibly reading, since the findings list beside it was full.
  `buildCoverage` asked whether any node was both in scope and non-empty.
  `analysisAcquisition` sets `includedInGovernance: false` on any paragraph
  containing a double-quoted span, so a document that discusses quotations — a
  style guide, an editorial memo, anything about typography — has every
  paragraph protected, no in-scope content exists, and a policy setting was
  reported as a read that never happened. `complete` is derived from
  `unprocessed` and it gates Apply, so the misclassification denied the one
  action the product exists to offer.
- **Decision**: `complete` reflects _acquisition_, not governance eligibility.
  An `unprocessed` gap is raised only when no content was acquired at all. A
  document whose every paragraph is protected is reported as `protectedOnly`,
  which is complete and carries its exclusions with their reasons in
  `excluded`, exactly as before.
- **Consequences**:
  - A document nothing was read from is still incomplete and still refused. The
    two states remain distinguishable, and the distinction is the fix: one means
    "we read nothing" and the other means "we read it and excluded it".
  - The plan such a document produces is legitimately empty. An empty plan
    beside a refusal read as two contradictory answers to the same question, so
    the refusal is the part that had to go.
  - A caller that genuinely needs in-scope content can still ask for it, through
    the existing `requiredNodeTypes` option, which is opt-in precisely because
    the unconditional version of this question is the bug.

## ADR-0075: The preview plans against probed capabilities, never a fallback

- Amends: ADR-0056 (acquisition is gated on probed capabilities)
- Status: Accepted (2026-09-28)
- **Context**: The auto-preview called `reformatDocument` with no
  `capabilities`, so the orchestrator used `FALLBACK_CAPABILITIES` — every flag
  false. The resulting report listed `styles, styleBuiltin, isListItem,
listItem, alignment, lineSpacing, spaceAfter, spaceBefore, font` as
  unsupported for a Word host serving every one of them. The pane was asserting
  its own ignorance as the host's, in the document shown to the user as
  diagnostics. A second copy of the same claim had already been hand-written at
  the other call site.
- **Decision**: `toAnalysisCapabilities` narrows the probe result to the shape
  acquisition consumes, and the preview passes it. Before the probe answers,
  one shared `UNPROBED_CAPABILITIES` constant stands in for all of them — every
  flag false, because nothing has been probed and no capability may be claimed.
- **Consequences**:
  - A preview built before the probe resolves is provisional. It does not claim
    the document's preview hash, so the corrected plan is built when the probe
    lands. Claiming the hash would have made the fallback permanent rather than
    momentary, through the same guard that prevents needless replanning.
  - The narrowing drops `supportsRibbonUpdate`, which is a ribbon concern with
    no meaning to acquisition. Declaring the drop is the point: adding a
    capability is a deliberate act in two places rather than an accident in one.
  - The consistency report referenced its own hand-maintained copy of the
    coverage schema. It now references `CoverageReportSchema` directly. Two
    copies of a schema that gates Apply is the wrong shape — the first field
    added to one and not the other is silently dropped on the way through the
    report, and the report is what the gate reads.

## ADR-0071: The first run reports; it does not lock

- Amends: ADR-0069 (every refusal names the control that resolves it)
- Status: Accepted (2026-09-28)
- **Context**: `Dashboard` returned a `NoProfileSetup` component when no
  deterministic profile existed. Its `navigate` collapsed every destination
  except Settings, Troubleshooting, and home back to home — where home _was_ the
  profile editor. The header's other items were therefore rendered and inert,
  so a user could not read the AI consent, change the theme, or inspect
  Troubleshooting before committing to anything. A user whose document was too
  short for Learn Style's quality gate had no route to the blank profile that
  would have unblocked them, because the editor they were stranded on was
  Learn Style's. The prerequisite is real; enforcing it by making half the
  application unreachable is not a way to communicate it.
- **Decision**: The app shell renders with or without a profile. `Home` is a
  page of its own that states what is outstanding and what each item currently
  prevents, and links to the control that resolves it. The prerequisite is
  unchanged: scanning and applying still need a deterministic profile, and the
  surfaces that need one say so. The setup state is computed by a pure
  `src/taskpane/setupStatus.ts` so the checklist cannot drift from the store.
- **Consequences**:
  - Every warning is phrased as what is _unavailable_, never as what will
    become available. A warning that promises a capability is a capability grant
    the page cannot make, and the real gates still decide.
  - `Home` and the findings list were one destination called `home`. They are
    now `landing` and `review`, because a single destination could only show
    one of them and the first run could only show the other.
  - Absence of an LLM provider never blocks deterministic work. A checklist
    that implied it did would send users to configure a provider they do not
    need in order to fix a deterministic profile.
  - Leaving the profile editor with no profile returns to the checklist. It
    cannot be handled by re-resolving the profile alone: that sets the state to
    the value it already holds, React bails out of the re-render, and the user
    is left on the editor with only the header to escape by — the same lockout
    arriving through the back button.

## ADR-0072: Review and ignore are different identities for the same finding

- Amends: ADR-0065 (Apply writes only the findings the user has reviewed)
- Status: Accepted (2026-09-28)
- **Context**: Both concepts keyed on `findingId` and, at the store, on a
  fingerprint. Three defects followed. Reviewing a finding in one scan did not
  admit its change in the next, because a re-scan issues new ids — so the user
  had to press Re-scan and click again, which is why re-scan felt mandatory. The
  projection resolved a change by looking it up with `findingId` in a map it had
  built by identity, so every review reported "no change" for a finding that had
  one. And ignoring a reviewed item did not simply remove it: the ignore list was
  pruned by fingerprint, so ignoring one finding cleared the ignore entries of
  every _other_ occurrence of the same rule, which is what made a second ignore
  appear to resurrect the first.
- **Decision**: `src/taskpane/occurrenceIdentity.ts` owns two identities. Review
  identity is exact — fingerprint, node ids, and both range bounds — because a
  review is a decision about one span. Ignore identity is the fingerprint and
  node ids with a 400-character relocation tolerance, because an ignore is a
  decision about a recurring problem surviving edits above it. Ignored entries
  additionally carry an occurrence key so two occurrences of the same rule in
  one paragraph are separate rows with separate Restore actions.
- **Consequences**:
  - A review does not survive the document moving the finding, and that is
    deliberate: a reviewed span that is now elsewhere is not the span the user
    approved. Stale reviews are pruned against the live identities.
  - The gate and the projection resolve through the same identity, so a finding
    cannot be admitted by one and refused by the other.
  - `reviewedPlan` returns a discriminated union rather than a plan or `null`,
    which makes the previous `?? fullPlan` fallback inexpressible. Falling back to
    the whole plan is exactly how an unreviewed change reached Pending Changes.
  - Reviews live in the store, not in component state mirrored into
    `localStorage`. The write bypassed `saveState` and so never notified
    subscribers, and the pane re-rendered only when something else changed.
  - Once a finding is reviewed its Ignore control is disabled. The two decisions
    are contradictory, and the store would otherwise have to resolve the
    contradiction on the user's behalf.

## ADR-0073: The two manifests need not agree, and that is a recorded deviation

- Amends: ADR-0053 (manifest validation reads the published schema) and
  ADR-0070 (a manifest change requires re-registration)
- Status: Accepted (2026-09-28)
- **Context**: ADR-0070 records that a control added to only one manifest passes
  every check in this repository and produces a Word that has never heard of it.
  `scripts/validate-manifest.mjs` compares the JSON against the XML today, which
  is the correct check, but the naming surfaces have been drifting: the
  "Deterministic Review" rename touches group labels and supertips in both
  files, and a label is exactly the kind of string that gets updated in the file
  a developer happens to have open.
- **Decision**: Every naming change is applied to both files, and the parity
  check stays. The finding is recorded here rather than left as an open
  question so that a future divergence is read as a regression against a stated
  decision rather than as a discovered oversight.
- **Consequences**:
  - `npm run validate` is the gate. A rename that reaches one manifest and not
    the other fails the build.
  - This does not fix the underlying hazard that a manifest change requires
    re-registration before Word will show it. That remains a Word-side property
    documented in `manual-verification.md` under ADR-0070.

## ADR-0080: The sideloadable manifest is checked against the host's rules, not only for internal consistency

- **Status**: Accepted
- **Context**: Sideloading stopped working and reported only "This add-in is no
  longer available" — a dialog naming no file and no field, which reads as a
  broken procedure. The procedure was correct. Two separate defects in
  `manifest.xml` each made Word reject the entire manifest at registration, and
  neither was visible to any check in this repository.

  The first, from commit `c240784`, replaced `ToneForge.GovernanceGroupLabel`
  with `ToneForge.DeterministicReviewGroupLabel` — 39 characters against
  Microsoft's 32-character cap on a `resid` and the resource `id` it resolves
  to. The second, from commit `8a4878f`, declared a context-menu
  `<Control id="ToneForgeSemanticContextControl">` with no `xsi:type`, which is
  required (`Button`, `Menu`, or `MobileButton`).

  The second is the one that kept the add-in broken after the first was fixed.
  Its significance is disproportionate to its size: Word does not fail that one
  control, it fails to parse the manifest and refuses the whole add-in, so every
  ribbon control disappeared at once. A fault introduced to add a context-menu
  entry removed the entire ribbon.

  Nothing caught either one. ADR-0073's parity check compares the two manifests
  against each other, and both were edited together, so it passed on both
  changes. The published v1.30 schema validation covers `manifest.json` — the
  deployment manifest — while every `sideload` and `start:*` script reads
  `manifest.xml`, which nothing schema-validated. `npm run verify` stayed green
  throughout.

- **Decision**:
  - A resource id is an internal identifier with a hard host limit, and a
    user-visible label is free text. The two are never the same string; the
    label lives in `DefaultValue` and the id stays short.
  - `scripts/validate-manifest.mjs` now checks the XML manifest against host
    rules rather than only against itself: `validateResourceIdLength` rejects
    any `resid` or `bt:*` resource `id` over 32 characters, and
    `validateControlType` rejects any `Control` missing `xsi:type`. Both run in
    `validateManifests`, not inside `validateXmlFallback`, because a caller
    supplying XML directly bypasses that function — the first draft of the
    length guard was placed there and its own test proved the point by failing.
  - No equivalent guards are added for `manifest.json`. Its identifiers and
    required properties are schema-validated against the published v1.30
    schema, so duplicating them would be a second thing to keep correct. The
    XML manifest is the unvalidated one; that is where the checks belong.
- **Consequences**:
  - Word's diagnostic is the authority on what Word will accept, and it is
    readable: `%LOCALAPPDATA%\Temp\OfficeAddins.log.txt` recorded
    "Add-in manifest parsing encountered an unexpected child node, Line=266,
    CharPosition=16" while the user saw a dialog naming nothing. That log is
    now the documented second step in `docs/onboarding.md`, after
    `npm run validate` and before a cache clear, because it converts a guess
    into a line number.
  - A manifest defect is total, not partial. One bad element removes every
    command, so a symptom reported as "the context menu is missing" is a
    manifest-wide failure wearing a local costume. The remedy for a missing
    control is to validate the manifest, not to re-declare the control.
  - Parity between the manifests, from ADR-0073, is necessary and not
    sufficient. Two files agreeing they are internally consistent says nothing
    about whether a host will load them, and only one of the two is
    schema-checked at all.
  - The two checks encode specific limits, not a general schema. The next host
    rule to be exceeded will still reach the log before it reaches this
    repository; the log is the feedback channel, and adding a check is the
    response.

## ADR-0082: A ribbon UI element id is unique across the surface, and the check is in the repository

- Amends: ADR-0080 (the sideloadable manifest is checked against the host's
  rules, not only for internal consistency)
- Status: Accepted (2026-09-30)
- **Context**: Development sideloading stopped working again, with the same
  dialog as ADR-0080 — "This add-in is no longer available" — and `npm run
validate` green throughout. The procedure was correct and had been run. This
  time the Office runtime log named the cause directly:

  ```text
  Unexpected  Duplicate UI element id specified
              SolutionId:96df86d6-...  Control Type:Button  id:ToneForgeProfile
  ```

  Word requires every tab, group, and control id on a ribbon surface to be
  unique, and a repeat makes it reject the _entire_ manifest. `manifest.xml`
  declared `<Group id="ToneForgeProfile">` and, inside it,
  `<Control xsi:type="Button" id="ToneForgeProfile">`. Every other group in the
  file ends in `Group` — `ToneForgeGroup`, `ToneForgeGovernanceGroup`,
  `ToneForgeAIReviewGroup`, `ToneForgeChangesGroup` — and this one did not, so the
  group had been renamed at some point to match its label and taken a name a
  control already held.

  ADR-0080's two checks could not see it, and neither can the parity check from
  ADR-0073: both manifests were edited together, so they agreed on a manifest
  the host would not load. The unified JSON manifest is schema-validated and the
  XML fallback is not, exactly as ADR-0080 recorded — and the published schema
  does not express ribbon-wide id uniqueness either, since that is a host rule
  rather than a structural one.

- **Decision**:
  - The group is renamed `ToneForgeProfileGroup` in both manifests, and
    `SEMANTIC_RIBBON_GROUP` in `src/commands/ribbonState.ts` moves with it. The
    group and the control keep their distinct identities; the collision was
    never a reason to rename the control, which is the id the semantic ribbon
    update addresses and which appears in `ribbonState.ts`, the tests, and the
    host.
  - `scripts/validate-manifest.mjs` gains `validateUniqueUiElementIds`, which
    rejects any `Tab`, `Group`, or `Control` id used more than once inside the
    `ToneForge` ribbon, naming the pair of element kinds. It runs in
    `validateManifests` alongside ADR-0080's checks, for the same reason: a
    check that only runs on one of the two entry points is a check the suite
    cannot exercise.
  - The scan is bounded to the ribbon tab and covers ribbon ids only. Resource
    ids (`Icon.32x32`, `Taskpane.Url`) are a different namespace with a
    different rule — the 32-character cap, already enforced by
    `validateResourceIdLength` — and a name shared between the two namespaces is
    legal.
  - A second test reads the real `manifest.xml` and asserts every ribbon id is
    unique, so the assertion does not depend on the validator being correct.
- **Consequences**:
  - ADR-0080's closing note predicted this: the next host rule to be exceeded
    would reach the log before it reached this repository, and adding a check is
    the response. That is now twice true, and the pattern is the procedure worth
    keeping — read `%LOCALAPPDATA%\Temp\OfficeAddins.log.txt` before clearing a
    cache or re-running a sideload, because it converts a guess into a line.
  - A manifest defect is total. Every ribbon control vanished over one repeated
    id, which is why a symptom reported as "the add-in does not load" is a
    manifest fault until the log says otherwise.
  - The duplicate ADR-0080 (this entry is 0082; two entries carried 0080) was
    resolved in this pass: the navigation-guard entry was renumbered to
    **ADR-0085**, because ADR-0082 amends _this_ entry by number and a renumber
    of the manifest entry would have broken that reference. It did not
    affect this defect, but a decision log with two different decisions under one
    number is the same class of problem as two UI elements under one id: the
    reference no longer identifies one thing.
  - The check encodes one specific host rule, not a general schema. Group and
    control ids are in separate namespaces per Microsoft for _some_ surfaces, so
    this is deliberately scoped to the `ToneForge` tab rather than applied
    across every manifest the tool might read.

## ADR-0083: Agent governance lives in `.cline` and `.roo`, and neither is allowed to drift

- Amends: ADR-0031 (additive layering) and the Stage 03 scope in
  [`ROADMAP.md`](../ROADMAP.md)
- Amended by: ADR-0171 (`.cline/skills` removed; `.claude` added; no parity between tools)
- Status: Accepted (2026-09-30)
- **Context**: The repository shipped Stage 03 with a single governance file
  (`.cline/rules/toneforge.md`) and four skills under `.roo/skills/`. Nothing was
  wrong with the arrangement, and nothing in it was enforced either: Cline has no
  skills, so a Cline user got four Zoo rules and no Cline skills at all.

  Auditing the `.roo` content against the code found it had drifted badly, and
  the drift was not cosmetic:

  - **Credentials were described wrongly.** The rules stated that API keys "are
    stored only in `Office.roamingSettings`". ADR-0049 removed that mode
    entirely, and `ProviderConnection` now has no field capable of holding a
    secret, with a test reflecting over the schema to keep it that way. A rule
    that tells an assistant keys live in `roamingSettings` is a rule that invites
    the exact regression ADR-0049 was written to prevent.
  - **The module map described a repository that does not exist.**
    `src/analysis/`, `src/rules/`, `src/formatting/`, `src/changes/`, and
    `src/reformat/` were all listed as "planned" and "do not create early". All
    are implemented. `src/ui/` was listed and never existed.
  - **The state version was six releases out of date** — v1 against a real v13.
  - **The apply path was stale**: `STAGE_01_PASSED` framed as the gate, with the
    Stage 18 smoke helpers still described as usable. ADR-0058 deleted them
    because they made the user-facing claim "Track Changes can never be
    bypassed" untrue.
  - **The deterministic-first exception was absent entirely.** ADR-0052 makes
    `src/analysis/consistency/` the single sanctioned non-deterministic engine.
    No rule or skill mentioned it, so nothing warned an assistant away from
    treating a second one as ordinary.

  The failure mode is the interesting part. Stale governance is worse than none,
  because it is read as current and confidently acted on. Nothing in the
  verification graph would have caught any of it: `skills:validate` checked
  frontmatter and that referenced paths existed, and every stale claim above
  pointed at a file that does exist.

- **Decision**:
  1. `.cline/skills/` holds six skills — `toneforge-scaffold`,
     `toneforge-architecture`, `toneforge-officejs`, `toneforge-llm`,
     `toneforge-testing`, and `toneforge-consistency`. The two new ones cover
     module boundaries and the C1–C10 engine, neither of which any skill
     described.
  2. `.cline/rules/` holds an always-on `toneforge.md` plus seven path-scoped
     rules using Cline's `paths:` frontmatter, so a rule loads when the matching
     files are in context rather than on every request.
  3. `.roo/skills/` and `.roo/rules/` are **kept and corrected**, not deleted.
     Two assistants are in use here, and deleting one tool's governance to save
     duplication would push whoever uses it back to unmanaged work.
  4. `scripts/validate-skills.mjs` now validates both roots, each against its own
     expected skill set, and a missing reference is a failure with no
     planned-path allowance. Every module these skills reference is implemented,
     so a skill pointing at a directory that was never built is a defect rather
     than a forward-looking note.
  5. Skills state what has _not_ been verified — the open host gate, the
     uncalibrated consistency checks, the model never having run — so a reader
     cannot mistake a typed contract for an integration.
- **Consequences**:
  - Correctness first: the credential claim in rule 3 is the one that mattered
    most. It is now stated as what the code does — OpenRouter's key lives in
    component state, is submitted once, and is dropped when the request settles,
    with the credential held by the **local development gateway's memory** and
    never by the add-in.
  - Two sets will drift again unless both are checked, which is why the
    validator covers both roots rather than just one.
  - The graph does not prove the guidance is _correct_, only that it is
    well-formed and that its references resolve. Governance files are prose, and
    a prose claim about code can rot the moment the code changes. The Cline and
    Roo sets are now corrected against a 2026-09-30 reading of the repository;
    a later change to `ProviderConnection`, the apply path, or the state version
    must update them in the same commit or it re-creates this defect.
  - The duplicate ADR-0080 was resolved by renumbering the navigation-guard entry
    to ADR-0085, as ADR-0082 recorded. The manifest entry kept the number
    because ADR-0082 amends it.
- **Evidence**: `.cline/skills/`, `.cline/rules/`, `.roo/skills/`,
  `.roo/rules/`, `scripts/validate-skills.mjs`, `npm run skills:validate`, and
  `docs/stages/03-cline-governance.md`.

## ADR-0084: A property name the host does not have is a compile error, and the flow controls are left unread

- Amends: ADR-0056 (analysis acquisition is gated on probed capabilities and
  degrades to text) — its guard covers properties whose absence the host
  declares, and says nothing about a name the host has never heard of
- Status: Accepted (2026-09-30)
- **Context**: Analysis acquisition asks Word for a paragraph's properties with
  `load([...])`. Word does not decline the one name it cannot serve — it rejects
  the entire call with a generic `GeneralException`, so a single bad name costs
  every other property in the same request. That is why
  `planAcquisitionLoads` builds its request from the capability probe rather
  than from the shape of the API we wish existed.

  That guard only covers properties whose _absence the host declares_. It cannot
  cover a name the host has never heard of, and two of those have shipped:

  - `keepNext`, `keepLines` and `pageBreakBefore` were requested from
    `Word.Paragraph`, which has none of them. They are properties of
    `Word.ParagraphFormat`.
  - `21ce84d` replaced those three with a request for `paragraphFormat` on the
    paragraph, on the premise that this was the way to reach
    `Word.ParagraphFormat`. It is not. Microsoft's `Word.Paragraph` reference
    lists no such member, and `Word.ParagraphFormat` names only
    `Word.ConditionalStyle` and `Word.Style` as its users. The commit moved the
    defect up one level rather than removing it.

  Nothing caught either. `tsc` passed, because acquisition typed its paragraph
  double locally with `load?: (properties: string | string[]) => unknown`, so
  every name was a valid `string`. `src/types/office.d.ts` is a hand-rolled
  subset — `interface Paragraph` declares four members — so it is not an
  authority either. And the host doubles in `tests/setup.ts` and
  `analysisAcquisitionDegradedScope.test.ts` serve whatever name they are asked
  for; the degraded-scope double modelled _"throws if you read what you did not
  load"_ but not _"rejects a name I do not have"_.

  The consequence was silent. A rejected transaction triggers the in-session
  text-only fallback, so the scan still completed and still produced findings —
  without indentation, spacing or alignment, which is a formatting-coverage loss
  the coverage report cannot distinguish from a paragraph that happens to match.

- **Decision**:
  1. `LOADABLE_PARAGRAPH_PROPERTIES` in `src/word/analysisAcquisition.ts` is the
     single declared list, typed `as const` so `ParagraphProperty` is a union.
     `CAPABILITY_PROPERTY_GROUPS`, `readPlanned` and
     `AcquisitionLoadPlan.paragraphProperties` all take that type. Adding a name
     Word does not have is a compile error.
  2. The list is annotated with the reference it is derived from, because a
     declared list can only say a name is _absent_, never that it is _wrong_.
  3. `analysisAcquisitionDegradedScope.test.ts` carries an **independent** copy
     of the property list and its host double now rejects any request outside it,
     with `GeneralException`, independently of the `ItemNotFound` path. The two
     lists are compared by a test, so a name added to one and not the other
     fails the suite. This is the check that survives the case the compiler
     cannot: someone who adds a plausible name to both the module's list and its
     own tests.
  4. `tests/setup.ts` keeps `paragraphFormat` on the **Range** double, where it
     is real and `revisionAdapter` uses it, with a comment recording that the
     same name on a paragraph is not, and why.
  5. The flow controls are not examined. `keepNext`, `keepLines` and
     `pageBreakBefore` are `null` in the DTO, the answer "not read", and the
     analyzer skips a comparison it has no evidence for.
- **Consequences**:
  - Spec §6's `ParagraphStandard` compares style name, font, alignment, spacing
    and indentation, and does **not** compare pagination, on every host. The
    profile fields `keepWithNext`, `keepLinesTogether` and `pageBreakBefore`
    remain editable and remain in the diff, and are compared against `null`.
    That gap is real and is recorded rather than papered over; closing it
    requires an API that can serve those values, and until one exists a request
    for them costs the whole paragraph-format family on a real host.
  - The two lists must be edited together, which is the intent. It is a
    deliberate second statement of the same fact, not a duplicate to be
    deduplicated: one copy cannot check itself.
  - **This is not verified against a Word host.** The argument that the old
    request was rejected comes from Microsoft's published API reference, not from
    an observed failure, and the new checks are assertions about the test double
    rather than about Word. `npm run host:matrix` reports 0 fully passing hosts
    and `word-host-evidence` remains open. A real Desktop Word scan is what would
    confirm that the paragraph-format family now survives, and until one runs
    this ADR records a documented limitation, not a verified fix (ADR-0051).
  - `src/types/office.d.ts` remains a loose subset. Making it an authority for
    property names is a separate piece of work and was deliberately not folded
    in here.
- **Evidence**: `src/word/analysisAcquisition.ts`,
  `tests/unit/word/analysisAcquisitionDegradedScope.test.ts`,
  `tests/unit/word/analysisAcquisitionLoads.test.ts`, `tests/setup.ts`, commits
  `21ce84d` and `04a888a`, and
  <https://learn.microsoft.com/javascript/api/word/word.paragraph>.

## ADR-0086: A structural scope is read, counted, and reported from the same load plan

- Amends: ADR-0084 (a property name the host does not have is a compile error) —
  its `LOADABLE_*` tuples covered paragraphs only, and the structural families
  were being read with no equivalent declaration
- Status: Accepted (2026-10-01)
- **Context**: The table, section and header/footer scopes (spec §8.3–§8.5) had
  been read for some time and used for nothing. Acquisition loaded
  `body.tables` and `document.sections`, the load plan tracked both, and
  `buildFormatting` produced neither DTO — so the analyzer's `checkTableFormatting`,
  `checkHeaderFooterFormatting` and `checkPageSetup` compared empty arrays on every
  scan and the registry's three `formatting/*` rules were declared with a body that
  could never fire.

  Three defects sat underneath that, and each would have survived a test written
  against the same fixture:

  1. `planAcquisitionLoads` was never passed `policy.scope`.
     `includeTables`, `includeSections` and `includeHeadersFooters` were read by
     nobody, so every scan requested all three structural scopes whatever the
     governance author had switched off. A scope policy that cannot stop a read is
     not a scope policy.
  2. The `footers` entry of `STRUCTURAL_SCOPES` carried neither a `policyFlag` nor
     the `requiresSections` dependency its sibling `headers` entry carried. It
     therefore re-enabled the whole collection on a host whose sections were
     unreadable and under a policy that had switched headers off.
  3. `acquisition.unsupported` named `tables`, `headers`, `footers` and `sections`
     unconditionally, from a constant. A scan that read every table in the
     document reported that it had read none, and coverage refused to call it
     complete on the strength of a gap that had been closed.

- **Decision**:
  1. `LOADABLE_TABLE_PROPERTIES` and `PAGE_SETUP_PROPERTIES` are `as const`
     tuples in `analysisAcquisition.ts`, for ADR-0084's reason: a load of a name
     Word does not have is refused with a generic exception that costs the whole
     request.
  2. `Section.pageSetup` (WordApiDesktop 1.3) is read in **its own guarded
     transaction**, never in the shared body/section load. `Section` and
     `SectionCollection` are WordApi 1.1, so naming a desktop-only nested object in
     the shared load gets the _entire_ request refused on Word on the web — taking
     the body text, the paragraphs and the styles with it. The refusal is
     remembered per capability set, so the observer does not pay a failed
     transaction per keystroke.
  3. Every structural object the scan reads becomes a `DocumentNode`
     (`table`, `section`, `header`, `footer`), because `coverage.ts` counts what
     was _examined_ by looking for nodes of those types. Without them a scan that
     read every table reported `tablesExamined: 0`, which reads as "this document
     has no tables" — the false-compliance claim §9 exists to prevent, produced by
     a count rather than by any decision. Each is `editable: false` and
     `includedInGovernance: true`: the object _is_ examined, it is simply not
     something this pass may change, because `revisionAdapter` refuses table,
     section and header/footer mutation (spec §8.3).
  4. `acquisition.unsupported` is derived from `plan.skipped` plus a named
     `NEVER_ACQUIRED_SCOPES` constant for the families this pass never attempts
     (fields, content controls, shapes, text boxes, footnotes, comments). The
     second list is constant because spec §8.6 requires those scopes to be
     _explicitly excluded_ rather than silently unexamined.
  5. Table `headerRow` and `cellStyleName` are reported as `null` — "not read" —
     because `Word.TableLoadOptions` has neither. `columnCount` is derived from
     `values`, the only evidence of width on that load-options list. A field the
     API cannot serve is `null`, not a guess, so the analyzer skips the comparison
     rather than inventing a value.
- **Consequences**:
  - Every header/footer slot of every section is read — three slots × two kinds —
    because `required` in the profile is a claim about whether a header _is_, and
    the only evidence Word serves for a header that does not exist is a blank
    body. Reading only `Primary` would leave the first-page and even-page slots
    permanently unreported, which is the same false-compliance claim as reading
    none.
  - `ScopePolicySchema` gains `includeSections`, defaulted. A defaulted field means
    no migration, which is how the spec's "no back-migration" answer is honoured
    by construction rather than by a migration step.
  - `DocumentNodeSchema` gains `section`. `header` and `footer` already existed,
    and `coverage.ts` sums them: Word's model distinguishes them and the scope
    policy does not, so a merged `headerFooter` type would have made the count a
    count of one type while every acquisition emitted two.
  - `CoverageReport.acquisition.unsupported` grows a permanently non-empty tail.
    That is the point: it is the difference between "this document has no
    shapes" and "we do not read shapes".
  - **This is not verified against a Word host.** Every property name here was
    read from Microsoft's published API reference rather than from an observed
    Word response, and the header/footer and page-setup paths in particular have
    never run against a real document. `npm run host:matrix` reports 0 fully
    passing hosts and `word-host-evidence` remains open. Until a Desktop Word scan
    runs, this ADR records a documented limitation, not a verified capability
    (ADR-0051).
- **Evidence**: `src/word/analysisAcquisition.ts`,
  `src/core/domain/DocumentSnapshot.ts`,
  `src/word/capabilityProbe.ts`,
  `tests/unit/word/analysisAcquisitionStructuralScopes.test.ts`,
  `tests/unit/formatting/analyzer.test.ts`,
  <https://learn.microsoft.com/javascript/api/word/word.interfaces.tableloadoptions>
  and
  <https://learn.microsoft.com/javascript/api/word/word.interfaces.pagesetuploadoptions>.

## ADR-0087: Compliance is gated on what the author made mandatory, not on every scope the policy asked for

- Amends: ADR-0056 (analysis acquisition is gated on probed capabilities and
  degrades to text) — a host gap was treated as a reason to refuse Apply
- Status: Accepted (2026-10-01)
- **Context**: `DeterministicCoverage.complete` meant "every requested scope was
  examined", and every requested-but-unexamined scope became a blocker.

  The consequence was that a document with no tables, scanned on a host that
  cannot read them, reported "Incomplete" and refused Apply — with a blocker
  naming a host limitation the user cannot change. The only thing a user could
  learn from the word was to ignore it, and a genuinely partial scan then read as
  a clean document. That is precisely the failure spec §9 and §27 gate 12 exist to
  prevent, produced by the mechanism that was supposed to prevent it.

  The two are genuinely different facts. "We looked and there is nothing wrong"
  and "we could not look" must not share a verdict, and neither must "you asked
  for this" and "you insisted on this".

- **Decision**:
  1. `ScopePolicySchema` gains `mandatoryScopes`, a closed `ScopeKind` list
     defaulting to `["body", "headings"]`. It is a closed list rather than free
     strings because an unrecognised entry would silently never match a scope —
     the §11 "a setting that changes nothing" failure in a new place.
  2. `complete` is "no mandatory scope is missing, and this run saw the whole
     document": a mandatory blocker, a narrowed node set, or a caller-declared
     incremental run each make it false, for a reason the blocker list states in
     the user's terms. It is **not** "every requested scope was examined".
  3. Every requested-but-unexamined scope is still recorded — as a blocker when
     mandatory, and in `excludedScopes` when not. A limitation the report names is
     a limitation the reader can act on; a limitation that silently failed to
     affect the verdict is the false-compliance claim.
  4. `body` is mandatory unconditionally and `coverage.ts` adds it itself. A run
     that examined part of the body cannot speak for the document, and a policy
     that chose otherwise would be a setting that disables the one guarantee the
     coverage report exists to make.
  5. `CoverageBanner` reads the deterministic projection rather than the shared
     `CoverageReport`, because the latter answers "did acquisition read
     everything" and the question the reader asks is "did the review examine
     everything". A body-only scan with a perfect acquisition read as `Complete`
     before. It reports **"Unknown"** when only the shared report arrived, rather
     than picking one of the two answers it cannot support.
  6. The remedy a blocker offers is a **re-scan**, not a filter to the findings.
     The plan calls this action "Review in findings"; a mandatory scope that was
     not examined has, by definition, no findings behind it, so a button that
     navigated there would do nothing and leave the blocker in place.
- **Consequences**:
  - `GovernancePolicySection` gains a "Must be checked before Apply" group, and
    a checkbox for a scope the policy has excluded is disabled rather than
    silently accepted — it would be asking for an examination of content the same
    policy says to ignore.
  - Apply no longer refuses on a host capability gap unless the author asked for
    that scope. That is a real reduction in gate strength, and it is the
    deliberate trade: a gate that fires on something the user cannot fix is a gate
    users learn to route around.
  - `includeTables` and `includeSections` still default to `true` while the
    capabilities default to `false`, so a default profile **does** request scopes a
    default host cannot serve. That combination is safe under this ADR precisely
    because those scopes are not mandatory by default — and it would not be safe
    if they were.
- **Evidence**: `src/analysis/deterministic/coverage.ts`,
  `src/core/domain/GovernanceProfile.ts`,
  `src/taskpane/components/CoverageBanner.tsx`,
  `tests/unit/analysis/deterministic/coverageTruthfulness.test.ts`,
  `tests/unit/taskpane/components/CoverageBanner.test.tsx`.

## ADR-0088: A post-apply report is per-change and counts, and its remaining findings are a fresh review

- Status: Accepted (2026-10-01)
- **Context**: The post-apply report was one sentence on success ("Applied and
  verified 4 change(s)") and one error string on failure. `verifyPlanReadback`
  returned on the **first** mismatch, so a four-change plan with one failure
  reported one error and said nothing about the three that landed.

  That is the wrong shape for the one case Track Changes exists to make
  recoverable. A partly-applied plan leaves several revisions in the document, and
  the user has to decide per revision whether to keep it — so they need to know
  which ones. And the report said nothing about whether the document now matches
  the profile, which is the question a user asks after an apply.

- **Decision**:
  1. `verifyPlanReadback` confirms **every** change against the same readback and
     returns one `ChangeVerification` per change, in plan order. The counts are
     derived from those entries rather than counted separately, so "3 of 4"
     cannot disagree with the list beside it.
  2. A change type the readback has no rule for is reported **unverified** with
     the reason. The adapter having accepted a write is not evidence that the
     document now holds it; reporting it verified would turn an unimplemented
     readback rule into a false success claim.
  3. `remainingFindings` is a **fresh review** of the document, not a subtraction
     from the list that was acted on. A correction can produce a finding the
     original did not have: applying a style to a paragraph can leave it out of
     compliance with a paragraph standard the style was not configured for.
     Subtracting would have reported a clean document.
  4. `remainingFindings: null` means "we could not look" and is reported with the
     reason; an empty finding list means "we looked and there is nothing left".
     Only the second renders a reassurance, and the component never renders one
     for the first.
  5. Every path produces an `ApplyOutcome`, including the ones that wrote nothing,
     and the two kinds are distinguished: a refused apply _failed_ its changes
     (`noAttemptOutcome` vs `refusedOutcome`). Rendering both as four failures
     would blame the adapter for a decision made before reaching it.
  6. `applyReviewedPlan` takes `profile` and `capabilities` so the refresh runs
     the **same** review under the **same** policy the plan was built from. A
     report produced under different conditions than the fix is not evidence about
     this document.
- **Consequences**:
  - The result is a block rather than a toast, held in Dashboard state rather
    than attached to the plan. The plan is cleared on success so Pending Changes
    empties — and the user still has to decide what to do with the revisions, so
    a result that disappeared at the moment it became useful would be worse than
    useless.
  - `semanticApply` returns the same block with zero counts on its refusal path:
    a semantic rewrite that cannot be applied is a _refusal_, and rendering it as
    a failed change would blame the adapter for a decision `applySemanticRewrite`
    made before reaching it.
  - The refresh costs one extra acquisition and one extra review per apply. That
    is a second full read of the document, and it is the price of the report being
    about the document rather than about the plan.
- **Evidence**: `src/reformat/orchestrator.ts`,
  `src/reformat/semanticApply.ts`,
  `src/taskpane/components/ApplyResultBlock.tsx`,
  `tests/integration/reformatOrchestrator.test.ts`,
  `tests/unit/taskpane/components/ApplyResultBlock.test.tsx`.

## ADR-0089: A profile section the host cannot read stays editable and is marked as unchecked

- Status: Accepted (2026-10-01)
- **Context**: Spec §21 asks the profile editor to present the deterministic
  sections with progressive disclosure and to mark the unsupported ones. Both
  halves of that need a decision, and the second one is not obvious.

  Marking a section unsupported and disabling it is the safer-looking option and
  the wrong one. The host may be replaced — most of these families are
  desktop-only and a user on Word on the web today may not be on it tomorrow — and
  the profile is the durable record of the house standard. Disabling the edit
  would leave a user permanently stuck with whatever default shipped, and the
  standard would be wrong the moment they moved.

- **Decision**:
  1. A section the host cannot read stays **fully editable**. What is not allowed
     is the edit looking effective: the section carries a "Not checked in this
     Word version" marking, in its **summary**, because a collapsed section is
     exactly the case where a note in the body would go unread.
  2. `capabilities: WordCapabilities | null` has three states. `null` is "the
     probe has not answered yet" and is **not** a synonym for unsupported;
     marking a section before the probe has run would be a claim about the host
     nobody made.
  3. The sections are native `<details>` elements, so the open state, the keyboard
     behaviour and the screen-reader semantics are the browser's rather than a
     hand-rolled approximation.
  4. The four sections carry what has **no editor anywhere else**. An earlier
     version of this carried its own "Preferred terminology" box, duplicating the
     one in the House style panel: two controls with the same accessible name,
     editing one record through two parse paths, and the duplicate silently won on
     save. A second editor for a setting that has one is a defect, not a feature.
- **Consequences**:
  - `DeterministicStyleSections` and the flat Typography/House style panels are
    **two views of one record**, not two records. A term typed in either place is
    in the same object, because `patchDeterministicSections` writes `baseProfile`
    and re-projects through `profileToValues`. Patching the form state directly
    would have left the two views able to disagree, with whichever was saved
    silently winning.
  - The two views present overlapping sections, which is a real cost. It is
    accepted because the flat panels are what the existing tests and the muscle
    memory of this pane both address, and the sections are the normative view of
    the same profile.
  - The review header counts open findings by review group as well as by severity.
    Severity answers "how bad" and the group answers "where to start", and a
    document with four hundred spacing findings and twenty structural ones cannot
    be triaged from the first number. Both are counted over the same filtered
    list, so the two lines cannot disagree about what is open.
- **Evidence**: `src/taskpane/components/DeterministicStyleSections.tsx`,
  `src/taskpane/components/ProfileSection.tsx`,
  `src/taskpane/findingsSummary.ts`,
  `tests/unit/taskpane/components/DeterministicStyleSections.test.tsx`,
  `tests/unit/taskpane/findingsSummary.test.ts`.

## ADR-0090: A DTO default says "not read", and the schema is where that is enforced

- Amends: ADR-0086 — its `null`-for-unreadable rule was documented but not
  enforced for the string-typed members
- Status: Accepted (2026-10-01)
- **Context**: `formattingSnapshot.ts` sat at 16% function coverage with its Zod
  `.default()` callbacks as essentially the whole uncovered surface, so the
  defaults — which are the difference between "the host did not read this" and
  "the property is zero" — had no tests of their own. Writing them surfaced a
  real gap.

  `HeaderFooterSnapshotSchema.font.name` was `z.string().trim().nullable()`. An
  empty string survived it as `""`, and `checkHeaderFooterFormatting` tests
  `actual === null || actual === undefined` before comparing — so a `""` would
  have been compared against the profile's font name and produced a "header
  carries '' but should be Calibri" finding on a header whose font was never
  read. Acquisition never supplied one (`fontValue` maps anything else to `null`),
  so there was no production path; the schema is where a DTO's own contract
  belongs, and the fix is here rather than at every consumer.

- **Decision**:
  1. Every unreadable property in the formatting DTOs defaults to `null`, and the
     tests assert both directions: a `0` survives as a value, and an absent
     property reads as "not read". Coercing either would make the analyzer report
     a deviation on a document it never inspected.
  2. `font.name` maps `""` to `null` rather than accepting it.
  3. `provenance` and `styleFormatting` are **absent** by default, not defaulted to
     an all-`unknown` object. The analyzer reads
     `paragraph.provenance?.[property]`, so an absent field skips the
     direct-formatting check entirely, while a defaulted all-`unknown` object would
     look like a comparison that ran and found nothing — a different claim.
     Their _members_ still default to `"unknown"`, so a partial provenance is
     filled rather than left with `undefined`s.
  4. The counts a document cannot have are bounded — a table with five thousand
     rows, a section with a zero width, a header with forty header rows. A bound
     is what makes the count meaningful; an unchecked number lets a malformed read
     become a finding.
- **Consequences**:
  - `formattingSnapshot.test.ts` and this file overlap deliberately: the first
    pins the shapes a caller may construct, the second pins what each default
    _means_. A default that is only shape-correct is exactly the failure.
  - The bounds are a small compatibility surface. A document with more than a
    thousand rows in a single table would fail acquisition rather than report a
    count, which is the failure direction this repository prefers: a loud refusal
    rather than a quiet wrong number.
- **Evidence**: `src/formatting/formattingSnapshot.ts`,
  `tests/unit/formatting/formattingSnapshotCoverage.test.ts`.

## ADR-0091: A standard the user cannot set is not wired, and the §11 audit cannot see it

- **Status**: Accepted (2026-10-01)
- **Context**: The §11 audit asserts that every declared profile field is either
  read by a registered rule or listed as metadata-only, and it is the check this
  repository relies on to catch "a setting the user can change that changes
  nothing". Auditing T19, T20 and T23 against their requirements found that
  `formatting.lists`, `formatting.tables`, `formatting.headersFooters` and
  `formatting.page` were all declared in the profile schema, all read by the
  analyzer, and all wired to registered rules — so the audit reported every one
  of them as covered, and passed.

  In the running product, however, none of the four could be set. No control
  anywhere in the task pane wrote them, so at runtime they sat at their schema
  defaults: `supported: false`, no style name, no margins. The analyzer returns
  nothing for any of those standards unless `supported` is true, so the table,
  header/footer and page-setup checks could never produce a finding regardless of
  what a user did. The rules existed, the acquisition existed, the coverage
  counting existed, and the feature did nothing.

  The audit is structurally unable to catch this. It checks that a rule _reads_ a
  field; it cannot check that the field is _reachable_. Both halves were
  individually green — the analyzer unit test built its profile by hand, and the
  registry test saw a wired path — while nothing connected "the user can set
  this" to "this produces a finding".

  The section marking was wrong in both directions at once. `Document
formatting` governed the body style, the list standard, the table standard,
  the header standard and page setup, and was marked wholly unsupported from
  `supportsTables` alone. On a host with no tables the body-style editor was
  labelled "Not checked in this Word version" — when the body style is the one
  thing every Word host serves. On a host with tables but no page setup, the
  section said nothing at all about the page-setup editor that could never be
  checked.

- **Decision**: The four structural standards get real editors, grouped as
  `fieldset`/`legend` blocks in the section that governs them. Each carries an
  explicit "compare this against the document" switch, because `supported` is
  the analyzer's floor and a standard that is merely stored produces nothing —
  the switch is what makes the distinction visible rather than a schema detail.
  The switches name what they compare, so four of them are not one control to a
  screen reader.

  `ProfileSection` gains `uncheckedStandards`, and a section that is partly
  readable is marked "Partly checked — N standards not read here" with each
  named in the body, instead of a whole-section boolean that is wrong about the
  editors that do work. Blank remains "not specified" rather than `0`, because
  every one of these fields is `optional()` and the analyzer skips an unset field
  rather than comparing it against zero.

  The gate that would have caught this is added as a test: the deterministic
  review engine is driven with exactly the profile shape
  `DeterministicStyleSections` writes, and the findings are asserted. That joins
  "the user can set this" to "this produces a finding" in one place, which the
  registry audit cannot do.

- **Consequences**: The table, list, header/footer and page-setup checks are now
  reachable, and a user who configures one on a host that cannot read it is told
  which specific standard went unchecked rather than being given one blanket
  claim about the whole section. The `supported: false` default is kept, because
  a profile parsed from a record written before these fields existed must not
  begin firing findings nobody chose — so the switch is part of the field rather
  than an implementation detail of it.

  The residual limitation is unchanged and still external: whether the property
  names acquisition requests are correct is host-unverified (ADR-0086,
  ADR-0084). An editor that sets a standard this host cannot serve is now
  explicitly marked, but it still cannot prove the names are right.

- **Evidence**: `src/taskpane/components/DeterministicStyleSections.tsx`,
  `src/taskpane/components/ProfileSection.tsx`,
  `tests/unit/taskpane/components/DeterministicStyleSections.test.tsx`,
  `tests/unit/analysis/deterministic/deterministicReviewEngine.test.ts`.

## ADR-0092: A stored shape is upgraded where it is read, not in the migration keyed to its state version

- **Status**: Accepted (2026-10-01)
- **Context**: Semantic Style V2 replaces V1's eight flat fields on
  `StyleProfile.semantic` with sixteen grouped dimensions, and V1's eight flat
  editorial-policy fields on `GovernanceProfile.editorial` with the same sixteen
  as partials. The implementation plan put the conversion in
  `migrateV13ToV14`, keyed to state version 13 — the version whose store carries
  the old shape.

  Writing it there would have been correct for a v13 store and wrong for every
  other one. Every migration step in `migration.ts`, from `case 0` to
  `case CURRENT_STATE_VERSION`, ends by calling `readCurrentState`, which parses
  profiles through `ProfileRecordSchema` and governance through
  `GovernanceProfileSchema`. A v7 store's profile carries a V1 semantic block
  exactly as a v13 store's does; only its `version` field differs. So a conversion
  keyed on the state version would have to be duplicated across fourteen cases to
  cover a change in the _profile_ shape, and any one of them forgotten fails
  silently: `ProfileRecordSchema.safeParse` rejects an unrecognised block,
  `readProfileRecords` skips it without complaint, and the user's profiles are
  gone with no error, no log line, and — because ADR-0010's "never crash on
  corrupt state" is working exactly as designed — no visible symptom at all.

  The plan's own exit criterion for this phase was "no UI change and zero rendered
  pixels differ", which was already false: the V2 schema is a breaking change to
  every reader of `profile.semantic`, so the consumer migration had to be pulled
  into this phase regardless. The user confirmed there are no users to migrate.

- **Decision**: The conversion lives in the persisted schema, as a
  `z.preprocess` that maps a V1 block forward wherever one is found:
  `StoredSemanticStyleSchema` on `StyleProfile.semantic` and
  `StoredEditorialPolicySchema` on `GovernanceProfile.editorial`. The pure V2
  schemas stay exported for callers that genuinely hold V2.

  Detection is structural rather than version-stamped, for two reasons. A v13
  block predates `schemaVersion` and arrives with no stamp at all, so "absent" has
  to mean V1 for exactly that case; and a block that was stamped and then
  hand-edited is still recognised. For the editorial block the primary witness is
  the _absence_ of `explicitFields`, which is exact — the field was introduced in
  v12, so its presence means the block was authored against V2 — with value-type
  witnesses as a fallback for the one genuinely ambiguous case, a V1 block whose
  only pinned field is `rhetoricalStyle`, where `"forensic"` is a valid value in
  both schemas and no shape test can tell them apart.

  `migrateV13ToV14` now adds only what is genuinely new — `semanticSampleEvidence`
  and `semanticReviewOutcomes`, both starting empty — and states in its own
  documentation that the semantic blocks are already upgraded by the time it runs.

- **Consequences**: One implementation, reached by every read path: the state
  migration, `loadState`, governance snapshots, and the revision trail. One place
  to delete in state v15. The cost is that the domain schema is no longer a pure
  description of V2, which is stated at the declaration rather than hidden.

  A V1 free string is only carried into a V2 `description` when the block actually
  contained one. `LegacySemanticProfileV1Schema` defaults `tone` to `"neutral"`,
  so parsing an absent block yields `"neutral"` — and copying that through would
  render a description the author never wrote, on a profile that says nothing at
  all. A schema default is not an author's voice.

  `migrateSemanticStyleFromV1` is shared with `profiler.ts`, which still receives
  V1 from the learning prompt until P2. One implementation means a profile
  migrated from a store and one learned today reach V2 by identical rules; two
  implementations would be two answers to "what did V1 mean", and they would
  drift.

- **Evidence**: `src/core/domain/SemanticStyleProfile.ts`
  (`StoredSemanticStyleSchema`, `migrateSemanticStyleFromV1`),
  `src/core/domain/GovernanceProfile.ts` (`StoredEditorialPolicySchema`),
  `src/core/domain/StyleProfile.ts`,
  `tests/unit/core/domain/SemanticStyleProfile.test.ts`,
  `tests/unit/core/state/migration-v14.test.ts`.

## ADR-0093: The semantic profile namespace is read by every version, and emptied only by the v11 split

- **Status**: Accepted (2026-10-01)
- **Context**: `readCurrentState` returned `semanticProfileRecords: {}` and
  `activeSemanticProfileId: null` unconditionally, with a comment explaining why:
  a record predating the v11 split is by definition deterministic, so "the
  semantic namespace starts empty" and "there is nothing to recover from a legacy
  blob".

  The reasoning is correct for a v10 store and has no bearing on any later one,
  because the function was the shared reader for every version. A user who ran
  Learn Style, closed the add-in, and reopened it found an empty Semantic tab
  again: the profile had been written, `saveSemanticProfileRecord` had persisted
  it, and `readCurrentState` had discarded it. No error, no warning, and no UI
  explaining why a profile the user had just created was no longer there. The
  `migrateV10ToV11` test asserting the opposite — "does not extract the semantic
  block into a profile the user never made" — passed, because it fed a v10 blob;
  no test fed a v13 blob carrying a semantic record, because none existed.

- **Decision**: `readCurrentState` reads the namespace, normalised the same way as
  the deterministic map — entry by entry, a record dropped individually, and the
  active id resolved against the records that actually survived, so a dropped
  record cannot leave the tab pointing at nothing. `migrateV10ToV11` is now the
  single place that empties it, which is where the split is the whole point of the
  step.

  This was found by writing the v14 migration test, not by reading the code: the
  test asserted that a V1 semantic block on a v13 record is upgraded, and there
  was no record to upgrade.

- **Consequences**: A learned semantic profile survives a reload, which is the
  ordinary expectation and was not the behaviour. The v11 step's documented
  behaviour is unchanged and is now enforced deliberately rather than by an
  accident of the shared reader.

  A store written by a build between v11 and this fix contains semantic records
  that were discarded on every read; they are recovered on the next read, because
  the discard happened at read time rather than at write time. The storage key
  bump to `ToneForge.State.v14` makes the transition itself a separate question,
  and one with no data at stake — ToneForge has no users.

- **Evidence**: `src/core/state/migration.ts` (`readCurrentState`,
  `migrateV10ToV11`, `normalizeSemanticRecords`, `normalizeActiveSemanticProfileId`),
  `tests/unit/core/state/semanticRecords.test.ts`,
  `tests/unit/core/state/migration-v11.test.ts`,
  `tests/unit/core/state/migration-v14.test.ts`.

## ADR-0094: Selection awareness is measured, not declared, and the explicit read ships

- **Status**: Accepted (2026-10-01)
- **Context**: Specification §19 asks for "local selection-state tracking **where
  Word APIs support it**", and conditions the requirement on host support rather
  than demanding an event. An earlier draft of the plan read the absence of a
  selection-changed event from [`src/types/office.d.ts`](../src/types/office.d.ts)
  and concluded that live selection awareness was unavailable in Word.

  That conclusion rested on our own type declarations, which are a loose subset
  and not an authority — ADR-0084 records exactly this, and its own lesson is
  that a property name missing from our declarations costs nothing and proves
  nothing. Declaring a host limitation from a file we wrote is the same class of
  error as the ones ADR-0034 and ADR-0044 exist to stop.

- **Decision**: Answer the question from the published requirement sets, record
  the answer, and ship the fallback either way.

  What the requirement sets actually say, checked 2026-10-01:

  1. `WordApi` and `WordApiDesktop` expose **no** document-level
     selection-changed event. The Word `Document` events are `onParagraphAdded`,
     `onParagraphChanged`, `onParagraphDeleted`, the annotation events, and the
     comment events; the only `onSelectionChanged` in the Word surface is on
     `ContentControl` (WordApi 1.5), which reports focus entering a content
     control — not the document's selection.
  2. The **Office** surface does expose it:
     `Office.context.document.addHandlerAsync("documentSelectionChanged", …)`,
     equivalently `Office.EventType.DocumentSelectionChanged`, documented under
     "Read and write data to the active selection in a document or spreadsheet".
     Microsoft's own host note is "In Word, selection events are text or content
     focused. Test event handlers in the hosts your add-in supports."

  So the API is documented, its availability is a host fact, and neither our
  declarations nor any runtime probe of `addHandlerAsync`'s presence can settle
  the second half. A `supportsSelectionEvents` capability built on that probe
  would report a weaker fact than its name claims — precisely the defect
  `supportsContextMenuApi` already has to explain in its own doc comment — so
  none is added. The question stays open and is verified by a person.

  Shipped now: `src/word/selectionScope.ts` reads the selection explicitly, at
  the size of the selection. The read is the fallback; a subscription would be
  additive to it, not a replacement. No poller, in either direction — a
  `setInterval` is a second thing to keep running and to stop, which is the
  reasoning ADR-0079 already applied to navigation.

- **Verification procedure** (a person, in a real host, per
  [`manual-verification.md`](manual-verification.md)):

  1. Sideload the add-in in Word for Windows, desktop Word on the web, and Word
     on the web.
  2. From the console, call
     `Office.context.document.addHandlerAsync(Office.EventType.DocumentSelectionChanged, handler)`
     and confirm it resolves.
  3. Move the selection across a paragraph boundary, and confirm the handler
     fires with a `DocumentSelectionChangedEventArgs`.
  4. Record per host whether it fired. A host that does not fire is a host whose
     pane keeps the explicit "Use current selection" read and says so.
  5. Do not record "Word has no selection events" from a host that declined —
     record the host and its version, which is a narrower and actionable fact.

- **Consequences**: The semantic pane reads the selection on an explicit click,
  which is what ships. A user's selection can change between the read and the
  Apply, and that is covered where it already was: the revision adapter compares
  the captured text against the live document as a precondition, and a changed
  selection fails that comparison rather than writing over the wrong text. The
  anchor also carries a `selectionHash`, so the pane can say "the selection has
  changed since the last review" before overwriting a paid-for review.

  If step 3 fires on some host, P7 adds a subscription that re-reads and
  invalidates; the read stays as the control that works everywhere.

- **Evidence**: `src/word/selectionScope.ts`, `tests/unit/word/selectionScope.test.ts`,
  plan §2 D11, `docs/manual-verification.md`.

## ADR-0095: The merge point's two checks read the Change, and a paragraph write is verified against its node

- **Status**: Accepted (2026-10-01)
- **Context**: `validatePlanBeforeApply` implements two safety checks on the sole
  mutation path, and both read `Finding` fields through `change.findingId`.
  Protection resolved `finding.nodeIds`; preservation was guarded by
  `if (finding?.actual && finding.expected)`.

  Both were **fail-open**. A change with no `findingId` produced an empty target
  set; a finding with no `nodeIds` or no `actual` skipped its check; and the write
  proceeded with nothing reported. A check that can be switched off by leaving a
  field out is not a check — and the semantic apply path, which has no `Finding` by
  design, would have had both of its guards silently switched off.

  Writing the new apply path then surfaced a second, older problem.
  `validateChangePreconditions` required a paragraph-unit change to carry a `node`
  precondition _and_ a `replaceText` to carry a `text` precondition. Read together
  those two rules make a paragraph-unit `replaceText` impossible to plan: one
  precondition cannot be both. Nothing in the repository produced that shape, so
  the contradiction was invisible — until the semantic path needed it, because the
  paragraph unit is the only text write available on every Word host
  (`Paragraph.getRange("Whole")`, WordApi 1.1; `Range.set` is WordApiDesktop 1.4
  and absent on Word on the web).

- **Decision**:

  1. **Protection and preservation read the `Change`.** Protection resolves target
     nodes from `range.target.nodeId`, then `range.target.structuralPath`, then the
     `findingId` provenance, then the span against the nodes' source ranges — most
     specific first, with the span fallback last so a change that names nothing at
     all is still checked. Preservation compares `precondition.expectedText`
     against `payload.text`; `expectedText` is read from a `text` precondition or a
     `node` precondition, because both state what the document should hold.
     `findingId` survives as provenance, and the deterministic path is unchanged.
  2. **The text-precondition rule is scoped to character units.** A character range
     is verified against the text at those offsets; a paragraph is verified against
     the paragraph itself — its id, text and formatting — which
     `verifyLivePrecondition` already reads. The demand is narrowed in _where_ it
     applies, never in _whether_.
  3. **A refusal keeps its own cause.** `applyReviewedPlan` replaced every
     per-change error with "Managed Track Changes is required" whenever the adapter
     returned `tracking.managed === false`, which also covers a plan the adapter
     refused on its own merits. A protection refusal was therefore reported as a
     host problem. The adapter's own sentence is now kept when it has one
     (ADR-0069).

- **Consequences**: The two checks can no longer be disabled by omitting a
  `Finding`, and the semantic apply path is covered by them. A paragraph-unit
  write is now plannable for the first time, with a live precondition that names
  the node.

  The span fallback is the one place where the check's behaviour changes for a
  change that named nothing: it can now produce a problem where none was produced
  before. That is the intended direction — it fires on an offset the document does
  not back — and it is bounded by `nodes` being supplied, which every production
  apply path does.

- **Evidence**: `src/word/revisionAdapter.ts` (`resolveTargetNodeIds`, the
  preservation loop), `src/changes/preconditions.ts`,
  `src/reformat/orchestrator.ts`, `src/reformat/semanticApply.ts`,
  `tests/unit/word/revisionAdapter.test.ts`,
  `tests/unit/changes/preconditions.test.ts`,
  `tests/unit/reformat/semanticRevisionApply.test.ts`,
  `tests/integration/semanticReviewApply.test.ts`,
  `tests/integration/safeApply.test.ts`.

## ADR-0096: The sanctioned non-deterministic set is `consistency/` plus `semantic/`

- Amends: ADR-0052 (content consistency is a separate, opt-in, non-deterministic
  engine), which described a set of one
- Status: Accepted (2026-10-02)
- **Context**: ADR-0052 named `src/analysis/consistency/` "the **single sanctioned
  exception** to deterministic-first", and the governance rule says a second
  exception "needs its own ADR saying so". The description had drifted from the
  code in two directions. `deviationEngine.ts` and `rewriteEngine.ts` were already
  LLM-calling modules living directly in `src/analysis/` — outside `consistency/`,
  outside any exception. Then the semantic review added
  `src/analysis/semantic/`, a second genuinely non-deterministic engine in a
  second directory. So the rule said "one" while the code held two, and neither was
  inside the one it named.
- **Decision**: the sanctioned set is `src/analysis/consistency/` **and**
  `src/analysis/semantic/`, and the rule is restated as a shape rather than a
  count. `src/analysis/`'s general ESLint scope — which already permits
  `ai/providers` and forbids `taskpane`, `commands`, `word/revisionAdapter` — is
  what authorises both; a **narrower** block now mirrors the consistency block for
  `analysis/semantic/**`, additionally forbidding `reformat` and `changes`, so
  neither engine can reach the mutation path. `deviationEngine.ts` and
  `rewriteEngine.ts` were deleted in P7, so the two stray engines the description
  was wrong about no longer exist.
- **Consequences**:
  - A third non-deterministic engine is a change to this ADR, not an addition to a
    list. That is the property worth keeping: the question a future change has to
    answer is "is this the sanctioned shape?", and there is a named document to
    amend.
  - `semantic/` is forbidden from importing `reformat` and `changes`, so the
    semantic review's engine cannot build a `ChangePlan`. It does not need to: P6
    put the apply path in `reformat/semanticApply.ts`, below the UI, and the engine
    returns a value rather than a write. The boundary is the reason that split is
    the right way round.
  - `moduleBoundaries.test.ts` carries a case per engine, including the bare
    directory forms, because the flat config lists both a directory and its
    subpaths and a rule that only matches the subpath form is not a rule.
- **Evidence**: `eslint.config.mjs`; `src/analysis/semantic/`;
  `tests/unit/architecture/moduleBoundaries.test.ts`; `src/reformat/semanticApply.ts`.

## ADR-0097: A semantic revision is approved as a value, and the merge point reads the change

- Amends: ADR-0064 (semantic findings are anchored to a verified span, or refused)
  and ADR-0078 (the semantic rewrite is applied on its own path, sharing only the
  writer)
- Status: Accepted (2026-10-02)
- **Context**: ADR-0064 anchored a semantic finding to a verified span so a rewrite
  could not land on a stale offset. ADR-0078 then put the rewrite on its own apply
  path — but the path still took a `Finding`, because that was the only thing the
  page had. Writing the new path exposed two things nobody could hit before, because
  the old writer never produced the shape that triggers them:
  1. `validatePlanBeforeApply` read the protection and preservation checks from
     `Finding` fields reached through `change.findingId`. A change with no
     finding — which is what a semantic revision is, by design — skipped **both**.
     The two guards on the sole mutation path failed open by omission.
  2. `validateChangePreconditions` demanded a `node` precondition for a
     paragraph-unit change **and** a `text` precondition for any `replaceText`. No
     change satisfied both, and the paragraph unit is the only text write available
     on every Word host, so the shape was unplannable rather than merely unused.
- **Decision** (ADR-0095 records the code; this records the standing rule):
  `ApprovedSemanticRevision` is what the page produces and what the apply path
  takes. The protection and preservation checks read the `Change` — its target's
  node ids and its precondition's `expectedText`, from either precondition kind —
  with the `Finding` read only as the deterministic path's additional input. The
  precondition rule is scoped to character units, so a paragraph-unit write is
  verified against its own node text.
- **Consequences**:
  - A semantic revision cannot bypass a guard by arriving without a finding, which
    is the whole of the defect. The finding is now an enrichment of the
    deterministic path rather than the merge point's evidence.
  - `src/reformat/semanticApply.ts` no longer imports `Finding`. There is one
    contract, and it is the one that cannot omit its way past a check.
  - The anchoring requirement is unchanged and still strict: the anchor is captured
    with the selection, re-checked against the live document before the write, and
    the write is a whole paragraph wherever the host allows it — because a partial
    range needs `Range.set`, which Word on the web does not have. That host fact is
    now probed (`supportsRangedReplacement`) rather than discovered at apply time,
    so the refusal is stated before the user spends a model call.
- **Evidence**: `src/reformat/semanticApply.ts`; `src/changes/preconditions.ts`;
  `src/word/rangeResolution.ts`; `src/word/revisionAdapter.ts`;
  `tests/integration/safeApply.test.ts`; `tests/unit/reformat/semanticRevisionApply.test.ts`.

## ADR-0098: A style is learned into a draft, and activation is a second press

- Amends: ADR-0081 (a style can be learned from pasted text, attributed as pasted)
  and ADR-0076 (the semantic tab owns the semantic profile and its measured context)
- Status: Accepted (2026-10-02)
- **Context**: `createSemanticProfileRecord` activated whatever it learned, in the
  same call that produced it. The review pipeline therefore switched to a voice the
  user had not looked at yet, and the evidence — where the sample came from, how
  many words it held, when — was written only if the profile was later activated. A
  user who learned, reviewed, and then discarded had learned from something the
  product had no record of, and the sample itself is never stored, so the metadata
  was the only trace.
- **Decision**: learning produces a **draft**. `activate: false` is passed to
  `createSemanticProfileRecord`, the evidence is recorded as the style is learned
  rather than when it is activated, and "Make this active" is a separate, explicit
  control. The page states that an unactivated draft is not steering any review.
- **Consequences**:
  - A user can learn a style, read it, edit it, and publish it as a version without
    ever switching the live voice. `ProfileRecordSection` is wired on this page for
    the first time, which is what makes that possible: a learned profile previously
    had no publish, activate or recall controls reachable anywhere.
  - The evidence is metadata only, by construction of its schema, and a test asserts
    that no sample text is present in it. `sampleHash` lets two samples be compared
    without keeping either.
  - The ribbon's semantic control is enabled by an **active** profile, which is
    what it always meant; the split made the distinction visible, so the comment in
    `ribbonState.ts` that said so was true but had no UI behind it.
- **Evidence**: `src/taskpane/pages/SemanticStyle.tsx`;
  `src/core/state/persistence.ts`; `src/commands/ribbonState.ts`;
  `tests/unit/taskpane/pages/SemanticStyle.test.tsx`.

## ADR-0099: Sample eligibility and sample confidence are two axes

- Amends: ADR-0081 (a style can be learned from pasted text, attributed as pasted)
- Status: Accepted (2026-10-02)
- **Context**: `evaluateSampleQuality` returned one verdict. Below 40 words it
  refused; above it, it said nothing — so a 45-word sample and a 5 000-word sample
  were equally endorsed, and the profile learned from the first is a confident-
  sounding artefact built on almost nothing. Rendering the difference as a warning
  beside a button trains users to dismiss it, and the one signal that would matter
  is the one they have learned to clear.
- **Decision**: two axes. `eligible` (is it mechanically usable) is the only thing
  that ever blocks, and keeps the name `pass` `learnStyleDraft` throws on.
  `level` is a four-band statement of confidence, from
  `SAMPLE_QUALITY_BANDS`, and never blocks. The band is a **persistent badge**
  carrying the word count, the level and the consequence, and only the two thin
  bands ask for an explicit acknowledgement. The bands are exported so the badge,
  the gate and the tests cannot quote different numbers.
- **Consequences**:
  - `insufficient` is reachable twice, and the two are different facts: a sample
    under 40 words is not eligible, and a sample of 60 is eligible at the lowest
    band. The badge says which, and the acknowledgement is asked only for the
    second.
  - A band never reads as a refusal. The only sentence that says "cannot be learned"
    is for an ineligible sample, and a test asserts the badge is absent for one.
  - The 1 MB `.txt` cap and the extension check are in a DOM-free module
    (`textFileImport.ts`) and the component owns the `File.text()` read, so the
    rule is testable without a browser and the only place a `File` may be named is
    where the DOM is.
- **Evidence**: `src/style/sampleQuality.ts`; `src/style/textFileImport.ts`;
  `src/taskpane/components/semantic/LearnSemanticStyle.tsx`;
  `tests/unit/style/sampleQuality.test.ts`; `tests/unit/style/textFileImport.test.ts`.

## ADR-0100: A declaration widened to accommodate a call is the same lie as a property that does not exist

- Amends: ADR-0084 (a property name the host does not have is a compile error, and
  the flow controls are left unread)
- Status: Accepted (2026-10-02)
- **Context**: `Range.load` was declared `(...props: Array<string>) => Range` in
  `src/types/office.d.ts`, so that `range.load("text", "start", "end")` would
  typecheck. Office.js takes **one** argument — `load(propertyNames: string | string[])`
  — so the host loaded `"text"` and **silently ignored the rest**, and the
  following read of `.start` threw _"The property 'start' is not available"_. Two
  call sites did this: `word/documentReader.ts` (pre-existing) and
  `word/selectionScope.ts` (written in P5).
- The whole suite was green. It was green because both mocks involved were **more
  permissive than the host**: one declared `load(...properties: string[])` and
  honoured all three names, so the log showed the load the code _asked for_; the
  other was `load: vi.fn()`, which accepts anything and records nothing. A mock
  more permissive than the host cannot catch a call the host will not honour,
  which makes it worse than no mock: it is the thing that was supposed to catch
  the bug, and it was the reason the bug was invisible.
- **Decision**:
  1. `load` is declared as the host declares it, on `Range`, `Font`, and every
     local view of a proxy. A declaration is not widened to make a call compile;
     if the call does not fit the API, the **call** is wrong.
  2. `tests/fixtures/officeLoad.ts` is the one `load` double, and it **throws** on
     extra positional arguments. A double that fails loudly on a call the host
     would tolerate — by dropping it — is the property that matters, because the
     host's own failure mode is silence.
  3. `tests/unit/architecture/variadicLoadGuard.test.ts` rules over the source, so
     the call is refused on any path, including those whose mock is still a bare
     `vi.fn()`.
- **Consequences**:
  - A rule over the source beats a rule over the mocks here. The two permissive
    mocks were fixed, but the tree holds more than eighty `load: vi.fn()`
    doubles; rewriting them all would have changed a green suite extensively to
    defend against a defect that no longer exists anywhere in it. The source rule
    closes the hole for every path at once, and the audit that established
    "no other variadic call exists" is now an assertion rather than a note.
  - ADR-0084's rule generalises from a **missing** property to a **widened**
    signature. Both make the type system agree with something the host does not
    do, and both are invisible until a host says otherwise.
  - The cost of the false negative was one unusable route in a shipped build,
    found by hand, after thirteen green stages. That is the boundary ADR-0051
    draws, observed from the other side.
- **Evidence**: `src/types/office.d.ts`; `src/word/selectionScope.ts`;
  `src/word/documentReader.ts`; `tests/fixtures/officeLoad.ts`;
  `tests/unit/word/officeLoadContract.test.ts`;
  `tests/unit/architecture/variadicLoadGuard.test.ts`; `docs/manual-verification.md`.

## ADR-0101: One add-in, one task pane, and one way to name it

- Extends: ADR-0079 (a ribbon command is delivered whenever it is pressed)
- Amends: ADR-0070 (a manifest change requires re-registration, and the two
  manifests must agree)
- Status: Accepted (2026-10-02)
- **Context**: Word keys a task pane on the `TaskpaneId` a `ShowTaskpane` action
  names. A control that reaches the pane by function — the context menu, or a
  ribbon button that calls `openPage` itself — lands on whatever identity the
  runtime's own `openPage` action created. Those are two identities, and the host
  runs both.
- `manifest.xml` declared eight ribbon controls with `ShowTaskpane` and
  `TaskpaneId` `ButtonId1`, and the context menu with `ExecuteFunction`. Choosing
  Semantic Review from the context menu therefore produced a **second, blank add-in
  window beside the live one**. The original pane held the correct selection on the
  correct page throughout, which is what made it read as a rendering fault rather
  than a manifest fork: the pane that worked was working, and the pane that was
  broken was not the one already on screen.
- `manifest.json` already used `executeFunction` for every control, so the fork was
  XML-only — which means ADR-0070's "the two manifests must agree" check could
  not see it. The XML used `ShowTaskpane` because the global function aliases
  existed only for `ToneForgeSemantic`; the other seven commands had no exported
  function for an `ExecuteFunction` action to name, so `ShowTaskpane` was the only
  thing that would have worked.
- The repository's own check asked **every command control** for `TaskpaneId`
  `ButtonId1`. That question cannot distinguish "this control opens the pane" from
  "this control mentions one", so it passed on the manifest that carried the defect
  and would have failed on the correct one. A check written about the commands
  rather than about the pane is a check on the wrong subject.
- **Decision** (rule 1 amended by ADR-0104, which removed the `TaskpaneId`):
  1. Exactly one ToneForge control may declare `ShowTaskpane`: `ToneForgeTaskpane`,
     with `SourceLocation` `resid="Taskpane.Url"`. It is the identity every other route
     resolves to. A `TaskpaneId` was named here and is now forbidden; see ADR-0104 for
     why naming the pane is itself what forked it.
  2. Every other ToneForge control — ribbon and context menu alike — runs a
     function, and names neither a pane nor a source. Every command id therefore has
     an exported global alias.
  3. `validateSingleTaskPane` asserts the whole ribbon surface in **both**
     directions: one opener, named and identified correctly; no other control
     carrying a `TaskpaneId` or a `SourceLocation`. The per-command destination rule
     is now conditional on the action being `ShowTaskpane`, because asking a
     function control where its pane lives asks a question that no longer has an
     answer.
- **Consequences**:
  - The manifest could not be converted on its own. An `ExecuteFunction` control
    naming no exported function registers nothing and fails **silently**, which is
    ADR-0080's failure mode exactly; the seven aliases had to exist before the XML
    could change. A manifest change that removes an action is only safe once the
    replacement is known to resolve.
  - `validateSingleTaskPane` scans the whole document rather than
    `toneForgeTabBounds`. The one pane-opening control sits on the Home tab and the
    commands sit on the ToneForge tab, so a scan bounded to either tab alone sees
    half the ribbon. This check was first written against the ToneForge tab and
    reported **zero** panes — not a manifest defect, but a rule that could only
    ever see half the thing it governs. It also strips XML comments first, because
    this repository documents its own decisions inline and a check that can be
    fooled by prose about itself is not a check.
  - ADR-0070 held that a manifest change requires the two manifests to agree. They
    did agree here, both were checked against each other, and the host still ran
    two panes. Internal agreement is not host agreement; ADR-0080 said so before
    this happened, and this is the second time it has cost something.
  - ADR-0079's "delivered whenever it is pressed" now applies to all eight controls
    rather than one. Pressing a ToneForge ribbon button delivers a command that
    navigates the **existing** pane instead of opening another one.
- **Evidence**: `manifest.xml`; `manifest.json`; `src/commands/commandHandlers.ts`;
  `src/commands/commandDefinitions.json`; `scripts/validate-manifest.mjs`;
  `tests/unit/architecture/oneTaskpane.test.ts`;
  `tests/unit/commands/commandContracts.test.ts`; `docs/manual-verification.md`.

## ADR-0102: A destination with no branch falls through to Home, so every destination is asserted

- Extends: ADR-0071 (the first run reports; it does not lock), whose own
  component comment states the rule this makes testable
- Status: Accepted (2026-10-02)
- **Context**: `PaneShellWithoutProfile` renders one branch per destination and
  falls through to `Home` for anything it has no branch for. Two destinations had
  none: `review` and `semantic-review`.
- The consequence was reported from a real Word as the Deterministic Review page
  and the Semantic Review page being "stuck showing what the home page shows and
  not their pages". That is exactly what a fall-through looks like: the checklist
  renders perfectly, so the press appears to do nothing. The report guessed the
  cause was an unconfigured AI provider. It is not — the deterministic engine
  calls no model — it is an absent **deterministic style profile**, which is
  the one thing that page genuinely needs and the one thing that switches the app
  to the other dashboard.
- A second lie sat in the same area. The Semantic Review breadcrumb reads **"Back
  to Deterministic Review"** and was handed `back`, which in this dashboard is
  `navigate("landing")`. The profiled dashboard uses `navigate("review")` there and
  this one did not, so the label and the destination disagreed for exactly the
  users least able to notice — those still setting the app up.
- Neither defect is visible to a test that asserts a _named_ destination. The
  routing guard for the no-profile dashboard asserted "a destination that does
  need a profile is reachable" — which passed, truthfully, about the one
  destination it named.
- **Decision**:
  1. **Every** destination renders its own page in both dashboards. Semantic
     Review needs no deterministic profile and renders the real page;
     Deterministic Review has nothing to render without one, so
     `ReviewWithoutProfile` states that once and names the control that resolves it
     (ADR-0069) rather than presenting an empty findings list as a clean document.
  2. A labelled control's destination is its label. "Back to Deterministic
     Review" navigates to Deterministic Review in both dashboards.
  3. `TASKPANE_DESTINATIONS` is exported, and the no-profile routing test
     enumerates it. A hand-written list in a test would have gone stale exactly
     as the routing did; one that reads the drawer's own list fails on the day a
     destination is added without a branch.
- **Consequences**:
  - The guard is now exhaustive by construction rather than by recall, which is
    the only way a fall-through default stays safe as the destination list grows.
  - It does **not** catch a branch that renders the wrong page. That would need a
    per-destination assertion of the rendered heading, and the exhaustive test is
    the cheaper half that covers the class of defect actually observed.
  - The empty findings state is now stated rather than shown. "No findings,
    because no scan has run against a profile" and "no findings, because the
    document is clean" are different facts, and only the first of them is true
    here.
- **Evidence**: `src/taskpane/shell/PaneRouter.tsx`;
  `src/taskpane/pages/ReviewWithoutProfile.tsx`;
  `src/taskpane/shell/AppHeader.tsx`;
  `tests/unit/taskpane/pages/PaneRouterNoProfile.test.tsx`.

## ADR-0103: A caret reviews its paragraph, and the pane says so

- Closes: ADR-0094 (selection awareness is measured, not declared), on the
  repository side. The host-side question stays open and keeps its procedure.
- Status: Accepted (2026-10-02)
- **Context**: "Paragraph identification based on cursor location does not work,
  but selecting text does" — reported from a real Word, and accurate.
- The capture returned `no-selection` for any collapsed selection. That was a
  decision, not an oversight: the module's own doc comment said so, and a test
  asserted it and passed for two years. What made it shippable was that the
  message was **true of the code and false of the world**. A user clicks into a
  paragraph, presses the command, and is told nothing is selected — while the
  same click followed by a drag works perfectly. The code had a path for the drag
  and no path for the click, and the sentence about it was accurate enough that
  nobody read it as a symptom.
- **Decision**:
  1. **A collapsed or whitespace-only selection expands to its containing
     paragraph.** The scope carries `source: "caret-paragraph"` rather than
     pretending the user selected it. Two corrections to this record, both from
     ADR-0105: `Paragraph.getRange` is **WordApi 1.3**, not 1.1 as stated here and
     in the declaration in `types/office.d.ts`, and this path did not run on any
     host until then, because a validity guard written for the drag case returned
     `no-selection` first.
  2. **A caret in an empty paragraph is still `no-selection`.** There is nothing
     there, and padding it out would be a fabrication.
  3. **The pane states both facts.** The text is labelled as "the paragraph the
     cursor is in, not a selection you made", and the pane says whether it is
     following the cursor or waiting to be told.
  4. **Live tracking is attempted, and optional.**
     `word/selectionWatcher.ts` subscribes to `documentSelectionChanged` through
     `Office.context.addHandlerAsync`, debounced 250 ms, and **stops the moment a
     review is on screen** so a caret move cannot discard a proposal the user is
     reading. It returns whether it could subscribe, and a host that says no
     keeps the manual control it always had.
- **Consequences**:
  - ADR-0094's open question is now **two** questions. "Does a Word host fire
    `documentSelectionChanged`?" is still unanswered and still needs a person in a
    real Word; "what does this repository do either way" is settled and tested.
    Merging them into one would repeat the mistake ADR-0094 warned about —
    treating absence from our own type declarations as absence from the API.
  - The declaration of `addHandlerAsync` is **optional and narrow**. Optional
    because absence has to stay expressible, or every caller needs a cast for a
    host that may not have it; narrow because modelling an `Office.EventType` we
    never construct would be the ADR-0100 pattern again.
  - A caret review costs a provider call on a paragraph the user never
    highlighted. It is visible before the call — the text is on screen with its
    word count and its provenance — and it never happens without Review being
    pressed, but it is a judgement, and saying "48 words" alone would hide it.
  - The debounce is a correctness requirement, not a nicety: the host fires on
    every keystroke and each read is a `context.sync()`.
  - The watcher test found a real gap while being written — a host exposing
    `addHandlerAsync` without `removeHandlerAsync` left a handler outliving the
    page, silently. It now warns, because a leak nobody can see is what every
    refusal category in this codebase exists to prevent.
- **Evidence**: `src/word/selectionScope.ts`; `src/word/selectionWatcher.ts`;
  `src/types/office.d.ts`; `src/taskpane/components/semantic/SemanticReviewScope.tsx`;
  `tests/unit/word/selectionScope.test.ts`; `tests/unit/word/selectionWatcher.test.ts`;
  `tests/unit/taskpane/pages/SemanticReview.test.tsx`; `docs/manual-verification.md`.

## ADR-0106: A command that cannot deliver its instruction does not open a pane

- Amends: ADR-0104 (the pane identity is fixed; the delivery channel is a
  separate question, and this is its answer).
- Status: Accepted (2026-10-02)
- **Context**: the context menu still opened a second pane after the `TaskpaneId`
  was removed, and the trace carried the line that explains it: **"Tracking
  Prevention blocked access to storage for \<URL\>"**.
- `localStorage` is unavailable in this Word host. The bridge writes its
  instruction there and the task pane reads it back, so the write went nowhere
  \u2014 and `setItem` **returned normally**. The commands runtime believed it had
  queued a navigation; nothing was queued.
- `Office.addin.showAsTaskpane()` was then called anyway, and that call opens a
  pane whether or not there is anything to tell it where to go. So the sequence
  was: user right-clicks a paragraph, a blank second window opens beside the
  live one, and the selection is nowhere. The two symptoms the user reported as
  separate \u2014 a new pane, and no selection used \u2014 are one cause.
- **Decision**:
  1. **A function command never opens a task pane.** `showAsTaskpane()` was
     called by every command, on the assumption that it reveals the pane the user
     already has. It does not: the host opened a **second window running
     `/commands.html`**, the shared runtime's own function file, which is blank
     and has no page in it. That window identified itself \u2014 it logged
     `syncSemanticRibbon` with `ControlIdNotFound`, and that message is emitted
     only by `commands.ts`, never by the task pane \u2014 and it is the same
     fingerprint ADR-0101 recorded, which is why ADR-0101's diagnosis was right
     and this one was wrong twice before it landed.
     Only the Home-tab control opens the pane. A command delivers and returns; if
     no pane is open the instruction waits in the bridge and is consumed on the
     next mount, so the user opens the pane and lands where they asked.
  2. **A successful `setItem` is not a delivery receipt.** The value is read
     straight back and compared. A silent discard is the failure a real host
     produced, and a test asserting only that the call did not throw would pass on
     exactly that host.
  3. **The instruction does not depend on storage.** It goes out over three
     routes, and any one carrying it is enough: a **module variable** (free and
     instant when a shared runtime gives both sides one JavaScript context, which
     is what a shared runtime is _for_), then **`BroadcastChannel`** (same-origin,
     and unlike storage not something a privacy setting switches off), then
     `localStorage`.
     The first two are not redundant, and the reason is worth recording: a
     `BroadcastChannel` does not deliver to the channel that posted. Separate
     documents \u2014 which is when the channel is needed \u2014 hold separate channel
     objects, so it delivers; a shared runtime \u2014 when the variable is needed \u2014 does
     not.
  4. **Every route is cleared on every consume.** An intermediate version returned
     as soon as the in-memory copy was found and left the storage copy behind, so
     the same instruction was handed out twice: once live, and again on the next
     mount, long after the user acted on it. Single consumption has to hold across
     every route or it does not hold at all, and the test that asserted it is what
     found this.
  5. **The in-memory route is not counted as a delivery.** A later version added
     `sharesJavaScriptContext()`, reasoning that `Office.addin` existing meant the
     commands and the pane shared one context. It does not: `showAsTaskpane` being
     available says the runtime is long-lived, not that this module instance is
     shared. So it reported a delivery the module variable could not make, and the
     symptom was a pane that opened and received nothing \u2014 which is the regression
     the user reported between two otherwise identical builds. `announced` and
     `stored` are facts; the in-memory route is a possibility, and a caller cannot
     check it.
  6. **The manifest is unchanged, and ADR-0101 is vindicated.** ADR-0101's
     diagnosis was right: the context menu reached a different pane from the one
     the live pane was on. The failure was never that `TaskpaneId` existed \u2014 it is
     that a _function command_ called `showAsTaskpane()` at all. Removing the id was
     attempted on the strength of a documentation rule untested in this host, and it
     removed the pane's identity without giving the shared runtime one to use, which
     made the fallback worse rather than better.
- **Consequences**:
  - `localStorage` remains blocked on the host that reported it. Nothing here
    changes that; it is simply no longer load-bearing.
  - `ADR-0079`'s "delivered whenever it is pressed" no longer depends on the pane
    being closed. It is **still unverified in a real Word**, and the host gate says
    so.
  - A command with no pane open now does nothing visible, and the instruction waits
    for the next mount. That is a real limitation and the correct one: opening a
    blank window is not a way of delivering a command.
  - The `consumeTaskpaneTarget` single-consume race noted in ADR-0104 is still
    unmeasured. Two mounted panes are still a second consumer.
  - **Two diagnoses in a row were wrong, and both were defended with evidence.** The
    first blamed the storage channel when storage was blocked but was not what
    opened the window; the second blamed the `TaskpaneId` on a documentation rule
    nobody had run in this host. What actually identified it was a console message
    in the offending window \u2014 `syncSemanticRibbon`, which only `commands.ts` emits.
    A symptom reported by a user in the _other_ window is evidence, and reading it
    is cheaper than another build-and-sideload cycle.
- **Evidence**: `src/shared/office/taskpaneNavigation.ts`;
  `src/commands/commandHandlers.ts`; `tests/unit/commands/commands.test.ts`;
  `docs/manual-verification.md`.

## ADR-0107: The context menu is a task pane command, not a function command

- Amends: ADR-0106 (a function command never opens a pane \u2014 now it also does not
  need to), ADR-0101 (more than one control may open the pane; one _pane_ is the
  rule).
- Status: Accepted (2026-10-02)
- **Context**: "Context menu currently opens its own pane which works, and the
  ribbon button runs its own instance." Reported from a real Word, and it is the
  most useful sentence in this stretch: the context menu stopped producing a
  blank window, and what remained was that **the two routes are two panes**.
- Microsoft documents two kinds of add-in command, and the distinction is the
  whole defect:

  | Kind                  | What it does         | Who provides the code |
  | --------------------- | -------------------- | --------------------- |
  | **Task pane command** | Opens the pane       | **Office**            |
  | **Function command**  | Runs your JavaScript | Your runtime          |

  A task pane command is declared entirely in markup, and the host resolves the
  pane itself. Our context menu was a **function command** that called
  `Office.addin.showAsTaskpane()` \u2014 which takes no pane id and only promises to
  show "the task pane associated with the add-in". When the host could not
  resolve one it opened the shared runtime's **function file** instead: a blank
  window running `/commands.html`, which identified itself by logging
  `syncSemanticRibbon` with `ControlIdNotFound`, a message only `commands.ts`
  emits.

- **Decision**:
  1. **The context menu becomes a task pane command** (`ShowTaskpane` in the XML,
     `openPage` in the JSON), pointing at the same source location the Home-tab
     entry point uses. Office resolves the pane; no runtime sits in the path able
     to open the wrong page.
  2. **The rule becomes "one pane", not "one opener".** Two controls may open the
     pane; they must name the **same** source. The previous check counted openers
     and would have rejected this change \u2014 a check that fails on the fix is a
     check guarding the defect, which this repository has now done twice.
  3. **No control may declare a `TaskpaneId`** \u2014 **reverted by ADR-0108.** This
     was wrong. A named id is not inherently a _separate_ pane: sharing one is
     precisely how several controls address one pane, and its absence here made
     every pane command its own pane.
  4. **`showAsTaskpane()` leaves the function commands permanently**, so no
     runtime can reintroduce the fallback.
  5. **`Office.addin` is declared in `types/office.d.ts`** \u2014 optional, narrow, as
     the host declares it. It was entirely absent, which is why every call for
     five attempts was a hand-rolled cast and no compiler ever checked the shape.
- **Consequences**:
  - **The context menu no longer names a destination.** A task pane command runs
    no JavaScript, so it cannot write a navigation instruction, and the pane it
    opens will mount on whatever page it last had. Telling an **already-open**
    pane which page to show remains unsolved and is deferred to a second phase:
    the pane would have to announce itself, and that mechanism is unproven in a
    real Word, exactly as `BroadcastChannel` was. It is deliberately not bundled
    with this change so a failure has one cause.
  - **"Review in Editor" is not a model for this.** It is Microsoft's first-party
    pane, with no manifest and no public API to open it. The transferable idea is
    the table above, not the feature.
  - **A repository check must be read against the fix.** Three guards here
    asserted the old shape, and one of them \u2014 "exactly one ShowTaskpane control"
    \u2014 would have failed the correct manifest. They now assert one _destination_.
  - The host gate stays open. A green build and two panes is the failure this
    guards against, so it closes only by a person in a real Word after a full
    sideload cycle.
- **Evidence**: `manifest.xml` (`ToneForgeSemanticContextControl`);
  `manifest.json` (context menu `actionId`); `scripts/validate-manifest.mjs`
  (`validateSingleTaskPane`); `src/commands/commandHandlers.ts`
  (`routeToTaskpane`); `src/types/office.d.ts` (`Office.Addin`);
  `tests/unit/architecture/oneTaskpane.test.ts`;
  `tests/unit/commands/commandContracts.test.ts`;
  `plans/context-menu-pane-routing.md`; Microsoft: _Add-in commands_, _Show or
  hide the task pane of your Office Add-in_. **Decision 3 is reverted by ADR-0108,
  which restores the `TaskpaneId` and corrects what this record claims about it.**

## ADR-0104: The pane belongs to the shared runtime, and is therefore not named

- Amends: ADR-0101 (rule 1 named the pane `ButtonId1`; the name was the second identity).
- Status: **REVERTED by ADR-0108 (2026-10-02).** Kept because the reasoning
  below is the clearest example in this log of a documented rule read past its
  scope: it is not wrong that a shared runtime supports one pane, and it is wrong
  that this follows by removing the id. It did \u2014 and with no id every pane command
  became its own pane.
- **Context**: ADR-0101 converted all eight ribbon controls to `ExecuteFunction`
  because Word keys a task pane on the `TaskpaneId` a `ShowTaskpane` action names.
  It left that name in place on the one control that opens the pane, and the fork
  survived: choosing Semantic Review from the right-click menu still opened a
  second add-in window beside the live one. Reported from a real Word.
- A `TaskpaneId` names a **separate** task pane. This manifest declares a
  long-lifetime shared runtime on the same `<Host>`, and a shared runtime supports
  exactly one task pane, so the name was a second identity for the same add-in. The
  consequence is specific and was measured in the host: with nothing else to show,
  `Office.addin.showAsTaskpane()` — which every command calls — was resolved by the
  host opening **the shared runtime's own function file** as a pane. The extra
  window's console reported its page as `/commands.html`. The user saw a blank
  ToneForge window; the code called a method that resolved successfully.
- **Decision**:
  1. The one `ShowTaskpane` action declares **no** `TaskpaneId`. The pane belongs
     to the shared runtime, and every route — the entry point, the seven commands,
     the context menu — resolves to it.
  2. The rule is **conditional on the manifest**, not hard-coded: a manifest that
     declares a long-lifetime `<Runtime>` may not name a pane; one that does not may.
     Read from the file, because a rule about manifests should follow the manifest.
  3. Both guards that required the defect are inverted. `oneTaskpane.test.ts`
     _asserted_ that `<TaskpaneId>ButtonId1</TaskpaneId>` was present, and
     `validateSingleTaskPane` required the same id — the repository's check
     demanded the element that caused the fault. It now forbids it, and asserts the
     shared runtime whose presence makes the prohibition true rather than arbitrary.
  4. The manifest's prose no longer describes the pane by an id it does not have.
- **Consequences**:
  - **A check can demand the defect.** This is the third time a green repository has
    passed on a manifest the host rejected, and the first time the check was not
    merely blind but _positive_ about the wrong thing. A test that asserts a
    specific value is not a weaker version of one that asserts its absence; it is a
    different claim, and it is falsifiable only by the defect.
  - A `<Control>` is no longer uniquely identified by its pane. Word's own uniqueness
    rule is about UI element ids, and the entry point keeps its `id`, so nothing else
    moves.
  - The unified manifest is unaffected and stays the primary: its `openPage` action
    already addressed one pane, which is why the fork was XML-only (ADR-0070).
  - **The host gate stays open.** A build that passes and two panes is the failure
    this guards against, so it is closed only by a person in a real Word, after a full
    sideload cycle — Word caches the manifest at registration.
  - One question is still open and is not this ADR's to answer: whether the
    `storage` event carries a command from the shared runtime to an open pane at
    all. The pane identity is fixed; the delivery channel is measured separately, and
    the bridge now logs who wrote and who consumed each instruction.
- **Evidence**: `manifest.xml` (`ToneForgeTaskpane` action, `Runtimes`);
  `scripts/validate-manifest.mjs` (`validateSingleTaskPane`, `declaresSharedRuntime`);
  `tests/unit/architecture/oneTaskpane.test.ts`;
  `tests/unit/commands/commandContracts.test.ts`;
  `src/shared/office/taskpaneNavigation.ts`; `docs/manual-verification.md`.

## ADR-0105: A caret is a caret because its text is empty, not because its offsets agree

- Amends: ADR-0103 (the caret path could not be reached; `Paragraph.getRange` is
  WordApi 1.3, not 1.1).
- Status: Accepted (2026-10-02)
- **Context**: "Paragraph identification based on cursor location does not work,
  but selecting text does" — reported from a real Word, and accurate. ADR-0103 had
  shipped a caret path an hour earlier.
- It had never run. The capture checked its offsets first: `if (start < 0 || end <
start) return no-selection`. A real Word reports a bare caret as `start: 1193,
end: 1192`, so that guard returned nine lines **above** the caret branch and the
  user was told "There is nothing to review here. Click inside a paragraph, or
  select the text you want checked" — the exact sentence describing the feature
  that was sitting unreachable below it. The guard was written for the drag case,
  predates the caret feature, and silently ate it.
- No test could see it, because every fixture supplied an ordered pair. That is
  ADR-0100's shape for the third time: the double was the thing that was supposed to
  catch this, and it modelled a tidier host than the one that failed.
- **Decision**:
  1. **Order the offsets; do not refuse them.** A pair is unusable only when one of
     the two is missing. `min`/`max` also makes a right-to-left drag produce an
     anchor the revision adapter can hold, since its precondition compares `text`
     against an ordered span.
  2. **Empty text is the caret test.** `text.trim().length === 0` is what
     distinguishes a caret, and it is the fact the user can see. `end === start` was
     a second way of asking, and one the host can answer "no" to while the text is
     plainly empty.
  3. **Every refusal names itself.** The caret path returned bare `null` at five
     points, which reaches the page as "nothing is selected" and is the same
     conflation `SelectionScopeResult` was split to remove, re-entered one layer
     down. Each now carries a `refusalCategory`, and the branch decision logs the
     offsets that produced it.
  4. **The `WordApi 1.1` claim was wrong and is corrected.** `Word.Paragraph.getRange`
     is **WordApi 1.3**; ADR-0103, the declaration in `types/office.d.ts` and the
     comment in `capabilityProbe.ts` all said 1.1 and "is everywhere", while
     `manifest.xml` requires only 1.1. The method is still checked at runtime and
     still optional, which is the correct shape — the claim behind it was the part
     that was wrong, and it is corrected rather than relied on.
- **Consequences**:
  - A feature can ship, pass a review, and be dead on arrival when a guard written
    before it can reach it. The generalisable rule is the one ADR-0100 states: a
    check is only as good as the host it models, and a fixture supplied with a
    fixture-friendly shape is a hole in the suite dressed as its opposite.
  - Two new tests carry the pair that would have caught it: an inverted caret pair
    must still expand, and an inverted drag must arrive ordered.
  - The diagnostic fields are named to survive `redactDiagnosticContext`. `keyPresent`
    and `documentPath` were both redacted to `[REDACTED]` and `[REDACTED_CONTENT]`
    by the `/key/` and `/document/` rules, which would have made the logs useless in
    the one place they were needed.
  - Still unverified in a real Word: whether this host's caret paragraph has
    `getRange` at all, and whether a caret inside a table cell or a text box
    resolves to the paragraph the user is looking at. The refusal categories now
    distinguish those answers.
- **Evidence**: `src/word/selectionScope.ts`; `tests/unit/word/selectionScope.test.ts`;
  `src/types/office.d.ts`; `src/word/capabilityProbe.ts`; `docs/manual-verification.md`.

## ADR-0108: One pane is a shared TaskpaneId, not the absence of one

- **Reverts**: ADR-0104, which removed the `TaskpaneId` and forbade it in checks.
- Amends: ADR-0101 (one control opens the pane, and now so does the context menu,
  sharing that pane's identity), ADR-0107 (its decision 3 was wrong).
- Status: Accepted (2026-10-02)
- **Context**: ADR-0107 made the context menu a task pane command, and a real Word
  reported the result plainly: _"the context menu currently opens its own pane
  which works and the ribbon button runs its own instance."_ A blank window had
  become a second **working** window.
- The _Action element_ reference states the rule this had been reading backwards:
  _"When you have multiple `ShowTaskpane` actions, use a different `<TaskpaneId>`
  if you want an **independent** pane for each. **Use the same `<TaskpaneId>` for
  different actions that share the same pane.** When users choose commands that
  share the same `<TaskpaneId>`, **the pane container will remain open** but the
  contents of the pane will be replaced with the corresponding Action
  `SourceLocation`."_
- **What ADR-0104 got wrong.** It removed the id on the reasoning that a shared
  runtime must carry no `TaskpaneID`. That guidance concerns the **auto-open**
  convention (`Office.AutoShowTaskpaneWithDocument`), not a prohibition on naming
  a pane — and the authoritative element reference shows sharing an id as the
  normal pattern for several controls addressing one pane. Removing it was not
  neutral: with no id, **two `ShowTaskpane` actions are two independent panes**,
  which is exactly what the host then showed.
- **Decision**:
  1. **Restore `<TaskpaneId>ButtonId1</TaskpaneId>` on every pane command**, so the
     context menu and the ribbon entry point raise the same container. This is
     Microsoft's documented meaning of one pane.
  2. **The guard is one IDENTITY.** Every pane-opening control must carry **the
     same** id — neither "no id" (ADR-0104, wrong) nor "one opener" (ADR-0107,
     also wrong, and it would have rejected the correct manifest).
  3. **The pane reads the selection when it is summoned**, with no channel. A fresh
     pane reads on mount; a pane already open re-reads on
     `onVisibilityModeChanged`. `readSelectionScope()` already handles a dragged
     selection and a caret expanded to its paragraph (ADR-0105, verified in a real
     Word), so this is working code invoked at the right moment rather than new
     capability. **No cross-document channel is involved**, which matters because
     `localStorage` is blocked on the host that reported the original bug
     (ADR-0106).
  4. **`Office.addin` is declared** in `types/office.d.ts` (optional, narrow) and
     reached through `shared/office/taskpaneVisibility.ts`. It was absent
     entirely, which is why every call was a hand-rolled cast.
- **Consequences**:
  - **Four diagnoses in this area were wrong**, and three of them changed the
    manifest. What finally identified each was evidence from the host — a console
    line in the offending window, then a report of which window opened which.
    **A repository check must be read against the fix**: three guards here
    asserted a shape, and each was wrong in the direction that made the defect
    look correct.
  - **"No id" and "one opener" are both wrong answers to one question.** The
    question is how many _identities_ exist, and one shared id answers it.
  - `onVisibilityModeChanged` firing when an **already-open** pane is raised is
    documented but **unverified in this host**, and no claim is made that it is.
    If it does not fire, the pane still reads on mount and the manual control
    remains — a smaller gap, not a regression.
  - The context menu still cannot _name_ a destination: a task pane command runs
    no JavaScript, so there is no instruction to carry. The pane decides for
    itself by reading, which is why it lands on Semantic Review's scope rather
    than being told to.
  - The host gate stays open. Only a person in a real Word, after a full sideload
    cycle, can close it.
- **Evidence**: `manifest.xml` (both `ShowTaskpane` actions);
  `scripts/validate-manifest.mjs` (`validateSingleTaskPane`);
  `src/types/office.d.ts` (`Office.Addin`, `VisibilityMode`);
  `src/shared/office/taskpaneVisibility.ts`; `src/taskpane/pages/SemanticReview.tsx`;
  `tests/unit/shared/office/taskpaneVisibility.test.ts`;
  `tests/unit/architecture/oneTaskpane.test.ts`; `plans/context-menu-pane-routing.md`;
  Microsoft: _Action element_ (`TaskpaneId`), _Show or hide the task pane of your
  Office Add-in_.

## ADR-0109: The page a command loads is the instruction it carries

- Amends: ADR-0108 (decision 3's consequence that the context menu "cannot _name_ a
  destination" is resolved by this ADR), ADR-0107, ADR-0101.
- Status: Accepted (2026-10-02)
- **Context**: ADR-0108 restored one pane, and left a consequence standing: a task
  pane command is _"code provided by Office"_, so it runs no JavaScript of ours and
  has no channel on which to tell an open pane where to go. It opens the pane, and
  the pane then reads the selection for itself. That satisfies "review what I
  selected" but not "land on Semantic Review": both routes loaded the same page.
- The same Microsoft sentence that settles the identity also settles the page.
  Commands sharing a `TaskpaneId` keep the container open and have _"the contents of
  the pane [...] replaced with the corresponding Action `SourceLocation`"_. The
  source location is therefore not merely a destination — it is **the one thing such
  a command can say**, and the only supported way to address a page.
- **Decision**:
  1. **One pane, two pages.** `taskpane.html` is the landing page;
     `semantic.html` is the Semantic Review page. Both are emitted from one entry
     chain — `bootstrap.tsx` holds the mount, `index.tsx` calls `start()`, and
     `semantic.tsx` calls `start("semantic-review")` — so the two pages cannot drift
     in the error boundary, the icon registration, or the root element.
  2. **`Dashboard` takes an `initialPage`**, threaded to the first page the pane
     renders. This is a page of the existing pane, not a second pane and not a
     second runtime with its own identity.
  3. **The context menu keeps `<TaskpaneId>ButtonId1</TaskpaneId>` and points at
     `Taskpane.Semantic.Url`.** The pane reads the selection on mount as before
     (ADR-0108 decision 3), so the deep link composes with the read rather than
     replacing it.
  4. **A check that restated the arrangement was replaced by one that states the
     rule.** Four places named pages or commands literally and all four broke on the
     addition: the manifest validator exempted one hard-coded pane id, the release
     checker exempted two hard-coded page names, and the build checker asserted a
     hard-coded entry list. Each now reads the page list **from `manifest.json`**,
     and the registry exemption is **by kind** (`openPage` is a task pane command,
     so it is not a function command and cannot be in `commandDefinitions.json`).
  5. **The guard is still one pane.** Differing `SourceLocation`s are now
     explicitly allowed and asserted as the deep link; what must be unique is the
     `TaskpaneId`. Every pane opener's source must still **resolve** — a `resid`
     with no resource opens nothing and reports nothing (ADR-0082).
- **Consequences**:
  - **A task pane command cannot read, only load.** The selection read stays in the
    page. That is a real division of labour, not a workaround: the command chooses
    the page, the page chooses the text.
  - The repository's page and entry lists were **couples to the manifest**. Three of
    them failed the moment a second page was added, and one of those failures was in
    the _fixture_, not the product. Data-driven lists remove the class.
  - `semantic.html` is bundle-checked like every other page, so a second page that
    shipped no JavaScript — a blank pane, the exact ADR-0101 symptom — fails the
    build rather than the user.
  - **Host evidence: one host reported working (2026-10-02).** After a full
    registration cycle in Windows desktop Word, the maintainer reports one pane,
    on Semantic Review, with the selection read, and the ribbon button still on the
    landing page. It was **not** a per-step record: whether the container is raised
    or replaced, and whether `onVisibilityModeChanged` fires on a raise
    (ADR-0108), were not observed in isolation and remain untested paths. Mac and
    Word on the web are open, so `word-host-evidence` stays **pending** overall.
    See `docs/manual-verification.md`.
- **Evidence**: `manifest.xml` (`Taskpane.Semantic.Url`, shared `TaskpaneId`);
  `manifest.json` (`taskpaneSemantic` runtime, `openPage` action);
  `src/taskpane/semantic.html`, `src/taskpane/semantic.tsx`, `src/taskpane/bootstrap.tsx`,
  `src/taskpane/index.tsx`; `src/taskpane/shell/PaneRouter.tsx` (`initialPage`);
  `webpack.common.js`, `webpack.prod.js`, `webpack.dev.js`;
  `scripts/validate-manifest.mjs` (`validateSingleTaskPane`, registry exemption);
  `scripts/check-release-package.mjs` (`manifestPages`), `scripts/check-build-artifacts.mjs`;
  `tests/unit/architecture/oneTaskpane.test.ts`, `tests/unit/commands/commandContracts.test.ts`;
  Microsoft: _Action element_ (`TaskpaneId`, `SourceLocation`).

## ADR-0110: Wording belongs to the profile, protection belongs to the governance policy

- Amends: ADR-0061 (governance policy is authorable, and takes precedence over
  learned evidence)
- Status: Accepted (2026-10-03)
- **Context**: the governance policy page carried three wording editors —
  preferred terms, banned terms and required terms — under a `terminology` key on
  `GovernanceProfileSchema`. Two problems, and they were not the same problem.
  First, governance governs **protection and editability**: which regions may be
  changed, how severely a finding is treated, who may override what. A house's
  preferred spelling is none of those, so the placement was wrong on its own terms.
  Second, and worse, **two of the three fields were read by nothing at all**.
  `resolveHouseStyle` and `resolveLanguage` merged governance wording into the
  resolved policy, but no rule, no planner branch and no `src/ai/` module read a
  terminology value — so the page persisted three vocabularies, validated them on
  save, and none of them could affect a single finding. `requiredTerms` was the
  worst case: it was editable, it was type-checked, it round-tripped through
  storage, and it was inert.
- **Decision**: split the record along what each half governs.
  - **The style profile owns wording.** `language.terminology`,
    `language.bannedTerms` and `language.requiredTerms` live on
    `LanguageConventionProfileSchema`, are authored in the deterministic style
    editor beside the rules that consume them, and are read by
    `findTerminologyIssues`. `TerminologyPolicySchema` and the `terminology` key
    are **deleted** from the governance profile.
  - **The governance policy keeps protection, scope, editorial pinning and rules**,
    unchanged.
  - **`requiredTerms` becomes enforced rather than stored.** A required term is a
    house word that must appear somewhere in the document. When it is absent the
    rule emits `language.terminology.missing` — a **report-only** finding, declared
    in `DETERMINISTIC_REPORTED_ONLY_CATEGORIES`, carrying a zero-length range at
    offset 0 and **no** `safeBatchKey`. Nothing is ever inserted into the author's
    document automatically; there is no correct place to put a word the author did
    not choose to write, so the honest output is the observation and a "Go to
    item" affordance.
  - **A row per rule, not a `term: replacement` line format.** Each rule exposes
    source, replacement, `wholeWord`, `caseSensitive` and `severity`. A flat text
    format can express a substitution and nothing else, so writing it back would
    have silently dropped the other four fields — a user who set a mandatory term
    would reopen the page and find it reset to advisory.
  - **Zod strips the retired key on load.** A governance record written before this
    change still parses; its `terminology` is discarded rather than honoured. That
    is the desired outcome, and it is asserted rather than assumed.
- **Consequences**:
  - There is now **one** place a wording value is stored and one place it is read.
    The prior arrangement could not drift, because neither copy was ever read —
    but it also could not work, and a user editing one saw no effect from the other.
  - The removal was safe here because there are no users to migrate: no stored
    governance record can hold a value anyone depended on. If that changes, the
    migration belongs at the version boundary and not in a read path (ADR-0092).
  - `resolveHouseStyle`/`resolveLanguage` lost their governance parameter. A merge
    that copied protection settings into wording would have re-blurred the same
    line this ADR draws.
  - `resolveResolvedPolicy` no longer imports `TerminologyRuleSchema` at all,
    which is what makes the separation checkable rather than documentary.
  - **Known residue, deliberately not hidden**: the preferred-term finding still
    carries the category `houseStyle.terminology` while its `profilePath` is
    `language.terminology.<id>`, and `houseStyle.terminology` is also a
    `GOVERNANCE_RULE_SOURCES` binding. The category name now contradicts the field
    that produced it. Renaming it is a taxonomy change with a planner and registry
    blast radius, so it is recorded as its own follow-up rather than smuggled in
    here — but it is a **real inconsistency**, not a naming preference.
  - **ND-13 — a second set of terminology fields was inert, and is now gone.**
    `HouseStyleSchema.preferredTerminology` (a flat `Record<string, string>`) and
    `HouseStyleSchema.bannedTerms` looked authoritative: authored in the House
    style panel, validated on save, persisted through a round trip. They produced
    **no findings at all**, because `ruleRegistry.ts` calls
    `findHouseStyleIssues` through
    `selectCategories(..., ["houseStyle.capitalization.titleCase"])` — the
    terminology checks were filtered out of every report in favour of the
    `language` rules. This is the "it saved but ignored my entry" failure, and it is
    why `PROFILE_FIELD_PATHS` now declares `houseStyle.capitalization.titleCaseWords`
    at all: the list named no `houseStyle` field, so the mechanism meant to catch
    an unreachable field was not looking at that section.
    Both fields, and both checks, are **deleted**. `findTerminologyIssues` is the one
    terminology engine and is strictly more capable than the flat record it
    replaces — a `TerminologyRule` carries `wholeWord`, `caseSensitive`, `severity`
    and a scope, where `Record<string, string>` carried a term and a replacement and
    nothing else. The House style form still exists and now writes the live record,
    through a merge that preserves a matched rule's severity and scope.
    The construction-report fixture is the other half of the evidence: it passed
    over this defect for months because `findTerminologyIssues` also reads
    `language.legacyPreferredTerminology`, so the corpus satisfied the engine
    through a neighbouring field while the field under test did nothing.
- **Evidence**: `src/core/domain/GovernanceProfile.ts` (`TerminologyPolicySchema`
  deleted); `src/core/domain/StyleProfile.ts` (`LanguageConventionProfileSchema.requiredTerms`);
  `src/core/domain/ResolvedPolicy.ts`; `src/rules/language.ts`
  (`findTerminologyIssues`);
  `src/changes/deterministicChanges.ts` (`DETERMINISTIC_REPORTED_ONLY_CATEGORIES`);
  `src/taskpane/components/GovernancePolicySection.tsx`,
  `src/taskpane/components/DeterministicStyleSections.tsx`;
  `tests/unit/core/state/terminologyPersistence.test.ts`,
  `tests/unit/rules/requiredTerms.test.ts`,
  `tests/unit/core/domain/GovernanceProfile.test.ts`.

## ADR-0111: A profile setting is either enforced or absent — there is no third state

- Amends: ADR-0091 (a standard the user cannot set is not wired, and the §11 audit
  cannot see it)
- Status: Accepted (2026-10-03)
- **Context**: three separate fields looked authoritative, were editable, and
  governed nothing. `units.symbols`'s _keys_ were read only to word a casing
  message, so a house saying `kilogram → kg` got no finding for a document writing
  "5 kilogram". `language.locale` was a free-text box labelled "recorded, not
  enforced" and was excused in `METADATA_ONLY_PROFILE_PATHS`. And the term map behind
  `houseStyle.preferredTerminology` (ND-13) validated and persisted without ever
  reaching a report.

  The excuse list is what makes this an ADR rather than three fixes. It worked as
  intended — it stopped the audit flagging a deliberate omission — and in doing so it
  **laundered three settings into looking deliberate**. A reviewer reading
  `METADATA_ONLY_PROFILE_PATHS` would conclude someone had considered the field and
  decided; in each case nobody had.

- **Decision**: a profile field is either read by a rule with a body, or it does not
  exist. There is no list of excused-but-unwired settings.
  - **`METADATA_ONLY_PROFILE_PATHS` is now empty**, and stays in the codebase
    because an empty list is a _claim_ — every field is read — and is checkable.
  - **`language.locale` supplies the default numeric date shape** when the profile
    declares no preferred format of its own. An explicit format always wins, so a
    house writing `31/05/2026` under an `en-GB` locale keeps its own convention.
    It is a closed enum, because a free string accepts a typo that parses cleanly and
    then matches nothing.
  - **`describeDateShape` now separates `dmy` from `mdy`** when the first field
    exceeds 12, and returns `numeric` when both readings are valid. This is the
    boundary that keeps the locale honest: it silences the _unambiguous_ wrong-order
    case and leaves the ambiguous one to the existing `requireUnambiguous` refusal. A
    locale that resolved `05/03/2026` by convention would be the tool deciding which
    day a date names.
  - **`units.symbols` reads its keys.** A named unit written where the house prefers
    its symbol is now a `language.unit.preferredSymbol` finding — a named
    substitution, correctable because a name and its symbol denote the same
    quantity. That is a stronger claim than the spacing rule beside it makes, and the
    difference is deliberate: swapping `kilogram` for `kg` restates a measurement,
    whereas inserting a space changes the written form.
- **Consequences**:
  - **A behaviour change a user can see.** A profile with no declared date format now
    reports day-first dates under the default `en-US`, where it previously reported
    nothing. That is the point — the silence is what made the setting decorative —
    but it is a behaviour change and is recorded as one rather than shipped quietly.
  - **The registry guard caught the omission.** `unwiredProfilePaths()` failed until
    `language.locale` was added to a rule's `profilePaths`, even though
    `findDateIssues` already read it. A field counts as wired only when a rule with a
    body _claims_ it, which is stricter than "something reads it" and is the right
    strictness: it stops a real reader excusing itself by accident.
  - **The locale is still not a spelling dictionary.** It drives one convention
    because that is the one where a wrong guess would misreport a date. Inferring
    spelling from it by default would reintroduce the generic US/UK variant
    table spec §4.3 removed, which existed only to duplicate Word's spellchecker.
    **Revised (2026-12-19, D2):** ADR-0154 now authorizes a closed, data-only
    spelling and hyphenation/compound variant lexicon for internal consistency
    and limited policy compliance only when `variants.spelling.enforceLocale` is
    explicitly `true` (effective default `false`); otherwise the locale still
    does not drive spelling. The generic US/UK variant table and spelling
    correctness remain excluded.
- **Evidence**: `src/core/domain/StyleProfile.ts` (`LOCALE_OPTIONS`,
  `LOCALE_DATE_SHAPES`, `LocaleSchema`); `src/rules/language.ts`
  (`describeDateShape`, `findDateIssues`, `findUnitIssues`);
  `src/analysis/deterministic/ruleRegistry.ts`
  (`METADATA_ONLY_PROFILE_PATHS`, `language/dates`); `unwiredProfilePaths()`;
  `tests/unit/rules/localeEnforcement.test.ts`,
  `tests/unit/rules/unitPreferredSymbol.test.ts`.

## ADR-0112: A rule may read only a field a control can write

- Amends: ADR-0111 (a field is either read by a rule or it does not exist), and
  ADR-0091 (the §11 audit cannot see an unreachable setting)
- Status: Accepted (2026-10-03)
- **Context**: implementing `language.abbreviations.preferredExpanded` required
  asking where a user sets it. The answer was nowhere.

  Abbreviations, numbers, dates, currency and units were all declared in the
  profile schema, read by registered rules, and named in a rule's `profilePaths`.
  `unwiredProfilePaths()` therefore reported every one of them as covered, and the
  §11 audit reported none of them as a defect. But **no control anywhere in the
  product could write them**. The House style panel holds terminology, banned
  terms, title-case words and one sentence-case toggle; a sentence in the Language
  section pointed users at it for the rest. In the running product every one of
  those subsections sat at its schema defaults, and no rule in them could fire —
  including the units-symbol and locale behaviour ADR-0111 had just added.

  The registry audit is structurally blind to this. It reads `profilePaths`, which
  is a declaration by the rule about what it reads. It has no view of the editor at
  all, so "a rule reads a field" is indistinguishable from "a user can set a
  field".

- **Decision**: the two halves are joined at the editor, and the claim is tested.

  - **Every field the language rules read now has a control** in the Language
    section: the proper-noun, prohibited-capitalisation and heading-case settings;
    the four abbreviation vocabularies; the four number conventions; the date
    format list and the ambiguity switch; the five currency conventions; and the
    three unit conventions including `units.symbols`.
  - **`headingCase` is enforced rather than merely declared.** It was named in
    `language/capitalisation`'s `profilePaths` while nothing read it — the last
    false claim of the ND-3 family, missed by the registry for the same reason it
    missed `preferredExpanded`. A heading is identified by its paragraph style, and
    the three conventions are correctable to different degrees: `upper` and `title`
    raise or cap one letter inside a word and are correctable; `sentence` is
    reported without a correction, because lower-casing a word the profile has not
    listed as a proper noun may destroy one. Acronyms are never reported — flagging
    `IBM` in a heading would make the rule cry wolf on every document that names a
    product. The rule is silent on a non-English Word, where the style is named
    "Überschrift" rather than "Heading"; that is stated in the code rather than left
    for a user to discover.
  - **`preferredExpanded` is enforced.** A long form written where the house prefers
    the short one is a `language.abbreviation.preferredExpanded` finding. It is read
    _together with_ `requireFirstUseExpansion`, because a house may legitimately
    want the long form once and the short form after: a long form preceding the
    first short form is the expansion the profile demanded, and reporting it would
    ask the user to delete what the other rule just told them to add. Where a form
    is also in `prohibitedVariants`, the prohibited rule wins the claim — two owners
    for one character is ND-2, and the stricter of the two is the one to keep.
  - **The tri-state settings get a tri-state control.** `requireFirstUseExpansion`
    is `optional()` because "the house has not said" differs from "the house said
    no", and a dropdown over `Not set / Required / Not required` is the only control
    that can say it. "Not set" _removes_ the key rather than writing `undefined`,
    because `exactOptionalPropertyTypes` treats the two as different values.
  - **The date shape is a closed vocabulary.** `DATE_SHAPE_IDS` and
    `DATE_SHAPE_LABELS` are shared by the rule and the editor, so an author cannot
    type an id no rule will match. `unrecognised` is not authorable: it is what the
    rule says when it could not read a shape, and a profile must not be able to
    prefer it. Exactly one date format may be `preferred`, because the rule takes
    the first — two would make the answer depend on the order of an array the user
    never sees ordered.
  - **The sentence that pointed at the wrong panel is gone**, replaced by one that
    says where each convention is set and is true of every control on the page.

- **Consequences**:
  - **A defect the registry cannot catch is now caught by the component tests.**
    `tests/unit/taskpane/components/DeterministicStyleSections.test.tsx` drives
    each control and asserts the field the rule reads changed. A rule added without
    a control is still possible — the registry will not object — and that gap is
    recorded here rather than claimed closed.
  - **A second editor of one record is now visible and deliberate.** "Banned terms"
    in this section and "Banned terms (one per line)" in the House style form both
    write `language.bannedTerms` (ADR-0110). Making the two accessible names exact
    surfaced a `ProfileEditor` test that had been matching both by prefix and by
    display value, and asserting on whichever the DOM happened to list last.
  - **The banned-terms control had no accessible name at all.** A heading above it
    is a visual grouping, not a label. It is now wired with `aria-labelledby`, and
    every field in the section names its hint through `aria-describedby` rather
    than folding the hint into the accessible name.
  - **The shared line parser now takes the vocabulary it reports in.**
    `parseTerminology` accepts a `TermNouns` argument, so an abbreviation field
    says `Preferred short form line 1 must use "long form: short form"` instead of
    telling a user their approved abbreviation must use `term: replacement`. The
    default wording is unchanged, so every existing message is byte-for-byte the
    same.

- **Evidence**: `src/rules/language.ts` (`findAbbreviationIssues`,
  `describeShape`); `src/analysis/deterministic/ruleRegistry.ts`
  (`language/abbreviations`); `src/changes/deterministicChanges.ts`;
  `src/core/domain/StyleProfile.ts` (`DATE_SHAPE_IDS`, `DATE_SHAPE_LABELS`);
  `src/taskpane/components/DeterministicStyleSections.tsx`;
  `src/taskpane/settings/terminologyText.ts` (`TermNouns`);
  `tests/unit/rules/preferredExpanded.test.ts`;
  `tests/unit/taskpane/components/DeterministicStyleSections.test.tsx`.

## ADR-0113 — The em dash has two representations and no spacing setting

- **Status**: Accepted
- **Date**: 2026-10-03
- **Owner decision**: D3

### Context

`TypographyRulesSchema` carried two dash settings that turned out to be one
setting and one hazard.

`emDash` was `z.enum(["em", "hyphen", "space"])`. The `"space"` member made
`checkEmDash` report **every** dash — em or double hyphen — under
`category: "typography.emDash"`, with the message `Use a plain space instead of
em dash (—) or double hyphen (--)`. `typographyReplacement` then answered that
message with `" "`. The result was a correctable finding whose correction deletes
a punctuation mark the author put there, and it was reachable from the _Em dash_
dropdown itself, not from a control that looked like it was about spacing.

`emDashSpacing` was `z.enum(["spaced", "tight"])`. Its check reported the dash
together with a character it did not own: `range` covered only the dash, while
`evidence` and the `precondition` covered `text.slice(start - 1, end + 1)` — the
dash plus one character on each side. `typographyReplacement` answered `tight`
with the dash alone and `spaced` with `" — "`, so accepting the correction under
`tight` rewrote a range whose precondition did not match the text it was
replacing, and accepting one under `spaced` removed two spaces that were not
themselves reported as findings.

Neither setting could be justified on its own terms. Whether a dash _takes
surrounding spaces_ is a question about the author's spacing, not about how the
dash is _encoded_; and no correction the product can build should ever reduce a
punctuation mark to whitespace.

### Decision

1. `emDash` is `z.enum(["em", "hyphen"])`. The `"space"` member is removed from
   the schema, so no profile — authored fresh or loaded from storage — can ask
   for it.
2. `emDashSpacing` is removed: from `TypographyRulesSchema`, from
   `PROFILE_FIELD_PATHS`, from `DASH_CATEGORIES` and the rule's `emits` /
   `profilePaths`, from `DETERMINISTIC_CORRECTABLE_CATEGORIES` and the planner's
   `case` list, from `typographyReplacement`, from `ProfileFormValues` /
   `profileToValues` / `buildCandidate` and its dropdown, and from the
   `diffProfiles` field table in `src/style/versioning.ts`.
3. `typography.enDashSpacing` is retained. It is a separate setting, it is not
   implicated in either defect, and removing it would be an unrelated withdrawal.
4. `checkEmDash` is now two symmetric branches: whichever representation the
   house did _not_ pick is the one deviation, and each finding's range is exactly
   the mark it names. A document carrying both an em dash and a double hyphen
   under `emDash: "em"` yields one finding, for the double hyphen.
5. No data migration is written. Per the product-owner direction there are no
   users, so no stored profile can hold either value. `loadState` still falls back
   to defaults on a parse failure (ADR-0010); this ADR adds no code path to rely
   on that.

### Consequences

- **A correction can no longer delete punctuation.** There is no authored
  profile for which `planDeterministicChange` returns a change whose replacement
  is `" "` for a dash, because no schema value can produce that finding.
- **The audit's §16 hazard is closed at the source.** Removing only the spacing
  setting would have left `"space"` reachable from the Em dash dropdown. Both
  halves had to go; the schema is where the hazard was, so that is where it was
  removed.
- **The planner's `typography.emDash` case is now two-valued.**
  `typographyReplacement` reads `/double hyphen \(--\) instead/i` and returns
  `"--"` or the em dash; an unrecognised message gets the em dash rather than a
  guess about a third form. The rule only ever emits those two messages.
- **A profile authored with `"space"` would fail to parse** rather than being
  silently reinterpreted. With no users this cannot happen; if users are
  introduced later, a migration step must map `"space"` to `"em"` before the
  storage key is bumped (ADR-0015).
- **The em dash is no longer checked for spacing, so a house that cared about
  `— word —` cannot express it.** That is the intended direction: the check was
  unsafe to correct, and a report-only variant would be the way to restore it.

### Evidence

`src/core/domain/StyleProfile.ts` (`TypographyRulesSchema`);
`src/rules/typography.ts` (`checkEmDash`, `CATEGORY_PROFILE_PATHS`);
`src/analysis/deterministic/ruleRegistry.ts` (`DASH_CATEGORIES`,
`PROFILE_FIELD_PATHS`, `typography/dashes`);
`src/changes/deterministicChanges.ts` (`typographyReplacement`,
`DETERMINISTIC_CORRECTABLE_CATEGORIES`, `planDeterministicChange`);
`src/taskpane/components/ProfileEditor.tsx` (`ProfileFormValues`, the Em dash
dropdown); `src/style/versioning.ts` (`diffProfiles` field table);
`tests/unit/rules/typography.test.ts`;
`tests/unit/changes/planner.test.ts`.

## ADR-0114 — A profile says what the house asked for; the host says what it can read

- **Status**: Accepted
- **Date**: 2026-10-03
- **Plan item**: Phase 4, item 15

### Context

`ListFormattingStandardSchema`, `TableFormattingStandardSchema`,
`HeaderFooterStandardSchema` and `PageStandardSchema` each carried a
`supported: z.boolean().default(false)`. A user set it from the profile editor,
and the analyzer gated on it _and_ on a probed capability:

```ts
if (!standard || !standard.supported || capabilities.supportsTables !== true) return [];
```

Two facts were being mixed under one name.

1. **The flag asserted something about the host that no user can know.** Ticking
   "check tables" read as "this Word can read tables". It cannot: the capability
   probe answers that, and the probe's answer is right beside the flag. The flag
   added no capability and removed the need to look at one.
2. **It duplicated the gate.** The conjunction was already `user flag AND
capability`, so the same question — can this host read tables? — had two
   answers in two places, and the user-editable one was the one a reader of the
   profile schema would take as authoritative.

The name also inverted the direction of responsibility in the editor. A house
deciding "we do check table styles" is stating its own standard; a house
asserting "this Word supports tables" is stating a fact about somebody else's
software. `DeterministicStyleSections` had already derived the honest version of
the second half, per-section, from the probed capabilities — so the product
already contained the right answer and simply also exposed a wrong one as an
editable field.

### Decision

1. The four profile schemas carry **`requested`**, not `supported`. It is the
   house's decision, it keeps the `false` default (a record written before the
   field existed must not start firing a check nobody asked for), and it is
   renamed rather than aliased so no reader can mistake it for a host fact.
2. The derived half lives in one pure module, `src/formatting/structuralStandards.ts`:
   `standardIsRequested`, `standardIsEnabled`, `standardIsChecked`,
   `familiesNotEnabled`, plus the `STRUCTURAL_STANDARD_CAPABILITY` map and the
   reader-facing `STRUCTURAL_STANDARD_LABELS`.
3. The analyzer gates on `standardIsChecked(family, standard, capabilities)`.
4. `DeterministicStyleSections` derives its per-standard "not read here" note
   from `familiesNotEnabled(capabilities)` instead of carrying its own list of
   capability flags and its own copy of the four reason strings.
5. `HeaderFooterStandardSchema.required` is unchanged. "A header must exist" is a
   statement about the house, not about Word.
6. No migration is written. Per the standing product-owner constraint there are
   no users. A stored `supported: true` is stripped by Zod and the standard
   arrives not-requested and silent — the safe direction, and asserted by test
   rather than assumed.

### Consequences

- **A profile can no longer assert anything about a Word host.** Setting
  `requested: true` on every structural standard on a host that serves nothing
  produces no findings, and the test file proves it for all four families.
- **The editor's note and the analyzer's gate can no longer drift.** They read
  one derivation. The four reason strings moved with the map, so renaming a
  capability is a single edit.
- **`supportsTables` and friends remain optional and are read as `false` when
  absent.** A host that never claimed a capability is not a host that supports
  it; the probe already defaults every Office.js-dependent family to `false` for
  this reason, and the derivation now matches it.
- **The label vocabulary is now pinned by a test.** "Tables" is what the toggle
  says and what the note says; a future edit that makes one "Table formatting"
  fails rather than shipping two names for one thing.
- **`src/formatting` gains a module but takes no new import.** The capability
  shape is declared structurally, so `FormattingCapabilities` and
  `WordCapabilities` both satisfy it without either module importing the other.
  The deterministic boundary (no imports from `analysis` or `word`) is intact.
- **`unwiredProfilePaths()` is unaffected.** `PROFILE_FIELD_PATHS` names the four
  sections as whole objects, so a field rename inside one does not change the
  registry's declared paths.

### Evidence

`src/formatting/structuralStandards.ts` (new);
`src/core/domain/StyleProfile.ts` (`ListFormattingStandardSchema`,
`TableFormattingStandardSchema`, `HeaderFooterStandardSchema`,
`PageStandardSchema`); `src/formatting/analyzer.ts` (`checkListFormatting`,
`checkTableFormatting`, `checkHeaderFooterFormatting`, `checkPageSetup`);
`src/taskpane/components/DeterministicStyleSections.tsx` (`uncheckedStandards`
and the four compare toggles);
`tests/unit/formatting/structuralStandards.test.ts` (new);
`tests/unit/formatting/analyzer.test.ts`;
`tests/unit/analysis/deterministic/deterministicReviewEngine.test.ts`.

## ADR-0115 — A finding names the structure it is about

- **Status**: Accepted
- **Date**: 2026-10-03
- **Plan items**: Phase 4, items 16 and 17

### Context

`checkTableFormatting`, `checkHeaderFooterFormatting` and `checkPageSetup` all
built their finding ranges with one helper:

```ts
function sectionRange(index: number): Range {
  return { start: index, end: index + 1, unit: "section" };
}
```

So a table styling deviation produced `{ start: tableIndex, end: tableIndex + 1,
unit: "section" }`, a header styling deviation produced the same shape from the
_section's_ index, and only a page-setup deviation was telling the truth. Three
structures, one unit name.

That was not cosmetic. `FindingDetail` printed
`Location: {start}–{end} ({unit})` verbatim, so a user was shown "Location: 2–3
(section)" on a table. And `toChangeRange` in both the planner and the
deterministic change builder maps `range.unit === "section"` to a
`ChangeTargetSchema` section target — so had any of these findings ever been
planned, the plan would have addressed a section. They are all
`correctable: false` and never were, which is why nothing wrote to the wrong
place; the mislabel was still a false statement the product made about itself.

`Range` also had no way to say _which_ header, or which table, as distinct from
_how many_ of them. A consumer that wanted to take a reviewer to the thing could
not.

### Decision

1. **`RangeSchema.unit` gains `table`, `header` and `footer`.** A range's unit
   is what its two numbers count, so the fix is to make the count honest.
   `section` retains exactly its own meaning.
2. **`FindingTargetSchema` is added**, a `kind`-keyed discriminated union with
   `text`, `paragraph`, `list`, `table`, `header`, `footer` and `section`. It
   mirrors `ChangeTargetSchema` in `Change.ts` deliberately — same shape, same
   optional `nodeId` / `structuralPath` spelling — rather than introducing a
   second dialect for the same question.
3. **`header` and `footer` targets carry `sectionIndex`.** That is the fact the
   analyzer had to re-derive from a `sourcePath` regex and the one a reader needs
   to find the right section; a range carries exactly one meaning, so the second
   fact belongs on the target.
4. **`makeFinding` derives a paragraph target from the paragraph it was handed**,
   so a paragraph finding cannot point at a different paragraph than the one it
   was raised for. Structural checks pass their own target explicitly.
5. **`src/taskpane/findingLocation.ts` renders the location in words**
   ("Table 3", "Header 6 in section 2", "Characters 11–14"), preferring the
   target and falling back to the range only for a text finding. `FindingDetail`
   uses it. This is the user-visible half of items 16 and 17; the wider card
   redesign is Phase 5 UX-3 and is not attempted here.
6. **`markDirtyNodes` (since deleted) treated any non-character range as a
   whole-document change.** The original three-branch form fell through silently
   for the three new units, which would have meant a structural edit marking
   nothing dirty and leaving stale findings on screen as if the document were
   clean. The helper and its callers were removed in the S08 review follow-up;
   the current incremental run identity is `createRunId` in
   `src/analysis/incrementalCoordinator.ts`, and `src/word/documentObserver.ts`
   replaces findings per accepted scan and discards superseded runs.

### Consequences

- **A table finding no longer claims to be about a section.** It counts in
  tables, and its target carries the table's own `nodeId` and `structuralPath`,
  so `Go to item` has something resolvable to work from.
- **A header finding names the header and its section.** The section index is no
  longer recoverable only by re-parsing a `sourcePath` string downstream.
- **`Range` is wider, so every consumer of `range.unit` had to be considered.**
  `toChangeRange` treats an unrecognised unit as characters, which is the safe
  fallback for a `Change` (no structural change is ever planned from these
  findings). `markDirtyNodes` (since deleted; see decision item 6) over-marked
  rather than under-marked; the current path keeps run identity with
  `createRunId` and re-scans through `documentObserver`.
  `pendingChangeCards.describeRange` reads `ChangeRange`, whose own unit enum is
  unchanged, so a change can never carry a structural unit.
- **The location string is 1-based.** A reader counts tables from one; "Table 0"
  reads as a broken tool. `describeFindingLocation` is a separate pure module so
  the wording is testable without rendering, and so the count-from-one decision is
  in one place.
- **`target` is optional on `FindingSchema`.** Most findings are about text and
  the range already says so; requiring a target on every finding would add noise
  to the common case for no gain.

### Evidence

`src/core/domain/Finding.ts` (`RangeSchema`, `FindingTargetSchema`,
`FindingSchema.target`); `src/formatting/analyzer.ts` (`tableRange`,
`headerFooterRange`, `sectionTarget`, `paragraphTarget`, `makeFinding`);
`src/analysis/incrementalCoordinator.ts` (`createRunId`; `markDirtyNodes`
deleted); `src/word/documentObserver.ts` (current scan/replacement path);
`src/taskpane/findingLocation.ts` (new); `src/taskpane/components/FindingDetail.tsx`;
`tests/unit/taskpane/findingLocation.test.ts` (new);
`tests/unit/formatting/analyzer.test.ts`;
`tests/unit/analysis/incrementalCoordinator.test.ts`.

## ADR-0116 — A heading level is part of the outline, not a paragraph style

- **Status**: Accepted
- **Date**: 2026-10-03
- **Plan item**: Phase 4, item 19

### Context

`planDeterministicChange` had this case:

```ts
case "formatting.headingHierarchy": {
  return single(styleChange(finding, finding.expected ?? headingStyle(finding.message)));
}
```

and `headingStyle` recovered the style to apply by re-parsing the finding's own
message:

```ts
const previous = /follows\s+[”"']?Heading\s+(\d+)/i.exec(message);
// ...previousLevel + 1 -> "Heading N"
```

Two problems, one visible and one latent.

**Latent, and the reason the audit flagged it.** For a `Heading 3` following a
`Heading 1`, the regex captures the level that was _followed_ (`1`) and adds one,
answering `Heading 2` — a level the message never proposed and the author never
considered. Both analyzer findings do set `expected`, so the fallback never fired in
production; but it was a second, divergent answer to a question the rule had
already answered, kept alive only by an `??` no one expected to reach. That is the
shape that becomes a live defect the moment a third caller appears.

**Visible, and the reason the category should never have been correctable.**
Neither `expected` value is a safe single-paragraph edit:

- a heading deeper than `structure.maxHeadingLevel` proposed applying
  `Heading 3` to a `Heading 5`, silently promoting it and severing whatever
  `Heading 4` structure sat between them;
- a skipped level proposed applying the intermediate level (`Heading 2` to the
  `Heading 3`), which is one of at least three legitimate repairs — insert the
  missing heading, renumber everything below it, or accept the gap.

Applying a Word style rewrites the document outline. That is a structural decision,
and the tool does not have standing to make it.

### Decision

1. `headingStyle()` is deleted. A finding's `message` is prose for a reader; a
   planner that parses it is deriving a value from a string nobody promised to keep
   in that shape.
2. `formatting.headingHierarchy` moves from `DETERMINISTIC_CORRECTABLE_CATEGORIES`
   to `DETERMINISTIC_REPORTED_ONLY_CATEGORIES`, and its planner case returns no
   changes. The case is kept, with the reason inline, rather than deleted — the
   registry audit asserts that a rule calling itself non-correctable has said so
   where the planner can see it.
3. `checkHeadingHierarchy` sets `correctable: false` and a
   `correctionReason` on both findings, so the UI states why rather than showing a
   missing button with no explanation.
4. `structure/headingHierarchy` in the rule registry is declared `correctable:
false`. The rule is not removed: it still reports a real deviation.
5. `expected` stays on both findings. It is the level the gap _suggests_, useful
   information to show; it is no longer a correction, and the tests pin that the
   planner produces nothing whether or not it is present.

### Consequences

- **No style change can be planned from a heading-hierarchy finding**, so the
  outline is never rewritten by an Approve.
- **The regex is gone rather than fixed.** Making it read the heading's own level
  would still leave the structural problem, and a parser kept alive only by a
  fallback is a parser nobody maintains.
- **`DETERMINISTIC_REPORTED_ONLY_CATEGORIES` is the honest home.** The registry
  audit already cross-checks it against the planner, so this category is now
  checked in both directions rather than only as "a planner case exists".
- **A user sees the finding and must act in Word.** That is the intended cost of
  not letting the tool choose the author's outline.
- **`structure.allowSkippedHeadingLevels` and `structure.maxHeadingLevel` are
  unaffected** — both still produce findings; only their correctability changed.

### Evidence

`src/changes/deterministicChanges.ts` (`DETERMINISTIC_CORRECTABLE_CATEGORIES`,
`DETERMINISTIC_REPORTED_ONLY_CATEGORIES`, `planDeterministicChange`; `headingStyle`
removed); `src/formatting/analyzer.ts` (`HEADING_HIERARCHY_REASON`,
`checkHeadingHierarchy`); `src/analysis/deterministic/ruleRegistry.ts`
(`structure/headingHierarchy`); `tests/unit/changes/planner.test.ts`;
`tests/unit/formatting/analyzer.test.ts`.

## ADR-0117 — A precondition names every property the rule read

- **Status**: Accepted
- **Date**: 2026-10-03
- **Plan item**: Phase 4, item 18

### Context

The paragraph rule compares fourteen properties:
alignment, line spacing, space after, space before, left indent, right indent,
first-line indent, keep-with-next, keep-lines-together, page-break-before, list
level, style name, and the six character properties.

`paragraphPrecondition` built its `expectedFormatting` from nine of them. Line
spacing, spacing before and after, and all three indents were read by the rule and
silently absent from the precondition.

`matchesFormatting` compares every key the precondition names and skips keys it
does not. So a finding raised about `spaceAfter` carried a precondition that could
not see `spaceAfter`: the plan could be approved, applied, and read back as
verified while the spacing the finding was about had moved. That is a false
confirmation of a write that may no longer correspond to the document — the exact
failure a precondition exists to prevent, produced by a precondition that was
structurally valid and semantically incomplete.

### Decision

1. `FormattingStateSchema` gains `leftIndent`, `rightIndent` and
   `firstLineIndent` (nullable numbers) and `keepNext`, `keepLines` and
   `pageBreakBefore` (nullable booleans). Every field stays optional, so an absent
   key still means "not known".
2. `paragraphPrecondition` now names **everything the rule compares that
   acquisition actually reads**: the three previously-missing spacing and
   indentation properties join the nine it already carried.
3. `paragraphPrecondition` **deliberately omits** the three flow controls. They
   are `null` on every host today — no host reads them — so naming `null` would
   assert "this paragraph has no keep-with-next", which nobody observed. An absent
   key says "not known", which `matchesFormatting` skips.
4. `matchesFormatting` is **not** changed. Treating a `null` expectation as
   "skip" would weaken the gate for properties that genuinely are read, and a
   precondition that refuses for a reason it cannot justify is its own defect.

### Consequences

- **A moved indent or spacing now refuses the plan**, with the property named in
  the reason. This is the behaviour a precondition claims and did not have.
- **Widening the schema cannot introduce a false refusal**, because the caller
  only ever writes keys it read. That is why the flow controls are left out rather
  than written as `null`.
- **`ExpectedFormatting` widens automatically.** It is `z.infer<typeof
FormattingStateSchema>` in `preconditions.ts`, so `matchesFormatting` compares
  the new keys without a second list to keep in step.
- **A host that starts serving a flow control needs no change here**: the field is
  on the schema and acquisition already reports `null` for the unread case, so a
  future `paragraphPrecondition` can name it the day it is real.
- **This is repository-side evidence only.** Whether the live precondition and
  readback paths populate these keys from a real Word host is still the
  human-verified host gate (`docs/manual-verification.md`), and is not closed by
  this.

### Evidence

`src/core/domain/Change.ts` (`FormattingStateSchema`);
`src/formatting/analyzer.ts` (`paragraphPrecondition`);
`src/changes/preconditions.ts` (`ExpectedFormatting`, `matchesFormatting`);
`tests/unit/formatting/preconditionCoverage.test.ts` (new, 14 tests).

## ADR-0118 — A finding's category names the profile section that produced it

- **Status**: Accepted
- **Date**: 2026-10-03
- **Plan item**: Phase 4, item 21 (closes ND-12)

### Context

`findTerminologyIssues` emitted findings under `category:
"houseStyle.terminology"` while the very same finding carried
`deterministic.profilePath: "language.terminology.<id>"`. The category said the
finding came from the house-style section; the profile path said it came from the
language section. Both were on one object, and they disagreed.

Two fields of one finding answering the same question differently is not a naming
tidy-up. The category is what the review UI groups by, what the planner switches
on, what `DETERMINISTIC_CORRECTABLE_CATEGORIES` lists, and what a governance rule
binds to through `ruleForSource`. The `profilePath` is what makes a finding
explainable and groupable. A category pointing at a section the rule does not read
means the review is filed under a chapter of the profile that has nothing to do
with it, and every lookup keyed on the category is a lookup in the wrong place.

The category was also the last of its kind: its two siblings from the same rule —
`language.terminology.missing` and `language.bannedTerm` — were already under
`language.`.

### Decision

1. The category is `language.terminology.preferred`, beside
   `language.terminology.missing` and `language.bannedTerm`.
2. `GOVERNANCE_RULE_SOURCES` moves with it. A governance rule binds to a finding
   _category_; renaming the category without renaming the source would leave every
   terminology governance rule bound to nothing — the same defect pointed the other
   way, and one no test of the rule alone would catch.
3. `GovernancePolicySection`'s label for that source is now "Preferred
   terminology". "House terminology" named the section the category used to lie
   about.
4. No alias and no migration. A category is not persisted by a schema, and the
   standing constraint is that there are no users. A stored _governance profile_
   whose rule names the old source would fail `GovernanceProfileSchema.parse`,
   which `loadState` answers with defaults (ADR-0010) — acceptable here, and
   recorded rather than left implicit.
5. A new test asserts the **general** form: for every finding the terminology
   scanner produces, the family of its category and the family of its profile path
   are the same. A rule that emits across two families fails it, whatever the
   strings happen to be called.

### Consequences

- **The category and the profile path now answer one question the same way**, and
  a test checks it for the findings rather than for the string.
- **A governance rule can still bind to terminology findings**, proven by a test
  that writes a rule against the renamed source and resolves it.
- **`ruleByCategory("houseStyle.terminology")` now returns `undefined`**, asserted
  explicitly so the old name cannot creep back in unnoticed.
- **The rename touched 34 occurrences across 17 files**, all mechanical. The
  registry, planner, fixtures and tests were updated together; nothing was left
  pointing at a category no rule emits.
- **`findTerminologyIssues` is shared** by `language/terminology` and
  `language/bannedTerm`, each filtering to the categories it owns. The new test
  therefore asserts that every produced finding is claimed by exactly one registry
  rule, rather than by one named rule — which is the stronger claim and the one
  that catches an unfiltered category reaching a report with no owner.

### Evidence

`src/rules/language.ts` (`findTerminologyIssues`);
`src/analysis/deterministic/ruleRegistry.ts` (`language/terminology`);
`src/changes/deterministicChanges.ts`
(`DETERMINISTIC_CORRECTABLE_CATEGORIES`, `planDeterministicChange`);
`src/core/domain/GovernanceProfile.ts` (`GOVERNANCE_RULE_SOURCES`);
`src/taskpane/components/GovernancePolicySection.tsx`;
`tests/unit/analysis/deterministic/taxonomyConvergence.test.ts` (new, 14 tests).

## ADR-0119 — A group is decided only by the run that produced its findings

### Context

The engine has always grouped equivalent occurrences and put a batch-safety
verdict on each group (`safeBatchApproval`, `batchRefusalReason`). Nothing read
either: the whole `batchApproval` module was unreachable (ND-7) and
`DetermisticReviewReport.groups` was computed and dropped (ND-9).

The audit's instruction was "render `report.groups` in the Dashboard". Taken
literally that is wrong, and following it would have produced a broken feature
that looked finished.

The Dashboard's findings list reads the **observer's** scan. The only `groups`
the Dashboard could have reached without a new field belonged to the **preview**
run — a different `runDeterministicReview` call with its own acquisition and its
own rule pass, which issues separate uuids for the same problem. The two runs
therefore never share an occurrence id. Joining them by id would report every
occurrence as missing and refuse every group for the wrong reason.

That is not a hypothetical. It is the same class of defect the review gate and
the reviewed-only projection were both repaired for earlier: two places assuming
a finding id means the same thing across runs.

### Decision

`DocumentObserverStatus` carries `groups` from **its own** `runDeterministicReview`
call, replaced on every accepted scan alongside `findings`. Since both come out of
one call, `group.occurrenceIds` addresses `status.findings` exactly.

A new pure module, `taskpane/findingGroups`, joins those groups to the findings
the pane is actually showing, under three rules:

- **A finding is never dropped.** A group that cannot be fully resolved is
  rendered with a `missing` count and its surviving occurrences, and a group that
  resolves to nothing is reported as stale. Filtering the list to what a group
  names — the obvious implementation — silently deletes a real finding because a
  bookkeeping field moved out of step.
- **A group of one renders as a plain occurrence.** Keyed on the _declared_ size,
  not the resolved one, so a group of two with one missing keeps the warning it
  carries.
- **Units are ordered by document position.** The findings toolbar steps an index
  into this list; ordering by group would make "Finding 3 of 12" land somewhere
  else while the counts stayed unchanged.

The Dashboard's new `approveGroupAll`/`skipGroupAll` hand the group to
`batchApproval`, which stays the only implementation of the all-or-nothing rule,
and record nothing when it refuses. Occurrence identity is read through
`reviewIdentity`, not a local derivation — this codebase has already shipped two
defects from a second, near-identical identity key.

`FindingGroupCard` renders the engine's verdict rather than re-deriving it:
"Approve all" is **disabled carrying `batchRefusalReason`**, never hidden, and
nothing is approved without a press (D6).

### Consequences

- ND-7 and ND-9 are closed. The batch module is reachable and `groups` is read.
- The pane cannot approve text it is not showing: a group whose ids do not resolve
  refuses in `batchApproval`, and the header states how many are unaccounted for.
- Two runs' reports still exist and still differ; the pane now reads one of them
  consistently rather than mixing them.
- The host gate is untouched. Nothing here has been exercised in Word.

### Evidence

`src/word/documentObserver.ts`; `src/taskpane/findingGroups.ts`;
`src/taskpane/components/FindingGroupCard.tsx`;
`src/taskpane/components/FindingsList.tsx`; `src/taskpane/shell/PaneRouter.tsx`;
`tests/unit/taskpane/findingGroups.test.ts` (15);
`tests/unit/taskpane/components/findingGroupCard.test.tsx` (12).

## ADR-0120 — The compliance verdict needs the findings, not just the coverage

### Context

The audit (§17) noted that three verdicts rendered and that "Compliant within
checked scope" was not expressible. It recorded this as a vocabulary gap. Reading
the code, it was a correctness gap wearing a vocabulary costume.

`CoverageBanner` derived its verdict from `DeterministicCoverage.complete` alone
and printed `Complete` when it was true. `complete` means "every scope the author
requested was examined". It says nothing about whether anything was found — the
coverage record does not carry findings at all.

So a run that examined every requested scope and produced two hundred open
findings printed `Complete`, and the word a reader takes from `Complete` is
"nothing to do". That is precisely the false-compliance claim the coverage model
exists to prevent (ADR-0066), reached by the one route the model was not guarding:
not by lying about coverage, but by reporting coverage and letting it be read as
compliance.

### Decision

A pure module, `taskpane/coverageVerdict`, derives four verdicts from the
coverage **and** the open-finding count:

- `unknown` — only the shared report arrived. It has no
  requested-versus-examined list, so no claim is available at all.
- `incomplete` — something the author made mandatory was not examined.
- `compliant` — everything requested was examined and nothing is open.
- `findings-open` — everything requested was examined, and there is work to do.

The compliant label is the full phrase **"Compliant within checked scope"**, not a
bare "Compliant". A document checked only for body text says nothing about the
tables it never looked at, and the qualifier is the difference between a bounded
claim and an over-claim.

`CoverageBanner` takes `openFindings` as a prop and the Dashboard passes
`openSummary.total` — the same ignore-filtered number the findings header prints,
so the banner and the list cannot disagree about what is left to do.

The verdict's detail sentence moved into the same module, replacing a hand-written
`Unknown` explanation that left the other three branches with none. Every branch
now names its own limit.

### Consequences

- A clean, fully-examined document and a fully-examined document with open work
  now read differently. That is the whole point.
- `incomplete` takes precedence over `findings-open`. A missing mandatory scope
  is the more important fact, and leading with a count would bury the reason the
  run cannot speak for the document.
- Three existing tests asserted the literal string `Coverage Complete`. Their
  claims were kept and the wording updated; one of them — "a host limitation is
  not a blocker" — is now asserted as _not_ `Incomplete` rather than as a
  particular positive label, which is what it was actually protecting.
- The pane still cannot claim more than it checked, and now says so in the
  verdict itself rather than only in the collapsed detail.

### Evidence

`src/taskpane/coverageVerdict.ts`; `src/taskpane/components/CoverageBanner.tsx`;
`src/taskpane/shell/PaneRouter.tsx`;
`tests/unit/taskpane/coverageVerdict.test.ts` (15);
`tests/unit/taskpane/components/CoverageBanner.test.tsx`;
`tests/unit/taskpane/components/findingsListIntegrity.test.tsx`.

## ADR-0121 — A stylesheet scopes by the controls it owns, not by what it excludes

### Context

The reported defect (UX-4a): Dropdowns and TextFields on the profile pages
rendered light-on-dark while the surface around them followed the theme.

`taskpane.css` styled bare `input, select, textarea`. Every Fluent component
renders a real `<input>` underneath, so the rule landed on Fluent's own fields as
well. It was then scoped with `:not([class*="ms-"])` — excluding anything whose
class contains Fluent's internal prefix.

That second guard fails twice over, and the audit's own diagnosis is correct on
both counts:

1. **`ms-` is not a public contract.** It changes between Fluent versions, and a
   rename silently _widens_ the rule back onto every Fluent field — re-creating
   the original defect with no code change on our side.
2. **It cannot cover a Fluent component whose root is not an `<input>`.** A
   Dropdown's button, a Switch's internals and a SpinButton's buttons are never
   excluded, because the guard only ever asks about three element names.

### Decision

A deny-list is the wrong shape. The question is not "is this one of ours?" but
"is this ours?", and only the author of a control can answer that. So:

- Our own controls carry `.tf-native` (`src/taskpane/nativeField.ts`).
- The stylesheet rules are scoped to `.tf-native`.

A Fluent component is then excluded by construction — whatever it renders, and
whatever it names its classes — rather than by coincidence.

The marker is what makes the eventual Fluent migration (UX-4) safe: migration
removes controls from this set, and any control it forgets to migrate simply
stops being styled rather than starting to fight the theme.

### What is enforced, and where

`theme.test.ts` keeps the claim it always had — no bare-element rule may return,
Fluent's fields are never touched — but asserts it against the _selectors_
rather than the mechanism, with comments stripped. It previously pinned
`:not([class*="ms-"])` itself, so replacing the guard with something better
would have failed the test that was supposed to approve it.

`nativeFieldMarkers.test.ts` covers the half that test cannot: that every native
control in the task pane carries the marker, and that the rule's content is
theme-token-only. Between them, a control added without the marker fails, and a
hard-coded colour in the rule fails.

The marker was applied to 32 controls across three files by a script that parses
tag boundaries rather than matching attribute lines — a regex that cannot see
where a tag ends cannot distinguish a control from the `<input` inside a comment
or a string.

### Consequences

- A Fluent rename can no longer reach our controls, and our rules can no longer
  reach a Fluent component.
- A new native control that forgets the marker falls outside the rules: visibly
  unstyled rather than subtly wrong, and caught by a test.
- **The visual outcome is still unverified.** jsdom computes no styles, so
  `getComputedStyle` returns an empty background for a `.tf-native` input in the
  light and dark theme alike; a test written that way passes unconditionally and
  proves nothing. The manual check in `docs/manual-verification.md` has been
  rewritten to say so explicitly, and no green run may be reported as closing it.

### Evidence

`src/taskpane/nativeField.ts`; `src/taskpane/taskpane.css`;
`src/taskpane/components/DeterministicStyleSections.tsx` (32 controls);
`tests/unit/taskpane/nativeFieldMarkers.test.ts` (8);
`tests/unit/taskpane/theme.test.ts`; `docs/manual-verification.md` §4.

## ADR-0122 — Owned-control markers, and the selector-list assertion that keeps them honest

**Status:** Accepted. Supersedes nothing; amends ADR-0121, which was correct in
its principle and incomplete in its application.

**Context.** ADR-0121 replaced the stylesheet's `:not([class*="ms-"])` deny-list with
.tf-native, a marker on the controls we render. An independent audit of that work
(Phase 6a verification, 2026-10-03) found the principle right and the application

incomplete in two ways, neither of which any test could see:

1. **The selector list was never checked.** The edit deleted three
   `:not([class*="ms-"])` selectors out of the _middle_ of a four-entry list,
   leaving a dangling `button,` in front of `.tf-native`. The comment-stripped CSS
   read `button, .tf-native { font: inherit; background-color: ...; color: ... }`.
   Every test passed, because the assertions were `toContain(".tf-native {")` —
   and that text really was present. The rule still reached every `<button>` in the
   add-in, Fluent's `DefaultButton` and `IconButton` included. That is the
   reported symptom under a different selector.

2. **The same defect existed one element over, and was never addressed.** The four
   `button` rules were bare element selectors. Fluent v8 (8.125.7, verified
   installed) renders a real `<button>` for `DefaultButton`, `PrimaryButton`,
   `IconButton` and `Toggle`, so those rules were reaching into components this
   codebase does not own. Eighty buttons are rendered in the task pane.

On current Fluent, the bare rules _lose_ on specificity to Fluent's own class-based
rules, so nothing looked wrong. That is accidental safety, and it inverts the
moment stylesheet load order changes — the same accidental dependence ADR-0121
was written to remove.

**Decision.**

- Every control this codebase renders carries a marker it owns:
  `.tf-native` for fields, `.tf-native-button` for buttons. Separate classes,
  because a field is a surface with text on it and a button is a control with a
  border and a hover state; one class for both would force one to be styled as
  the other.
- The button rules are scoped to `button.tf-native-button`.
  `button:focus-visible` stays unscoped deliberately: a keyboard focus outline is
  correct on every focusable element in the pane, and removing it from a
  third-party component would be an accessibility regression.
- `nativeFieldMarkers.test.ts` asserts the **selector list**, not the presence of a
  fragment. It reads backwards from the opening brace to the nearest preceding
  `}` or `{`, which is what sees a whole list rather than the nearest fragment.
- It also asserts that no rule anywhere in the stylesheet paints a bare form
  element — scoped to rules declaring a colour, so a legitimate
  `input:focus-visible` outline is not flagged.
- It asserts every button carries the marker, and that the marker is _additive_: a
  control's own class (`tf-link-button`, `tf-collapsible-header`) survives beside it.

**Why presence assertions were not enough.** `toContain(".tf-native {")` tests
that a string appears somewhere in a file. It cannot distinguish a correct rule from a
correct rule with a stray selector welded to the front of it. This is recorded
because it is a general trap in stylesheet testing, not a one-off.

**Consequences.**

- Positive: the marker is now the single mechanism, and the failure mode it guards
  against is asserted in the shape that actually failed.
- Positive: the eventual Fluent migration (UX-4) removes controls from the marked set;
  a control it forgets simply stops being styled rather than fighting the theme.
- Cost: 80 buttons gained a class attribute. This is a one-time mechanical change
  with a regression test pinning it, and it is the cost of not styling components
  we do not own.
- **Still open:** jsdom computes no styles. These tests assert the rule, never the
  painted result. The visual confirmation remains a manual item in
  `docs/manual-verification.md`, and no green run closes the Word-host gate.

## ADR-0123 — Bulk-add for terminology, so the lossy second editor can go

**Status:** Accepted.

**Context.** The profile page carried **two editors for
`language.terminology`**: a row per rule in Language → Terminology, and a
`term: replacement` textarea in a separate House style panel. Two owners for one
field is the ND-2 defect in the UI rather than the schema — and the textarea is
the lossy one, because a line can express a substitution and none of `severity`,
`caseSensitive`, `wholeWord` or `scope`. `foldTerminology()` reconstructs what the
format cannot carry.

Removing the textarea is the correct fix and was authorised. It is only safe if
the row editor can accept a paste first, which is what this records.

**Decision.**

- **New module [`terminologyRows.ts`](../src/taskpane/terminologyRows.ts)** owns
  `newTerminologyRule`, `nextTermIds`/`nextTermId`, `planBulkTerms` and
  `buildBulkRules`. The local `nextTermId` in `DeterministicStyleSections` is
  deleted and the single-add button now calls the shared factory.

  The factory exists so the button and the paste _cannot_ drift. Written
  separately they would have spelled out the same defaults twice and eventually
  disagreed — and the symptom would have been findings the user did not expect
  from a term they added one way but not the other.

- **`planBulkTerms` is pure and separate from the mutation**, so the UI can
  state what a paste _would_ do before anything is written. A paste of two
  hundred lines is something a user should agree to.

- **Additive only.** A term already in the list is reported as skipped, never
  overwritten. A user pasting twenty lines who has already tuned three of them
  must not lose those three to a default the paste carries.

- **Matching is case-sensitive on the trimmed source.** "colour" and "Colour"
  stay distinct, because `caseSensitive` is a per-rule flag and a house may
  legitimately want both. Collapsing them is a product decision this function
  has no standing to make.

- **Reuses the existing shared parser**
  ([`terminologyText.ts`](../src/taskpane/settings/terminologyText.ts)), which was
  extracted precisely so a second implementation could not appear. No third
  format ships.

**Consequences.**

- Positive: S4 can delete the House style textarea without losing bulk editing.
- Positive: the pure module is tested directly — no jsdom, no Office, no React.
- Cost: a new product surface, so it carries its own tests and this record.
- **Not claimed:** jsdom cannot see the disclosure's appearance or the
  announcement's timing. The count text and the disabled state are asserted; how
  it looks in a 329px pane is a manual item.

## ADR-0124 — One owner per profile field, and coverage derived from the schema

**Status:** Accepted.

**Context.** D-1 (two Typography headings, one meaning) and D-2 (two editors for
one field) were found by reading the page, and S1–S11 fixed what that reading
found. What the reading could not do was answer the question that produced them:
_which fields have no control at all?_ That is not a question a human reading a
page can answer reliably, and it was not asked by any existing check.

The registry's orphan-setting assertion (ADR-0091) asks whether a **rule reads** a
field. It cannot ask whether a **control writes** one, because the rules live in
`src/rules/` and the controls in `src/taskpane/` — the architecture boundary keeps
them apart, correctly, and that boundary is also why the gap is invisible from
either side.

The cost was measurable. `TypographyRulesSchema` carries sixteen fields. Eight had
a control. The other eight — `normaliseWhitespace`, `flagTabs`,
`nonBreakingSpace`, `slashSpacing`, `currencySpacing`, `spaceBeforeParenthesis`,
`spaceAfterHyphen` — are each read by `typography.ts` and each produces a finding,
so they were settings a user could not reach: a house could not turn off the tab
check it was being flagged under. The section's own summary had promised them
("dashes, quotes, ellipses, and the whitespace and spacing conventions this house
prints in") since before the audit.

**Decision.**

- **One owner per field, and that owner is where the label is.** Where a field
  genuinely has two homes, one is normative and the other defers to it in
  language the page shows. `typography.percentageSpacing` is declared in both
  schemas; `numbers.percentageSpacing` is normative and the rule prefers it, so
  Language → Numbers owns the control and the Typography group **names where it
  lives** rather than staying silent. A second control would be ND-2 in the UI:
  two findings over one offset, which the planner then refuses.

- **Coverage is asserted from `TypographyRulesSchema.shape`, not from a list
  someone wrote.** The test compares its own field→label map against the schema's
  own keys, so a field added to the schema fails the test and is named, rather
  than silently widening the surface. This is the load-bearing part: the previous
  tests all named the controls they expected, which is why a new field was
  invisible to all of them.

- **The exemption list is itself tested.** An exemption that quietly grows is how
  a "no control exists" defect gets reclassified as intentional, so every exempt
  field must be reachable somewhere on the page _and_ named there.

- **The lint guard extends past colour to type and layout**
  ([`eslint.config.mjs`](../eslint.config.mjs)), and
  [`inlineType.test.ts`](../tests/unit/taskpane/inlineType.test.ts) asserts the same
  property independently of lint. Two rules would otherwise be one point of
  failure, and relaxing one would quietly reopen D-5.

**Consequences.**

- Positive: the "which fields are unreachable" question now has an answer that
  updates itself.
- Positive: `.tf-detail` and `.tf-inline-row` replaced eleven repeated inline
  style objects, three of which were byte-identical to each other.
- Cost: a schema change now fails a UI test. That is the intended coupling, but it
  means the exemption list is a place where a reviewer must look.
- Cost: the type ramp moves type from per-component data to the stylesheet, so a
  new control is a `className` and a CSS rule, not a value.
- **Still open:** migrating the page to Fluent's own controls (`Dropdown`,
  `TextField`, `Toggle`) is deliberately **not** done. Every other dropdown on the
  page is a native `EnumSelect`; converting one section would make Typography the
  odd one out, which is the complaint that started this work. It has to move
  everything at once, and it is a separate pass.
- **Not claimed:** jsdom computes no styles. Every assertion here is about a rule,
  a label or a written value. How the page looks at 329px in both themes is a
  human item in `docs/manual-verification.md`, and no green run closes the
  Word-host gate (ADR-0051).

## ADR-0125 — The house-style sentence-case toggle is deleted, not re-scoped

**Status:** Accepted.

**Context.** Phase 7 wrote a test that walks the profile schemas rather than
trusting `PROFILE_FIELD_PATHS`, and it found `houseStyle.capitalization.sentenceCase`
absent from every list. That prompted a check of what the field actually did, and
the answer was worse than an unreachable field:

- `ProfileEditor.tsx` rendered a toggle for it, labelled "House-style rule: flag a
  sentence that does not open with a capital letter".
- `houseStyle.ts` read it and built findings.
- **The registry discarded those findings.** `language/legacyTitleCase` calls
  `findHouseStyleIssues(...)` and then `selectCategories(..., ["houseStyle.capitalization.titleCase"])`.
  Sentence case is not in that list, so nothing it produced was ever emitted.
- The field was also missing from `PROFILE_FIELD_PATHS`, so §11 could not see it —
  not as wired, and not as orphaned. Both are the same silence.

So the toggle validated, persisted, displayed as authoritative, and produced
nothing a user could observe. That is ND-13, at the one place the audit had
previously declared itself clean.

**The S3 comment was wrong.** It said the two sentence-case fields were "live and
both are registered, so neither control can be deleted". That was verified from
the fact that a rule _read_ the field, which is not the same as anything emitting
it. The owner decision to keep both controls was taken on that incomplete premise
and is superseded here.

**Decision.**

- **The field, the rule and the toggle are deleted.** Sentence case is a house
  style enforced in headings; `language.capitalisation.headingCase` already
  enforces it there, and `language.capitalisation.sentenceCase` governs body
  prose. There is no third owner.
- **Re-scoping the rule to headings was rejected**, because that is precisely what
  `headingCase` does. Keeping both would put two findings on the same character,
  which is the conflict that made the planner refuse whole plans.
- **`houseStyle.spellingVariant` is now listed in both
  `PROFILE_FIELD_PATHS` and `METADATA_ONLY_PROFILE_PATHS`.** It was in neither.
  Its own comment said `METADATA_ONLY_PROFILE_PATHS` was "the place a field with
  no rule says so", while the list was empty — the decision existed as prose and
  nowhere a test could read.

**Consequences.**

- Positive: the profile no longer carries a sentence-case setting that governs
  nothing, and the Capital case defaults panel has one control that genuinely owns
  its field.
- Positive: `PROFILE_FIELD_PATHS` and `METADATA_ONLY_PROFILE_PATHS` are now
  checked against the schemas, so a field absent from both fails
  `profileBehaviour.test.ts` rather than passing unnoticed.
- Cost: a stored profile with `houseStyle.capitalization.sentenceCase` loses it on
  load. There are no users to migrate (owner decision), and Zod strips unknown
  keys, so no stored record can become unreadable.
- **Not claimed:** this removes a check that never ran. Nothing that worked
  before stops working; what is removed is a promise the product was not keeping.

## ADR-0126 — One owner per behaviour, enforced by guards rather than comments

**Status:** Accepted.

**Context.** The end-to-end review of the deterministic review process
(`plans/deterministic-review-end-to-end-review-findings.md`) found the same
defect class in four places: a behaviour with two owners, or a declaration that
over-claimed what the running engine did, kept honest only by a comment that
asserted a reconciliation the code did not perform.

- **F1 — currency symbol spacing.** `typography.currencySpacing` and
  `language.currency.symbolSpacing` both measured the gap between a currency
  symbol and its amount, both were correctable, and nothing reconciled them. The
  schema comment claimed `none` "defers to the currency profile, which is the
  normative source for money" — no such deference existed.
- **F2 — percentage spacing.** `typography.percentageSpacing` and
  `language.numbers.percentageSpacing` both targeted the same `50%` gap. Two
  comments stated the rules "are reconciled by the rule, which prefers the number
  profile's value when the two differ" — again, no such code.
- **F4 — registry declaration drift.** `language/currency`'s `analyze` filter
  listed a category no rule emitted; `emits` carried bare base categories no
  filter selected; and the registry's own comment claimed "the registry's own
  audit asserts that they do" — the audit asserted uniqueness and headline
  inclusion, never `emits`-equals-filter.
- **F3 — rule-read fields with no control.** `structure.maxHeadingLevel` and the
  named-style fields (`formatting.titleStyle`, `subtitleStyle`, `captions`,
  `headings.1–9`) were read by the analyzer and promised by section summaries,
  but had no editor control. `unwiredProfilePaths()` could not see them because
  it counts a rule's claim, not a control's reachability.

**Decision.**

- **The two-owner pairs are resolved by deletion, not by reconciliation.** The
  `typography.currencySpacing` and `typography.percentageSpacing` fields, their
  checks, their registry declarations and their controls are removed.
  `language.currency.symbolSpacing` and `language.numbers.percentageSpacing` are
  the single owners. This is the same resolution already applied to the decimal
  and thousands separators (ADR-0124), and it is preferred over implementing the
  claimed deference because a deference rule is a second code path that can
  itself drift; one owner cannot.
- **The false comments are deleted with the fields.** A comment that asserts a
  safety property the code does not provide is worse than no comment.
- **The registry's `emits` must equal the categories its `analyze` filter can
  return.** The four drifted declarations are corrected, and
  `ruleRegistry.test.ts` now asserts the equality rather than trusting the
  comment. A rule that emits a category its filter discards, or declares a
  category it cannot produce, fails the test.
- **The editor-coverage guard is the root-cause fix for F3.** Controls are added
  for `structure.maxHeadingLevel` and the named-style/heading fields, and the
  component test walks the profile's writable field set against the rendered
  controls — the same shape as `profileBehaviour.test.ts`, extended past the
  registry to the editor. A new rule-read field with no control now fails a test
  instead of surviving as a promise.
- **Dead modules are deleted.** `src/rules/registry.ts` (superseded by
  `src/analysis/deterministic/ruleRegistry.ts`) and `src/shared/utils/result.ts`
  (speculative, zero importers) are removed with their barrel re-exports and
  tests. `undoGroup` (production-dead; the Dashboard's `undoOne` bypasses it) and
  the `WORD_STYLE_MAPPING` re-export (no external importer) are removed too.

**Consequences.**

- Positive: the currency and percentage gaps have exactly one owner each, so the
  planner can no longer be handed two conflicting changes over one character —
  the ND-2 refusal that motivated the review.
- Positive: `emits`-equals-filter and editor-coverage are now assertions, not
  prose. The two guards close the class rather than the four instances.
- Positive: the exported surface no longer carries modules with no consumer.
- Cost: a stored profile with `typography.currencySpacing` or
  `typography.percentageSpacing` loses those keys on load. Zod strips unknown
  keys, so no stored record becomes unreadable, and the language-side fields
  remain the normative source.
- **Not claimed:** every finding is repository-side evidence (static analysis
  plus the jsdom/mocked suite). Nothing here ran in a real Word host;
  `word-host-evidence` stays `pending`.

## ADR-0127 — Dual-role LLM with gateway-routed credentials

- **Status**: Accepted (2026-10-08)
- **Context**: The LLM connector review found that the existing single-role
  provider model could not cleanly separate semantic/consistency operations
  from decision operations. The consistency engine needs a bounded-ambiguity
  adjudication model that is independent from the general semantic review
  model. A single shared connection forced a trade-off: either the decision
  model inherited the general model's provider (coupling two different
  responsibilities to one credential), or the user configured a separate
  provider (adding complexity for the common case where one provider serves
  both roles well).
- **Decision**: Implement a dual-role LLM architecture with gateway-routed
  connections. Two roles — `general` and `consistency_decision` — are bound
  separately in `llmRoleBindings` (state v15). Each role resolves to its own
  `ProviderConnection` through `llmRoles.ts`. A `reuseGeneral` toggle lets the
  decision role reuse the general connection's credential with a different
  model from the same provider. All remote requests are routed through the
  external gateway (`gatewayClient.ts`); no adapter holds a credential. The
  gateway client supports four auth modes: `oauth`, `deploymentManaged`,
  `brokerApiKey`, and `none`.
- **Consequences**:
  - Positive: the two roles are independent. The user can bind different
    providers, or reuse one provider with different models.
  - Positive: the reuse toggle works for any auth mode because the model is
    a per-request parameter, not a connection-level setting.
  - Positive: no credential is stored in persisted state. The
    `assertRoleSchemasAreSecretFree` reflection test enforces this.
  - Positive: the gateway is the single point of credential custody. The
    browser never sees a key.
  - Cost: two registries are built per session (one per role). This is a
    trivial overhead.
  - Cost: the `providerConnections` map is keyed by `connectionId`, requiring
    a migration from the old array-based storage (handled in v15 migration).
  - **Not claimed:** the OAuth flow is not exercised against a real provider.
    The development gateway stubs the callback. Live provider verification
    remains a human step.
- **Evidence**: `src/core/domain/LlmRole.ts`,
  `src/taskpane/settings/llmRoles.ts`,
  `src/taskpane/settings/providerComposition.ts`,
  `src/ai/gateway/gatewayClient.ts`, `src/ai/providers/registry.ts`,
  `scripts/dev-gateway.mjs`, `scripts/llm-smoke.mjs`.

## ADR-0128 — The developer toolchain moves to Node 26 LTS

- **Status**: Accepted (2026-10-09)
- **Context**: The repository pinned Node 20.18.1 via `.nvmrc`,
  `package.json` engines, and CI/release workflows. Node 20 entered
  maintenance-only in April 2026 and exits maintenance entirely in
  April 2027. The user asked whether the toolchain could move to a newer
  Node line, and specifically whether 26.x would be the better long-term
  choice over 24.x.
- **Decision**: Migrate the developer/CI/toolchain baseline to Node 26.
  A spike on the already-active Node 26.7.0 / npm 12.0.2 runtime proved
  the full verification graph passes (13/13 stages: typecheck, lint,
  format, secret-scan, docs, skills, test, coverage, build-artifacts,
  built-secret-scan, manifest, package, package-check), the sideload
  smoke test passes (the add-in loads in WebView2, serves all chunks,
  and navigates every page), and stderr shows zero EBADENGINE, zero
  DEP0040, zero DEP0169, zero ExperimentalWarning, and zero removed-API
  failures. The bare `localStorage` access in `src/core/state/persistence.ts`
  and `tests/setup.ts` was already guarded (getSafeStorage checks
  `typeof window !== "undefined"` and falls back to an in-memory Map;
  tests/setup.ts installs a polyfill when no browser storage is available),
  so the Node 22+ ExperimentalWarning is resolved at the source rather
  than suppressed. The clean-install check initially failed at the docs
  stage due to pre-existing dead links in `plans/*.md` referencing
  non-existent `plans/systematic review/` files (Node-version-independent,
  and would have failed identically on Node 20 or 24). Those links are now
  rewritten as code spans/prose, and the typecheck stage's
  `Array.prototype.at` usage (ES2022) is satisfied by raising
  `tsconfig.json` `target`/`lib` from ES2020 to ES2022; the clean-install
  check now passes.
- **Consequences**:
  - Positive: Node 26 is planned to become Active LTS in October 2026 and will receive
    security fixes through April 2031, giving a longer support runway
    than Node 24 (Active LTS October 2025, maintenance April 2028).
  - Positive: the full graph passes with zero warnings on Node 26,
    proving no toolchain regression.
  - Positive: the add-in runtime is Word's WebView2 (browser), not Node —
    this migration affects only the developer/CI toolchain.
  - Cost: developers must have Node 26 installed; `.nvmrc` and engines
    now enforce this.
  - **Not claimed**: the Word-host gate remains open; a green automated
    clean-install run is not a release (ADR-0051).
- **Evidence**: `.nvmrc` → `26.7.0`; `package.json` engines →
  `>=26.0.0`; `@types/node` → `^26.0.0`; `.github/workflows/ci.yml`
  matrix → `[26.x]`; `.github/workflows/release.yml` → `26.x`;
  `docs/onboarding.md` prerequisites updated; `tsconfig.json`
  `target`/`lib` → ES2022; dead links removed from
  `plans/indexed-consistency-authoritative-plan.md`,
  `plans/llm-connector-revised-implementation-plan.md`,
  `plans/llm-settings-due-diligence-plan.md`, and
  `plans/semantic-review-systematic-implementation-plan.md`; spike run
  2026-10-09.

### Amendment (2026-12-17) — current Node pin, ADR-0159

The original evidence above recorded `.nvmrc` → `26.7.0` at the time. The
current pin is `.nvmrc` → `26.12.1`; `package.json` engines require Node
`>=26.0.0` and npm `>=12.0.2`, and CI/release use `node-version-file: .nvmrc`.
See ADR-0159 and [`docs/project-state.md`](project-state.md) for the current
toolchain record.

## ADR-0129 — Settings is two pages, because it answers two questions

- **Status**: Accepted (2026-10-09)
- **Context**: ADR-0047 made Settings a composition shell over independently
  saved sections. Commit `147237af` ("feat(ai): dual-role llm connector with
  gateway-routed credentials") then replaced that composed page with a
  single-purpose LLM dashboard. The three project-wide sections —
  `ScanningSettingsSection`, `TrackedEditingSettingsSection`, and
  `StylingSettingsSection` — were left in the tree but no longer mounted, so
  auto-scan, tracked editing, and the theme preference became unreachable from
  the pane. The single `settings` destination also carried one overloaded
  `onOpenSettings` callback, so a consent/provider blocker and a
  tracked-editing/host-readiness blocker both pointed at the same page even
  though they are resolved by different controls.
- **Decision**: Split the one destination into two, and keep the composition
  shell. `llm-settings` mounts the existing `LlmConnectionSettings` unchanged
  (provider connections, redaction and consent, model pickers); `general-settings`
  mounts the three orphaned sections unchanged. `TaskPaneDestination` and
  `TASKPANE_DESTINATIONS` gain both keys, and `Dashboard` branches on each in
  both the no-profile and profiled paths. `onOpenSettings` is split by blocker
  type: consent and provider blockers navigate to `llm-settings`, while
  tracked-editing and host-readiness blockers navigate to `general-settings`.
  Remedy labels in `setupStatus.ts`, `semantic/gates.ts`, and
  `troubleshooting/checks.ts` name the page and the on-screen control. This
  **extends** ADR-0047's composition-shell decision rather than reversing it:
  the sections remain independently saved, and each is still mounted once at a
  time. Telemetry is **not** restored (ADR-0059).
- **Consequences**:
  - Positive: the three project-wide settings are reachable again, each on the
    page whose question it answers.
  - Positive: a blocker's remedy now names the page that actually resolves it,
    so the pane stops sending a tracked-editing problem to the provider page.
  - Positive: no persisted-state change. `autoScan` is already in the schema;
    theme and tracked editing already persist to `localStorage`. No
    `CURRENT_STATE_VERSION` bump and no migration.
  - Cost: two destinations and two page components where there was one; the
    destination-enumeration test in `PaneRouterNoProfile.test.tsx` is the guard
    that keeps a new drawer entry honest.
  - **Not claimed**: the Word-host gate remains open; a green automated run is
    not a release (ADR-0051).
- **Evidence**: `src/taskpane/pages/LlmSettings.tsx`;
  `src/taskpane/pages/GeneralSettings.tsx`;
  `src/taskpane/shell/AppHeader.tsx`;
  `src/taskpane/shell/PaneRouter.tsx`; `src/taskpane/setupStatus.ts`;
  `src/taskpane/semantic/gates.ts`;
  `src/taskpane/troubleshooting/checks.ts`;
  `tests/unit/taskpane/pages/LlmSettings.test.tsx`;
  `tests/unit/taskpane/pages/GeneralSettings.test.tsx`;
  `tests/unit/taskpane/pages/PaneRouterNoProfile.test.tsx`.

## ADR-0130 — Fluent v8 is replaced by Fluent v9, and the theme is a provider, not a stylesheet

- **Status**: Accepted (2026-10-09)
- **Context**: The unified Fluent UX mandate
  (`plans/unified-fluent-v9-ux-implementation-plan.md`, L2) requires the
  primitives the target spec names — `FluentProvider`, `Card`, `Badge`,
  `Toast`/`Toaster`, `Accordion`, `makeStyles`, `tokens.*`, and Fluent System
  Icons. The repository is on Fluent v8 (`@fluentui/react`), where none of those
  exist: v8 themes through `ThemeProvider` + `createTheme` with `isInverted`
  (ADR-0057), icons are font icons named by string, and there is no `Card`,
  `Toast`, `Accordion`, or Griffel. The pane also carries a 1468-line bespoke
  stylesheet (`taskpane.css`) with its own `--tf-*` colour ramp, type ramp, and
  spacing scale — a parallel design system Fluent cannot re-theme (ADR-0121,
  ADR-0122).
- **Decision**: Migrate to Fluent v9 (`@fluentui/react-components` +
  `@fluentui/react-icons`) before any page migration. Theming is owned by a
  single `FluentProvider` at the pane root, built from
  `createLightTheme`/`createDarkTheme` over a minimal `brandRamp`; there is no
  hand-authored global theme file and no `--tf-*` colour ramp after migration.
  Component styling is component-local (Fluent components plus
  `makeStyles`/Griffel using `tokens.*`). `taskpane.css` is reduced to four
  non-component concerns — canvas (`html`/`body`/`#root` height and background
  from a token), `.sr-only`, `:focus-visible`, and `prefers-reduced-motion` —
  plus a temporary `.tf-native*` block that shrinks to empty as pages migrate and
  is deleted when the controls migration completes. This **supersedes ADR-0057**:
  the `isInverted` contract and the document-element token scope are v8
  mechanisms; v9's `FluentProvider` writes design-token variables at the provider
  root and selects light/dark by theme object. The stable-theme-object reasoning
  from ADR-0057's amendment is preserved — both themes are built once and
  selected by reference.
- **Consequences**:
  - Positive: every primitive the spec names has a home; one provider owns
    theming; the bespoke stylesheet trends to four rules instead of a parallel
    layer.
  - Positive: the theme-preference persistence, `prefers-color-scheme`, and
    reduced-motion behaviour carry forward unchanged.
  - Cost: the migration touches every Fluent import site (18 files) and the theme
    module; it is done once, first, so pages migrate against v9 rather than being
    ported twice.
  - Cost: `@fluentui/react` and its transitive v8 packages are removed once no
    import remains; bundle size is measured by the `build-artifacts` stage.
  - **Not claimed**: a green automated run is not a release (ADR-0051); the
    Word-host gate stays open until a person verifies v9 rendering, including
    `Dialog`/`Toast` portals inside the Office pane iframe.
- **Evidence**: `plans/unified-fluent-v9-ux-implementation-plan.md` §1.1, §3;
  `package.json`; `src/taskpane/theme/FluentV9Provider.tsx`; `src/taskpane/theme/toneForgeTheme.ts`;
  `src/taskpane/taskpane.css`; ADR-0057; ADR-0121; ADR-0122.

### Amendment (2026-10-09) — the migration is additive, and the root swap is the last step

The decision above says "migrate before any page migration", which is right, but
"migrate" is not a single commit. Eighteen components still import
`@fluentui/react`, and three guarded tests pin the v8 mechanism directly —
`theme.test.ts` asserts `isInverted`, `#0078d4`, and `#4aaaf0` inside
`fluentTheme.ts`, and `theme.test.tsx` mocks `createDefaultTheme` to count theme
construction. Removing v8 in one step would break the build and those guards at
once, and a broken guard is a guard that gets deleted rather than satisfied.

So the foundation is built **alongside** v8 and the root is swapped when the last
v8 consumer is gone:

- P1 adds `src/taskpane/theme/` — `toneForgeTheme.ts` (the `brandRamp` and the
  two themes), `icons.ts`, `tokens.ts`, `FluentV9Provider.tsx`, and the barrel —
  plus the Vitest harness (`tests/helpers/fluentV9.tsx`). Nothing imports it from
  the running pane yet, so the pane is unchanged and every existing test still
  passes.
- The v9 barrel is imported by its explicit `theme/index` path during this phase.
  The v8 `src/taskpane/theme.tsx` and the new `theme/` directory collide, and module
  resolution prefers the file, so `./theme` still resolves to v8 until that file
  is deleted.
- P3 deletes `theme.tsx` and `fluentTheme.ts`, points `App.tsx` at
  `FluentV9Provider`, and rewrites the three guards to assert the v9 contract
  (brand anchored on `#0078d4`, two distinct themes, no theme rebuilt on
  re-render) rather than the v8 mechanism. The canvas moves from `taskpane.css`
  to the provider at the same moment, so there is never a second, differently
  coloured canvas showing a seam.
- `@fluentui/react` is removed from `package.json` only when no import remains.

This is the same "additive layering over replacement" the repository already
uses (ADR-0031), applied to the theme layer itself.

## ADR-0131 — One ROUTES source owns route labels, and the pane target mapping is derived from it

- **Status**: Accepted (2026-10-09)
- **Context**: The unified UX mandate renames user-facing routes (Deterministic
  Style Profile → Deterministic Style, Governance Policy → Governance) and
  regroups navigation into Review / Styles / More. Today the labels live in
  `TASKPANE_DESTINATIONS` (`AppHeader.tsx`), the route keys are a
  `TaskPaneDestination` union, and the ribbon-to-pane arrival mapping is a
  separate `TaskpaneTarget` union in `shared/office/taskpaneNavigation.ts` whose
  own note records a bug where a renamed target stopped being handled (ADR-0102).
  Three places that must agree, with no single owner, is the drift the mandate
  forbids.
- **Decision**: Introduce one `ROUTES` source of truth that owns each route's
  key, label, group, and icon. `TASKPANE_DESTINATIONS`, the navigation groups,
  and the Home command centre derive from it. Route **keys** stay stable (fewer
  churn points); only user-facing labels change. Any key rename must be mirrored
  in `TaskpaneTarget` and its arrival mapping in the same change, and the
  destination-enumeration guard (`PaneRouterNoProfile.test.tsx`) is updated with
  it.
- **Consequences**:
  - Positive: label drift is impossible — the drawer, Home, and any breadcrumb
    read the same source.
  - Positive: the rename is a data change, not a scatter of string edits.
  - Cost: a new module and a test that derives labels from `ROUTES` and asserts
    the drawer and Home agree.
  - **Not claimed**: the ribbon labels are a separate surface (P10) and are kept
    in sync by `validateManifests`, not by `ROUTES`.
- **Evidence**: `plans/unified-fluent-v9-ux-implementation-plan.md` §5.2;
  `src/taskpane/shell/AppHeader.tsx`;
  `src/shared/office/taskpaneNavigation.ts`; ADR-0102.

## ADR-0132 — Home reads workflow state and owns none

- **Status**: Accepted (2026-10-09)
- **Context**: The mandate replaces the setup-checklist Home with a command
  centre that shows the live state of all three reviews, the active styles, and
  any attention item. The risk (spec §48) is that Home becomes a second state
  owner — a parallel store that can disagree with the review surfaces it
  summarises.
- **Decision**: Home is a read-only projection. It reads the existing workflow
  and persisted state through selectors only; it owns no storage, starts no
  review, and duplicates no review workspace content. The three
  `ReviewModeCard`s share one contract and differ only by icon, title,
  description, status, and primary action. A state-matrix test drives every
  listed Home state.
- **Consequences**:
  - Positive: Home cannot disagree with the reviews it summarises; there is one
    state owner per behaviour (ADR-0126).
  - Positive: no persisted-state change and no migration.
  - Cost: Home depends on selectors that must exist for each review's state;
    where a selector does not exist it is added to the owning module, not to
    Home.
  - **Not claimed**: the consistency-analysis storage control (spec §30.1) is
    deferred unless a retained-analysis store exists behind it; it is recorded as
    a documented limitation rather than shipped as a control that governs
    nothing.
- **Evidence**: `plans/unified-fluent-v9-ux-implementation-plan.md` §6, §11.4;
  `src/taskpane/pages/Home.tsx`; ADR-0126.

## ADR-0133 — Destructive actions confirm through a Dialog, and transient outcomes announce through a Toaster

- **Status**: Accepted (2026-10-09)
- **Context**: Three destructive actions fire with no confirmation — delete
  semantic profile (`SemanticProfilePicker.tsx`), remove governance rule
  (`GovernancePolicySection.tsx`), remove a pending change (`PendingChanges.tsx`).
  No transient confirmation exists anywhere. A search found zero
  `alert(`/`window.confirm` calls, so there is no native-dialog precedent to
  undo, but there is also no Fluent gate to add one to.
- **Decision**: All destructive actions confirm through one promisified
  `ConfirmDialog` helper over Fluent `Dialog`; transient save/apply/cancel
  outcomes announce through one `Toaster` helper over Fluent `Toaster` +
  `useToastController`. Native `alert`/`confirm`/`window.confirm` are banned by
  an ESLint rule so the gate cannot regress. The single live region (ADR-0062) is
  unchanged: `useToaster` supplies Fluent's `announce` prop so the Toaster does
  not render Fluent's own `AriaLive` (`aria-live="assertive"` / `"polite"`),
  and routes toast narration through the shell announcement controller when one
  is available (a no-op outside the provider). A surface must not also announce
  the same outcome through a second path; the Governance policy save uses the
  toast path only, with its durable `MessageBar` remaining visible text.
- **Consequences**:
  - Positive: destructive actions are reversible-by-refusal; transient outcomes
    are visible without a modal.
  - Positive: the ban is enforced, not documented.
  - Positive: mounting the Toaster creates no second live region, so the
    single-live-region claim holds on every route that mounts it.
  - Cost: two shared primitives and their tests; the three destructive call sites
    gain a confirmation step.
  - **Not claimed**: `Dialog`/`Toast` portals inside the Office pane iframe are
    verified in a real Word host (manual evidence); a `FluentProvider`-scoped
    portal is the fallback if the default portal misbehaves.
- **Evidence**: `plans/unified-fluent-v9-ux-implementation-plan.md` §1.5, §2.7,
  §8; `src/taskpane/components/common/useToast.tsx`;
  `src/taskpane/components/GovernancePolicySection.tsx`;
  `tests/unit/taskpane/pages/PaneRouterLiveRegionMatrix.test.tsx` (Governance
  policy editor live-region case); ADR-0062.

## ADR-0134 — The ribbon speaks the Home vocabulary, and secondary commands are pane-only

- **Status**: Accepted (2026-10-10)
- **Context**: The ribbon and the Home command centre named the same work
  differently. The ribbon carried four groups whose labels (`AI Review`,
  `Profile`, `Changes`, `Governance`) did not match the Home card titles
  (`Deterministic Review`, `Semantic Review`, `Consistency Review`) or the
  primary-action labels in `homeState.ts` (`Run review`, `Review issues`,
  `Consistency Check`, `Manage style`). The spec (§42) also forbids exposing
  troubleshooting, governance, and internal scan commands as primary ribbon
  commands — they belong in the task pane — yet the command registry must keep
  those commands registered and wired, and `validateCommandParity` required a
  ribbon control for every command definition. Those three constraints could not
  all hold at once.
- **Decision**: The ribbon is reorganised into the four product groups the spec
  names — **Deterministic Review**, **Semantic Review**, **Consistency Check**,
  **Styles** — and every control is relabelled to the Home vocabulary
  (`Run review`, `Review issues`, `Consistency Check`, `Manage style`,
  `Semantic Review`). Group **ids** are kept stable (`ToneForgeGovernance`,
  `ToneForgeAIReview`, `ToneForgeProfileGroup`, `ToneForgeChanges`) and only
  their labels change, so the host does not demand a restart for a cosmetic
  change. The semantic control moves into `ToneForgeAIReview`, so
  `SEMANTIC_RIBBON_GROUP` follows it. To reconcile the spec with the registry,
  a command may be declared **pane-only** (`paneOnly: true` in
  `commandDefinitions.json`): it stays registered, wired, and reachable from the
  task pane, but it has no ribbon control. `ToneForgeGovernancePolicy`,
  `ToneForgePendingChanges`, and `ToneForgeTroubleshooting` are pane-only.
  `validateCommandParity` now requires a runtime action for every command but a
  ribbon control only for non-pane-only commands, and rejects a ribbon control
  for a pane-only command.
- **Consequences**:
  - Positive: the ribbon and the Home command centre use one vocabulary; a user
    reads the same words in both places.
  - Positive: the spec's "no troubleshooting/governance on the ribbon" rule and
    the registry's "every command is wired" rule both hold, enforced by the
    validator and a guard test rather than by comment.
  - Positive: stable group ids avoid `HostRestartNeeded` churn for a label-only
    change.
  - Cost: a new `paneOnly` flag and its validator branch; the three secondary
    commands are no longer discoverable from the ribbon (they remain in the
    pane).
  - **Not claimed**: the reorganised ribbon is verified in a real Word host
    (manual evidence); the automated graph proves parity, not rendering.
- **Evidence**: `plans/unified-fluent-v9-ux-implementation-plan.md` §8, §10
  (criterion 30); `systematic review/ToneForge_HOME_AND_UNIFIED_FLUENT_UX_IMPLEMENTATION.md`
  §42, §44; `src/commands/commandDefinitions.json`; `src/commands/ribbonState.ts`;
  `manifest.json`; `manifest.xml`; `scripts/validate-manifest.mjs`;
  `tests/unit/commands/commandContracts.test.ts`; ADR-0070, ADR-0082.

## ADR-0135 — Responsive, accessible-name, and high-contrast invariants are guarded, not asserted by eye

- **Status**: Accepted (2026-10-10)
- **Context**: The plan's P11–P13 gates are "no horizontal scrollbar"
  (criterion 18), "keyboard/focus/screen-reader/axe" (criteria 25–27), and
  "dark readable / high-contrast usable" (criteria 28–29). jsdom computes no
  layout and no colour, so none of these can be asserted as a rendered pixel in
  the unit suite, and the project has no axe dependency. The risk is that the
  gates are declared met by inspection and then quietly regress.
- **Decision**: Each gate is guarded by the structural invariant that causes it,
  not by a screenshot:
  - **Responsive** — every `justifyContent: "space-between"` style block in the
    pane must also declare `flexWrap`, so neither end of a row can push past the
    pane edge at 320px. The Home rows and `MetadataRow` were given `flexWrap`
    (and value cells `minWidth: 0` / `overflowWrap: "anywhere"`) to satisfy it.
  - **Accessible names** — every `Button` that renders only an icon must carry
    `aria-label`/`aria-labelledby`/`title`.
  - **High contrast** — one `@media (forced-colors: active)` block redefines the
    residual `--tf-*` surfaces to system colours, so the hand-authored CSS
    follows the OS palette. Fluent v9 components already honour forced-colors.
  - **Not automated** — axe and real screen-reader announcement stay manual
    evidence (plan §11.2); no axe dependency is added (Ponytail).
- **Consequences**:
  - Positive: three gates that could only be eyeballed now fail a test when
    broken, and the guards name the file rather than a count.
  - Positive: the forced-colors block fixes every `var(--tf-*)` consumer at once.
  - Cost: three small guard tests; the invariants are structural, so a genuinely
    different layout that still avoids overflow would need the guard updated.
  - **Not claimed**: real Word rendering in light/dark/high-contrast, keyboard
    traversal, and screen-reader announcement are human evidence and remain open
    until a person records them in `docs/manual-verification.md`.
- **Evidence**: `plans/unified-fluent-v9-ux-implementation-plan.md` §9 (P11–P13),
  §10 (criteria 18, 25–29), §11.2; `systematic review/ToneForge_HOME_AND_UNIFIED_FLUENT_UX_IMPLEMENTATION.md`
  §33, §34, §50; `src/taskpane/taskpane.css`; `src/taskpane/pages/Home.tsx`;
  `src/taskpane/components/common/MetadataRow.tsx`;
  `tests/unit/taskpane/responsive.test.ts`;
  `tests/unit/taskpane/accessibleNames.test.ts`;
  `tests/unit/taskpane/nativeFieldMarkers.test.ts`; ADR-0062, ADR-0130.

## ADR-0136 — One disclosure primitive: every bespoke disclosure renders through `DisclosurePanel`

- **Status**: Accepted (2026-10-10)
- **Context**: [`DisclosurePanel`](../src/taskpane/components/common/DisclosurePanel.tsx)
  documents itself as _"The one disclosure (spec §32)"_, but the pane had **six**
  native `<details>` beside it (ProfileSection, ProfileSubsection,
  SemanticProfileEditor's `Section`, TerminologyBulkAdd, and the A′ sites
  FindingDetail, ConsistencyReviewResults ×2, ProfileEditor revision history,
  ProfileHistoryCompare) plus six controlled `Button` + `aria-expanded`
  disclosures (CoverageBanner, ApplyResultBlock, IgnoredFindings, Dashboard
  findings/pending, ProfileRecordSection trail, SemanticStyle diagnostics). The
  unified Fluent v9 plan §11.4 deferred the conversion because it is a
  behaviour-visible change, not a reskin: the controlled disclosures carry a
  test-asserted `onToggle` contract the uncontrolled primitive could not satisfy,
  and the native ones were asserted as `HTMLDetailsElement` across ~20 tests.
- **Decision**: Extend the one primitive rather than add a second. `DisclosurePanel`
  gains a controlled `open`/`onToggle` contract (uncontrolled `defaultOpen` is
  kept), a `headerSlot` for a right-aligned badge/count, `ariaLabel`, `id`, and an
  `as` heading level. Every bespoke disclosure — Groups A, A′, and B — is migrated
  onto it; the plain cards (Group C) move to Fluent `Card`. The residual
  disclosure CSS (including `tf-finding-detail-region`) is deleted, and a guard
  test asserts no `<details>`/`<summary>` and no retired class name survives in
  `src/taskpane/**/*.tsx` or `taskpane.css`.
- **Consequences**:
  - Positive: the "one disclosure" claim is now true and enforced by a guard, not
    by comment; a new disclosure cannot arrive as a native `<details>`.
  - Positive: the controlled contract is preserved, so the `onToggle`-asserting
    tests keep their meaning; the two Dashboard mount/unmount swaps became one
    persistent header.
  - Cost: the primitive carries both controlled and uncontrolled modes; the
    pinned tests were rewritten from `HTMLDetailsElement` to role/behaviour
    queries.
  - **Not claimed**: the visual result and screen-reader announcement are human
    evidence in a real Word host ([`docs/manual-verification.md`](manual-verification.md));
    a green automated run is not a release (ADR-0051).
- **Evidence**: [`plans/disclosure-panel-unification-plan.md`](../plans/disclosure-panel-unification-plan.md);
  [`plans/unified-fluent-v9-ux-implementation-plan.md`](../plans/unified-fluent-v9-ux-implementation-plan.md)
  §11.4; `src/taskpane/components/common/DisclosurePanel.tsx`;
  `tests/unit/taskpane/commonPrimitives.test.tsx`;
  `tests/unit/architecture/disclosureGuards.test.ts`; ADR-0130, ADR-0135.

## ADR-0137 â€” Breadcrumbs link to their parent page, so a label is the page it lands on

- **Status**: Accepted (2026-10-10)
- **Context**: Every page at or below Level 2 carried a breadcrumb button labelled
  "Back to <page>", but the destination was not always the page named. In
  [`PaneShellWithoutProfile`](../src/taskpane/shell/PaneRouter.tsx) the shared
  `back` closure sent Semantic Review to the setup checklist while the control
  read "Back to Deterministic Review"; the two settings pages and
  Troubleshooting were passed the same shared closure; the profiled dashboard had
  a second, different one. The label was a promise the press did not keep, which
  is worse than no breadcrumb at all because the user learns to distrust the one
  they have.
- **Decision**: One pure parent map, [`PARENT_ROUTE`](../src/taskpane/routes.ts),
  in the same file as the routes it is derived from. Each page renders
  [`Breadcrumb`](src/taskpane/shell/Breadcrumb.tsx) with the mapped parent, and
  the control derives its label from that parent's entry in `ROUTES`, so the label
  and the destination cannot disagree. A page whose parent is not unique â€” the two
  settings pages, which are opened from several places â€” takes a `parent` prop and
  returns to the page the user was on when they opened it, falling back to Home.
  [`usePageNavigation`](src/taskpane/usePageNavigation.ts) holds the page state and
  the previous-page reference, so no `setPage` call can bypass it and no
  per-branch `back` closure can say the other branch's page.
- **Consequences**:
  - Positive: the breadcrumb's label is now the page it navigates to, in both
    dashboards and in every page rendered standalone.
  - Positive: the map is total by construction â€” a routes test asserts it covers
    every destination, so a new destination cannot ship without a parent.
  - Positive: the profiled and no-profile dashboards share one navigation hook and
    one breadcrumb rule, so they cannot drift.
  - Cost: settings pages take a `parent` prop, and a settings page opened on
    another settings page returns to that page rather than to a single parent.
  - **Not claimed**: the visual result in a real Word host is human evidence in
    [`docs/manual-verification.md`](manual-verification.md); a green automated run
    is not a release (ADR-0051).
- **Evidence**: [`plans/breadcrumb-parent-navigation-plan.md`](../plans/breadcrumb-parent-navigation-plan.md);
  [`src/taskpane/routes.ts`](../src/taskpane/routes.ts);
  [`src/taskpane/usePageNavigation.ts`](../src/taskpane/usePageNavigation.ts);
  [`src/taskpane/shell/Breadcrumb.tsx`](../src/taskpane/shell/Breadcrumb.tsx);
  `tests/unit/taskpane/routes.test.ts`; `tests/unit/taskpane/breadcrumb.test.tsx`;
  `tests/unit/taskpane/pages/PaneRouterNoProfile.test.tsx`; ADR-0131, ADR-0135.

  ## ADR-0138 — One h1 per pane: the page title is promoted into the header, and the redundant brand title is removed
  - **Status**: Accepted (2026-10-10)
  - **Context**: The task pane header rendered `<h1>ToneForge</h1>` on every page,
    and each page rendered its own `<h1 className="tf-title">Page Title</h1>`
    beneath it. Two h1s per pane is a screen-reader navigation problem (the first
    h1 a user hears is the product name, not the page they are on) and a visual
    hierarchy problem (the product name outranks the page title). The brand title
    also duplicates the native pane title the host environment already provides,
    wasting critical vertical space in a dense developer tool. The per-page h1
    text was the only thing that changed between pages, so the header carried no
    pane-specific information at all.
  - **Decision**: One h1 per pane, owned by a single `PaneHeader` primitive in
    `src/taskpane/shell`. The header renders the page title as the h1 and
    surfaces pane-specific metadata (active profile, revision, last scan, issue
    counts, scan status, staleness) in a consistent layout across all panes. The
    brand title is removed from the header; the product name lives in the native
    pane title and the navigation drawer. Four header levels cover the four pane
    roles — `landing`, `review`, `workspace`, and `utility` — but the layout is
    identical across all four; the level chooses the icon and nothing else, so
    the visual language is uniform. A pure `headerMarkers` mapper derives status
    markers from pane state so the header stays a presentational component.
    Styling is Fluent v9 `makeStyles` over design tokens (ADR-0130), not bespoke
    CSS classes.
  - **Consequences**:
    - Positive: one h1 per pane, so a screen reader announces the page title
      first and the heading ramp is unambiguous.
    - Positive: the header carries pane-specific information (profile, revision,
      scan time, issue counts) that was previously scattered across pages or
      missing entirely.
    - Positive: one consistent layout, component structure, and visual language
      across all panes, matching the header patterns of VS Code, Linear, and
      JetBrains IDEs.
    - Positive: vertical space is reclaimed by removing the redundant brand
      title, which matters in a dense developer tool.
    - Cost: pages no longer own their title; they receive it from the shell.
      A page that needs a different title must go through the header config, not
      render its own h1.
    - Cost: the header is slightly more complex than the old brand lockup, but
      the complexity is centralized in one primitive rather than distributed
      across eleven pages.
    - Positive: truncation is recoverable by construction. The title, the
      description, and every marker value are one line with an ellipsis and each
      carries its full value in `title`, so a value cut off by a narrow docked
      pane is still readable on hover.
    - Positive: the header warning is `role="note"`, never a live region. The
      pane's one live region stays in `AppShell` (ADR-0062), so a header warning
      cannot announce over a scan result.
    - Cost: below 300 px the marker labels are visually hidden rather than
      unmounted, because a `<dl>` whose `<dt>` disappears is no longer a
      definition list — the screen reader would read a bare run of values with
      nothing to attach them to. The strip is bounded at two lines by
      `max-height`, so a pane carrying many markers cannot grow the header
      without limit.
    - **Not claimed**: the visual result in a real Word host is human evidence
      in `docs/manual-verification.md`; a green automated run is not a release
      (ADR-0051).
  - **Evidence**: [`plans/pane-header-system-implementation-plan.md`](../plans/pane-header-system-implementation-plan.md);
    `src/taskpane/shell/PaneHeader.tsx`; `src/taskpane/shell/headerMarkers.ts`;
    `src/taskpane/shell/AppHeader.tsx` (the `paneHeader` slot);
    `tests/unit/taskpane/singleH1.test.tsx`;
    `tests/unit/taskpane/shell/paneHeader.test.tsx`; ADR-0130, ADR-0135,
    ADR-0137, ADR-0062.

## ADR-0139 — Analysis reads the accept-all view, so an applied correction is not re-reported

- **Status**: Accepted (2026-10-11)
- **Context**: Every deterministic analysis read `body.text`. Word keeps text marked
  for deletion by a tracked revision in `body.text` until that revision is accepted,
  so after ToneForge applied a correction the next scan still saw the original
  (red-lined) wording and re-reported the same finding. The pane was stuck in a
  red-line loop: accept a correction, rescan, watch the same finding return. The
  protection detector only matched a synthetic marker, so it could not catch this
  either. The staleness hash compounded it — keyed on `body.text`, it never changed
  when a pending deletion was the only difference, so a rescan looked "fresh" while
  reading text the user no longer had.
- **Decision**: Analysis reads the accept-all view. `Body.getReviewedText("Current")`
  (WordApi 1.4) returns only what is currently in the document, omitting text marked
  for deletion and text in pending insertions, so the scan reads exactly what
  ToneForge has accepted and written. The capability is probed, not assumed: hosts
  older than WordApi 1.4 have no `getReviewedText`, so the read falls back to
  `body.text` and reports that it did so (`reviewed: false`) rather than claiming a
  clean document. All four analysis read sites —
  [`getDocumentSnapshot`](src/word/documentReader.ts) (both the full and scoped
  variants), [`acquireAnalysisScope`](src/word/analysisAcquisition.ts), and
  [`readFormattingSnapshot`](src/word/formattingReader.ts) — use the shared
  [`readBodyTextIn`](src/word/documentReader.ts) helper, which runs inside the
  caller's existing `runInWord` transaction (nesting `Word.run` is not supported).
  The staleness hash is re-keyed to this read, because it derives from the same
  `fullText`. The two mutation-path reads in
  [`revisionAdapter`](src/word/revisionAdapter.ts) deliberately keep `body.text`:
  they validate change bounds and preconditions against the authoritative document
  as Word sees it, where the deletion still lives.
- **Consequences**:
  - Positive: an applied correction no longer reappears as a finding on rescan. The
    red-line loop is broken at the read, not patched at each consumer.
  - Positive: the staleness hash now changes when a pending deletion is accepted or
    rejected, so a rescan is correctly seen as fresh or stale.
  - Positive: one shared helper keeps the four read sites consistent, and the
    fallback keeps the add-in working on hosts without WordApi 1.4.
  - Cost: `readBodyTextIn` takes a context rather than starting its own
    `runInWord`, so callers that already hold a transaction use it directly; the
    standalone [`readReviewedText`](src/word/documentReader.ts) wraps it for callers
    that do not. This is a deliberate consequence of `Word.run` not being
    re-entrant, not an abstraction.
  - **Documented limitation**: revisions ToneForge applies are authored as the
    signed-in user, so `getReviewedText("Current")` also reads a _pending_ revision
    the user made as accepted. The accept-all view cannot distinguish "ToneForge
    wrote this" from "the user wrote this and it is not yet accepted". This is a
    Word platform behaviour, recorded here rather than hidden in the reader.
  - **Not claimed**: the red-line loop is closed in a real Word host only when a
    human verifies it. A mocked host proves the read path, not the host behaviour;
    a green automated run is not a release (ADR-0051).
- **Evidence**: [`src/word/documentReader.ts`](../src/word/documentReader.ts)
  (`readBodyTextIn`, `readReviewedText`);
  [`src/word/analysisAcquisition.ts`](../src/word/analysisAcquisition.ts);
  [`src/word/formattingReader.ts`](../src/word/formattingReader.ts);
  [`tests/unit/word/documentReader.test.ts`](../tests/unit/word/documentReader.test.ts)
  (the red-line regression suite); ADR-0056, ADR-0065.

## ADR-0140 — One border-less .tf-section surface rule, so a box cannot be reintroduced

- **Status**: Accepted (2026-10-12)
- **Context**: The task pane had a boxed look — every section appeared in a card
  with a border, fill, and rounded corners. The cause was not one rule but the
  repeated `styles.root` box pattern applied across ten call sites: each
  `styles.root` definition carried the same border, fill, radius, and shadow.
  Removing the box from one site left nine others still boxed. The header was
  the same pattern: a sticky bar with a box border that doubled as a divider,
  creating a visible frame around the entire pane content.
- **Decision**: One border-less `.tf-section` surface rule replaces every
  `styles.root` box definition. A section is a block of content on the pane's
  own surface, separated by whitespace and an optional top divider
  (`.tf-section-divider`). No border, no fill, no radius. The eight remaining
  `styles.root` definitions across the pane are repointed at this shared rule.
  The anti-regression guard is a test in
  [`inlineType.test.ts`](../tests/unit/taskpane/inlineType.test.ts) that asserts
  `.tf-section` declares no border, fill, or radius.
- **Consequences**:
  - Positive: the boxed look is gone. Sections sit on the pane surface, separated
    by whitespace and dividers, not nested cards.
  - Positive: the convention is enforceable. A new section uses `.tf-section`
    and the box cannot be reintroduced without a deliberate edit to that one
    rule — which the test catches.
  - Positive: the header is flattened. The sticky bar keeps only a bottom
    divider, so the pane content is not framed by a box border.
  - Cost: `.tf-section` is a single point of change. If a future section needs
    a visual treatment beyond whitespace and a divider, that is a new rule, not
    a reversion to the box pattern.
- **Evidence**: [`src/taskpane/taskpane.css`](../src/taskpane/taskpane.css)
  (`.tf-section`, `.tf-section-divider`);
  [`tests/unit/taskpane/inlineType.test.ts`](../tests/unit/taskpane/inlineType.test.ts)
  (the section surface rule suite).

## ADR-0141 — Accept applies then advances; Accept all of this type applies every change and closes

- **Status**: Accepted (2026-10-12)
- **Context**: The review page needed a clear action model for the finding detail
  overlay. The old flow queued changes into a Pending Changes list for later
  review, which added a step between "I agree with this correction" and "it is
  written". The user's intent at the overlay is immediate: they are looking at a
  finding and want to act on it.
- **Decision**: The overlay offers four actions:
  - **Accept**: narrows the preview plan to that one change, calls
    `applyReviewedPlan`, then advances to the next finding in the group. The
    change is written as a tracked revision immediately.
  - **Accept all of this type**: applies every change in the group in one plan,
    then closes the overlay.
  - **Skip**: records a skip and advances without applying.
  - **Ignore**: moves the finding to the Ignored list and advances.
    Accept and Accept all are disabled with the coverage reason when coverage is
    incomplete. The Pending Changes section and the ApplyResultBlock are removed;
    the apply pipeline runs through the overlay directly.
- **Consequences**:
  - Positive: the path from "I agree" to "it is written" is one press. No
    intermediate queue, no second review step.
  - Positive: Accept all of this type is a genuine batch action — it applies
    every change of the group in one plan, not just the visible finding.
  - Positive: the overlay steps within the group, so the user can review
    findings one at a time without reopening the list.
  - Cost: the Pending Changes section is gone. A user who preferred to review
    all changes in one list before applying must now act per-type. This is a
    deliberate trade: the overlay is the review surface, not a queue.
  - **Not claimed**: the overlay action flow is verified in a real Word host
    only when a human verifies it. A mocked host proves the wiring, not the
    host behaviour (ADR-0051).
- **Evidence**: [`src/taskpane/shell/PaneRouter.tsx`](../src/taskpane/shell/PaneRouter.tsx)
  (`overlayAccept`, `overlayAcceptAll`);
  `src/taskpane/components/FindingDetailOverlay.tsx`;
  `tests/unit/taskpane/components/findingDetailOverlay.test.tsx`.

## ADR-0142 — React 18 is replaced by React 19, and `inert` is a supported attribute

- **Status**: Accepted (2026-10-12)
- **Context**: Fluent v9's `AccordionPanel` sets `inert: true` on a collapsed panel
  root (`@fluentui/react-accordion` → `useAccordionPanel`). React 18's development
  build treats `inert` as an unknown attribute and warns "Received `true` for a
  non-boolean attribute `inert`" for every collapsed `DisclosurePanel` (ADR-0136).
  React 19 supports `inert` as a boolean attribute, rendering `inert=""`. The
  warning was dev-server noise only: the production bundle strips React's dev
  validation and never emitted it.
- **Decision**: Upgrade `react` and `react-dom` to `19.3.0`,
  `@types/react` and `@types/react-dom` to `19.3.0`, `@testing-library/react`
  to `16.3.3`, and `react-error-boundary` to `6.1.6`. Remove the `initializeIcons`
  call from [`tests/setup.ts`](../tests/setup.ts): it is a Fluent v8 API
  (`@fluentui/react/lib/Icons`) that the v9 migration removed (ADR-0130), and v9
  icons self-register, so the call was dead.
- **Consequences**:
  - Positive: a collapsed disclosure renders `inert` as a boolean, so its content
    is removed from the accessibility tree with no dev-console warning.
  - Positive: the toolchain is on a supported React line.
  - Cost: `react-error-boundary` crossed two majors (4 → 6). `ErrorBoundary` with
    `fallbackRender` is unchanged, and the full suite passes.
  - **Not claimed**: the `inert` warning is a development-only symptom. This is a
    maintenance decision, not a release gate.
- **Evidence**: [`package.json`](../package.json);
  [`tests/setup.ts`](../tests/setup.ts);
  [`src/taskpane/bootstrap.tsx`](../src/taskpane/bootstrap.tsx) (`ErrorBoundary`);
  ADR-0130, ADR-0136.

## ADR-0143 — `listItem` is read per-paragraph, never in the bulk request

- **Status**: Accepted (2026-10-12)
- **Context**: `acquireAnalysisContext` builds one load plan and applies it to every
  paragraph in a single request. The `supportsListLevel` capability group requested
  both `isListItem` and `listItem`. `Word.Paragraph.listItem` throws `ItemNotFound`
  when the paragraph is not part of a list. A document with any non-list paragraph —
  which is essentially every document — therefore refused the whole rich request,
  and every scan degraded to the text-only scope (ADR-0056). The Office.js
  `debugInfo.statement` diagnostic added to the fallback log named the cause
  exactly: `officeLocation: "Paragraph.listItem"`.
- **Decision**: Keep `listItem` in the list capability group but strip it from the
  bulk request (`PER_PARAGRAPH_PROPERTIES`). `isListItem`, a boolean that never
  throws, still rides in the bulk request. After the bulk sync, `acquireScope` loads
  `listItem` in a separate, isolated transaction for the paragraphs the host reported
  as `isListItem: true`, and the DTO reads a level only for those.
- **Consequences**:
  - Positive: a document with any non-list paragraph no longer degrades the rich
    scope, so styles, paragraph format, character format, lists and structural
    scopes are read in one transaction.
  - Positive: the load contract no longer carries a property that can reject the batch.
  - Positive: a list item's level is read again, so the list-level integrity check
    and list-style comparison produce findings instead of silently passing.
  - Cost: one extra `context.sync()` per scan, and only when the document has at
    least one list item. The read is isolated, so a host that refuses it costs the
    levels, not the scan.
  - **Not claimed**: that the per-paragraph read works in a real Word host. It is
    unit-verified against a host double that refuses `listItem` for a non-list
    paragraph, and remains a human step in [`manual-verification.md`](manual-verification.md)
    (ADR-0051).
- **Evidence**: [`src/word/analysisAcquisition.ts`](../src/word/analysisAcquisition.ts)
  (`CAPABILITY_PROPERTY_GROUPS`, `PER_PARAGRAPH_PROPERTIES`, `describeOfficeRefusal`);
  [`tests/unit/word/analysisAcquisitionLoads.test.ts`](../tests/unit/word/analysisAcquisitionLoads.test.ts);
  [`tests/unit/word/analysisAcquisitionDegradedScope.test.ts`](../tests/unit/word/analysisAcquisitionDegradedScope.test.ts);
  Microsoft Learn `Word.Paragraph.listItem` (WordApi 1.3, "Throws an `ItemNotFound`
  error if the paragraph isn't part of a list"); ADR-0056, ADR-0084.

---

## ADR-0144 — Finding offsets are located in the raw body text, not the accept-all view

- **Status**: Accepted (2026-10-12), superseded in part by ADR-0145
- **Amendment (2026-10-13)**: The `indexOf` reconstruction this ADR introduced is
  superseded by ADR-0145. Paragraph offsets now come from the Word range API
  (`Paragraph.getRange("Whole")` → `Range.start`/`Range.end`), so the host supplies
  offsets that already live in the raw-text coordinate space. `readBodyTextViews`
  still supplies the accept-all text for detection (ADR-0139), but the offset
  reconstruction is no longer needed. The dual-view read is retained for detection,
  not for offset location.
- **Context**: ADR-0139 established that analysis reads the accept-all view
  (`getReviewedText("Current")`), so an applied correction is not re-reported. The
  accept-all view omits text a tracked revision has marked for deletion. Findings were
  addressed by `body.getRange("Whole").set({ start, end })`, and `Range.set` /
  `Range.select` count every character Word holds, including that deleted text — so an
  offset located against the accept-all view landed too early in the raw view, and the
  error grew with every character of tracked deletion preceding it. Navigation,
  precondition and mutation all inherited the same wrong offset.

  ADR-0139's own words are the boundary this preserves: "a real host **is** needed before
  either conclusion is treated as established" and "the automated suite proves the
  plumbing, not the host". This ADR does not claim otherwise.

- **Decision**: Analysis reads **both** body views in one `body.load("text")`
  ([`readBodyTextViews()`](../src/word/documentReader.ts)), so a caller holding a
  transaction issues one full-body read rather than two:

  - Detection keeps the accept-all view (`fullText`) — an applied correction must not
    reappear as a finding.
  - Finding offsets are located against the raw view (`rawText`, `body.text`), which is
    the space `Range.set` and `Range.select` count.

  `reviewed` reports whether the host served the accept-all view; a host whose
  `getReviewedText` is absent makes no distinction between the two, so the accept-all
  text doubles as the raw text and `reviewed: false` says so.

- **Consequences**:
  - Positive: navigation, precondition and mutation address the same coordinates the
    range API counts, so an Accept, Accept all, or navigation no longer targets the
    wrong text when the document holds tracked deletions.
  - Positive: the earlier `reviewedToRawOffset` translation — which read
    `body.trackedChanges` in the middle of a `runInWord` transaction and failed in the
    real host — is removed rather than repaired, along with its module and test.
  - Cost: analysis requests both views in a single load. A host that refuses the
    `getReviewedText` call costs nothing it did not cost before, because the read is one
    load and the accept-all view degrades to the raw view.
  - **Not claimed**: that both views behave as described in a real Word host. It is
    unit-verified against a host double that serves distinct accept-all and raw views,
    and remains a human step in [`manual-verification.md`](manual-verification.md)
    (ADR-0051).
- **Evidence**: [`src/word/documentReader.ts`](../src/word/documentReader.ts)
  (`readBodyTextViews`); [`src/word/analysisAcquisition.ts`](../src/word/analysisAcquisition.ts)
  (`AcquiredScope.rawText`, `buildSnapshot`); [`src/word/sourceLocator.ts`](../src/word/sourceLocator.ts);
  [`src/word/revisionAdapter.ts`](../src/word/revisionAdapter.ts);
  [`tests/unit/word/documentReader.test.ts`](../tests/unit/word/documentReader.test.ts);
  [`tests/unit/analysis/analysisContext.test.ts`](../tests/unit/analysis/analysisContext.test.ts);
  Microsoft Learn `Word.Body.getReviewedText`; ADR-0056, ADR-0139.

## ADR-0145 — Word APIs are the first choice; hand-rolled adjustments are a last resort

- **Status**: Accepted (2026-10-13)
- **Context**: The scan and apply flows contained several hand-rolled adjustments
  that reconstructed what the Word API already provides. These were introduced when
  the API surface was less certain, and each carried a silent failure mode: a wrong
  offset, a fabricated paragraph boundary, a synthetic deletion marker. The
  revision-aware apply plan (steps 1-30) systematically replaced each with the
  native API, and removed the dead code that remained.

  The principle: read and track changes through the Word API. A hand-rolled
  adjustment is permitted only where the host exposes no API for the task — and
  then it must refuse rather than guess.

- **Decision**: The following hand-rolled adjustments were replaced or removed:

  | Where                                               | Was                                                                 | Now                                                                                                                                                                   |
  | --------------------------------------------------- | ------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
  | `analysisAcquisition.buildSnapshot`                 | `rawText.indexOf(text, bodyCursor)` reconstructed paragraph offsets | `Paragraph.getRange("Whole")` → `Range.start`/`Range.end`                                                                                                             |
  | `documentReader.getStructuredSnapshot`              | same `indexOf` locating                                             | same range API                                                                                                                                                        |
  | `documentReader.splitParagraphRanges`               | split body text on `/\n\s*\n/` to fabricate paragraphs              | **Removed.** `body.paragraphs` is the real collection                                                                                                                 |
  | `rules/protection.ts` `detectTrackedDeletionRanges` | matched a synthetic `{{ DELETE … }}` marker                         | **Deleted.** `TrackedChange.type === "Deleted"` from `body.getTrackedChanges()`                                                                                       |
  | `revisionAdapter.verifyLivePrecondition`            | sliced `body.text` at `[start, end]`                                | **Retains** slicing `body.text`: the range API returned text in a different coordinate space in the real host. `locateLiveTarget` now verifies character text changes |
  | `revisionAdapter.countRecordedRevisions`            | re-read `getTrackedChanges().items.length`                          | delegates to `readTrackedRevisions()`                                                                                                                                 |
  | `wordParagraphEvents.ts` / `capabilityEvidence.ts`  | paragraph-event adapter + capability evidence tier                  | **Deleted.** No reliable document-level change API (ADR-0094)                                                                                                         |
  | `documentObserver` incremental narrowing            | narrowed scan to changed nodes only                                 | **Removed.** Full rescan on every change; `onDocumentChanged()` takes no arguments                                                                                    |

  Hand-rolled code that stays, because no API exists:

  | Where                                                | Why it stays                                                                                                        |
  | ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
  | `revisionAdapter.orderChanges`                       | Word has no batch-apply API; changes applied one at a time, end-first                                               |
  | `revisionAdapter.resolveBreakEnums`                  | Desktop Word does not expose `Office.InsertBreakBehavior`                                                           |
  | `enableRevisionTracking` / `restoreRevisionTracking` | already native (`changeTrackingMode` / `trackRevisions`)                                                            |
  | `analysisAcquisition.readBodyTextViews`              | reads `getReviewedText("Current")` + `body.text`; both native; detection still needs the accept-all view (ADR-0139) |
  | `revisionAdapter.preservationLiterals`               | a content-preservation check, not an Office read/write                                                              |
  | `documentObserver` full rescan + debounce            | no reliable document-level change API (ADR-0094)                                                                    |

- **Consequences**:
  - Positive: paragraph offsets come from the host, so they are correct by
    construction rather than reconstructed and hoped-for.
  - Positive: the raw-vs-accept-all offset mismatch ADR-0144 worked around stops
    being a mismatch — the host's own offsets already count the characters
    `Range.set` counts. ADR-0144 is amended, not contradicted.
  - Positive: the paragraph-event path, capability evidence tier, and incremental
    narrowing are removed, eliminating dead code and the silent failure modes
    they carried.
  - Positive: `countRecordedRevisions` delegates to `readTrackedRevisions()`,
    so there is one reader and one truth.
  - Cost: the observer always does a full rescan on change. This is the correct
    trade: a partial scan that retains findings from a previous run would
    present ranges and text that the edit may have moved.
  - **Not claimed**: that the range API behaves as described in a real Word
    host. It is unit-verified against a host double, and remains a human step
    in [`manual-verification.md`](manual-verification.md) (ADR-0051).
- **Evidence**: [`src/word/revisionAdapter.ts`](../src/word/revisionAdapter.ts);
  [`src/word/documentObserver.ts`](../src/word/documentObserver.ts);
  [`src/word/analysisAcquisition.ts`](../src/word/analysisAcquisition.ts);
  [`src/word/documentReader.ts`](../src/word/documentReader.ts);
  [`src/word/revisionInspection.ts`](../src/word/revisionInspection.ts);
  [`src/word/revisionOoxml.ts`](../src/word/revisionOoxml.ts);
  [`src/changes/revisionOverlap.ts`](../src/changes/revisionOverlap.ts);
  [`tests/unit/word/revisionAdapter.apply.test.ts`](../tests/unit/word/revisionAdapter.apply.test.ts);
  [`tests/unit/word/autoScanInvariants.test.ts`](../tests/unit/word/autoScanInvariants.test.ts);
  [`tests/unit/word/revisionInspection.test.ts`](../tests/unit/word/revisionInspection.test.ts);
  [`tests/unit/word/revisionOoxml.test.ts`](../tests/unit/word/revisionOoxml.test.ts);
  [`tests/unit/changes/revisionOverlap.test.ts`](../tests/unit/changes/revisionOverlap.test.ts);
  Microsoft Learn `Word.Paragraph.getRange`, `Word.Range.set`, `Word.Body.getTrackedChanges`,
  `Word.Range.insertOoxml`; ADR-0051, ADR-0094, ADR-0139, ADR-0144.

## ADR-0146 — The adapter owns retrying, and every wait is jittered

- **Status**: Accepted (2026-10-15)
- **Context**: Two retry layers wrapped the same provider call. `GatewayRoutedAdapter.complete`
  retried through `withRetry` (max 2, 1s base, 8s cap), and `reviewSemanticSelection` wrapped the
  adapter in a second `withRetry` (max 2, 250ms base, 1s cap, no jitter). One user action could
  therefore cost nine provider requests, and the outer layer only delayed the failure the user
  was already waiting for. The outer layer also decided retryability from a caller signal the
  adapter could not see, so the two disagreed about what an abort meant.

  Neither layer jittered: `Math.min(baseMs * 2 ** attempt, maxDelayMs)` is the same interval for
  every instance, which is the synchronised burst that backoff exists to prevent when several
  add-in instances retry a rate limit at once.

- **Decision**:
  1. **One retry layer.** The adapter retries; the engine does not. The engine makes a single
     call and lets the adapter's verdict stand.
  2. **Jitter is mandatory.** `withRetry` draws each wait as a random fraction of the exponential
     ceiling (`random() * min(baseMs * 2 ** attempt, maxDelayMs)`), with the random source
     injectable so a test can assert the ceiling deterministically.
  3. **The count is reported, not guessed.** `LlmResponse.attempt` carries the provider calls the
     adapter actually made, and the engine reads it as `attempt ?? 1` rather than counting calls
     it did not make.
  4. **A stage budget bounds the whole thing.** The engine wraps the call in a 90s stage deadline
     combined with the caller's signal, so a provider that answers slowly every time cannot hold
     the review open indefinitely even though no single call exceeded its own deadline.
  5. **A larger prompt gets a longer deadline.** The adapter raises its per-request timeout above
     the configured floor for prompts over 8,000 and 16,000 characters, because a prompt carrying
     a profile and a long selection legitimately takes longer. The configured timeout stays the
     floor.
  6. **`AbortSignal.any` has a working fallback.** Where the host lacks it, the caller's signal is
     forwarded into the timeout controller by hand rather than dropped, so a cancelled review
     stops waiting on older hosts too.

- **Consequences**:
  - Positive: the worst case for one user action is `maxRetries + 1` requests, not the product of
    two budgets.
  - Positive: a rate-limited provider is retried at spread-out times rather than at a moment every
    instance shares.
  - Positive: a caller abort means the same thing at both boundaries, because the adapter now
    receives the caller's signal directly.
  - Cost: `providerMetadata.attempt` no longer counts engine attempts, because the engine makes
    exactly one. It reports the adapter's count, which is the number that was always meant.
  - Cost: a jittered delay is non-deterministic, so the retry tests inject the random source.
  - Cost: the engine cannot re-ask the provider inside the same stage without spending the stage
    budget, so the retry-with-repair-prompt step is **not** implemented. It stays open work in
    [`plans/semantic-review-hardening-plan.md`](../plans/semantic-review-hardening-plan.md).
  - **Not claimed**: that any of this was exercised against a real provider. It is unit-verified
    against provider doubles and remains a human step (ADR-0051).
- **Evidence**: [`src/ai/providers/retry.ts`](../src/ai/providers/retry.ts);
  [`src/ai/providers/gatewayAdapter.ts`](../src/ai/providers/gatewayAdapter.ts);
  [`src/ai/providers/LlmProvider.ts`](../src/ai/providers/LlmProvider.ts);
  [`src/analysis/semantic/semanticReviewEngine.ts`](../src/analysis/semantic/semanticReviewEngine.ts);
  [`tests/unit/ai/providers/retry.test.ts`](../tests/unit/ai/providers/retry.test.ts);
  [`tests/unit/analysis/semantic/semanticReviewEngine.test.ts`](../tests/unit/analysis/semantic/semanticReviewEngine.test.ts).

## ADR-0147 — A failure carries a code, and the surface owns the words

- **Status**: Accepted (2026-10-16)
- **Context**: A semantic review can fail for two dozen distinct reasons, and the pane
  decided which sentence to show by re-reading the failure's own message. That message is
  redacted and written for a log, so the user-facing sentence _was_ a log line — and the
  troubleshooting registry held a third account of the same event. The three provider
  failures a user most needs told apart — credentials refused, provider busy, provider
  unreachable — were one indistinguishable string to the pane.

- **Decision**:
  1. The [engine](../src/analysis/semantic/semanticReviewEngine.ts) throws
     `SemanticReviewError` carrying a `SemanticFailureCode` from a closed set, and derives
     the stage from the code rather than stating it twice.
  2. Classification reads **fields, never message text**. `LlmError` now carries the HTTP
     `status` beside `retryable`, and `classifyProviderFailure` decides from those plus
     whether the caller aborted — because a message is redacted before it is read.
  3. The sentences live in one table,
     [`taskpane/semantic/failureCopy.ts`](../src/taskpane/semantic/failureCopy.ts), keyed by
     code and **exhaustive by type**: a code added without copy does not compile. The pane,
     the live region and the troubleshooting registry all read the one table.
  4. The engine reports each stage through `onStage`, so the progress line states what is
     happening now rather than one sentence for the whole run.
  5. The [diagnostic report](../src/taskpane/semantic/diagnosticReport.ts) is built from
     codes, counts and identifiers only — never from a failure's message, which is exactly
     the field a developer would otherwise reach for.

- **Consequences**:
  - Positive: one account of a failure, and it cannot name internals.
  - Positive: an auth refusal, a rate limit and an unreachable provider are three
    sentences with three different recoveries.
  - Positive: adding a failure forces its copy to be written, and forces the
    troubleshooting registry's guard tests to be updated.
  - Cost: the engine's thrown message is no longer the user-facing text, so the two can
    diverge. The divergence is deliberate and in that direction only.
  - Cost: `LlmError` gained a parameter, so every construction site may now pass a status.
    It is explicitly `number | undefined` rather than optional, so "there was no status"
    is a stated fact rather than an omission.
  - **Not claimed**: that the copy is right for every provider. It is verified against the
    taxonomy and the adapter's own statuses, not against a live provider (ADR-0051).
- **Evidence**: [`src/analysis/semantic/failures.ts`](../src/analysis/semantic/failures.ts);
  [`src/taskpane/semantic/failureCopy.ts`](../src/taskpane/semantic/failureCopy.ts);
  [`src/taskpane/semantic/diagnosticReport.ts`](../src/taskpane/semantic/diagnosticReport.ts);
  [`src/ai/providers/LlmProvider.ts`](../src/ai/providers/LlmProvider.ts);
  [`tests/unit/analysis/semantic/failures.test.ts`](../tests/unit/analysis/semantic/failures.test.ts);
  [`tests/unit/taskpane/semantic/failureCopy.test.ts`](../tests/unit/taskpane/semantic/failureCopy.test.ts).

## ADR-0148 — Telemetry leaves no document behind, and a hint is not a fact

- **Status**: Accepted (2026-10-16)
- **Context**: A semantic review can take a minute and fail in a dozen ways, and the only
  record of a run was its final result. Support had no run identity to correlate a log line
  with a user report, no stage at which the run stopped, and no sense of how long each stage
  took. The obvious fix — capture the prompt and the response — is the one fix that must not
  be made casually: telemetry is the easiest place in an application to leak a document,
  because it is written by the code that already has the text in hand. Separately, a review
  fired while the host is offline waited the whole deadline to fail on a timeout, and a
  `429` was retried on the client's own schedule while ignoring the delay the provider asked
  for.

- **Decision**:
  1. A run has an identity. The [engine](../src/analysis/semantic/semanticReviewEngine.ts)
     mints a `runId` (injected as an option, so a caller and its tests own it) and records it
     on the result beside per-stage timings. An apply mints its own `applyId`. The ids are
     opaque and carry no state.
  2. Events are recorded by one function,
     [`emitTelemetry`](../src/analysis/semantic/telemetry.ts), through the shared logger.
     **No endpoint is configured and none is added.** `TELEMETRY_DISABLED` governs sending to
     an endpoint; with no endpoint there is nothing for it to disable. The events exist in a
     developer console and a support session; leaving the machine requires a deployment to
     attach a sink, which is a separate decision.
  3. **No event carries document text.** Every field is an identifier, code, count, duration
     or size. The prompt and response "digests" are deliberately **length and identity**
     (prompt version, profile, domain, selection size; response length, parse outcome, repair
     steps, issue count) rather than a SHA-256 hash — a browser exposes no synchronous digest,
     and hashing asynchronously to produce a value only support reads would delay the review.
     This is a stated simplification with a named upgrade path
     (`crypto.subtle.digest`, off the critical path), not an omission.
  4. An [offline guard](../src/taskpane/pages/SemanticReview.tsx) refuses before anything is
     sent, with `E_PROVIDER_OFFLINE`. `navigator.onLine` is read as a **hint, never a fact**:
     a false "offline" costs one retryable attempt, while a false "online" costs the whole
     deadline. Only `=== false` refuses.
  5. The [adapter](../src/ai/providers/gatewayAdapter.ts) honours a provider's `Retry-After`
     header for `429`, reading either delay-seconds or an HTTP date, and **caps** it at the
     retry policy's `maxDelayMs` so a hostile or mistaken value cannot stall a run.

- **Consequences**:
  - Positive: a user report becomes a `runId` a developer can find, with the stage and
    duration it stalled at, and no document text anywhere in the trail.
  - Positive: an offline review fails immediately, and a rate-limited retry waits the delay
    the provider actually asked for rather than guessing.
  - Cost: no hashed digest means two different prompts of the same shape are
    indistinguishable in telemetry — accepted, because the fields are identity enough to
    correlate and the upgrade path is a decision away.
  - Cost: telemetry with no sink is only as useful as a deployment chooses to make it. That
    is a deliberate ceiling, not a stub.
  - **Not claimed**: that any of this has run against a live provider. The taxonomy, the
    offline guard and the `Retry-After` parse are verified against the adapter's own statuses
    and headers, not a live endpoint (ADR-0051). The concurrency limit is limit-one by
    aborting the previous review, not a queueing semaphore.
- **Evidence**: [`src/analysis/semantic/telemetry.ts`](../src/analysis/semantic/telemetry.ts);
  [`src/analysis/semantic/semanticReviewEngine.ts`](../src/analysis/semantic/semanticReviewEngine.ts);
  [`src/ai/providers/retry.ts`](../src/ai/providers/retry.ts);
  [`src/ai/providers/gatewayAdapter.ts`](../src/ai/providers/gatewayAdapter.ts);
  [`src/taskpane/pages/SemanticReview.tsx`](../src/taskpane/pages/SemanticReview.tsx);
  [`tests/unit/analysis/semantic/telemetry.test.ts`](../tests/unit/analysis/semantic/telemetry.test.ts);
  [`tests/unit/ai/providers/retry.test.ts`](../tests/unit/ai/providers/retry.test.ts).

### Amendment (2026-10-16) — a failed run's report carries what the engine knew

The first diagnostic report from a live run arrived as
`{ "failureCode": "E_PROVIDER_TRANSIENT", "stage": "provider_call", "provider": null,
"stageTimingsMs": {} }` — the two fields a support reader needs, and the two the report
exists to carry, both empty. The page builds the report from `result`, and a failure never
sets `result`: the engine threw, so the provider name it held and the stages that had
already run were discarded on the way out.

- The engine's coded failures now throw through one `fail()` helper that times the stage in
  progress and attaches `provider` and `stageTimings` to the error's detail, so a failure
  that reaches the pane still names the provider and how far the run got before it died.
- The diagnostic report accepts a provider that is **a name with no model, latency or
  attempt** — the unknowns stated as `null` rather than as zeros that read like measurements
  — which is what a run that never answered actually produced.
- The provider-call failure is logged with the error's **type** (`errorName`), never its
  message. `E_PROVIDER_TRANSIENT` is the classifier's catch-all, so a failure that lands on
  it is one the classifier could not name; the type is the one clue that turns such a report
  into a diagnosis.
- A second live report showed `provider: null` even with the timings populated, which named a
  further defect: the registry is handed to the engine as an `LlmProvider`, which requires
  `name`, but supplied that property through the cast rather than on the object — so
  `registry.name` was `undefined` at runtime and no run recorded a provider at all, on the
  success path too. [`LlmRegistry`](../src/ai/providers/registry.ts) now has a `name` getter
  returning the active provider's name (ADR-0100's rule: a declaration widened to accommodate
  a call is the same lie as a property that does not exist).
- That report also showed `provider_call: 90003` beside `E_PROVIDER_UNCONFIGURED`: the
  ninety-second stage deadline aborts the stage signal, the adapter reads any external abort
  as "aborted by caller" (non-retryable, no status), and the classifier called that a
  configuration fault. A deadline the stage set for itself is not a cancellation — the engine
  now tells the two apart and reports the timeout as `E_PROVIDER_UNREACHABLE`, the code whose
  own definition is "a timeout or a network fault". A caller abort still wins.

- **Evidence**: [`src/analysis/semantic/semanticReviewEngine.ts`](../src/analysis/semantic/semanticReviewEngine.ts);
  [`src/ai/providers/registry.ts`](../src/ai/providers/registry.ts);
  [`src/taskpane/semantic/diagnosticReport.ts`](../src/taskpane/semantic/diagnosticReport.ts);
  [`src/taskpane/pages/SemanticReview.tsx`](../src/taskpane/pages/SemanticReview.tsx);
  [`tests/unit/taskpane/semantic/failureCopy.test.ts`](../tests/unit/taskpane/semantic/failureCopy.test.ts);
  [`tests/unit/ai/providers/registry.test.ts`](../tests/unit/ai/providers/registry.test.ts).

## ADR-0149 — The provider call is timed where it happens, and reported per attempt

- **Status**: Accepted (2026-10-16)
- **Context**: A review that took ninety seconds reported one number —
  `provider_call: 90011` — and nothing about where the time went. The adapter retries
  internally (ADR-0146), so the engine sees a single call and a single total, and three
  very different situations are indistinguishable in the report: the provider is slow,
  the request never answered at all and was retried three times, or the gateway answered
  with an error. The default thirty-second per-request deadline against two retries makes
  the worst case ninety seconds, so the total cannot even say whether the provider ever
  answered.

- **Decision**:
  1. The retry layer reports each attempt through `onAttempt` — its index, its own
     duration, the backoff before it and whether it settled ([`RetryAttempt`](../src/ai/providers/retry.ts)),
     with `now` injected so the durations are a measurement rather than wall time in a test.
  2. The adapter owns the send/receive split ([`LlmAttemptTiming`](../src/ai/providers/LlmProvider.ts)):
     `headersMs` is time to first byte, `bodyMs` is reading and parsing, and `status` is
     the HTTP status a response carried. A request that never answers leaves all three
     unset, with the whole wait in `durationMs`.
  3. The timings ride on the `LlmResponse` on success and on the `LlmError` on failure,
     because a failure is where they matter most and the throw is the only thing a caller
     receives.
  4. The [diagnostic report](../src/taskpane/semantic/diagnosticReport.ts) carries them as
     `providerAttempts`, with unknown phases stated as `null` so the keys stay stable.
  5. On success the engine logs the timings at info level. They are a measurement, not a
     result, so they are not added to `ProviderMetadata` or the session.

- **Consequences**:
  - Positive: a slow or failing review is attributable — provider answering, body being
    read, or retry backoff — in one artifact.
  - Positive: "no answer" and "an error answer" are distinguishable: the former has no
    `headersMs`, the latter carries a `status`.
  - Cost: `LlmResponse`, `LlmError` and `RetryOptions` gained fields, and `LlmError`'s
    constructor gained a sixth positional parameter.
  - Cost: the adapter rethrows a re-constructed `LlmError` carrying the timings, so the
    thrown instance is not the one `doComplete` created. The classified fields
    (`status`, `retryable`, `retryAfterMs`) are copied unchanged, which is all
    `classifyProviderFailure` reads.
  - **Not claimed**: that `bodyMs` measures a streamed body. It measures `res.json()`,
    which is the whole body at once; a streaming provider would need its own measurement.
- **Evidence**: [`src/ai/providers/retry.ts`](../src/ai/providers/retry.ts);
  [`src/ai/providers/gatewayAdapter.ts`](../src/ai/providers/gatewayAdapter.ts);
  [`src/ai/providers/LlmProvider.ts`](../src/ai/providers/LlmProvider.ts);
  [`src/taskpane/semantic/diagnosticReport.ts`](../src/taskpane/semantic/diagnosticReport.ts);
  [`tests/unit/ai/providers/retry.test.ts`](../tests/unit/ai/providers/retry.test.ts);
  [`tests/unit/ai/providers/providerAdapters.test.ts`](../tests/unit/ai/providers/providerAdapters.test.ts).

### Amendment (2026-10-16) — a repaired request is timed across both of its calls

The engine's repair ladder makes **two** provider calls inside one `provider_call`
stage. The repair replaced the response wholesale, so a report built from it carried
only the second call's `attemptTimings` while `attempt` counted both — the live run
that prompted this showed three upstream requests against two reported attempts. The
two calls' attempts are now concatenated, on the merged response **and** on the error
when the repair throws (there is no merged response in that case, so the error is the
only carrier). The first call's decision log is emitted before the second call starts,
so it survives a repair that throws.

**Evidence**: [`src/analysis/semantic/semanticReviewEngine.ts`](../src/analysis/semantic/semanticReviewEngine.ts);
[`tests/unit/analysis/semantic/semanticReviewEngine.test.ts`](../tests/unit/analysis/semantic/semanticReviewEngine.test.ts).

## ADR-0150 — The semantic budgets are deployment configuration, and a review is bounded

- **Status**: Accepted (2026-10-16)
- **Context**: A live run showed the provider answering response headers in 220-613 ms
  and taking 83-96 seconds to send the ~38 KB body, while the add-in stopped at 45 s.
  Two ceilings were responsible and neither was reachable from configuration: the
  engine's provider-stage budget was a constant `90_000`, and the request set no
  `max_tokens`, so a model wrote roughly 9.5k tokens for an 882-character selection. The
  per-request deadline already scales with prompt size ([`timeoutFor`](../src/ai/providers/gatewayAdapter.ts),
  45 s above 8,000 characters), so raising the `.env` timeout alone could not help — the
  stage budget would still fire first.

- **Decision**:
  1. `SEMANTIC_STAGE_TIMEOUT_MS` (default `90000`) is deployment configuration, passed by
     the page to the engine's existing `stageTimeoutMs`. It must stay **above** the
     per-request deadline; a lower value cuts off an attempt that was still allowed to
     run, so the comment and `.env.example` say so.
  2. `SEMANTIC_REVIEW_MAX_TOKENS` (default `3000`) is deployment configuration, forwarded
     to the provider as `maxTokens` and **omitted when unset** rather than defaulted in the
     adapter, so a provider with no such limit keeps its own behaviour.
  3. Both are added to the webpack allowlist — `publicDevEnv` in development and the
     literal in the production config — because every compiled-in value is explicitly
     allowlisted and non-secret (ADR-0049).
  4. A review is a bounded object: an assessment, at most one revision of the selection,
     and five flags. An unbounded completion buys nothing but time.

- **Consequences**:
  - Positive: a slow model can be given room, and a fast one is not made to wait, without a
    code change.
  - Positive: output tokens are bounded, which bounds generation time, cost, and the size
    of the diagnostic artifacts.
  - Cost: two more compiled-in values, so `.env.example`, both webpack configs and `env.ts`
    must be kept in step. A value set in only one place silently does nothing.
  - Cost: truncation from too low a ceiling surfaces as an unreadable response
    (`E_RESPONSE_SCHEMA_INVALID`), not as an obviously truncated one. The `.env.example`
    note says so.
  - **Not claimed**: that 3000 tokens suits every selection. It is a ceiling a long
    selection can exceed; the selection-length cap is the other half of that bound and is
    unchanged.
- **Evidence**: [`src/core/config/env.ts`](../src/core/config/env.ts);
  [`webpack.dev.js`](../webpack.dev.js); [`webpack.prod.js`](../webpack.prod.js);
  [`.env.example`](../.env.example);
  [`src/analysis/semantic/semanticReviewEngine.ts`](../src/analysis/semantic/semanticReviewEngine.ts);
  [`src/taskpane/pages/SemanticReview.tsx`](../src/taskpane/pages/SemanticReview.tsx);
  [`tests/unit/analysis/semantic/semanticReviewEngine.test.ts`](../tests/unit/analysis/semantic/semanticReviewEngine.test.ts).

## ADR-0151 — A paragraph mark is a representation, not a change

- **Status**: Accepted (2026-10-16)
- **Context**: A live whole-paragraph apply was refused with "Atomic precondition preflight
  failed: target node text changed" on a document nobody had edited. A `node` precondition
  carries the _selection_ text as `expectedText`
  ([`src/reformat/semanticApply.ts`](../src/reformat/semanticApply.ts)), while the live value
  is `Paragraph.text` ([`src/word/revisionAdapter.ts`](../src/word/revisionAdapter.ts)).
  Word's `Paragraph.text` ends in a paragraph mark — `\r` for a body paragraph, `\u0007` in a
  table cell — that a selection normally omits, and the two were compared with `!==`.
  `word/selectionScope` already strips the mark to decide a selection is a whole paragraph, so
  the whole-paragraph path was entered exactly when the two differed by the mark, and then
  refused on that same mark. The automated suite stayed green because the integration mock
  returns paragraph text without the mark
  ([`tests/integration/semanticReviewApply.test.ts`](../tests/integration/semanticReviewApply.test.ts));
  a mock that omits the host's shape is not evidence about the host.

- **Decision**: strip the trailing paragraph mark from **both** sides before a `node`
  precondition's text comparison, through one shared helper
  ([`src/shared/utils/text.ts`](../src/shared/utils/text.ts)) used by both
  `word/selectionScope` and `changes/preconditions`. Only the trailing mark is removed, and
  unread live text is still a mismatch, so the guard keeps its weight: a real edit — a merged
  or split paragraph, or any character change — still differs.

- **Consequences**:
  - Positive: an untouched document is recognised as untouched, which is the whole point of
    an atomic precondition; the deterministic path, whose node preconditions carry the same
    text, is fixed by the same change.
  - Positive: one definition of "the same paragraph text", so selection capture and
    precondition matching cannot drift.
  - Cost: a change that only adds or removes the trailing paragraph mark is no longer
    reported as a text change. That is paragraph structure rather than content, and the
    write is tracked either way.
- **Evidence**: [`src/changes/preconditions.ts`](../src/changes/preconditions.ts);
  [`src/shared/utils/text.ts`](../src/shared/utils/text.ts);
  [`src/word/selectionScope.ts`](../src/word/selectionScope.ts);
  [`src/word/revisionAdapter.ts`](../src/word/revisionAdapter.ts);
  [`tests/unit/changes/preconditions.test.ts`](../tests/unit/changes/preconditions.test.ts);
  [`tests/integration/semanticReviewApply.test.ts`](../tests/integration/semanticReviewApply.test.ts).

## ADR-0152 — A model's meaning flag is soft, and the acknowledgement path is real

- **Status**: Accepted (2026-10-16)
- **Context**: After a successful review, Apply was disabled with "This revision changes
  something the local check protects, so it cannot be applied" — but the local check had
  passed. The block was the model's own `meaningPreservation` report: a `false` flag set the
  engine's `actionable` to false ([`src/analysis/semantic/semanticReviewEngine.ts`](../src/analysis/semantic/semanticReviewEngine.ts)),
  and the pane folded `actionable` into the _hard_ preservation gate
  (`preservationPassed = preservation.pass && actionable`). The result was a dead end: the
  validator's soft warnings rendered an acknowledgement checkbox, but ticking it could not
  re-enable Apply, the sentence named the wrong check and no remedy (ADR-0069), and a _clean_
  proposal — no checkbox at all — was blocked by the same acknowledgement requirement. D6
  (`tests/fixtures/expertProse.ts`; `tests/unit/taskpane/semantic/gates.test.ts`) says `soft`
  requires an acknowledgement, and the pane's own note said a model flag "adds a soft warning
  rather than disabling anything" — neither was true.

- **Decision**: compute D6's two tiers from the engine's result in one pure module
  ([`src/taskpane/semantic/applyConcern.ts`](../src/taskpane/semantic/applyConcern.ts)).
  `hard` is a factual difference (`preservation.pass === false`) or a revision written for a
  different span — no override; soft is the validator's unclassified changes or a
  model-reported meaning flag — one acknowledgement, then the write proceeds. The gate input
  is derived from those fields, acknowledgement is required only when there is something to
  acknowledge, and the acknowledgement control renders for either soft signal. Classification
  reads fields, never `refusalReason`'s prose.

- **Consequences**:
  - Positive: the acknowledgement path is a real path; a proposal the model flags is writable
    once the user has accepted the risk, which is what D6 decided.
  - Positive: the preservation blocker sentence is reached only by a genuine hard failure, and
    now names the remedy; a clean proposal is no longer blocked.
  - Cost: the engine's `actionable` is no longer the final verdict for the Apply button — the
    pane's gate owns that decision — so `applyApprovedSemanticRevision` is handed the gate's
    hard verdict rather than `result.actionable`. Two places now speak about applyability, and
    the classifier is the one that reconciles them.
  - **Not claimed**: that a model's self-report is reliable, or that a two-tier split removes
    the reader's job. It is treated as evidence the user may accept, precisely because a model
    asked whether its own output is safe will say yes.
- **Evidence**: [`src/taskpane/semantic/applyConcern.ts`](../src/taskpane/semantic/applyConcern.ts);
  [`src/taskpane/pages/SemanticReview.tsx`](../src/taskpane/pages/SemanticReview.tsx);
  `src/taskpane/components/semantic/PreservationSummary.tsx`;
  [`src/taskpane/semantic/gates.ts`](../src/taskpane/semantic/gates.ts);
  [`tests/unit/taskpane/semantic/applyConcern.test.ts`](../tests/unit/taskpane/semantic/applyConcern.test.ts);
  [`tests/unit/taskpane/semantic/gates.test.ts`](../tests/unit/taskpane/semantic/gates.test.ts).

## ADR-0153 — Shared application code loads with the page that uses it, not at pane start

- **Status**: Accepted (2026-10-17)
- **Context**: The verification chain failed at `build-artifacts` before any work on this
  branch — the `taskpane` initial load was `runtime (12.6 KiB) + vendors (542 KiB) + common
(166 KiB)`, 738,331 bytes against a 720 KiB ceiling. The `common` cacheGroup inherited
  `chunks: "all"`, so application modules shared by the lazy pages were hoisted into a single
  chunk the entry then pulled at startup: the editable-profile, state, and semantic engines
  shipped in the boot bundle although only a lazy page used them. The pane already lazy-loads
  its pages (ADR-0109), so the eager cost was the hoisting, not the pages. The build checker is
  explicit that the 720 KiB cap is temporary and must come down, not up.
- **Decision**: set the `common` cacheGroup to `chunks: "async"` in
  [`webpack.prod.js`](../webpack.prod.js), so code shared by more than one chunk stays with the
  async pages that use it. The shell (`bootstrap`, `App`, the theme provider, the error/loading
  states) stays eager, because those modules are genuinely needed before the first page renders.
- **Consequences**:
  - Positive: the `taskpane` entrypoint fell from 721 KiB to 645 KiB and the budget passes
    without raising the ceiling.
  - Positive: consistent with "load what you use" — a functional core arrives with the page
    that renders it, and the home page keeps only what it actually draws.
  - Cost: application code shared by two lazy pages is fetched on first navigation to either,
    in exchange for a faster pane start.
  - **Not claimed**: that the `vendors` chunk is small. `react-dom`, the Fluent v9 runtime, and
    `zod` remain the dominant initial cost; this ADR removes only the hoisted application
    `common` chunk from the initial load.
- **Evidence**: [`webpack.prod.js`](../webpack.prod.js);
  [`scripts/check-build-artifacts.mjs`](../scripts/check-build-artifacts.mjs); ADR-0109.

## ADR-0154 — Word-distinct deterministic language rules: what is de-scoped, what is removed, and what is added

- **Status**: Accepted (2026-10-17)
- **Context**: The deterministic language audit
  ([`plans/deterministic-language-linguistic-audit.md`](../plans/deterministic-language-linguistic-audit.md))
  asked one question of every language and mechanics rule: does it answer something Word
  does _not_ already answer, and when it reports, does it offer a correction the author can
  accept — or state, in the pane, a true reason it does not. Two defects were found across the
  family. First, a set of rules duplicated Word's own proofing (sentence-initial
  capitalisation, apostrophe usage, variant consistency, the serial comma, spelling) and a
  house-style rule owned a category beside the capitalisation rule that also covered it.
  Second, several correctable categories carried no usable correction: a spacing fix whose
  range excluded the text it removed (the en dash), a quote correction that returned the
  closing glyph for every quote, category-wide report-only where only one shape was genuinely
  undecidable (dates), and a host-scoped fallback string that asserted a host limitation the
  product did not have. This ADR records the removals and de-scopes so they are not re-added,
  and the additions — the gaps Word cannot fill that the audit found worth closing.
- **Decision**:
  - **De-scoped, with rationale** — sentence-initial capitalisation (R1, Word's grammar rule,
    and the copy false-positived on `e.g.`, `i.e.`, `Fig.` and initials); apostrophe usage
    (R2), variant consistency (R3), the serial comma (R4) and spelling/typos (R5), all Word
    proofing. The serial comma is the one the additions do _not_ reintroduce: wordiness and
    redundancy are Microsoft _Editor_ refinements rather than baseline proofing, which is why
    A1/A2 are in scope and R4 is not.
  - **Removed** — `language.capitalisation.sentenceCase` (E9, R1): field, check, category,
    registry path, planner case and UI toggle, with no state migration because a removed
    profile key is stripped by `StyleProfileSchema` at load, not by a version bump.
    `language/legacyTitleCase` was already folded into `properNouns` with `houseStyle.ts`
    deleted (E7); `spellingVariant` survives as excused metadata.
  - **Corrections closed (C1–C7)** — every typography site sets `expected`, and the planner
    prefers it; the en-dash spacing range spans the dash and its spaces in both directions; the
    quote glyph is chosen by parity, and a digit-adjacent quote is not treated as a quotation
    mark; `makeFinding` takes a `correctionReason` and all report-only language categories
    carry a non-host-scoped one; currency-code spacing is checked; `language.date.format` is
    conditionally correctable through a shape formatter while `language.date.ambiguous` stays
    report-only; the `unapprovableReason` fallbacks are neutral.
  - **Added, wired end to end (A1–A4, A8, A10)** — `language.abbreviation.punctuation`
    (`dotted`/`undotted` for `e.g.`/`eg`, `i.e.`/`ie`, `etc.`/`etc`); `language.time`
    (spacing and am/pm case correctable, the clock convention report-only);
    `language/delimiterPairing` (unclosed quotes and brackets, report-only, on by default with
    its own switch);
    `language/listPunctuation` (majority-consistency vote across list items, behind a
    `language.lists` toggle, report-only). Wordiness and redundancy ship as `TERMINOLOGY_SEED`,
    a house-editable list the editor offers on request, **not** a schema default: a default is
    written into every retained revision snapshot and pushed the persisted-state budget past
    its bound, and the answer to a growing snapshot is to stop storing whole snapshots, not to
    widen the number.
  - **Revised (2026-12-19), D2 — narrow spelling and hyphenation/compound reintroduction.**
    The product owner approved D2 on 2026-12-19. ToneForge may ship a **closed, data-only
    spelling and hyphenation/compound variant lexicon** (stem plus suffix families and a
    closed compound pair list; never a dictionary or spell checker) for internal variant
    consistency, and limited locale policy compliance only when the profile sets
    `variants.spelling.enforceLocale` explicitly to `true` (effective default `false`). The
    lexicon is report-only internal consistency where no preference is declared; policy
    applies only for the declared locale family (for example en-US `-ize` preference, or
    en-GB/en-AU/en-NZ/en-IE `our`/`re`/`yse`/`ll`/`logue`), with `-ise`/`-ize` internal-only
    outside en-US, en-CA internal-only, and proper names, quotations, source titles and
    configured exceptions exempt. There is no majority inference from the document. Original
    reasoning above stands. **Remains excluded:** spelling correctness, apostrophe grammar,
    sentence-initial capitalisation, a generic dictionary/spellchecker, and any automatic
    rewriting or Word-duplicating grammar correction.
  - **Amended (2026-12-19), R4 serial-comma amendment (D11).** R4's de-scope of
    Word-duplicating grammar correction and automatic rewriting remains. ToneForge is
    authorized to ship the report-only internal-consistency Style variant
    `variants.punctuation.serialComma` described in plan decision D11: it detects simple
    three-or-more-item series joined by the closed conjunction list (`and`, `or`) as serial
    (`a, b, and c`) vs non-serial (`a, b and c`), with quoted ranges and code-like text
    exempt. The setting is typed `"unspecified" | "serial" | "nonSerial"` with effective
    default `"unspecified"` supplied by `resolveVariants` (absence is not serialized).
    Findings are `possible_inconsistency` only under `unspecified`, and `policy_violation`
    only when the profile declares `serial` or `nonSerial`; there is no planner entry, no
    correction and no policy otherwise. This amendment is independent of D2's
    spelling/hyphenation approval, does not reintroduce a Word grammar rule, and keeps the
    report-only scope of the Style variant family.
- **Consequences**:
  - Positive: every surfaced finding now either carries a usable correction or states a true
    reason it does not, so a disabled Approve always has an answer beside it.
  - Positive: the rule set shrinks where Word already answers the question and grows only where
    it cannot — the coverage matrix in §6.1 shows the `sentenceCase` row struck.
  - **Revised (2026-10-19), A8.** The rule no longer borrows `typography.doubleQuotes` as the
    declared path for a parenthesis finding. `language.delimiterPairing` is its own setting — on
    by default, so the check still runs for a house that has asked for nothing, but switchable
    because heavily bracketed or part-edited prose produces parity findings a house may not want,
    and a check nobody can turn off is the mirror of the setting that governs nothing (ADR-0111).
    Every finding now names that setting. The rule still reads the quote style, because the style
    decides which glyph it pairs.
  - Cost: A1/A2 are seed data the house must add in the editor; they do not apply to a profile
    the house has not opted into.
  - **Not claimed**: that the Word-host gate is closed. A green automated verification graph is
    not a release (ADR-0051); `word-host-evidence` remains a human step recorded in
    [`docs/manual-verification.md`](manual-verification.md).
- **Evidence**: [`src/rules/language.ts`](../src/rules/language.ts);
  [`src/rules/typography.ts`](../src/rules/typography.ts);
  [`src/core/domain/StyleProfile.ts`](../src/core/domain/StyleProfile.ts);
  [`src/analysis/deterministic/ruleRegistry.ts`](../src/analysis/deterministic/ruleRegistry.ts);
  [`src/changes/deterministicChanges.ts`](../src/changes/deterministicChanges.ts);
  `src/taskpane/approvalControls.ts`;
  [`tests/unit/rules/correctionCoverage.test.ts`](../tests/unit/rules/correctionCoverage.test.ts);
  ADR-0051, ADR-0052.

## ADR-0155 — A findings group is named from a declared label, not from its category string

- **Status**: Accepted (2026-10-19)
- **Context**: The findings page, the finding card, the pop-over and the ignored list all named a
  thing by deriving it from the category string: the last dotted segment, first letter
  capitalised. Three defects followed. A camelCase leaf rendered as one run-together word
  (`meridiemCase` → "MeridiemCase"). Different rules shared one visible name —
  `language.currency.spacing`, `language.unit.spacing` and `language.time.spacing` all read
  "Language – Spacing", three rows a reader could not tell apart. And a rule that emits several
  categories was named after whichever finding created its bucket, so a `language/time` group
  holding only clock-convention findings was titled after a spacing category it did not contain.
  The derivation's own doc comment already claimed the name was "the name the profile editor
  gives that rule", which it was not.
- **Decision**: declare the names in one table in
  [`src/taskpane/findingLabels.ts`](../src/taskpane/findingLabels.ts), keyed by the key the
  projection groups by — a rule id for the text rules, which stamp their own id onto a finding,
  and the category for the formatting rules, whose findings carry their category as their
  `ruleId`. A group takes its name from its **key**, never from a finding, so a rule with several
  categories has one name. A card names the category's own detail, so "Time" is the group and
  "am/pm case" is the card. An unlabelled key still humanises its leaf, because a missing name
  must degrade into a sentence rather than into a key. The module stays pure and reads no
  registry, so the pane bundle does not acquire the rule bodies.
- **Consequences**:
  - Positive: the group heading, the card, the pop-over, the ignored list and the profile editor
    now use one vocabulary, and a name that would be wrong is a missing entry rather than a
    derivation nobody looked at.
  - Positive: [`tests/unit/taskpane/findingLabels.test.ts`](../tests/unit/taskpane/findingLabels.test.ts)
    requires a name for every registered rule and every category it emits, and refuses an entry
    for a rule or category that does not exist — the profile-field audit's discipline, applied to
    labels.
  - Cost: adding a rule is two edits, the rule and its name, and the audit is what makes the
    second obligatory rather than optional.
  - Removed: the `houseStyle` domain and icon entries, which outlived E7 as mappings for a
    category no rule can emit.
- **Evidence**: [`src/taskpane/findingLabels.ts`](../src/taskpane/findingLabels.ts);
  `src/taskpane/findingsByType.ts`;
  `src/taskpane/components/FindingDetail.tsx`;
  `src/taskpane/components/FindingDetailOverlay.tsx`;
  [`tests/unit/taskpane/findingLabels.test.ts`](../tests/unit/taskpane/findingLabels.test.ts); ADR-0124, ADR-0154.

## ADR-0156 — A half-open range is made inclusive at the `Range.set` boundary

- **Status**: Superseded by ADR-0174 (2026-12-25). Accepted 2026-10-17.
- **Context**: Findings and `Change` ranges are half-open `[start, end)` — the span is
  `end - start` characters, documented since Stage 14
  ([`docs/stages/14-house-style-rules.md`](stages/14-house-style-rules.md)). Every
  `range.set({ start, end })` call passed that exclusive `end` straight through, on the
  assumption that `Range.set` counts the same way. It does not: the second argument is the
  position of the **last** character of the span, so a one-character finding selected two.
  Observed in a real Word host: a finding on `"` highlighted and replaced `"a`. ADR-0144 and
  ADR-0145 both recorded that the `Range.set` coordinate semantics were **never** verified in
  a real host — this is that missing evidence, reported as a defect rather than a feature.
- **Decision**: Translate once, at the Office boundary, through
  [`toWordRangeBounds(start, end)`](../src/shared/office/officeHelpers.ts). A span
  (`end > start`) loses one from its end so the inclusive last position names the same
  characters; a collapsed range (`start === end`, an insertion point) is left unchanged,
  because Word reads equal bounds as an empty range and an insertion must not consume a
  character. Both `Range.set` sites — finding navigation
  ([`sourceLocator`](../src/word/sourceLocator.ts)) and change application
  ([`revisionAdapter.getRangeByChange`](../src/word/revisionAdapter.ts)) — route through the
  helper, so the two cannot drift.
- **Consequences**:
  - Positive: a deterministic finding now highlights and rewrites exactly the characters it
    named, not one more.
  - Positive: one conversion, in one place, on the one boundary where the half-open
    convention meets the host's inclusive one.
  - Cost: the test doubles that model `Range.set` assert the inclusive arguments now; the
    pinned expectations were updated rather than the behaviour.
  - **Not claimed**: that this is the only host whose `Range.set` reads `end` as inclusive.
    It is evidenced on the reporting host and pinned by a unit test
    ([`tests/unit/shared/office/officeHelpers.test.ts`](../tests/unit/shared/office/officeHelpers.test.ts));
    the broader `word-host-evidence` gate remains the human step in
    [`docs/manual-verification.md`](manual-verification.md) (ADR-0051).
- **Evidence**: [`src/shared/office/officeHelpers.ts`](../src/shared/office/officeHelpers.ts)
  (`toWordRangeBounds`); [`src/word/sourceLocator.ts`](../src/word/sourceLocator.ts);
  [`src/word/revisionAdapter.ts`](../src/word/revisionAdapter.ts);
  [`tests/unit/shared/office/officeHelpers.test.ts`](../tests/unit/shared/office/officeHelpers.test.ts);
  [`tests/unit/word/sourceLocator.test.ts`](../tests/unit/word/sourceLocator.test.ts);
  [`tests/unit/word/revisionAdapter.apply.test.ts`](../tests/unit/word/revisionAdapter.apply.test.ts);
  Microsoft Learn `Word.Range.set`; ADR-0051, ADR-0144, ADR-0145.

## ADR-0157 — A router is not a page, and a page is named for what it renders

- **Status**: Accepted (2026-10-20)
- **Context**: The pane's entry module was `pages/Dashboard.tsx`, and it was
  three things at once: the router `App` lazy-loads, both whole-pane branches,
  and the Deterministic Review surface itself. Nothing in the name said any of
  that. The misnaming was not isolated: `components/SettingsDashboard.tsx` is the
  LLM Settings page body, `components/TaskPaneHeader.tsx` is the app header plus
  the navigation drawer, sitting beside `shell/PaneHeader.tsx` which is the page
  header, and `pages/Profile.tsx` is the Deterministic Style page, whose route
  label has been "Deterministic Style" all along. A reader looking for the
  deterministic review page found a module named after a different product
  concept, and a reader looking for the router found nothing at all.
- **Decision**: Every module is named for what it renders, and a router is not a
  page.
  - `pages/Dashboard.tsx` → `shell/PaneRouter.tsx`. `Dashboard` → `PaneRouter`,
    `DashboardProps` → `PaneRouterProps`, `DashboardInitialPage` →
    `PaneInitialPage`, `DashboardWithoutProfile` → `PaneShellWithoutProfile`,
    `DashboardWithProfile` → `PaneShellWithProfile`. The duplicate
    `DashboardPage` alias is deleted in favour of `TaskPaneDestination`.
  - `components/SettingsDashboard.tsx` → `components/LlmConnectionSettings.tsx`.
  - `settings/llmDashboardModel.ts` → `settings/llmSettingsModel.ts`.
  - `components/TaskPaneHeader.tsx` → `shell/AppHeader.tsx`.
  - `pages/Profile.tsx` → `pages/DeterministicStyle.tsx`.
  - Test files follow their subjects: `PaneRouterNoProfile`,
    `PaneRouterProfileResolution`, `PaneRouterAutoScan`, `PaneRouter`,
    `LlmConnectionSettings`, `AppHeader`.
  - Prose that called the pane "the Dashboard" now says "the pane"; prose that
    needed the module says `PaneRouter`.
  - Deliberately unchanged: `ProfileEditor`, `ProfileRecordSection`,
    `ProfileSection`, `ProfileSubsection` (they edit or describe a
    `ProfileRecord`, which is the domain name), `ReviewModeCard` (the three
    review _modes_ is the product's vocabulary), and every module under
    `src/core/`.
- **Consequences**:
  - Positive: the name a reader searches for is the thing they want, and the two
    header concepts are now distinguishable — `AppHeader` is the chrome,
    `PaneHeader` is the page heading.
  - Positive: the negative boundary fixture in
    [`tests/unit/architecture/moduleBoundaries.test.ts`](../tests/unit/architecture/moduleBoundaries.test.ts)
    now names the real export, `PaneRouter`, so it proves the deterministic
    engine cannot import the router rather than proving it cannot import a
    string that no longer exists.
  - Cost: every importer and roughly a hundred documentation links had to move in
    one change. `npm run docs:validate` fails on a dangling path, which is what
    makes the rename provable — and therefore unsplittable across commits.
  - **Follow-up, now landed**: `shell/PaneRouter.tsx` held the Deterministic
    Review surface inline, as six `page === "review"` blocks inside
    `PaneShellWithProfile`. It is now
    `pages/DeterministicReview.tsx` (since removed with the legacy review route),
    which takes the state and the handlers as props and owns no state of its own.
    The extraction changed no behaviour: the blocks keep their DOM order, and the
    order is the design — findings, their qualification, the set-aside list,
    coverage, then the whole-document action. It was held back from the rename
    because a two-thousand-line structural diff does not belong in a commit whose
    diff is mechanical.
  - Positive: the review page is now testable with props and nothing else. Its
    six conditionals previously could only be reached by mounting the whole pane
    with a store, an observer and a probe behind it; seven tests now render the
    page directly.
  - Cost: the page's prop surface is wide — thirty-odd fields — because it is a
    projection of state the shell owns. That is the honest shape of the split:
    the alternative was the page reaching into the shell, which is what made the
    two inseparable.
  - **Not claimed**: a green automated run is not a release (ADR-0051). The
    `word-host-evidence` gate stays open.
- **Evidence**: [`src/taskpane/shell/PaneRouter.tsx`](../src/taskpane/shell/PaneRouter.tsx);
  `src/taskpane/pages/DeterministicReview.tsx` and its page test (since removed with the legacy review route);
  [`src/taskpane/components/LlmConnectionSettings.tsx`](../src/taskpane/components/LlmConnectionSettings.tsx);
  [`src/taskpane/settings/llmSettingsModel.ts`](../src/taskpane/settings/llmSettingsModel.ts);
  [`src/taskpane/shell/AppHeader.tsx`](../src/taskpane/shell/AppHeader.tsx);
  `src/taskpane/pages/DeterministicStyle.tsx`;
  [`src/taskpane/App.tsx`](../src/taskpane/App.tsx);
  [`tests/unit/architecture/moduleBoundaries.test.ts`](../tests/unit/architecture/moduleBoundaries.test.ts);
  ADR-0130, ADR-0131.

## ADR-0158 — The semantic style profiler is a narrow exception inside `style/`

- **Status**: Accepted (2026-12-14)
- **Context**: `docs/architecture.md` describes `style/` as deterministic and
  allows only `core/domain` and `shared/utils`, but `style/profiler.ts` builds a
  semantic style profile through `ai/prompts` and `ai/providers` and
  `style/learnStyle.ts` accepts the provider type for the learned draft. The
  directory had no ESLint scope at all, so the documented boundary was both
  inaccurate and unenforced. The larger semantic review engine is sanctioned by
  ADR-0096; the style-profiler call is a distinct, narrower path.
- **Decision**: Add a base `src/style/**/*.ts` scope allowing only
  `core/domain` and `shared/utils` (plus the `Office` global restriction), then
  two narrow exception scopes after it for `style/profiler.ts` and
  `style/learnStyle.ts`. The profiler may import `ai/prompts`, `ai/providers`,
  and `analysis/semantic`; `learnStyle` may import the AI provider types and its
  own profiler. Both remain forbidden from `word`, `taskpane`, `commands`,
  `reformat`, `changes`, `shared/office`, and other deterministic layers.
  `style/sampleCapture.ts` drops its Word type-only import for a local structural
  DTO input instead.
- **Consequences**:
  - Positive: every style file is guarded, the semantic profiler exception is
    named and narrow rather than an unguarded directory, and `Office` is banned
    in style code.
  - Positive: `sampleCapture` now matches its own comment and the architecture
    table by not importing `word/`.
  - Cost: two extra flat-config blocks must stay ahead of any future style
    scope, and a new AI-touching style file needs an explicit ADR amendment.
- **Evidence**: [`eslint.config.mjs`](../eslint.config.mjs);
  [`src/style/profiler.ts`](../src/style/profiler.ts);
  [`src/style/learnStyle.ts`](../src/style/learnStyle.ts);
  [`src/style/sampleCapture.ts`](../src/style/sampleCapture.ts);
  [`tests/unit/architecture/moduleBoundaries.test.ts`](../tests/unit/architecture/moduleBoundaries.test.ts);
  ADR-0096.

## ADR-0159 — The Office testing toolkit moves to the latest Microsoft releases, with office-addin-mock and an opt-in in-host harness

- **Status**: Accepted (2026-12-17); Phase 3 implemented (2026-12-18); Phase 4 implemented (2026-12-18); amended (2026-12-18) for the unified-manifest debug preflight and fail-loud launcher and live-host capability probe/runtime diagnostics shape corrections and shared-resolver review fixes
- Amends: ADR-0042
- **Context**: ADR-0042 pinned `office-addin-debugging@^5.1.6` after
  concluding that `6.x`/`7.x` pulled in `@microsoft/m365agentstoolkit-cli`.
  That check inspected only direct `dependencies` and was incomplete. Measured
  from published registry metadata on 2026-12-17:
  `office-addin-dev-settings@3.1.2` and `@4.0.1` both declare
  `"@microsoft/m365agentstoolkit-cli": "^1.1.11"` in `peerDependencies` with no
  `peerDependenciesMeta` optional marker, and `office-addin-debugging@6.1.2` /
  `@7.0.1` depend on `office-addin-dev-settings@^3.1.2` / `^4.0.1`. npm
  therefore auto-installs `@microsoft/m365agentstoolkit-cli@1.1.19` with
  `@microsoft/teamsfx-api@0.24.4`, `@microsoft/teamsfx-core@3.1.5`, and their
  transitive packages; the lockfile marks the toolkit and its peer closure
  dev + peer. There is no supported way to use
  `office-addin-dev-settings@4.0.1` without that required peer. The maintainer
  explicitly approved moving to the latest Microsoft testing toolkit on
  2026-12-17, accepting the required peer as a development-only registration
  dependency — the unified-manifest registration path invokes
  `npx -p @microsoft/m365agentstoolkit-cli atk install/uninstall` — and not as
  adoption of Agents Toolkit project structure or a CLI migration. The earlier
  recorded legacy-entry counts and Agents Toolkit attribution (including the
  historical isolated-install table in
  [`plans/dependency-remediation-plan.md`](../plans/dependency-remediation-plan.md))
  are superseded/unverified and are not relied on. The latest published
  Microsoft releases at decision time are `office-addin-debugging@7.0.1`,
  `office-addin-dev-certs@3.0.1`, `office-addin-manifest@3.0.1`,
  `office-addin-mock@4.0.1`, `office-addin-test-helpers@3.0.1`, and
  `office-addin-test-server@3.0.1`. In parallel, the repository still carries
  an `Office.run` production fallback and a mock-only type declaration, the
  unified manifest has no local sideload path, and in-host smoke testing is
  manual only.
- **Decision**:
  - **Toolchain target**: upgrade the Office development toolchain to
    `office-addin-debugging@^7.0.1`, `office-addin-dev-certs@^3.0.1`,
    `office-addin-manifest@^3.0.1`, and `office-addin-dev-settings@^4.0.1`
    (latest published at decision time). Keep the ADR-0042 no-overrides rule:
    no `overrides`, no `resolutions`, no nested lockfile edits, and regenerate
    `package-lock.json` through npm only. Accept the required
    `@microsoft/m365agentstoolkit-cli` peer (`^1.1.11`, resolved to `1.1.19` at
    decision time) as a development-only registration dependency; do not
    suppress it with `overrides`, and do not adopt Agents Toolkit project
    structure or a CLI migration. Add `office-addin-mock@^4.0.1`,
    `office-addin-test-helpers@^3.0.1`, and
    `office-addin-test-server@^3.0.1` as development-only dependencies.
  - **Unit-test the Office boundary**: adopt `office-addin-mock`
    (`OfficeMockObject`) for Office.js boundary tests. Remove the production
    `Office.run` fallback in
    [`src/shared/office/officeHelpers.ts`](../src/shared/office/officeHelpers.ts)
    and the mock-only `Office.run` declaration in
    [`src/types/office.d.ts`](../src/types/office.d.ts). Keep the faithful
    `load` behavior and the AST variadic-load guard
    ([`tests/unit/architecture/variadicLoadGuard.test.ts`](../tests/unit/architecture/variadicLoadGuard.test.ts))
    so a permissive double cannot hide a host-truncated call (ADR-0100).
    Migrate boundary tests incrementally; pure unit tests that never touch the
    Office boundary are not required to use the mock.
  - **Debug and unified manifest**: add a local sideload/debug path for
    [`manifest.json`](../manifest.json). Unified-manifest host evidence is
    **required** alongside the existing `manifest.xml` host-evidence path, not
    deployment-only. Switching between manifests requires stopping the add-in
    and closing Word completely before sideloading the other manifest, because
    Word retains the registered manifest until then.
  - **Manifest validation**: re-test the `office-addin-manifest` CLI against
    both manifests after upgrading to `3.0.1`. Integrate the CLI into the
    `validate`/verification path only if the `@microsoft/app-manifest`
    type-guard defect recorded in ADR-0053 is fixed; otherwise keep the
    published-schema validation and record the CLI result.
  - **Automated in-host testing**: implement an opt-in, test-only harness using
    `office-addin-test-helpers@^3.0.1` and
    `office-addin-test-server@^3.0.1`. No test hooks are allowed in the
    production bundle. Passing the harness is useful automated evidence but
    does **not** close the human Word-host evidence gate (ADR-0051).
  - **Web debug launch configuration**: keep the VS Code Chrome/Edge launch
    workaround from ADR-0054, because the current `office-addin-debugging`
    still offers no browser-selection or remote-debugging-port option. Guard
    the sideload query parameters duplicated in
    [`.vscode/launch.json`](../.vscode/launch.json) against
    `office-addin-dev-settings`' `generateSideloadUrl` so the two cannot
    silently drift.
- **Consequences**:
  - Positive: the repository moves to the latest published Microsoft Office
    tooling releases, uses Microsoft's supported Office.js mock at the
    boundary, supports both manifests for local host evidence, and gains
    opt-in automated in-host smoke coverage.
  - Cost/risk: the required `@microsoft/m365agentstoolkit-cli@1.1.19` peer
    brings `@microsoft/teamsfx-api@0.24.4`, `@microsoft/teamsfx-core@3.1.5`,
    `@azure/msal-node@6.0.1`, `@azure/msal-node-extensions@1.5.32`, `keytar`,
    and their transitive closure into the dev-only tree. It is not shipped in
    `dist/`, and it does not adopt Agents Toolkit project structure.
  - Cost/risk: measured audit state on 2026-12-17 is **42 vulnerabilities**
    (**24 moderate, 11 high, 7 critical**) in `npm audit --json`, down from the
    HEAD lockfile baseline of 59 (8 critical, 13 high, 34 moderate, 4 low).
    `npm audit --omit=dev` reports 1 high production finding
    (`zod@3.25.76`, advisory 1243066 / GHSA-mrhx-c7xc-m3w5, fix is the major
    `zod@4.6.7`); the remaining 41 findings are dev-only. The Office tooling
    chain contributes high findings including `@azure/msal-node@6.0.1`
    (advisory 1243111 / GHSA-xcx6-jx8p-x3h5, range
    `>=5.0.0-beta.0 <7.1.0`) via the toolkit CLI, propagated as high on
    `@microsoft/m365agentstoolkit-cli@1.1.19`. The unified-manifest path in
    `office-addin-dev-settings/lib/publish.js` runs
    `npx -p @microsoft/m365agentstoolkit-cli atk install/uninstall` without a
    version pin, so it can fetch the latest CLI at runtime.
  - Cost/risk: npm 12.0.2's allow-scripts policy blocks 4 install scripts
    (`npm approve-scripts --allow-scripts-pending`):
    `@azure/msal-node-extensions@1.5.32` (`install: exit 0`),
    `@microsoft/m365agentstoolkit-cli@1.1.19` (`postinstall: node deletePS1.js`),
    `keytar@7.9.0` (`install: node-gyp rebuild`), and `esbuild@0.21.5`
    (`postinstall: node install.js`). The native `keytar` binding is absent and
    `@azure/msal-node-extensions` fails to load with
    `Cannot find module '../build/Release/keytar.node'`. `atk install/uninstall`
    has not been exercised and may fail or degrade; `npm run sideload:json` is
    unverified in a host so far. No real-host claim is made.
  - Cost/risk: `office-addin-mock` is CommonJS with shipped `.d.ts` files, so
    ESM/Vitest interop and typing must be handled explicitly; the incremental
    migration does not rewrite every pure unit test.
  - Verified (Phase 2, 2026-12-17): `office-addin-mock@4.0.1` does not import or
    call `office-addin-usage-data` at runtime; its `lib/` requires only
    `office-addin-manifest` (for the `OfficeApp` enum). The installed
    `office-addin-usage-data@3.0.1` is a compatibility no-op: every
    `report*`/`send*` method does nothing, `isUsageDataOn()` is false,
    `getUsageDataLevel()` is `off`, and no endpoint or network call exists.
    Loading or using the mock therefore emits no telemetry and tests need no
    opt-out (tests must still never make real network calls). The CommonJS
    package's shipped `.d.ts` files work under Vitest and strict TypeScript as
    an ESM named import (`{ OfficeMockObject }`).
  - **Phase 2 review fixes (2026-12-18)**:
    - **OfficeMockObject array limitation**: the mock's `populate` treats arrays
      as raw values (`lib/officeMockObject.js` skips child-mock population when
      `Array.isArray`), so scalar fields inside collection items (for example
      `paragraphs.items[].text` / `.style`) are not load-gated once the array is
      loaded. The migrated `tests/unit/word/protectionApply.test.ts` suite still
      seeds a paragraph with a permissive `load: vi.fn()` and remains on the
      explicit `tests/unit/architecture/variadicLoadGuard.test.ts` allowlist.
    - **Migration status (incremental, not complete)**: the shared
      `tests/helpers/wordHost.ts` helper / `OfficeMockObject` host is adopted by
      the default setup host (`tests/setup.ts`),
      `tests/unit/word/protectionApply.test.ts`, and
      `tests/unit/word/rangeResolution.test.ts` (contract pinned by
      `tests/unit/tooling/wordHostContract.test.ts` and
      `tests/unit/setupIsolation.test.ts`). Suites updated only to `Word.run`
      and still using custom doubles include
      `tests/integration/reformatOrchestrator.test.ts`,
      `tests/integration/semanticReviewApply.test.ts`,
      `tests/unit/changes/hardening.test.ts`,
      `tests/unit/shared/office/officeHelpers.test.ts`,
      `tests/unit/taskpane/findingNavigation.test.ts`,
      `tests/unit/word/analysisAcquisitionCoordinates.test.ts`,
      `tests/unit/word/analysisAcquisitionDegradedScope.test.ts`,
      `tests/unit/word/analysisAcquisitionStructuralScopes.test.ts`,
      `tests/unit/word/capabilityProbe.test.ts`,
      `tests/unit/word/documentObserver.test.ts`,
      `tests/unit/word/documentReader.test.ts`,
      `tests/unit/word/formattingReader.test.ts`,
      `tests/unit/word/officeLoadContract.test.ts`,
      `tests/unit/word/revisionAdapter.apply.test.ts`,
      `tests/unit/word/revisionAdapter.test.ts`,
      `tests/unit/word/revisionInspection.test.ts`,
      `tests/unit/word/selectionScope.test.ts`,
      `tests/unit/word/sourceLocator.test.ts`, and
      `tests/unit/word/structuredSnapshot.test.ts` (other suites, for example
      `tests/unit/analysis/analysisContext.test.ts`, also still use custom
      doubles). The plan remains incremental: new boundary work uses the shared
      helper where practical, without claiming complete boundary-suite adoption.
    - **Metadata bypass and helper options**: `tests/helpers/wordHost.ts`
      deliberately re-attaches only `context.host` and `document.id` as plain
      metadata because production reads them without `load` (`capabilityProbe`
      reads `context.host`; `documentReader` and `selectionScope` read
      `document.id`). `document.id` is not independently host-verified — this
      records production's existing read path, not a real-Word contract. All
      other seeded client properties remain load-gated. `options.office.run` is
      disallowed in the option type and stripped at runtime; `Word.run` is always
      the helper's own and cannot be overridden.
    - **Diagnostics change pinned**: removing `Office.run` from
      `OfficeDiagnostics` and `formatDiagnostics` is deliberate (Phase 2 removed
      the production `Office.run` fallback). `Word.run` availability was already
      reported as `wordRun` / `Word.run`, and
      `tests/unit/shared/office/diagnostics.test.ts` pins the new shape and
      format (no `Office.run` field or output line; `Word.run` reported).
      `Office.run` is not reintroduced.
  - Cost/risk: `office-addin-manifest` CLI integration was conditional on the
    upstream type-guard fix; the repository must not reshape `manifest.json` to
    satisfy it (ADR-0053). **Resolved (Phase 3, 2026-12-18):**
    `@microsoft/app-manifest@1.1.4` (via `office-addin-manifest@3.0.1`) accepts
    the spec-correct `extensions` array and rejects a manifest missing a
    required property, so the CLI is now invoked for both manifests in the
    `npm run validate` executable path.
  - **Phase 3 implementation (2026-12-18)**:
    - **Manifest CLI measured result.** With `office-addin-manifest@3.0.1` and
      `@microsoft/app-manifest@1.1.4`:
      `npx office-addin-manifest validate manifest.xml` exited 0 with "The
      manifest is valid." (remote validation gateway; network required).
      `npx office-addin-manifest validate manifest.json` exited 0 silently on the
      valid manifest and exited 1 on a valid-JSON copy missing a required
      property (`ManifestConversionError`, missing `description`), so the JSON
      branch validates locally through `readTeamsManifest` +
      `validateAgainstSchema` and the ADR-0053 type-guard defect is fixed.
      `-p` on `manifest.xml` exited 1 with five localhost/URL errors because the
      checked-in manifest uses `https://localhost:3000`; `-p` on `manifest.json`
      exited 0 because the JSON branch does not use the production flag. `-p` is
      recorded and kept out of the normal local/CI `validate` path.
    - **Integration:** [`scripts/validate-manifest.mjs`](../scripts/validate-manifest.mjs)
      keeps exported `validateManifests()` free of tool and network execution and
      runs the direct published-schema check on every platform (the old Windows
      skip is removed), while its main executable path runs Microsoft's installed
      CLI for both manifests. JSON CLI validation is local; XML CLI validation
      requires network access and sends `manifest.xml` to Microsoft's validation
      gateway. `npm run validate -- --offline` keeps the schema/parity checks and
      local JSON CLI validation, skips only the remote XML CLI check with a loud
      warning, and is not used by CI or release, which stay online by default.
      Network/service failures (5xx, 408, 429, timeouts, and connection errors)
      are classified separately from invalid manifests (exit code 2 vs 1),
      while 4xx gateway rejections and schema/manifest errors remain invalid
      manifests (exit 1). A gateway outage is therefore never reported as an
      invalid manifest or a pass. Focused tests inject a fake runner and never
      execute the tool or contact the network.
    - **Unified-manifest evidence required:** the host matrix gains a `Manifest`
      descriptor with `Add-in only (manifest.xml)` and `Unified (manifest.json)`
      rows. [`scripts/release-check.mjs`](../scripts/release-check.mjs) requires
      all six host + manifest pairs (Word on Windows, Word on the web (Chrome),
      Word on the web (Edge) × the two manifest variants), matching normalized
      Host + Manifest. All unified rows are PENDING/not recorded, so the release
      check remains **BLOCKED** and `word-host-evidence` remains pending; no
      real-host verification is claimed. Mac remains out of scope and is not a
      required pair.
  - **Not claimed**: the automated in-host harness does not satisfy or replace
    the human `word-host-evidence` gate (ADR-0051), and the unified-manifest
    evidence path is required, not a substitute for the XML path.
  - **Rollback**: for the toolchain upgrade step, revert the `package.json`
    changes and the npm-regenerated `package-lock.json` as one unit; do not
    hand-edit lockfile entries. Later phases must also revert their own source
    and test changes.
- **Evidence**: measured npm registry metadata for
  `office-addin-debugging@6.1.2`/`7.0.1` and
  `office-addin-dev-settings@3.1.2`/`4.0.1` (including `peerDependencies` and
  absent `peerDependenciesMeta`) on 2026-12-17; installed lockfile and
  `npm explain @microsoft/m365agentstoolkit-cli` (1.1.19 dev + peer via
  `office-addin-dev-settings@4.0.1`); `npm audit --json` (42 findings),
  baseline `npm audit` on the HEAD lockfile (59 findings), and
  `npm audit --omit=dev` (1 high);
  `npm approve-scripts --allow-scripts-pending` (4 blocked install scripts);
  `node_modules/office-addin-dev-settings/lib/publish.js`;
  `node_modules/office-addin-mock/lib/officeMockObject.js`;
  `node_modules/office-addin-usage-data/lib/usageData.js`; ADR-0042, ADR-0051,
  ADR-0053, ADR-0054, ADR-0058, ADR-0100; [`package.json`](../package.json);
  [`src/shared/office/officeHelpers.ts`](../src/shared/office/officeHelpers.ts);
  [`src/types/office.d.ts`](../src/types/office.d.ts);
  [`tests/unit/architecture/variadicLoadGuard.test.ts`](../tests/unit/architecture/variadicLoadGuard.test.ts);
  [`tests/setup.ts`](../tests/setup.ts);
  [`tests/helpers/wordHost.ts`](../tests/helpers/wordHost.ts);
  [`tests/unit/tooling/wordHostContract.test.ts`](../tests/unit/tooling/wordHostContract.test.ts);
  [`tests/unit/setupIsolation.test.ts`](../tests/unit/setupIsolation.test.ts);
  [`tests/unit/word/protectionApply.test.ts`](../tests/unit/word/protectionApply.test.ts);
  [`tests/unit/word/rangeResolution.test.ts`](../tests/unit/word/rangeResolution.test.ts);
  [`tests/unit/shared/office/diagnostics.test.ts`](../tests/unit/shared/office/diagnostics.test.ts);
  [`tests/fixtures/officeLoad.ts`](../tests/fixtures/officeLoad.ts);
  [`scripts/validate-manifest.mjs`](../scripts/validate-manifest.mjs);
  [`scripts/validate-manifest.d.mts`](../scripts/validate-manifest.d.mts);
  [`scripts/host-matrix.mjs`](../scripts/host-matrix.mjs);
  [`scripts/host-matrix.d.mts`](../scripts/host-matrix.d.mts);
  [`scripts/generate-host-matrix.mjs`](../scripts/generate-host-matrix.mjs);
  [`scripts/host-smoke.mjs`](../scripts/host-smoke.mjs);
  [`scripts/host-smoke.d.mts`](../scripts/host-smoke.d.mts);
  [`scripts/check-build-artifacts.mjs`](../scripts/check-build-artifacts.mjs);
  [`tests/host/host-smoke.ts`](../tests/host/host-smoke.ts);
  [`tests/host/hostSmokeResult.ts`](../tests/host/hostSmokeResult.ts);
  [`tests/host/host-smoke.html`](../tests/host/host-smoke.html);
  [`tests/host/smoke-commands.html`](../tests/host/smoke-commands.html);
  [`tests/host/manifest.smoke.xml`](../tests/host/manifest.smoke.xml);
  [`tests/unit/scripts/hostSmoke.test.ts`](../tests/unit/scripts/hostSmoke.test.ts);
  [`tests/unit/host/hostSmokeResult.test.ts`](../tests/unit/host/hostSmokeResult.test.ts);
  [`scripts/package-release.mjs`](../scripts/package-release.mjs);
  [`scripts/check-release-package.mjs`](../scripts/check-release-package.mjs);
  [`webpack.dev.js`](../webpack.dev.js);
  [`.gitignore`](../.gitignore);
  [`scripts/release-check.mjs`](../scripts/release-check.mjs);
  [`tests/unit/scripts/hostMatrix.test.ts`](../tests/unit/scripts/hostMatrix.test.ts);
  [`tests/unit/scripts/releaseCheck.test.ts`](../tests/unit/scripts/releaseCheck.test.ts);
  [`tests/unit/commands/commandContracts.test.ts`](../tests/unit/commands/commandContracts.test.ts);
  [`.vscode/launch.json`](../.vscode/launch.json);
  [`docs/privacy-security.md`](privacy-security.md);
  [`docs/onboarding.md`](onboarding.md);
  [`docs/manual-verification.md`](manual-verification.md);
  [`plans/dependency-remediation-plan.md`](../plans/dependency-remediation-plan.md).
  - **Phase 3 measured online/offline results (2026-12-18, Windows 11, Node
    26.12.1):** `npm run validate` exited 0 with "Manifest validation passed:
    JSON/XML command identity, labels, and destinations match; Microsoft
    office-addin-manifest CLI validation passed for both manifests."
    `npm run validate -- --offline` exited 0 and printed
    `OFFLINE WARNING: skipping remote XML official CLI validation for
C:\repos\ToneForge\manifest.xml; XML CLI validation sends manifest.xml to
Microsoft's validation gateway and requires network access.` followed by
    "Manifest validation passed locally (offline): ... remote XML CLI validation
    was skipped." `npm run host:matrix` exited 0 with 4 hosts, 7 evidence rows,
    0 fully passing. `npm run release:check` exited 1 with 18 errors: Stages 27
    and 28 open plus 16 incomplete host-matrix cells (no duplicate or
    invalid-variant errors). Targeted Vitest for `hostMatrix`, `releaseCheck`,
    and `commandContracts` passed 3 files / 80 tests.
  - **Phase 4 implementation (2026-12-18, incorporating review fixes)**:
    - **Dependencies and audit.** Added
      `office-addin-test-helpers@^3.0.1` and
      `office-addin-test-server@^3.0.1` as devDependencies (resolved `3.0.1`;
      npm-regenerated lockfile only, no `overrides`/`resolutions` or manual
      lockfile edits). `npm audit --json` on 2026-12-18 was **unchanged** from
      the recorded Phase 1 measurement: **42** findings (**24 moderate, 11
      high, 7 critical**), with `npm audit --omit=dev` still **1 high**
      (`zod@3.25.76`).
    - **Installed API facts and contract.** Read the installed
      `.d.ts`/`.js` before designing the harness: `new TestServer(port)` creates
      an HTTPS Express server using `office-addin-dev-certs`, with CORS, `GET
/ping` returning the platform name, and `POST /results` reading
      `req.query.data`; both `office-addin-test-helpers` and
      `office-addin-test-server` export `defaultPort = 4201`. The constructor
      also creates `this.resultsPromise = Promise.reject(new Error("No results
available"))`; on Node 26 that is an unhandled rejection immediately, so
      `defaultCreateServer()` attaches `void server.resultsPromise.catch(() =>
{})` before returning, while `getTestResults()` still rejects until the
      page posts a result. `startTestServer(mochaTest = false)` only sets
      `NODE_TLS_REJECT_UNAUTHORIZED=0` when `mochaTest` is true, so the harness
      starts it without that flag; `startTestServer` returning `false` or
      `getTestServerState() === false` is a classified launch failure, and a
      `stopTestServer()` rejection is a cleanup failure. `pingTestServer(port)`
      uses `https://localhost:<port>/ping` and rejects with `{ status,
platform, error }` on fetch failure; `sendTestResults(data, port)` posts
      to `https://localhost:<port>/results/?data=...` and returns a boolean.
    - **Fixed port contract and no `--port`.** The TestServer/result port is
      fixed at `4201` in the runner (`DEFAULT_PORT`), in the page
      (`TEST_SERVER_PORT`), and in both Microsoft packages
      (`defaultPort`). `--port` and `--port=...` are rejected as usage errors
      with a clear message; the page no longer reads a `?port=` query
      parameter, so a runner/page mismatch is impossible. `--help` and
      `--dry-run` document the fixed ports, owned dev server, and are updated
      for both `npm run host:smoke` and direct `node scripts/host-smoke.mjs`.
    - **Owned dev server and fail-fast port conflict.** The harness no longer
      relies on `office-addin-debugging`'s CLI to discover or start a dev
      server. It first checks port `3000` and then port `4201` (the fixed
      TestServer port) with the same TCP port-in-use check before constructing
      or starting the TestServer; if either is already in use it fails fast with
      a clear `launch-failed` error and does not reuse, kill, or stop the
      existing process. It then spawns `npm run dev` as a tracked child process
      (on Windows, `cmd.exe /d /s /c "npm.cmd run dev"` with `shell: false` and
      no interpolated arguments), waits until
      `https://localhost:3000/host-smoke.html` responds `200` (polling with a
      wall-clock timeout that includes probe duration and early-exit detection),
      and classifies spawn failures/early exits/port-bind errors from output. The
      local HTTPS readiness probe uses `rejectUnauthorized: false` narrowly and
      only for a loopback hostname; every other hostname keeps verification on.
      It then calls `startDebugging(manifestPath, { appType, app: Word,
enableSideload: true, ... })` from `office-addin-debugging` **without**
      `devServerCommandLine`/`devServerPort`, so no second dev server is
      started. Library exceptions propagate and are classified as
      `launch-failed`; there is no CLI exit code relied on and no remaining
      stop CLI invocation.
    - **Narrow cleanup and ownership.** Cleanup never calls global
      `stopDebugging` and never reads the global temp dev-server PID file. It
      stops the TestServer only when this run started it, terminates only the
      dev-server child process this run spawned (Windows `taskkill /pid <owned
pid> /T /F`, Unix `SIGTERM`), and unregisters only the test manifest when
      a launch was actually attempted, using `office-addin-dev-settings`
      `disableDebugging(testId)` plus `unregisterAddIn(manifestPath)`. A
      failure before launch/spawn (unsupported platform, missing manifest, port
      conflict, TestServer failure, spawn throw) kills and unregisters nothing;
      a dev-server child that already exited is not killed. Cleanup runs in a
      single guarded `finally`; cleanup errors are warnings when a primary
      error exists and become `cleanup-failed` otherwise.
    - **Abort and signal handling.** An `AbortSignal` is threaded through the
      port checks for both fixed ports, TestServer construction/start,
      dev-server spawn and readiness, launch (`startDebugging` is raced against
      abort), and result waiting. Abort before an operation is started prevents
      creating/starting the TestServer or spawning the dev server; a late
      settlement after abort is still observed so a late-started TestServer or
      late-spawned child is stopped. On abort during launch, the in-flight
      `startDebugging` promise is awaited up to a bounded short timeout
      (`LAUNCH_SETTLE_TIMEOUT_MS`) before cleanup/unregister, so registration
      settles before unregister runs. The first SIGINT/SIGTERM aborts the run
      and its cleanup executes exactly once; later signals are logged and
      ignored rather than calling `process.exit()`. Abort during dev-server
      readiness kills the owned child without unregistering (launch was not
      attempted); abort during launch or result wait kills the child and
      unregisters the test manifest; an abort triggered during cleanup does not
      skip or repeat cleanup. Interrupted failures exit with code `130`.
    - **Result validation and page timeouts.** A `passed` result requires
      `testServerReachable === true`, `capabilitySummary.supportsInsertText ===
true`, and `capabilitySummary.supportsReplaceText === true`, plus shape,
      harness marker/version, status/ok consistency, Word host, and error
      rules. The timestamp must be at least runner start minus a 5-second clock
      skew and no more than the current time plus that skew; stale and
      future-dated results are rejected as `malformed-result`. The page builder
      derives `ok` from the same truthfulness rules, so an Office-unavailable
      or unreachable run emits a failed payload with all-false capability flags
      and host identity `null`. The page wraps `pingTestServer` and
      `sendTestResults` in a 5-second client timeout and still renders a failed
      status where the server is not reachable. The page remains read-only and
      carries no document text or credentials.
    - **Test-only page, inert commands stub, and isolation guards.** The page
      source is under `tests/host/` (`host-smoke.ts`, pure
      `hostSmokeResult.ts`, and `host-smoke.html`) and is declared only by
      `webpack.dev.js` as the `host-smoke` entry plus an `HtmlWebpackPlugin`
      page. The test manifest `tests/host/manifest.smoke.xml` has its own
      add-in Id, `ReadDocument` permission, `https://localhost:3000/host-smoke.html`,
      and a ribbon `Open Host Smoke` control. Its `FunctionFile` now points at
      the dev-only inert `tests/host/smoke-commands.html` stub emitted as
      `smoke-commands.html` by `webpack.dev.js` with `chunks: []` and no
      scripts, so opening the test manifest never loads the production
      commands runtime or its Office ready side effects. `webpack.common.js`
      and `webpack.prod.js` reference neither test page nor stub. The shared
      `findForbiddenTestArtifacts()` guard in
      `scripts/check-build-artifacts.mjs` rejects `host-smoke.*` and
      `smoke-commands.*`; it is applied by the production artifact check, by
      `scripts/package-release.mjs` (refuses to stage a dist/ containing them),
      and by `scripts/check-release-package.mjs` (rejects a staged package
      containing them).
    - **Unit coverage (fakes only, no real ports or GUI).** Expanded
      `tests/unit/scripts/hostSmoke.test.ts` and
      `tests/unit/host/hostSmokeResult.test.ts` cover CLI parsing/help/dry-run,
      `--port` rejection, fixed port/dependency default contracts, the real
      `TestServer` constructor's contained initial rejection (without
      listening/binding), start-false/get-state-false/stop-rejection/listen
      error cases, port conflict, spawn throw, owned dev-server readiness and
      timeout, early exit with code 0 and error output, library launch throw,
      pre-launch abort and abort during readiness/launch/result/cleanup,
      ownership-aware cleanup (no global stop/PID kill), signal-handler
      repeat-signal behavior, freshness/required-flag validation, page timeout
      helper, builder-to-classifier round-trips, release-package rejection of
      test artifacts, and production build/manifest isolation. The harness is
      not wired into `toneforge-repository-v1`, CI, or release.
    - **Not claimed.** The harness was not executed in this implementation pass
      (no Word launch, sideload, browser, GUI, or interactive TestServer start).
      A green automated run is not a real-host verification: real-host
      execution remains unverified, and even a passing manual harness run would
      not satisfy `word-host-evidence`, populate the host matrix, or close the
      ADR-0051 human Word-host gate. `word-host-evidence` remains pending.
    - **Phase 4 review-fix measured checks (2026-12-18, Windows 11, Node
      26.12.1):**
      - `node scripts/host-smoke.mjs --help` and `--dry-run` exited 0 with the
        fixed-port/owned-dev-server plan and no launch, spawn, or port bind;
        `node scripts/host-smoke.mjs --port 4300` exited 1 with the usage error
        `--port is not supported: the TestServer and smoke page use the fixed
default port 4201`.
      - `npx office-addin-manifest validate tests/host/manifest.smoke.xml`
        exited 0 and printed `The manifest is valid.` (network validation
        gateway).
      - `npm run build:dev` emitted `host-smoke.html`, `host-smoke.js`, and the
        inert `smoke-commands.html` with no script tags/chunks; production
        `npm run build:check` emitted **18** content-hashed JavaScript assets
        with no `host-smoke` or `smoke-commands` artifact and passed the build
        artifact check.
      - `npm run release:package` and `npm run release:package:check` passed
        (7 required files and 18 content-hashed JavaScript bundles); the staged
        package contains no `host-smoke`/`smoke-commands` artifact, and the
        release check/unit tests reject a staged package containing them.
      - Targeted Vitest for `hostSmoke`, `hostSmokeResult`,
        `releasePackaging`, `hostMatrix`, and `releaseCheck` passed **5 files /
        115 tests**.
      - `npm run validate` passed for both production manifests;
        `npm run release:check` exited 1 with the same **18 expected errors**
        (Stages 27/28 and the 16 incomplete host-matrix cells).
      - Full `npm run verify` passed all **13** stages at **283 files / 4299
        tests**, with **93.77%** lines/statements, **84.17%** branches, and
        **95.67%** functions; `word-host-evidence` remains **pending**. The
        audit was unchanged at **42** findings (24 moderate, 11 high, 7
        critical), with `npm audit --omit=dev` still **1 high** (`zod`).
      - No real Word launch, sideload, GUI, or live TestServer start was
        performed; no real-host verification is claimed.
    - **Phase 4 residual minor/nit review fixes (2026-12-18):** the runner now
      prechecks port `4201` before constructing/starting the TestServer, threads
      the abort signal through both port checks and TestServer/dev-server
      startup, awaits a bounded settlement of an in-flight launch before
      cleanup/unregister, measures dev-server readiness timeout in wall-clock
      time including probe duration, and scans `dist/` recursively for
      forbidden test artifacts in `scripts/check-build-artifacts.mjs`. The
      final full `npm run verify` passed all **13** stages at **283 files /
      4307 tests**, with **93.77%** lines/statements, **84.17%** branches, and
      **95.67%** functions; `word-host-evidence` remains **pending** and release
      remains **blocked**. `npm audit --json` was unchanged at **42** findings
      (24 moderate, 11 high, 7 critical), with `npm audit --omit=dev` still
      **1 high** (`zod`). No real Word launch, sideload, GUI, or live
      TestServer start was performed; no real-host verification is claimed.

### Amendment (2026-12-18) — unified-manifest debug preflight and fail-loud launcher

- **Status**: Accepted (2026-12-18). This amends ADR-0159's unified-manifest
  debug/sideload path; it does not change the manifest, toolchain, or release
  gate.
- **Live diagnosis (tooling evidence only; not host-gate evidence).** On
  Windows 11 with Word 16.0.20625.20232, Edge WebView2 159.0.4402.55, and
  `@microsoft/m365agentstoolkit-cli@1.1.19`, `npm run start:desktop:json --
--app Word` and the VS Code **Word Desktop (Edge Chromium, Unified Manifest)**
  F5 task failed during registration, before Word launched. Installed
  `office-addin-debugging@7.0.1` delegates unified registration to
  `office-addin-dev-settings@4.0.1`, whose `lib/publish.js` runs
  `npx -p @microsoft/m365agentstoolkit-cli atk install --file-path
"%TEMP%\manifest.zip" --interactive false`. That returned HTTP 401 because no
  usable Microsoft 365 account was signed in: `atk auth list m365` printed
  Use `atk auth login m365` to log in to Microsoft 365 account. (cached MOS3
  token expired 2026-09-21). The `atk` CLI itself worked, Office satisfied the
  unified-manifest version requirement, and both manifests validated offline;
  this was not a manifest-structure or Office-version defect. The
  `office-addin-debugging` CLI catches start errors (`lib/commands.js:131`) and
  exits 0, while its dev-server run started the detached Webpack server first
  and left it orphaned on port 3000. The XML desktop path (`manifest.xml`) and
  the test-only smoke harness were already working; switching between manifests
  still requires stopping the current manifest and closing every Word window.
- **Decision.**
  - Add [`scripts/unified-debug.mjs`](../scripts/unified-debug.mjs) (with
    [`scripts/unified-debug.d.mts`](../scripts/unified-debug.d.mts)) and route
    `start:desktop:json`, `sideload:json`, `start:web:json`, and `stop:json`
    through it in [`package.json`](../package.json). Existing script names and
    forwarded arguments (for example the VS Code task's `-- --app Word`) are
    unchanged. `start:web:json` now runs a dev-server-only web mode of the
    launcher (`start manifest.json web --no-sideload`): it skips the atk sign-in
    and manifest.xml conflict preflight, owns and verifies the dev server, calls
    the library `startDebugging` with `appType: "web"` and
    `enableSideload: false`, and propagates throw/exit-0 failures as non-zero.
    The web mode intentionally leaves its owned dev server running for the
    browser debug session; `npm run stop:json` stops it from the recorded PID.
  - **Preflight before side effects:** read the unified manifest id, run the
    locally installed `atk auth list m365` non-interactively with a timeout and
    no token/account-email output, classify signed-out versus unable-to-check
    (timeout/spawn/non-zero/unrecognized), and only then read registry
    registrations. A production-id registration mapped to `manifest.xml` —
    including legacy path-keyed registry entries whose id is reported empty by
    `getRegisteredAddIns()`, resolved by reading the registered manifest path
    with read errors tolerated — fails with the exact `npm run stop` +
    close-every-Word-window instruction; the launcher never auto-closes Word or
    auto-stops a user session. The sign-in and conflict preflight is skipped for
    no-registration modes (`--no-sideload`, `--local` because `sideloadAddIn`
    uses launch-only and never calls `registerAddIn`, and the web
    dev-server-only mode) because no registry mapping can be clobbered and no
    `atk` registration runs. Failures exit
    non-zero before starting a dev server or modifying the registry and print
    `npx -p @microsoft/m365agentstoolkit-cli atk auth login m365` plus the
    verification command. The npm 12 blocked-install-scripts caveat is printed
    only when the failing output/error mentions the toolkit/keytar/MSAL install
    scripts; the live 401 was a missing sign-in, not that caveat.
  - **Fail loud and own cleanup:** call `office-addin-debugging`'s
    `startDebugging`/`stopDebugging` library API instead of the CLI, so
    exceptions propagate. On any failure the executable flushes its error output
    and exits explicitly with the computed exit code, so an in-process
    Node-debugger WebSocket reconnect timer started by proxy debugging cannot
    keep a failed process alive. Start the Webpack dev server only after
    preflight, record the owned PID in the same `%TEMP%\office-addin-debugging.json`
    format `office-addin-debugging` reads (with injectable debug-info path and
    temp-dir seams tested against `debugInfo.getDebuggingInfoPath()` and
    `readDevServerProcessId()`), and add a `toneforge` session marker
    (`{ registered, mode, owned }`) without changing `devServer.processId`
    compatibility, leaving the server running for the debug or browser session
    on success so `stop:json` cleans it up. **Marker ownership rules:** after
    every successful `startDebugging` the marker is rewritten to describe the
    current session regardless of any pre-existing legacy or registered file,
    preserving the existing `devServer` record (including `processId`) when this
    run did not own the server. A registering session writes `registered: true`;
    its `stop:json` calls `stopDebugging`, which unregisters/clears dev settings
    and stops the recorded dev server PID — including a pre-existing server or
    one owned by an earlier session, because `stopDebugging` acts on the
    recorded PID. A non-registering session (`start:web:json`, `--no-sideload`,
    `--local`) writes `registered: false` plus `owned`: while that marker is
    present its stop never calls `stopDebugging`, unregister, or `atk`; when it
    owned the PID it stops that
    PID and clears temp state, and when it reused a pre-existing server it does
    not kill it, preserves the library PID record for its owner, and keeps a
    non-destructive unowned marker so repeated `stop:json` calls remain safe
    no-ops and cannot unregister the prior manifest. A non-registering marker
    with no owned PID clears only its marker; legacy temp files without the
    marker keep the prior stop behavior, and a legacy non-registering marker
    without `owned` keeps the prior owned-PID behavior. If a non-registering
    start with a pre-existing server fails in `startDebugging`, the safe
    unowned marker is still recorded before the error is thrown; a
    non-registering owned start that fails in readiness, `startDebugging`,
    proxy verification, or SIGINT/SIGTERM cleanup stops the owned server,
    clears its PID state, and then writes a marker-only safe record
    (`registered: false`, `mode`, `owned: false`, `devServer: {}` with no
    numeric PID) so a later `stop:json` is a safe no-op and never falls back to
    `stopDebugging`/unregister. Writing the safe marker after PID clear is
    required; failure to write a non-registering success or safe marker is an
    actionable non-zero failure (`marker-failed` on the success path, reported
    cleanup warning on failure paths), never a silent success. On
    failure, stop only the PID started by this run (tree kill on Windows) and
    clear that temporary PID state only after termination succeeds; a failed
    kill retains the recorded PID for retry and reports the cleanup failure in a
    conditional summary, a missing PID file is distinguished from a mismatch or
    clear failure, and a mismatched PID file is never deleted. If the port was
    already served by a pre-existing dev server, leave it untouched and do not
    kill it. While an owned dev server is live from PID save through readiness
    polling, `startDebugging` (atk install/npx), and proxy verification, a
    one-shot SIGINT/SIGTERM handler runs the same cleanup before re-raising or
    exiting with the conventional signal status; listeners are removed only
    after all readiness checks succeed, and success leaves the server running.
    Registration failure messages are distinct from not-signed-in and
    unable-to-check/network, and mention the sign-in command when the error
    carries a 401/expired-token signal. The manifest platform argument is
    normalized case-insensitively to `desktop` or `web` (with `win32` mapped to
    `desktop`) before any preflight, request, or stop-mode decision.
  - **Proxy/packager limitation closed where observable:** `office-addin-debugging`
    catches packager and Node-debugger start errors (`lib/start.js`) and still
    resolves `startDebugging`. The launcher therefore checks the packager status
    endpoint through an injectable boundary with a bounded timeout after
    `startDebugging` when proxy mode requests a packager or Node debugger, and
    fails non-zero with a distinct `proxy-failed` error if it is unreachable.
    Because installed `office-addin-debugging` starts its Node debugger against
    `localhost:8081` with no arguments, blank packager host/port values from the
    CLI (`--packager-host=`, `--packager-port=`) or empty/whitespace npm-config
    environment entries normalize to the default `localhost:8081` before being
    assigned to `debuggingOptions` (and before probe/validation), while custom
    non-default values are rejected before starting the dev server instead of
    probing a conflicting endpoint; only the default `localhost:8081` is
    accepted. Node-debugger readiness is inferred from that same endpoint rather
    than probed separately, so a reachable endpoint does not prove the Node
    debugger attached; the check also runs after `startDebugging` returns rather
    than before sideload.
  - **Docs and baselines:** [`docs/onboarding.md`](onboarding.md) and
    [`docs/manual-verification.md`](manual-verification.md) record the explicit
    `atk auth login m365` prerequisite, `atk auth list m365` verification,
    stop + close-Word manifest-switch sequence, preflight/error behavior,
    session-marker and non-registering stop behavior, cleanup, proxy host/port
    restriction and probe timeout, signal-cleanup window, secondary
    install-scripts caveat, and a troubleshooting row for the previous silent
    exit-0/HTTP-401 behavior; [`README.md`](../README.md) qualifies the
    preflight claim for no-registration modes. Tests in
    [`tests/unit/scripts/unifiedDebug.test.ts`](../tests/unit/scripts/unifiedDebug.test.ts)
    use injected fakes and isolated temp debug-info directories (no real `atk`,
    Word, network, port binding, login, or sideload); they cover web
    dev-server-only success/failure/pre-existing server, no-registration
    preflight skips, legacy registry entries, ownership-aware session-marker
    rewrites after successful starts (pre-existing legacy/registered markers,
    registering after non-registering, earlier-session server reuse, unowned
    preservation and repeated-stop no-op, marker-only clear, legacy marker
    compatibility), mixed-case platform normalization, blank packager host/port
    normalization from CLI and npm config env, registering/legacy stop paths,
    missing vs mismatched PID state, signal cleanup during readiness/proxy
    phases, proxy timeout and custom host/port rejection, executable exit
    capture, and a child-process run showing explicit termination despite an
    active Node-debugger-like timer.
- **Consequences.** The unified debug path now fails quickly and clearly when
  sign-in is absent, before the dev server or registry is touched, instead of
  leaving an orphan server and a green task exit. A successful launch keeps the
  same dev-server/Word/VS Code attach behavior (`--app Word`, runtime logging,
  port 9229 attach) and registering `stop:json` cleanup contract; registering
  stop unregisters and stops the recorded dev server even when it pre-existed or
  belonged to an earlier session, while non-registering sessions never
  unregister or call `atk`, stop only a PID they own, and leave an unowned
  pre-existing server and its library PID record intact behind a non-destructive
  marker. Mixed-case `WEB`/`Web`/`Desktop` arguments cannot bypass the
  web-vs-desktop mode decision, and blank packager host/port values cannot
  forward an invalid empty endpoint. Proxy-mode errors terminate explicitly even
  while Node-debugger timers are active, and custom packager endpoints are
  rejected rather than mis-probed. The safe live preflight
  check on 2026-12-18 exited 1 with the actionable sign-in error, left no
  listener on port 3000, no new temporary PID file, and the registry unchanged
  (`manifest.xml` mapping). Automated tests and docs are repository evidence
  only and **are not host-gate evidence**: this amendment does not perform an
  interactive Microsoft 365 login, launch Word, sideload the unified manifest,
  or close the human Word-host gate. `word-host-evidence` remains **pending**,
  unified-manifest host rows remain pending, and release remains **blocked**.
  The authenticated registration path and the npm 12 allow-scripts caveat
  remain unverified in a real host.
- **Measured repository checks (2026-12-18 fourth-round review-fix run):**
  targeted Vitest for `unifiedDebug` and `launchConfig` passed **2 files / 85
  tests**, including mixed-case platform and blank packager normalization,
  ownership-aware marker rewrites, non-registering failure marker-only state
  after readiness/startDebugging/proxy/signal failures with safe `stop:json`
  no-ops, pre-existing server preservation, marker-write failure reporting, and
  the isolated-temp child-process termination and hanging probe checks. Full
  `npm run test` passed **284 files / 4390 tests**; `npm run test:coverage`
  passed the 80% gate with **93.77% lines/statements**, **84.17% branches**, and
  **95.67% functions**; full `npm run verify` passed all **13** automated stages
  with `word-host-evidence` **pending** (release remains blocked). `npm run
format`, `npm run docs:validate`, `npm run skills:validate`, `npm run
typecheck`, `npm run lint`, `git diff --check`, `npm run validate`, and `npm
run release:check` (same **18 expected errors** — Stages 27/28 open and 16
  incomplete host-matrix cells) were run. The safe live preflight command `npm
run start:desktop:json -- --app Word` exited **1** with the actionable
  `not-signed-in` error and exact sign-in command, left no listener on port 3000
  (`netstat -ano | findstr :3000` returned none), created no
  `%TEMP%\office-addin-debugging.json`, and left the registry mapping unchanged
  (`manifest.xml`). `npm run start:web:json -- --help` printed the wrapper usage
  and exited 0 without starting a server or running preflight; `start:web:json`
  was not run live because it intentionally starts the dev server, and no Node
  login, Word launch, or sideload was performed.
- **Evidence**: installed `office-addin-debugging@7.0.1`
  (`lib/commands.js`, `lib/start.js`, `lib/stop.js`, `lib/debugInfo.js`,
  `lib/process.js`, `lib/port.js`), `office-addin-dev-settings@4.0.1`
  (`lib/publish.js`, `lib/dev-settings-windows.js`), and
  `@microsoft/m365agentstoolkit-cli@1.1.19` (`cli.js`, `lib/index.js`);
  `scripts/unified-debug.mjs`; `scripts/unified-debug.d.mts`;
  `tests/unit/scripts/unifiedDebug.test.ts`; `package.json`;
  `docs/onboarding.md`; `docs/manual-verification.md`; `README.md`.

### Amendment (2026-12-18) — live-host capability probe and runtime diagnostics shapes (agent-assisted)

- **Status**: Accepted observation/fix (2026-12-18); `word-host-evidence` remains **pending**.
- **Live diagnosis (agent-assisted; diagnostic observation only, not human host-gate evidence).** On Windows 11 with Word 16.0.20625.20232 x64 and Edge WebView2/Chromium 159.0.4402.55, live CDP inspection of the task pane (no document content read) found:
  - Inside `Word.run` (`Word.RequestContext`), `context.requirements` and `context.host` are `undefined`. On global `Office.context`, `requirements.isSetSupported("WordApiDesktop", "1.4") === true`, `host === "Word"` (a string, not an object), and `diagnostics.version === "16.0.20625.20232"`. `Word.Range.prototype.set` and selection `.set` are functions.
  - `Word.BreakType` exposes lowercase keys (`page`, `next`, `sectionNext`, `sectionContinuous`, `sectionEven`, `sectionOdd`, `line`) and `Word.InsertLocation` exposes lowercase keys (`before`, `after`, `start`, `end`, `replace`); `selection.insertBreak` is a function and `Office.InsertBreakBehavior` is undefined.
  - The prior probe read `context.requirements` inside `runInWord` and required PascalCase `Word.BreakType.NextParagraph` / `Word.InsertLocation.After`, returning false for `supportsRangedReplacement` and `supportsInsertBreak`. It read `context.host` inside `runInWord` (returning `hostVersion: null`), and diagnostics treated only an object `Office.context.host` as present, reporting `present: false`, `Host name: (null)` and `Host version: (null)`.
- **Decision.**
  - [`src/shared/office/requirements.ts`](../src/shared/office/requirements.ts) centralizes the requirement-set query: request-context `requirements` first, then global `Office.context.requirements.isSetSupported("WordApiDesktop", "1.4")`, and `false` when neither answers positively (never `Range.set` presence alone). [`src/word/capabilityProbe.ts`](../src/word/capabilityProbe.ts) uses it for `supportsRangedReplacement`; [`src/word/rangeResolution.ts`](../src/word/rangeResolution.ts) uses it for the write-time guard; [`src/word/documentReader.ts`](../src/word/documentReader.ts) and [`src/word/analysisAcquisition.ts`](../src/word/analysisAcquisition.ts) use it for their paragraph-offset gates, so live Word no longer reports probe support while the write/read paths refuse. No offset-gate live-host limitation remains for those two readers.
  - [`src/word/breakEnums.ts`](../src/word/breakEnums.ts) is the shared pure break-enum resolver used by both the probe's `supportsInsertBreak` check and [`src/word/revisionAdapter.ts`](../src/word/revisionAdapter.ts)'s `insertBreak` path. It accepts live lowercase keys (`next`/`line`/`page`, `after`) and PascalCase legacy/test-double keys (`NextParagraph`/`LineBreak`/`PageBreak`, `After`), requires every member the adapter consumes for supported payloads, and returns defined values or a missing-member reason. The adapter throws a clear refusal when a member is missing, so no `undefined` reaches `range.insertBreak`; the probe reports support only when the same resolver succeeds. Partial/unrelated enum shapes (for example only `sectionNext`/`replace`) therefore report `false` and refuse cleanly.
  - Host identity prefers request-context host fields, then cached `Office.onReady` info, then global `Office.context.host` (string or object); host version reads request-context/global host version then `Office.context.diagnostics.version`, and stays `null` when absent rather than fabricating a version. Empty-string host names/versions (request-context host, global object host, string host, cached onReady fields, and `diagnostics.version`) normalize to `null` before fallback/rendering, so an empty string neither suppresses the fallback nor prints as a blank value.
  - [`src/shared/office/diagnostics.ts`](../src/shared/office/diagnostics.ts) treats a string/enum `Office.context.host` as present, reports its name, and reads `Office.context.diagnostics.version` when the host carries no version object; existing object-host test shapes remain supported, and empty-string cached/global host fields render `(null)`. [`src/types/office.d.ts`](../src/types/office.d.ts) declares the optional string/object host shape and `diagnostics.version`.
  - `supportsStyles` and `supportsParagraphFormat` still returned false on the live host; ad-hoc debug inspection failed with RichApi property-not-loaded/GeneralException and did not establish the host's actual support either way. Their detection logic was left unchanged and they remain **unclassified** rather than guessed. A dirty-close prompt observed on the generated blank document after read-only checks is also unclassified; no document mutation/load behavior was changed.
  - Tests cover the live shape and the shared contracts: [`tests/unit/word/capabilityProbe.test.ts`](../tests/unit/word/capabilityProbe.test.ts), [`tests/unit/shared/office/diagnostics.test.ts`](../tests/unit/shared/office/diagnostics.test.ts), [`tests/unit/word/rangeResolution.test.ts`](../tests/unit/word/rangeResolution.test.ts), [`tests/unit/word/revisionAdapter.apply.test.ts`](../tests/unit/word/revisionAdapter.apply.test.ts), [`tests/unit/reformat/semanticRevisionApply.test.ts`](../tests/unit/reformat/semanticRevisionApply.test.ts), [`tests/unit/word/analysisAcquisitionCoordinates.test.ts`](../tests/unit/word/analysisAcquisitionCoordinates.test.ts), [`tests/unit/word/breakEnums.test.ts`](../tests/unit/word/breakEnums.test.ts), and [`tests/unit/shared/office/requirements.test.ts`](../tests/unit/shared/office/requirements.test.ts) pin lowercase and PascalCase break enums, partial-enum refusal, branch-distinguishing global requirement fallback across probe/write/read gates (served offsets differ from the indexOf fallback and getRange is asserted), throwing requirement getters following the null/false contract, semantic char-unit acceptance on the live shape, and empty-string host normalization while preserving existing mock, false, and absence cases.
- **Consequences.** The probe, diagnostics, write-time guard, and offset readers agree on this live host shape: no false negatives, no probe `true` that the adapter cannot honour, and no undefined enum arguments. Hosts without the requirement set or the required enum/method signals remain false, absent and empty-string versions stay null, and no offset-gate limitation remains for `documentReader`/`analysisAcquisition`. This is agent-assisted diagnostic observation and a targeted fix, **not** a human Word-host PASS; `word-host-evidence` remains **pending**, all six required host + manifest pairs remain required and no host-matrix row is marked PASS, and unified-manifest debug remains blocked on human Microsoft 365 sign-in (`atk auth login m365`).
- **Measured repository checks (2026-12-18).** Targeted Vitest (`capabilityProbe`, `diagnostics`, `rangeResolution`, `revisionAdapter.apply`, `semanticRevisionApply`, `documentReader`, `analysisAcquisitionCoordinates`, `breakEnums`, `requirements`, `variadicLoadGuard`): **10 files / 188 tests** passed. Full `npm run test`: **286 files / 4447 tests** passed. `npm run test:coverage`: **93.83% lines/statements**, **84.45% branches**, **95.80% functions**, 80% gate passed. Full `npm run verify` passed all **13 automated stages** with `word-host-evidence` pending; `npm run release:check` exited 1 with the expected **18 errors** (Stages 27/28 open and 16 incomplete host-matrix cells). `npm run typecheck`, `npm run lint`, `npm run format`, `npm run docs:validate`, `npm run skills:validate`, `git diff --check`, and `npm run validate` passed. No Word launch, GUI, host smoke, or interactive Microsoft 365 login was run.
- **Recheck fixes (2026-12-18).** Read-gate global-fallback tests in [`tests/unit/word/analysisAcquisitionCoordinates.test.ts`](../tests/unit/word/analysisAcquisitionCoordinates.test.ts) now seed an internal tracked deletion and assert `paragraph.getRange("Whole")` was called, so the expected served offsets differ from the `indexOf` fallback and a request-context-only gate fails them; `readGlobalOfficeContext` in [`src/word/capabilityProbe.ts`](../src/word/capabilityProbe.ts) drops its unused `requirements` field; and [`src/shared/office/requirements.ts`](../src/shared/office/requirements.ts) moves the `isSetSupported` and `requestContext.requirements` property reads inside `try`/`catch` so throwing getters follow the null/false cannot-answer contract, pinned by throwing-getter tests in [`tests/unit/shared/office/requirements.test.ts`](../tests/unit/shared/office/requirements.test.ts). Updated baselines: 286 files / 4447 tests, 93.83% lines/statements, 84.45% branches, 95.80% functions; `word-host-evidence` remains **pending**.
- **Post-fix live retest (agent-assisted; 2026-12-18; Word 16.0.20625.20232, Edge WebView2/Chromium `Edg/159.0.4402.55`).** With the task pane loaded through desktop debug from `manifest.xml`, the probe returned `supportsInsertBreak: true`, `supportsRangedReplacement: true`, `supportsParagraphResolution: true`, `hostName: "Word"`, and `hostVersion: "16.0.20625.20232"`, confirming the false negatives above are fixed on the live host. Diagnose Office runtime reported `Office.context.host` present `true`, `Host name: Word`, `Host version: 16.0.20625.20232`, and `Word` global/run/InsertLocation present `true`, with no error lines. Read-only navigation worked with no uncaught exceptions or console errors from the fix; the prior blank-document `selectionScope` warning persists and the Microsoft Office.js `Permissions policy violation: unload is not allowed` log remains. `supportsStyles` and `supportsParagraphFormat` still report `false` and remain **unclassified**; no blocker check exists for them. Cleanup completed: Word closed with Don't Save, `npm run stop` ran, the pre-session registry mapping/flags were restored, no `WINWORD` process or listeners on 3000/9229/4201/9222/9223 remained, no temporary debug info remained, and the repository was unchanged by the live session. Unified-manifest desktop debug remains blocked on the human `npx -p @microsoft/m365agentstoolkit-cli atk auth login m365` sign-in; the launcher preflights and fails non-zero with instructions and leaves no dev server, the registry currently maps the production Id to `manifest.xml`, and `npm run stop` plus closing Word are required before switching manifests. This is **not** a human host-gate PASS: `word-host-evidence` remains **pending**, and the unified manifest still requires human Microsoft 365 sign-in.

### Amendment (2026-12-18) — unified-manifest host evidence blocked by work/school account requirement

- **Status**: Accepted (2026-12-18). This amends ADR-0159's unified-manifest host-evidence prerequisite. It retains the unified-manifest requirement and the release gate unchanged; it makes no behavioral, manifest, launcher-logic, or gate change. The accompanying change set is repository documentation plus launcher help/error guidance copy and matching test assertions.
- **Finding (account-type research, 2026-12-18).** There is no supported non-`atk` sideloading or install route for the unified manifest (`manifest.json`) with a personal Microsoft account. Every documented route either calls `atk install` or requires a Microsoft 365 tenant catalog:
  - Desktop/Windows local debug: `office-addin-debugging@7.0.1` delegates to `office-addin-dev-settings@4.0.1` (`lib/dev-settings-windows.js` JSON branch -> `registerWithTeams` -> `npx -p @microsoft/m365agentstoolkit-cli atk install --file-path <zip> --interactive false`). Mac dev-settings still calls `registerWithTeams` for `.json`.
  - Tenant-backed catalogs: Teams custom app upload, Microsoft 365 admin center / integrated apps, and Marketplace require a Microsoft 365 tenant.
  - The network-share catalog explicitly excludes unified manifests; the SharePoint catalog and Exchange are XML/Outlook-only; Office on the web **Upload My Add-in** is documented for the add-in-only XML manifest (a personal Microsoft account can use it for XML); manual WEF registry edits or copying JSON into WEF are undocumented/unsupported; Visual Studio F5 does not support the unified manifest.
  - `atk auth login m365` requires a Microsoft 365 work/school (Entra ID) account. The maintainer has only a personal Microsoft account, so the sign-in prerequisite cannot be met without obtaining a work/school identity.
- **Decision.**
  - Keep the unified-manifest requirement and the release gate unchanged. `scripts/release-check.mjs`, `scripts/host-matrix.mjs`, and the six required host + manifest pairs are unchanged.
  - Record the blocker truthfully as a personal-account limitation: the three unified-manifest rows (Word on Windows, Word on the web Chrome, Word on the web Edge) stay PENDING/BLOCKED; `word-host-evidence` stays pending; release stays blocked. No gate is weakened and no PASS is fabricated.
  - The three add-in-only (`manifest.xml`) host rows remain collectible now with a personal Microsoft account: Windows desktop via `manifest.xml` debug, and Word on the web (Chrome/Edge) via **Upload My Add-in** with the XML manifest.
- **Official options if a work/school identity is ever chosen** (documented, not acquired): Visual Studio Professional/Enterprise subscription Microsoft 365 developer benefit; Microsoft 365 Developer Program if eligible; Microsoft 365 business trial or purchase; an employer or school account. A bare Entra ID tenant alone lacks the Microsoft 365 licenses the unified sideload path needs.
- **Consequences.** Unified-manifest evidence cannot be collected by the maintainer until a work/school Microsoft 365 account is available; the release candidate remains blocked on the human Word-host gate (ADR-0051). XML host rows can continue. This amendment records no host PASS and makes no behavioral, manifest, launcher-logic, or gate change; the accompanying change set is repository documentation plus launcher help/error guidance copy and matching test assertions.
- **Evidence**: the documented sideload routes above (`office-addin-dev-settings@4.0.1` `lib/dev-settings-windows.js` and `lib/publish.js`), Microsoft Learn unified-manifest sideload documentation, `scripts/release-check.mjs`, `scripts/host-matrix.mjs`, `docs/manual-verification.md`, `docs/onboarding.md`, `ROADMAP.md`.

## ADR-0160 — Tone review is a bounded model-assisted engine

- **Status**: Accepted (2026-12-19)
- Amends: ADR-0096 (adds `src/analysis/tone/` to the sanctioned
  non-deterministic set as a narrow exception; not a precedent)
- **Context**: Selected-passage Semantic Review cannot compare tone across a
  whole document, and the deterministic engine cannot interpret stance,
  qualification or audience effect. A document-wide Tone review therefore needs
  a model-assisted engine with local deterministic stages, a bounded provider
  budget, a closed coverage record and the same privacy posture as the other AI
  paths. The repository already contains other sanctioned AI paths (ADR-0052,
  ADR-0096 and ADR-0158); this is a third engine, not the second or only
  exception.
- **Decision**:
  - **Location and exception.** Add `src/analysis/tone/` as a model-assisted
    engine with local deterministic stages. ADR-0096 is amended to name
    `consistency/`, `semantic/` and `tone/` as the sanctioned set; a fourth
    non-deterministic engine needs its own ADR. Tone may import `core/domain`,
    `shared/utils`, `ai/providers` and (when it lands) pure
    `analysis/structure`; its ESLint scope forbids `word`, `taskpane`,
    `commands`, `reformat`, `changes`, `rules`, `formatting`, sibling analysis
    engines, `ai/gateway`, `ai/prompts`, the analysis barrel and the `Office`
    global.
  - **Advisory only.** Tone never creates a `ChangePlan` or a Tone-originated
    change and never mutates Word. If a compatibility `Finding` is ever needed
    it is `kind: "semantic"`, `source: "ai"`, category `tone.<Tn>.<slug>`,
    `ruleId: "tone:<Tn>"`, `actionable: false` with a mandatory
    `advisoryReason`; it never enters `unifiedFindings` or the planner, and
    `src/changes/planner.ts` gains a defence-in-depth `tone:` rule-id guard.
  - **Two independent gates.** A provider call requires both the persisted
    `toneReviewConsent === true` flag (default `false`, never derived; settings
    state v16, migration sets it to `false` and initializes the metadata-only
    `aiConsentRecord` to `{}`) and the transient per-run
    `allowUnredacted === true` confirmation; no provider call is made unless
    both hold and the author presses Send (or the later suggested-rewrite Ask).
    Every prompt builder keeps the `includeRawText: true` throw gate and every
    response is parsed with Zod. Tone uses the existing `general` role,
    reuses `SEMANTIC_STAGE_TIMEOUT_MS` for timeout and computes its own bounded
    output tokens from named engine constants.
  - **No text or output persistence.** Document text and model output are never
    persisted by the Tone engine, and session caches keyed by text hash and
    versions are in memory only, cleared on consent revoke, document/revision
    switch and disposal, and never logged. Redaction and abort rules apply to
    every request.
  - **Policy precedence and split.** Explicit governance pins in
    `ResolvedPolicy.governance.editorial.explicitFields` remain authoritative
    as whole dimensions; the run resolves policy once and binds provenance
    (document revision, profile ID/revision, governance ID/version). Measured
    local stages emit T2, T3, T5, T6, T8, T10, T11, T12, T13 and T15; T5, T6,
    T8, T10 and T12 are hybrid, combining measured observations with model
    context. T1, T4, T7, T9, T14 and T16 are model-only; the model also
    interprets the hybrid context and section function when the lexicon returns
    `unknown` (D13, amended by Batch 35 decision A1). R's D12 per-run
    three-mode baseline choice
    is superseded by ADR-0167 (document-first baseline, selected tiers,
    Quick/Full).
  - **Non-goals.** No automatic rewrite, no external fact-checking or source
    authentication, no universal quality score, no Tone text in the typing path
    or incremental scan, and no Tone-originated `ChangePlan`.
- **Consequences**: Tone becomes a bounded, consent-gated advisory engine with
  explicit coverage (sampling, skipped segments, unparseable responses and
  capped adjudication counted); author replacement text and suggestions live in
  the session only; the fourth-engine boundary stays a named ADR decision.
  Model-quality claims require calibrated owner evidence, not synthetic tests.
- **Affected batches**: Batches 6, 7, 8, 9, 33–45, 55–58, 61 (W1.3, W1.4,
  W1.5, W1.6, W4.1–W4.12, W6.1–W6.4, W7.3).
- **Evidence**: [three-engine ownership](three-engine-ownership.md),
  [architecture](architecture.md), [privacy and security](privacy-security.md),
  [owner decisions](../plans/decisions.md); ADR-0052, ADR-0096, ADR-0158.

## ADR-0161 — Three-engine ownership, finding classification and combined review

- **Status**: Accepted (2026-12-19)
- **Context**: Style, Tone and Substance make different kinds of judgement from
  different evidence. The deterministic engine also needed to distinguish
  internal inconsistency from policy violation without a second `FindingKind`,
  and a combined page needs to coordinate three reports without flattening them
  into one score. The plan's ownership, classification, combined-coordinator,
  product-identity and coverage rules needed one binding record.
- **Decision**:
  - **Engine ownership and vocabulary.** Style owns deterministic conventions
    and presentation (`S1`–`S9`); Tone owns interpretive communication
    observations (`T1`–`T16`) and is advisory; Substance owns internal coherence
    (`C1`–`C10`, coverage `X1`–`X8`). Category names stay S/T/C/X as defined.
    Reports remain separate; related-finding links never merge, suppress or
    average engine results. Internal-consistency rules stay in the existing
    `language` rule group (`language/variant*`, categories
    `language.variant.<family>` or `formatting.variant.<family>`); no new rule
    group is added (D4).
  - **Finding classification (D3–D5).** Occurrence classification is
    `policy_violation | internal_inconsistency | possible_inconsistency` (a
    missing classification reads as `policy_violation`); group statuses
    (`consistent`, `mixed`, `profile_conflict`, `no_dominant`) stay separate.
    Dominant style is computed as a strict plurality among non-exempt
    occurrences; a tie has no dominant. A profile expectation is explicit and
    typed (`silent`, `single`, `one_of` where the resolved policy expressly
    allows the closed set). Internal inconsistency is report-only where no
    policy preference exists; a correction is proposed only when a family
    adapter can render it exactly. No new `FindingKind`: metadata is additive
    (`classification`, `groupKey`, `relatedKey`).
  - **Pure structure and combined coordinator (D15–D18).** `analysis/structure`
    is pure and shared by Tone and combined review. `analysis/combined` is a
    pure, contract-only, type-only coordinator: it may import only explicit
    contract files (never engine implementations or barrels, and no runtime
    `analysis/` import), captures one `AnalysisContext`/revision and one
    `ResolvedPolicy`, injects engine runners and one shared provider-call
    scheduler, and preserves per-engine provenance. Combined review never
    produces a universal quality score, pass/fail certification, cross-engine
    confidence average or flattened finding stream.
  - **Additive Substance and honest coverage (D15–D18).** Substance changes are
    additive; no check ID is added unless a failing fixture proves a material
    gap. Claim links are optional, additive, model-supplied only. Coverage
    honestly counts sampling, skipped segments/rules, unparseable responses,
    exclusions and unsupported scopes. Synthetic fixtures are labelled
    `synthetic-authored` and never support model-quality claims.
  - **Product identity (D24–D30).** ToneForge is a professional document
    quality review and editorial governance platform for Microsoft Word with one
    canonical `StyleProfile`, one `GovernanceProfile`, one `ResolvedPolicy` per
    run, no external-truth claim, no synthetic overall verdict and no autonomous
    rewriting. Every engine proposal is previewed and approved through the
    existing `ChangePlan` → revision-adapter path; Tone never mutates Word.
- **Consequences**: One shared standard and vocabulary across the engines; a
  presenter layer turns each engine report into review items; the combined
  coordinator can be tested with injected runners and zero provider calls when
  unavailable; classification is additive over existing findings. Substance
  value alignment after an author decision is a separate reviewed crossing
  (`analysis/consistency/alignment` proposal plus
  `reformat/valueAlignmentApply`) with no new write path.
- **Affected batches**: Batches 5, 12–17, 23, 31, 43–58 (W1.2, W2.3–W2.7,
  W3.5, W3.11, W4.11, W5–W6).
- **Evidence**: [three-engine ownership](three-engine-ownership.md),
  [architecture](architecture.md),
  [three-engine coverage matrix](three-engine-coverage-matrix.md),
  [owner decisions](../plans/decisions.md); ADR-0045, ADR-0061, ADR-0096.
- **Amendment (2026-12-25, UX-1)**: The workspace's _All_ tab may list items from
  the three engines together under shared priority headings. This is presentation
  only: each item keeps the priority its own engine gave it, every row names its
  lens, order within a heading is fixed by lens and document position, and no
  cross-engine score or ranking is computed. Reports stay separate, and the
  coordinator still never produces a flattened finding stream. Not yet
  implemented.

## ADR-0162 — Review workspace, one issue model, one vocabulary

- **Status**: Accepted (2026-12-19) (navigation: D40)
- **Deciders**: product owner
- **Context**: Three engines would otherwise ship as three pages with three card
  types and three decision vocabularies, and the user would have no single
  place to see what is left to do.
- **Options**:
  - (A) Three independent pages as in R — least change, highest learning cost.
  - (B) One merged findings list — rejected: ADR-0161 forbids merging
    incomparable results.
  - (C) Shared shell over separate reports — chosen.
- **Decision**: Add a `workspace` destination hosting Style, Tone and Substance
  lenses with one shared `ReviewItem` view-model built by per-engine presenters,
  one shared card shell, a to-fix tray with item status, and the standard
  decisions _Fix · Go to · Acknowledge and skip · Not an issue · Next_. Style,
  Tone and Substance **remain individual entries in the side navigation** (D40);
  each opens the workspace on that lens. Engines keep separate reports; nothing
  is merged or scored. A no-profile Style lens offers document-only checks
  rather than an empty page.
- **Consequences**: Easier learning, progress tracking, related chips and
  journey tests. A presenter layer must be maintained and the lens pages reuse
  the same components. Persisting item status across sessions is deferred with
  its own trigger.
- **Affected batches**: 12, 17, 23, 42, 50, 57 (W2.3, W2.7, W3.5, W4.10, W5.5,
  W6.3).
- **Amendment (2026-12-25, UX-1 and UX-4)**: _All_ groups items by priority as
  amended in ADR-0161; option (B), merging results, stays rejected. Substance's
  _Neither: investigate_ is folded into _Acknowledge and skip_ with an optional
  note, so these items count as resolved. Not yet implemented; see the
  [findings UX specification](../plans/toneforge-findings-ux-spec.md).

## ADR-0163 — One AI run panel; an affirmative Send action replaces the unchecked per-run box

- **Status**: Accepted (2026-12-19) (D32, with the visible consent record)
- **Deciders**: product owner (this touches the privacy model)
- **Context**: Today an unticked _Allow unredacted evidence_ box lets a run
  start and then silently compare nothing (`indexedEngine.ts`), and the box is
  named for a redaction path that does not exist. R repeated that pattern per
  engine.
- **Options**:
  - (A) R's unchecked-by-default dialog box per run — safe, but a dead end when
    ignored and costly in clicks.
  - (B) One-time global "always send" — rejected: removes per-run disclosure.
  - (C) Affirmative button on the disclosure — chosen: same information, same
    deliberate act, no hidden failure state.
- **Decision**: Keep both gates in the engines (persisted feature flag and
  transient run confirmation). Obtain them in one panel: an inline **Allow**
  switch for the persisted flag, and a **Send N words and review** button that
  states destination, model and size and is the only creator of the run
  confirmation. Re-checks use a session grant bounded to already-disclosed text
  (ADR-0168). Every grant and revoke is **recorded** (`feature`, `action`, `at`,
  `via: "settings" | "run-panel"`) and shown in Settings, so an inline grant is
  never invisible. The record is metadata only and is never a gate; the boolean
  flags remain the gate. UI copy never says "unredacted"; preflight makes no
  provider call and sends no text.
- **Consequences**: Easier first and repeat runs and combined review; the panel
  must be exhaustively tested for "no provider call without both gates". The
  data-flow table in [privacy and security](privacy-security.md) is updated in
  the same batch.
- **Affected batches**: 7, 11, 42, 57, 61 (W1.4, W2.2, W4.10, W6.3, W7.3).

## ADR-0164 — Resolution-path invariant and the wording ladder

- **Status**: Accepted (2026-12-19) (D33, with the wording ladder)
- **Deciders**: product owner (amends R:D10)
- **Context**: Findings the user cannot act on erode trust, but a tool that
  jumps straight to rewriting teaches authors to stop reading _why_ something
  differs and lets a model write text the author never considered. The owner's
  condition: explain first; let the author fix it, acknowledge and skip, or
  supply their own replacement; only then ask the model.
- **Options**:
  - (A) R: advisory only, hand-off last and optional.
  - (B) A one-click _Suggest aligned wording_ on the card — rejected by the
    owner: it skips understanding and the author's own fix.
  - (C) Engine-generated change plans — rejected (R:D30).
  - (D) The wording ladder — chosen.
- **Decision**: No issue class ships without (1) at least one resolution that is
  enabled or carries a reason, (2) a re-check, and (3) an _Acknowledge and skip_
  or _Not an issue_ path where intent is plausible. Tone's engine stays
  advisory and writes nothing. The page presents the wording ladder: _why it
  differs_ first; then the author's own options — **I'll fix it myself**,
  **Write a replacement**, **Acknowledge and skip**; only from inside the
  replacement panel may the author **Ask for a suggested rewrite**, through the
  existing semantic rewrite pipeline (protected facts, preservation validation,
  preview, tracked change) behind `semanticOptIn`, granted inline and recorded.
  The existing revision adapter's literal check remains the at-write backstop;
  hard preservation failures disable Apply, soft warnings require explicit
  acknowledgement, and refusal sentences are shown verbatim. No new write path
  is added and Tone never creates a `ChangePlan`.
- **Consequences**: Authors stay in control and issues can close with or
  without the model; a replacement panel with a local check is needed;
  `reviewSemanticSelection` gains an additive optional `alignmentTarget` (a
  reference excerpt or baseline description, data-delimited inside the existing
  prompt); navigating to a selected passage must be verified on the host.
  Substance gains one amendment: after the author decides which statement is
  correct, it may propose an exact, previewed value alignment (ADR-0164/D3 split)
  through the same reviewed-apply path.
- **Affected batches**: 12, 43, 44, 50, 51 (W2.3, W4.11a, W4.11b, W5.5, W5.6).
- **Evidence**: ADR-0161, ADR-0168; [architecture](architecture.md);
  [privacy and security](privacy-security.md).

## ADR-0165 — Substance: class and confidence are separate

- **Status**: Accepted (2026-12-19) (D34)
- **Deciders**: product owner (amends R:D22/G3)
- **Context**: G3 corroboration required a distinct provider/model; most users
  have one model, so the _Conflict_ class would never appear for them. G1 and G2
  remain hard verification gates.
- **Options**:
  - (A) R: distinct model required.
  - (B) Drop confirmation — loses the order-sensitivity filter.
  - (C) Tiered confidence — chosen.
- **Decision**: Use bounded verification and graded confirmation:

  | Evidence                                                                                                                      | Class                             | Confidence label shown                                                  |
  | ----------------------------------------------------------------------------------------------------------------------------- | --------------------------------- | ----------------------------------------------------------------------- |
  | Deterministic: both quotes verbatim (G1) and re-parsed values disagree (G2)                                                   | Conflict: decide which is correct | High — "found by direct comparison"                                     |
  | Model verdict plus distinct provider/model also says contradiction                                                            | Conflict                          | High — "confirmed by a second model"                                    |
  | Model verdict plus same-model self-consistency check (evidence-only prompt, reversed statement order) also says contradiction | Conflict                          | Moderate — "checked twice by the same model" (never called independent) |
  | Self-consistency or distinct-model check disagrees, is unavailable or capped                                                  | Possible conflict                 | Low                                                                     |
  | Anything failing G1                                                                                                           | Withheld and counted              | —                                                                       |

  G3 moves from gate to confidence; a same-model self-consistency pass is a
  noise filter that may support a Conflict at moderate confidence, labelled as
  such. Nothing is called independent. The engine states what was compared and
  asks the author to decide; for a pair or an even split it says a human
  decision is needed, and for an outlier it shows how many places state the
  majority position.

- **Consequences**: More conflicts are visible with honest labels; precision is
  protected by G1/G2 and the filter. Conflict precision is reported **by
  confidence tier** (Batch 59) so an over-eager tier is visible. No new check
  ID is added.
- **Affected batches**: 48, 49, 50, 54, 59 (W5.3, W5.4, W5.5, W5.9, W7.1).

## ADR-0166 — Vertical-slice delivery

- **Status**: Accepted with the plan
- **Decision**: Deliver in vertical slices: (1) friction fixes and the workspace
  on today's engines; (2) Style with its UI per family; (3) Tone with its fix
  path; (4) Substance gates, actions and re-check; (5) combined completion; (6)
  calibration and release. A phase is releasable when its journey tests pass.
- **Consequences**: The first user-visible improvement lands in Phase 2 instead
  of after roughly 25 backend batches; later batches reuse the shell instead of
  inventing new UI. No phase may regress an existing journey.
- **Affected batches**: all phases; Phase 2 gate after Batch 17.

## ADR-0167 — Tone: document-first baseline, tiers, Quick/Full

- **Status**: Accepted (2026-12-19) (D36)
- **Decision**: Adopt the document-first baseline, surfaces and Quick/Full runs.
  **Supersedes** R:D12's per-run three-mode choice; presets and profile become
  overlays/fallbacks.
  - **Baseline.** The document's own dominant behaviour per dimension is always
    computed (requires at least 3 sections, 600 observed words and 60%
    dominance; otherwise the dimension is skipped and disclosed). A populated
    semantic profile and explicit governance pins add compliance checks on top
    (`profile_departure`); presets apply only when the document is too short to
    infer and no profile exists, and live under _More options_. The user is
    never asked to pick a mode. Cards say "differs from the rest of the
    document" or "differs from your profile".
  - **Tiers.** Registry attribute `surface`: **issue** — T1, T2, T3, T5, T6,
    T7, T8, T9, T15, T16; **minor** (listed under _Minor differences_, only
    when at least 3 sections show it) — T4, T10, T12, T14; **descriptive**
    (section strip and Details, never raised) — T11, T13. All 16 stay in the
    registry and coverage matrix; promotion to `issue` needs calibration
    evidence.
  - **Quick / Full.** Quick caps at `TONE_MAX_SEGMENTS` (initial 120); Full
    lifts it to `TONE_MAX_SEGMENTS_FULL` (initial 600) and shows the larger
    estimate. Quick is the default only when the document exceeds the Quick
    cap. Segments profiled in Quick are cached so Full afterwards processes
    only the rest.
- **Consequences**: Zero configuration for a first run; consistency with the
  document itself is the default lens and profile compliance is additive.
  `ToneReviewRequest` carries `scope: "quick" | "full"`, optional `presetId`,
  `overlay: { profile: boolean }` and no `baselineMode`.
- **Affected batches**: 6, 38–40, 42, 45 (W1.3, W4.6–W4.8, W4.10, W4.12).

## ADR-0168 — Session caches and session grants for re-check

- **Status**: Accepted with the plan
- **Decision**: Adopt cheap re-check, session caches and bounded session grants:
  - **Changed-block detection.** The shared structure stores `{ nodeId,
textHash }` per block; a re-check reads a fresh snapshot, diffs hashes and
    maps changed blocks to Style groups (live), Tone segments, Substance
    statements/extraction batches and items.
  - **Session caches (in memory only).** Tone segment observations and
    Substance extraction batches are keyed by text hash plus
    prompt/schema/registry versions, provider and model; only validated
    successes are cached; caches are never persisted or logged and are cleared
    on consent revoke, document/revision switch and session disposal. A
    re-check sends only uncached (changed) text.
  - **Local first.** Style re-scans live; Substance value conflicts re-resolve
    both spans and re-parse locally; Tone re-measures changed segments locally
    before deciding whether a model call is needed (measured-only dimensions
    never need one).
  - **Banner, not auto-send.** When the observer reports edits touching open
    items the tray shows "N items may have changed — **Re-check**"; local
    re-checks run automatically and model re-checks wait for the button. An item
    becomes `fixed` only when its re-check no longer reproduces it; otherwise
    it returns to `open` with the reason.
  - **Session grant.** A grant covers re-checks of text already disclosed, to
    the same provider and model, for the same document lineage. It ends on
    consent revoke, provider change, pane close or _Stop AI re-checks_. The
    first re-check shows "Send 2 changed paragraphs (≈180 words) and re-check"
    as an affirmative button with an optional unticked "don't ask again this
    session"; no provider call is made without both consent gates and the Send
    action.
- **Consequences**: Fix → re-check loops do not re-pay for the whole report and
  only changed text is re-sent; consent revocation aborts work and clears
  feature session data. No cache or grant is persisted; a new session or
  document lineage starts clean.
- **Affected batches**: 9, 11, 15, 43, 44, 52, 57, 58, 61 (W1.6, W2.2, W2.6,
  W4.11, W5.7, W6.3–W6.4, W7.3).

## ADR-0169 — Retained profile snapshots are deltas against one base profile (state v17)

- **Status**: Accepted (2026-12-22) (implements plan decision D18's designed v17
  fallback)
- **Context**: D18's Batch 32 all-sections worst-case fixture — three
  `ProfileRecord`s each holding `REVISION_RETENTION_CAP` (20) revisions plus a
  published version, with every landed variants section non-default and
  `variants.spelling.exceptions`/`preferred` at their schema caps — measured
  **513,688 bytes** when each retained snapshot stored a whole `StyleProfile`.
  That exceeds the `ROAMING_SETTINGS_BUDGET_BYTES / 2` bound of **262,144 bytes
  (256 KB)**, which must not be raised. The same fixture measures 109,547 bytes
  after this decision.
- **Decision**: Store retained profile snapshots as compact deltas against one
  base profile per record (state version **17**):
  - `src/core/domain/profileSnapshot.ts` defines `ProfileSnapshotRefSchema`
    (`baseHash`, `profileHash`, ordered add/replace/remove `delta` operations
    over the canonicalised JSON value) and `createProfileSnapshotRef` /
    `materialiseSnapshotProfile`. The base and materialised profile hashes are
    verified before a snapshot is returned.
  - `src/core/domain/profileRecordSchema.ts` makes `published[].profile` and
    `revisions[].profile` a `ProfileSnapshotRef`, keeps one full
    `baseProfile: StyleProfile | null` per record, and retains the whole-snapshot
    `ProfileRecordV16Schema` plus `convertProfileRecordToV17` for pre-v17 input.
  - `src/core/domain/ProfileRecord.ts` exports `materialiseProfile(record, ref)`
    and encodes every writer snapshot through the codec; `effectiveProfile`,
    `findRevision`, `publishDraft`, `activatePublished`, `restoreAsDraft` and
    `recallRevisionAsDraft` materialise through it. `VersionDiff` and
    `ProfileHistoryCompare` keep whole-profile props; `ProfileRecordSection`,
    `ProfileEditor` history and `selectRevisions` materialise before passing
    snapshots on.
  - `src/core/state/profileRecordMigration.ts` converts both shapes in the
    shared normalisers; `migrateV16ToV17`/`case 16` runs the dual-shape reader,
    `CURRENT_STATE_VERSION` becomes **17**, `STORAGE_KEY` becomes
    `ToneForge.State.v17`, and `ToneForge.State.v16` joins
    `LEGACY_STORAGE_KEYS`. Legacy v0–v6 builders construct a v16-shaped record
    and convert it through the same codec.
  - No consent, setting or credential field changes; the same three consent
    flags and metadata-only `aiConsentRecord` are preserved, and no field can
    hold a secret.
- **Consequences**: The all-sections worst case fits the 256 KB half-budget with
  wide margin (109,547 bytes measured), while a v16 store migrates losslessly
  on load and reload is idempotent. Readers pay a delta materialisation cost;
  snapshots that are unchanged encode an empty delta. The bound is unchanged and
  no state v18 field is introduced.
- **Affected batches**: 32 (W3.12) closes D18; later batches that read or write
  retained snapshots go through `materialiseProfile` and the record codec.
- **Evidence**: [`profileSnapshot.ts`](../src/core/domain/profileSnapshot.ts),
  [`profileRecordSchema.ts`](../src/core/domain/profileRecordSchema.ts),
  [`ProfileRecord.ts`](../src/core/domain/ProfileRecord.ts),
  [`profileRecordMigration.ts`](../src/core/state/profileRecordMigration.ts),
  [`persistence.ts`](../src/core/state/persistence.ts),
  [`variantSnapshotBudget.test.ts`](../tests/unit/core/state/variantSnapshotBudget.test.ts),
  [`profileSnapshot.test.ts`](../tests/unit/core/domain/profileSnapshot.test.ts),
  [`profileSnapshotMigration.test.ts`](../tests/unit/core/state/profileSnapshotMigration.test.ts).

## ADR-0170 — Findings panes: one list, an in-page sheet, and the decisions built into it

- **Status**: Accepted (2026-12-25). The code follows
  [the findings UX specification](../plans/toneforge-findings-ux-spec.md). UX-1 and UX-4 are owner-approved;
  the owner's verdict on UX-2, UX-3, UX-5, UX-6 and UX-8 is **built**. UX-7 is pending.
- **Context**: Findings started far down the page, each lens behaved differently and several defects made a
  decision impossible to finish (specification §1).
- **Decision**:
  - One page with four lens tabs; the list stays mounted and a finding opens as an in-page `<section>`, not a
    modal, so the shell's one live region (ADR-0062) is never hidden from assistive technology.
  - While a review page is open the document observer is suspended: it reports a content change and runs no
    review of its own.
  - **UX-2**: an exact, safe change can be made from its list row, on a button that names it.
  - **UX-3**: the sheet advances after every successful decision, document changes included (ADR-0141).
  - **UX-5**: before any AI consent, _Review document_ shows the AI run as one line.
  - **UX-6**: ADR-0164's _I'll fix it myself_ reads **Fix it myself**.
  - **UX-8**: _Back to Home_ is an icon button in the pane header on these pages.
  - **UX-7** is not built: _Not an issue_ lasts for the session, and its wording says so.
- **Consequences**: Each of these decisions is a local change to one surface. ADR-0005, ADR-0058 and the
  consent gates are unchanged, and nothing new is persisted. A shared in-flight document snapshot
  (specification R4) was measured, showed no gain and was not kept.
- **Evidence**: tests under `tests/unit/workspace` and `tests/journeys`. Nothing here is Word-host or
  screen-reader evidence; see [manual verification](manual-verification.md).

## ADR-0171 — `.claude` is the source of assistant instructions, and `.roo` copies it

- **Status**: Accepted (2026-12-25). Amends ADR-0083.
- **Context**: Claude Code read none of the repository's guidance, because it existed only for Cline and
  Roo Code. A review before adding it found that byte-for-byte parity had kept two copies identical, not
  correct. One skill said the Tone engine was not created yet. The UX skill named components that had been
  deleted and an overlay flow that ADR-0170 replaced. The architecture skill was 57 KB.
- **Decision**:
  1. `CLAUDE.md`, the path-scoped rules in `.claude/rules/` and 14 skills in `.claude/skills/` (four for
     workflow, ten for areas of the code) were rewritten against the code.
  2. `.cline/` is removed by the owner's decision.
  3. `.roo/skills` and `.roo/rules` are replaced by exact copies of the `.claude` ones, with rules prefixed
     `zoo-rules-` and `CLAUDE.md` copied as `zoo-rules-toneforge.md`. `skills:validate` fails on any
     difference or any copy without a source.
  4. A skill must say when to use it in its description, and must stay under 10,000 characters. It links
     to the source of a fact rather than restating it.
  5. `.mcp.json` declares the shared documentation and browser servers, and holds no secret.
- **Consequences**: A change is made once and copied. Roo Code ignores `paths:`, so it loads every rule in
  every prompt. The validator proves that the copies match and references resolve, not that the prose is
  true.
- **Evidence**: `scripts/validate-skills.mjs`, `tests/unit/scripts/validateSkills.test.ts` and
  `npm run skills:validate`.

## ADR-0172 — Style reads are probed apart from style writes

- **Status**: Accepted (2026-12-25). Amends ADR-0012.
- **Context**: A review with no style profile reported nothing on a real desktop document. The probe
  asked for `document.styles` and `Range.paragraphFormat`; that host rejects the first and has no
  second, so `supportsStyles` and `supportsParagraphFormat` were false and no style name or alignment
  was read. Word serves both through `document.getStyles()` and the `Paragraph` properties. Three more
  defects hid findings: underline arrived as a string the finding schema refused, the quote-pairing
  check did not split on `\r`, and in development builds StrictMode disposed the workspace store.
- **Decision**:
  1. `supportsStyleRead` and `supportsParagraphFormatRead` are probed in `word/readCapabilities.ts`.
     `toAnalysisCapabilities` prefers them, so analysis reads what the host serves.
  2. `supportsStyles` and `supportsParagraphFormat` keep their probes and still gate the revision
     adapter. No write becomes possible that was refused before.
  3. Underline is converted to a flag where it is read, for both the finding and the apply-time check.
  4. With no profile, `formatting/peerConsistency` also compares paragraphs with manual font settings
     and layout values of unknown origin, because no other rule will report them.
- **Consequences**: Style findings appear on hosts where they were silent, including findings whose
  correction Apply still refuses. Intentional one-off formatting is now reported as a difference.
- **Evidence**: unit tests in `tests/unit/word/readCapabilities.test.ts`, and an assisted run in one
  desktop Word using `tests/fixtures/live/`. This does not close any host gate (ADR-0051).

## ADR-0173 — Captions and quoting paragraphs are compared but never changed

- **Status**: Accepted (2026-12-25). Amends ADR-0074.
- **Context**: A paragraph holding a straight-quoted span, or styled as a caption, was excluded from
  every check. A caption written "Fig 3" beside "Figure 1" could not be reported, nor a spelling in
  the author's own words around a quotation.
- **Decision**:
  1. The `language.variant.*` consistency families read these two kinds of paragraph. Quoted spans
     stay masked. Usage conventions, the other rules and every other protection still skip them.
  2. An occurrence there is marked `readOnly`: it has no safe batch key, and a group resolution lists
     it for editing by hand.
  3. The revision adapter's protection check is unchanged, so a change to the paragraph is refused.
  4. A user-locked paragraph reports `user-locked` even when it also holds a quotation.
- **Consequences**: More differences are reported. _What was checked_ counts these paragraphs and says
  they were compared for consistency only and are never changed.
- **Evidence**: `tests/unit/rules/variants/documentDifferences.test.ts`.

## ADR-0174 — A range is read back before it is written, whichever way `end` counts

- **Status**: Accepted (2026-12-25). Supersedes ADR-0156. Exercised by an agent on one desktop Word
  build; no host gate is closed.
- **Context**: Applying "color" → "colour" in real Word left "colourr", with a readback warning
  after the tracked change was already in the document. Measured in that document on Word
  16.0.20625.20254, `Range.set` reads `end` as exclusive, so the inclusive translation of ADR-0156
  replaced only "colo". ADR-0156 records the opposite observation (a finding on `"` replaced `"a`).
  Other hosts and builds are not measured, so neither reading is assumed.
  The adapter never checked what a range covered before writing to it.
- **Decision**:
  1. [`selectVerifiedRange`](../src/word/verifiedRange.ts) narrows a fresh body range with the
     exclusive bounds, then the inclusive ones, loads `text`, and returns the first that equals the
     planned span. Only the spelling of a paragraph mark is normalised. Otherwise it returns nothing.
  2. The revision adapter refuses an unresolved target with a message that carries no document text,
     and resolves every non-collapsed character target in the atomic preflight, so one refuses the
     whole plan before any write. It resolves again at write time.
  3. Finding navigation selects nothing when unresolved.
  4. `toWordRangeBounds` is removed. A collapsed range is passed through unchecked, as before.
- **Consequences**:
  - Positive: a span is replaced or deleted only when Word reports that exact text for it.
  - Cost: up to two extra syncs per change at preflight and again at write.
  - A host that reports text under neither reading gets a refusal where it used to get a write.
  - **Not covered**: an insertion point has no text to check, so where Word places it is unverified.
    Identical text at the wrong position would pass the check. Text that a tracked deletion leaves
    in `body.text` may be reported differently by `Range.text`, which would refuse the change.
- **Evidence**: [`tests/unit/word/verifiedRange.test.ts`](../tests/unit/word/verifiedRange.test.ts);
  [`tests/unit/word/revisionAdapter.verifiedRange.test.ts`](../tests/unit/word/revisionAdapter.verifiedRange.test.ts).
  These model both readings and are not host evidence; the live run and procedure are in
  [`docs/manual-verification.md`](manual-verification.md) (ADR-0051).

## ADR-0175 — A paragraph's node text is read in the same view as its offsets

- **Status**: Accepted (2026-12-25). Amended 2026-12-29 (decisions 4 to 6). Exercised by an agent
  on one desktop Word build; no host gate is closed.
- **Context**: In real Word, `Paragraph.text` still includes text a tracked revision marked as
  deleted, while a node's `sourceRange` offsets are accept-all offsets. The variant tally checks
  that both slices agree, so every word after a deletion in that paragraph was dropped on rescan:
  two "organize" were skipped this way. The tally's check is right; the node text was wrong.
- **Decision**:
  1. [`toAcceptAllParagraph`](../src/word/paragraphView.ts) places a paragraph and, when the
     document has revisions, takes its text from the accept-all view. Both
     `analysisAcquisition` and `getStructuredSnapshot` use it.
  2. Protection is read from that text. The fallback node id and `FormattingSnapshot` paragraph
     text stay raw, because they are compared with live `Paragraph.text`.
  3. The host's own text is kept when the two views match, when the offsets cannot place the
     paragraph, and when the slice is not a whole paragraph made only by deleting from that text.
  4. _(2026-12-29)_ A whole-paragraph change is read back from the node's accept-all text, not from
     `FormattingSnapshot`. Raw text holds the new words and the words just deleted, so every correct
     rewrite was reported as not matching. A paragraph kept raw by point 3 still does not match.
  5. _(2026-12-29)_ `Body.getReviewedText("Current")` itself keeps a deletion when only inserted text
     comes before it in the whole body, so a rewritten first paragraph read as new text and then old.
     [`withOpeningDeletion`](../src/word/acceptAllText.ts) removes that one run, and only when Word's
     list of revisions names it and the characters at each listed place are the listed text.
     `Paragraph.getReviewedText` has the same fault for every paragraph and is not used.
  6. _(2026-12-29)_ A change to part of a paragraph is held in Word's positions. For readback,
     [`toAcceptAllChange`](../src/reformat/selectionReadback.ts) places it in the accept-all text as it was
     before the write, and the exact comparison is made there, not in raw text. A place that does not
     hold exactly the approved words is refused and the change stays unverified.
- **Consequences**:
  - Positive: words after a tracked deletion are examined, at offsets that slice to them.
  - Each read of the body asks Word for its revisions, which is one more request, or two when the
    first revision is an insertion.
  - **Not covered**: where a deletion takes a paragraph mark with it, the offset walk can still
    misplace the next paragraph. Its raw text is kept, so its findings are still dropped.
- **Evidence**:
  [`tests/unit/word/analysisAcquisitionRevisedText.test.ts`](../tests/unit/word/analysisAcquisitionRevisedText.test.ts),
  [`tests/integration/paragraphReadback.test.ts`](../tests/integration/paragraphReadback.test.ts),
  [`tests/integration/partialSelectionReadback.test.ts`](../tests/integration/partialSelectionReadback.test.ts) and
  [`tests/unit/word/acceptAllText.test.ts`](../tests/unit/word/acceptAllText.test.ts).
  Their host doubles are not Word evidence (ADR-0051); the live run is in
  [`docs/manual-verification.md`](manual-verification.md#rewrite-readback--2026-12-29).

## ADR-0176 — A curly quote's direction is read from context, not by alternating

- **Status**: Accepted (2026-12-25). Supersedes the G3 rule that the straight quotes left in a
  document alternate open and close. Exercised by an agent on one desktop Word
  build; no host gate is closed.
- **Context**: After only the first mark of 'draft' was fixed, the rescan saw one straight mark,
  took it as the first and wrote an opening glyph over the closing one, with no warning because the
  text matched the plan. One unpaired quote flipped every later one, and a possessive such as dogs'
  became an opening quote.
- **Decision**: [`opensQuote`](../src/shared/utils/quoteDirection.ts) opens a mark that follows
  nothing, a space or break, an opening bracket or a dash, looking back past neighbouring quote
  marks, and otherwise closes it. A mark with blank space on both sides is paired by counting the
  marks before it in its paragraph, curly ones included. Apostrophes and measurement marks are
  still excluded (GA-6).
- **Consequences**: after a dash, a mark followed by a space, closing punctuation or nothing closes,
  so interrupted speech reads correctly.
- **Evidence**: [`tests/unit/rules/quoteDirection.test.ts`](../tests/unit/rules/quoteDirection.test.ts).

## ADR-0177 — A tracked deletion is never written as OOXML

- **Status**: Accepted (2026-12-25). Exercised by an agent on one desktop Word
  build; no host gate is closed.
- **Context**: A `deleteRange` was written with `insertOoxml` and an empty `<w:ins>` run. Word
  turned the run into an inserted space: deleting the space in "50 %" left "50 %". Measured on Word
  16.0.20625 with Track Changes on, `range.delete()` and `range.insertText("", "Replace")` each
  give one tracked deletion and no insertion.
- **Decision**: the adapter deletes with `insertText("", "Replace")`, and
  [`revisionOoxml`](../src/word/revisionOoxml.ts) builds no markup for a deletion.
- **Consequences**: a deletion is authored as the signed-in user, not under the ToneForge name.
- **Evidence**: [`tests/unit/word/revisionAdapter.verifiedRange.test.ts`](../tests/unit/word/revisionAdapter.verifiedRange.test.ts);
  its double models the measured space and is not host evidence (ADR-0051).

## ADR-0178 — A table's cell boundaries are not text

- **Status**: Accepted (2026-12-25). Exercised by an agent on one desktop Word
  build; no host gate is closed.
- **Context**: Word's body text separates table cells with a tab. The tab rule reported each
  boundary, and applying the fix put a stray space at the end of a cell.
- **Decision**: a tab that no paragraph node holds is a boundary. The deterministic text rules read
  it as a line break, and a finding whose range covers one is dropped
  ([`ruleScope`](../src/analysis/deterministic/ruleScope.ts)). `typography.ts` is unchanged by this.
- **Consequences**: without paragraph offsets a boundary cannot be told from a typed tab, so both
  are reported as before. If a host's offsets did not line up with its body text, a typed tab would
  go unreported rather than be written over.
- **Evidence**: [`tests/unit/analysis/deterministic/tableCellBoundaries.test.ts`](../tests/unit/analysis/deterministic/tableCellBoundaries.test.ts).

## ADR-0179 — The pane offers only what apply accepts, and keeps what the user saves

- **Status**: Accepted (2026-12-25). Exercised by an agent on one desktop Word
  build; no host gate is closed.
- **Context**: The review and the apply gate disagreed about what may change. Fixes that would drop
  a number, link or acronym were offered and always refused. With quotation protection off, fixes in
  a quoting paragraph were offered and refused, because apply was never given the author's policy.
  Separately, the Tone profile page announced publish, recall and discard without saving them, and a
  first save or a profile switch remounted the shell and sent the user to Home.
- **Decision**:
  1. The preservation test moved unchanged to
     [`droppedLiterals`](../src/shared/utils/preservation.ts), and both sides use it.
     [`withholdRefusedFix`](../src/analysis/deterministic/refusedFixes.ts) reports such a finding
     without a fix and says why. The gate itself is not loosened.
  2. A review records its `governancePolicyRevision`.
     [`applyGovernance`](../src/reformat/applyGovernance.ts) binds the plan to it and passes the
     author's policy to apply. A different revision is refused; with no policy, strict protection stays.
     The policy version is part of the scan key, so saving governance scans again.
  3. The Tone page saves every record action before announcing it. Its edits amend one draft revision
     for each visit (`amendDraft`), and it shows a draft in preference to the published version.
  4. Navigation is held above both shells, and the profile shell is no longer keyed by profile id.
  5. A refusal clears the last success message, and _Go to_ reports when Word cannot select.
- **Consequences**:
  - "EU" → "European Union" and "3000" → "3,000" are now edits to make in Word. Allowing them needs
    a decision about the preservation check.
  - Tone and Substance replacements did not receive the policy until ADR-0180.
- **Evidence**: [`refusedFixes.test.ts`](../tests/unit/analysis/deterministic/refusedFixes.test.ts),
  [`findingApply.test.tsx`](../tests/unit/workspace/findingApply.test.tsx),
  [`goToPassage.test.ts`](../tests/unit/taskpane/goToPassage.test.ts),
  `SemanticStyle.saving.test.tsx` and
  [`PaneRouterProfileSave.test.tsx`](../tests/unit/taskpane/pages/PaneRouterProfileSave.test.tsx).

## ADR-0180 — Protection reads curly quotes, and a governance rule decides what is offered

- **Status**: Accepted (2026-12-25). Exercised by an agent on one desktop Word
  build, except the Tone and Substance paths; no host gate is closed.
- **Context**: Quotation protection matched only straight double marks, while Word types curly ones,
  so most quotations were editable. A governance rule with auto-fix off was never given to the
  review, so its fixes were still offered. Tone and Substance replacements ignored the author's
  protection choices. The style editor opened the published version over a newer draft, and after a
  profile switch its revision panel, including Publish, still acted on the previous profile.
- **Decision**:
  1. [`detectQuotedRanges`](../src/rules/protection.ts) reads straight, curly and half-converted
     double pairs, and is the only detector. A curly quotation protects its whole paragraph, exactly
     as a straight one did.
  2. A rule with auto-fix off withholds the fix, with the rule named
     ([`withheldByRule`](../src/core/domain/withheldByRule.ts)), and the planner refuses it as well.
     A `typography` rule also covers `language.variant.typography`. A mandatory rule keeps a fix out
     of any batch; pressing that one fix is its approval.
  3. `applyApprovedSemanticRevision` and `applyValueAlignment` take the policy in force. Without one,
     strict protection stays.
  4. Editors show [`editableProfile`](../src/core/domain/ProfileRecord.ts), the newest draft. The style
     page reads its record from the store, and the editor follows it unless it holds unsaved edits.
- **Consequences**:
  - Any paragraph with a curly double quotation got no fixes while protection was on. ADR-0181
    replaced that part of decision 1.
  - **Not covered**: single quotation marks, and a quotation that runs over several paragraphs.
- **Evidence**: [`protection.test.ts`](../tests/unit/rules/protection.test.ts),
  [`governanceRules.test.ts`](../tests/unit/analysis/deterministic/governanceRules.test.ts),
  [`semanticReviewApply.test.ts`](../tests/integration/semanticReviewApply.test.ts),
  [`valueAlignmentApply.test.ts`](../tests/integration/valueAlignmentApply.test.ts),
  `DeterministicStyle.draft.test.tsx` and
  [`PaneRouterProfileSave.test.tsx`](../tests/unit/taskpane/pages/PaneRouterProfileSave.test.tsx).

## ADR-0181 — Quotation protection covers the quoted words, not the paragraph

- **Status**: Accepted (2026-12-25), at the owner's request. Amends ADR-0180, decision 1. Exercised by
  an agent on one desktop Word build, for a spelling choice only; no host gate is closed.
- **Context**: One quotation anywhere stopped every fix in its paragraph. Once curly marks counted,
  that was most paragraphs with speech, a title or a scare quote.
- **Decision**:
  1. A quotation no longer marks its paragraph as protected, so the paragraph is reviewed like any
     other. A caption keeps its own protection, with or without a quotation in it.
  2. [`quotationGuard`](../src/rules/quotationGuard.ts) asks one question of an edit: does every
     quotation still hold exactly the words it held? The apply gate asks it of each text change, and
     the review asks it before it offers a fix.
  3. The marks are not the quoted words, so a mark may be restyled. Marks nested inside a quotation
     are part of it.
  4. A rewrite of a sentence or paragraph passes when it carries each quotation over word for word.
  5. It fails closed: a change that cannot be placed in the paragraph's text, or that runs out of it,
     is refused when the paragraph holds a quotation. So is a character-formatting change.
     Paragraph styles and list levels are allowed.
- **Consequences**:
  - Turning quotation protection off still lifts all of this.
  - Single marks and quotations over several paragraphs were not covered until ADR-0182.
- **Evidence**: [`quotationGuard.test.ts`](../tests/unit/rules/quotationGuard.test.ts),
  [`quotations.test.ts`](../tests/unit/analysis/deterministic/quotations.test.ts),
  [`protectionApply.test.ts`](../tests/unit/word/protectionApply.test.ts),
  [`semanticReviewApply.test.ts`](../tests/integration/semanticReviewApply.test.ts) and
  [`valueAlignmentApply.test.ts`](../tests/integration/valueAlignmentApply.test.ts).

## ADR-0182 — Single marks quote like double ones, through every paragraph up to the closing mark

- **Status**: Accepted (2026-12-26), at the owner's request. Extends ADR-0181. Exercised by an agent
  on one desktop Word build, for a spelling choice only; no host gate is closed.
- **Context**: Only double marks were read, and only inside one paragraph. A closing single mark is
  the same character as an apostrophe, so it cannot be told apart by the mark alone.
- **Decision**:
  1. [`readQuotations`](../src/shared/utils/quotations.ts) is the only detector. It reads paragraphs
     in document order, for both kinds of mark, straight or curly. Style, the Tone and Substance
     masks, reference checks and the apply gate all use it, through `quotationsByNode`.
  2. A quotation runs from its opening mark to its closing mark, and every paragraph between is
     quoted. An opening mark repeated at the start of each paragraph continues it.
  3. An opening mark with no closing mark quotes nothing. A heading ends one left open, so a stray
     mark cannot reach the next section.
  4. A single mark inside a word, before a dropped letter (’tis, ’90s) or with no opening mark before
     it is an apostrophe. After a word such as `dogs` it is doubtful: a later, clearer closing mark
     wins, and without one the doubtful mark closes the quotation.
  5. An edit is judged against every paragraph its quotation runs through, so removing a closing mark
     is refused.
- **Consequences**:
  - A doubtful mark can protect too much: in `‘yes’ and the dogs’ bowl` the quotation runs to `dogs’`.
  - A single-quoted passage that repeats its opening mark in each paragraph, and has a doubtful mark
    in the first, is protected in that paragraph only up to the doubtful mark.
  - Tone and Substance no longer measure single-quoted words, as they never did double-quoted ones.
- **Evidence**: [`quotations.test.ts`](../tests/unit/shared/utils/quotations.test.ts),
  [`quotationGuard.test.ts`](../tests/unit/rules/quotationGuard.test.ts) and
  [the review's `quotations.test.ts`](../tests/unit/analysis/deterministic/quotations.test.ts).

## ADR-0183 — What an engine may say after a model has answered

- **Status**: Accepted (2026-12-26), as part of the plan the owner approved. Tested with scripted answers
  only: no model was called and no host gate is closed.
- **Context**: A review of the prompts and their readers found that answers were thrown away, parties
  merged, sections lost without a word, and engine notes shown in internal terms (F1 to F12 in
  [`completion-outcomes.md`](completion-outcomes.md)).
- **Decision**:
  1. **A measurement stands.** Where Tone measured a value locally, a model that disagrees does not
     replace it. The disagreement is kept, confidence drops one step, and the count is shown.
  2. **An id belongs to its section.** Ids and codes a model makes up are scoped to the part of the
     document it was reading. Parties join across sections by name, never by id.
  3. **A lost part is named.** Long sections are read in parts of about 6,000 characters. A part that
     fails or cannot be read is listed as unread and left out of the count of statements considered.
     The run fails only when nothing was answered, and stops after three failures in a row.
  4. **A cut-off reply is not an answer.** It is asked again once in two halves. Decision questions go
     about ten at a time.
  5. **A second model has four results**: agreed, disagreed, could not tell, not available. An
     unreadable reply is not disagreement.
  6. **Document text is data in every prompt**, through
     [`documentData`](../src/shared/utils/documentData.ts).
  7. **Every question and label carries its meaning**, worded to match what the code does with the
     answer. "partial" is a possible conflict, and one model's word still never confirms one.
  8. **Engines report codes and counts; the page holds the words.**
     [`coverageNotes.ts`](../src/taskpane/workspace/coverageNotes.ts) has one sentence for each.
  9. **A live measurement is started by a person.** `npm run measure:live` sends only documents whose
     own file approves the provider, after someone types `send`, up to a fixed number of requests.
- **Consequences**:
  - More Substance findings may appear, because answers once thrown away now count. How many are right
    is unknown until a model is measured.
  - Longer prompts, and more requests on long documents.
  - Editing a long section can move the later part boundaries, so those parts are sent again.
  - Session records and cached answers from before this change are not read.
  - Withdrawing same-provider confirmation still stands, so people with one provider get none.
- **Evidence**: the tests named in [`completion-outcomes.md`](completion-outcomes.md#evidence), and
  [`questionMeanings.test.ts`](../tests/unit/analysis/consistency/decision/questionMeanings.test.ts),
  [`canonicalIdentity.test.ts`](../tests/unit/analysis/consistency/extraction/canonicalIdentity.test.ts),
  [`documentData.test.ts`](../tests/unit/ai/prompts/documentData.test.ts) and
  [`measureLive.test.ts`](../tests/unit/scripts/measureLive.test.ts).

## ADR-0184 — The numbers Word shows are read, checked and never changed

- **Status**: Accepted (2026-12-26), as part of the plan the owner approved. Tested with a host double only: no
  Word host was used and no host gate is closed.
- **Context**: Expert reports number their paragraphs automatically, and only typed numbers were checked. List
  support was judged by a write method (`listFormat.set`), so a Word that can show numbers could be treated as
  one that cannot. Captions arrive as protected paragraphs, so their numbers were never checked in Word either.
- **Decision**:
  1. [`numberingReader.ts`](../src/word/numberingReader.ts) reads each paragraph's shown number and each
     cross-reference field inside the acquisition's transaction, gated on WordApi 1.3 and 1.4. A refusal costs
     those checks and never the scan.
  2. [`automaticNumbering.ts`](../src/rules/integrity/automaticNumbering.ts) owns breaks in the sequence. The
     existing reference rule owns "paragraph 4.12 does not exist" and figure and table numbers.
  3. **Nothing is renumbered.** Each finding names the place and a likely cause; the author repairs it in Word.
  4. **What cannot be read is said**, through `uncheckedReads`. It does not make the scan incomplete.
  5. A caption's number may be reported although the caption is protected. No change is offered.
- **Consequences**:
  - "Clause" is not checked against automatic numbers, because it nearly always names the contract. Neither is a
    number far above the report's own, or one that follows the name of another document.
  - An unnumbered paragraph is reported only when it shares a specific style with both neighbours. Under Normal,
    List Paragraph or Body Text it is missed, because a continuing paragraph looks the same.
  - A new list that starts at 1 inside a section is taken as a quoted list if the section's own numbers resume.
  - One more request to Word per scan, and up to three more where the report has cross-references. The cost in
    Word is not measured.
- **Evidence**: [`automaticNumbering.test.ts`](../tests/unit/rules/integrity/automaticNumbering.test.ts) (40
  planted breaks and five correct reports, all invented) and
  [`numberingReader.test.ts`](../tests/unit/word/numberingReader.test.ts).

## ADR-0185 — Footnotes are read only when the user asks, and never changed or sent

- **Status**: Accepted (2026-12-26), as part of the plan the owner approved. Tested with a host double and
  invented notes only: no Word host was used and no host gate is closed.
- **Context**: Expert reports put sources, sums and exhibit references in footnotes, and no engine read them. A
  scope setting called "Footnotes and endnotes" could be switched on and did nothing (F13). The owner asked for a
  consistency check that the user turns on, not a footnote manager.
- **Decision**:
  1. **A new switch, off by default**: `scope.checkNotesAgainstText`. `includeFootnotesEndnotes` is deleted and not
     migrated, because a tick on a setting that did nothing is not permission to read.
  2. **It permits reading only.** It works with "Never change footnotes and endnotes" set, and there is no code
     that writes to a note. It is not permission to send: sending notes needs its own decision when the AI
     comparison of explanations is built.
  3. **Notes stay apart from the text**, in `AnalysisContext.notes` and never in `nodes`, so no Style rule can
     restyle one. Tone and Substance read the document by another route that has no notes in it.
  4. [`noteReader.ts`](../src/word/noteReader.ts) reads them inside the acquisition, gated on WordApi 1.5. A
     refusal costs this check and never the scan.
  5. [`noteCheck.ts`](../src/rules/integrity/notes/noteCheck.ts) decides what each note is for and compares each part
     by its type. A note is counted as matching only when every part of it was compared and agreed. Otherwise it is
     "could not be compared".
  6. A finding says what each place gives, never which is right, and shows both.
- **Consequences**:
  - A note's number is its position. Where Word restarts numbering in each section, or uses its own marks, the
    number shown and pointers such as "note 12" will be wrong.
  - Quiet is preferred to complete. A document's date counts only where it is written as that document's date, and
    figures only where both passages are plainly about one thing, so some real differences are missed.
  - Rounding is allowed for: £3.4m less £2.1m may be shown as £1.2m.
  - Names, document titles and the meaning of explanations are not compared.
  - The scan notices an edit to the text but not one made only in a note.
  - The switch sits in Governance, so it needs a Style profile until the interface changes.
  - Two more requests to Word per scan while it is on. The cost in Word is not measured; the comparison of 500 notes
    in 50,000 words is held to 150 ms.
- **Evidence**: [`noteCheck.test.ts`](../tests/unit/rules/integrity/noteCheck.test.ts) (70 planted, 100 matching and
  65 further notes, all invented), [`noteReader.test.ts`](../tests/unit/word/noteReader.test.ts),
  [`footnoteItems.test.tsx`](../tests/unit/workspace/footnoteItems.test.tsx) and
  [`privacyDataFlow.test.tsx`](../tests/integration/privacyDataFlow.test.tsx).

## ADR-0186 — Style checks for expert reports compare the report with itself

- **Status**: Accepted (2026-12-26), as part of the plan the owner approved. Tested with invented text only: no Word
  host and no real report was used, and no host gate is closed.
- **Context**: Expert reports are the main use. Leftover notes, party names, source labels, sources missing from the
  list, and abbreviations with no profile were not checked. "Project Manager" was reported as two separate words.
- **Decision**:
  1. **The new checks need no profile** and compare the report with itself. Company names, first use and the
     forms of words, labels and counts have a profile setting. Leftovers and sources do not: neither is a matter of
     house style.
  2. **Reported only** where a change needs judgement: leftovers, first use, sources and notes on quotations.
     A label is changed only in its label; an exhibit's own reference is never altered.
  3. **Company names** are grouped only when they share every word before the company ending. Two names are one party
     only when the author says so, by choosing a form.
  4. **A source list cut short is not compared**, because every later source would look unlisted.
  5. **A supplied starting profile**, "UK expert report", is an ordinary profile. One press creates it and makes it the
     profile in use; every choice is on the page. It is not a claim that a report meets any court rule.
  6. **"As written" is a new choice** for negative numbers, ranges and large amounts, because good reports hold "£8.2
     million" beside "£8,200,000". Existing defaults are unchanged.
  7. A heading such as "Appendix A" is left out of the comparison of heading numbers.
- **Consequences**:
  - Quiet is preferred to complete. What each check leaves out is listed in
    [`completion-outcomes.md`](completion-outcomes.md#new-style-checks).
  - With "En dash" chosen for ranges, the existing range rule still reads "1 August 2021 to 31 March 2022" as a range.
    The starting profile avoids this; the rule is not changed here.
  - The synthetic document used for timing repeated words ("the the") by chance. It no longer does, so its timings are
    not directly comparable with earlier ones.
- **Evidence**: the tests named in [`completion-outcomes.md`](completion-outcomes.md#new-style-checks).

## ADR-0187 — Dates and sums are Substance, and need no AI, provider or permission

- **Status**: Accepted (2026-12-26), as part of the plan the owner approved. Tested with invented text only: no Word
  host and no real report was used, and no host gate is closed.
- **Context**: A wrong sum does more harm to an expert's standing than most faults, and a computer can work it out.
  Substance refused to start without a provider and permission, so none was checked.
- **Decision**:
  1. [`checkFigures.ts`](../src/rules/figures/checkFigures.ts) works out dates, sums, table totals and the figures of a
     claim, and runs with the Style scan. It is a rule like any other: no prompt, no provider, nothing sent.
     **No permission is used or implied**, and Substance's own permission still covers everything sent.
  2. **It is shown as Substance**, because it concerns what the report says. Its findings are marked "Worked out on this
     computer" and are scanned again after an edit, as Style's are. `isScanned` in
     [`reviewItem.ts`](../src/taskpane/workspace/reviewItem.ts) is the one test for that.
  3. **It says what the working comes to, never which figure is right**, and offers no change.
  4. Differences within the precision shown are rounding. Claimed against assessed is not a conflict.
  5. Working that could be read more than one way is counted under _What was checked_, never guessed.
- **Consequences**:
  - The consistency engine (C1–C10) is unchanged and still needs a provider.
  - A date or sum in a caption is reported although the caption is protected. No change is offered.
- **Evidence**: [`checkFigures.test.ts`](../tests/unit/rules/figures/checkFigures.test.ts) and
  [`localSubstance.test.tsx`](../tests/unit/workspace/localSubstance.test.tsx).

## ADR-0188 — Part of Tone needs no AI, provider or permission

- **Status**: Accepted (2026-12-26), as part of the plan the owner approved. Tested with invented text only: no Word
  host, live model or real report was used, and no host gate is closed.
- **Context**: Tone measured much on the computer, but would not start without a provider and permission. An expert's
  own advocacy, an opinion worded as fact, or a sudden change of tone can be found without either.
- **Decision**:
  1. [`localTone.ts`](../src/analysis/tone/local/localTone.ts) reads the structure the pane already took after the Style
     scan. It builds no prompt, calls no provider and sends nothing. **No permission is used or implied**:
     `toneReviewConsent` and the per-run confirmation still cover everything sent.
  2. Findings are listed under Tone, marked "Found on this computer", and offer no change to the text. Withdrawing
     permission removes the AI findings and keeps these.
  3. **Only the author's own words are judged.** Quotations and what a party is reported as saying are left out.
  4. Each is a question. It never says that the expert is wrong, biased or in breach of a rule.
  5. When the AI review has run, its own comparison replaces the local measured one, so a passage is not listed twice.
  6. With only this part run, the pane never says that Tone found nothing.
  7. Three optional fields in the tone profile adjust it: words to allow, sections that should hold no opinion, and
     whether the instructions ask for legal conclusions. Older profiles read as before, so no migration is needed.
- **Consequences**:
  - Measured voice (T2) is not raised here: on sound invented reports it was only noise.
  - Wording outside the lists is missed. The scores are in [`test-record.md`](test-record.md).
- **Evidence**: [`localTone.test.ts`](../tests/unit/analysis/tone/local/localTone.test.ts),
  [`freshTone.test.ts`](../tests/unit/analysis/tone/local/freshTone.test.ts) and
  [`localTone.test.tsx`](../tests/unit/workspace/localTone.test.tsx).

## ADR-0189 — Substance follows questions, reasons and assumptions

- **Status**: Accepted (2026-12-26), as part of the plan the owner approved. Tested with invented text and scripted answers
  only: no Word host, live model or real report was used, and no gate is closed.
- **Context**: The ten existing checks compare values and statements. They cannot say that a question was left unanswered,
  an opinion has no reason, or a summary is firmer than the body. Those need meaning, so they need AI.
- **Decision**:
  1. [`argument/`](../src/analysis/consistency/argument/reviewArgument.ts) runs after the existing checks, in the same
     review. It uses the same permission, the same **Send** and the same provider. No new permission is implied.
  2. **AI is asked one kind of question:** which of these sentences stand in one named relation to this one. Each relation
     has a meaning and an example each way. AI writes no wording that is shown.
  3. **Code chooses what is compared**, by the words sentences share. Lists of phrases put likely ones first and do not keep
     the rest from being asked about. Sums, programme revisions and data dates are compared by code alone.
  4. **Not found is said only when the whole report was read** and every comparison was answered. Otherwise the state is
     "could not tell", and nothing is reported.
  5. Limits are 240 comparisons in a review and 60 sentences for one check. What is left out is counted.
  6. Findings are advisory and offer no change to the text. None says who is right or that a rule was broken.
  7. **Explanatory notes** are sent only when the author has switched on the note check and also allowed Substance. The run
     panel says how many. The switch is read again at Send.
  8. The author can correct the list of questions. Corrections are kept for the session only.
  9. **Go to** now finds a Substance quotation by its exact words, because its offsets count in the engine's own text.
- **Consequences**:
  - A review sends more: about 50 further requests at most.
  - The engine reads questions as well as statements, so the reading prompt and its answer shape have new versions.
  - Accuracy with a real model is unknown until the owner runs `npm run measure:live`.
- **Evidence**: [`planted.test.ts`](../tests/unit/analysis/consistency/argument/planted.test.ts),
  [`heldBack.test.ts`](../tests/unit/analysis/consistency/argument/heldBack.test.ts),
  [`ask.test.ts`](../tests/unit/analysis/consistency/argument/ask.test.ts),
  [`argumentPane.test.tsx`](../tests/unit/workspace/argumentPane.test.tsx) and
  [`sourceLocator.test.ts`](../tests/unit/word/sourceLocator.test.ts).

## ADR-0190 — Requirements and earlier reports are checked with no AI

- **Status**: Accepted (2026-12-26), as part of the plan the owner approved. Tested with invented text only: no Word host or
  real report was used, and no gate is closed.
- **Context**: An expert's report must contain certain things (Practice Direction 35, paragraphs 3.1 to 3.3), and a change of
  view must be explained (2.5 and 9.8). ToneForge checked neither. The second needs a file that is not open in Word.
- **Decision**:
  1. **The author chooses the rules**: Practice Direction 35, the CIArb Protocol, the IBA Rules, or any of them together. The
     choice is stored in settings with no change of state version; what is found is not stored.
  2. **All rule wording is in one file**, [`rules.ts`](../src/analysis/requirements/rules.ts), with its source and the date it
     was read. It must be read again before each release.
  3. **The checklist says "Found" with the passage, or "Not found" with the rule.** It never says that a report complies. It
     recognises usual wording only, says so on screen, and lets the author correct any row.
  4. **An item that is not always needed** says when it is, and is kept apart from the rest.
  5. **A .docx is read by the browser's own unzipping and XML reading**, so no library is added. Word's own way of opening a
     second file needs `WordApiHiddenDocument 1.3`, which not every version of Word has.
  6. **The earlier report is held in memory only**, by one hook, and is never sent, stored or logged.
  7. **A change is a question.** Both passages are shown, and the author is asked whether the change is explained.
  8. The comparison runs only while its sheet is open.
- **Consequences**:
  - Both work with no provider or permission.
  - The checklist will say "Not found" about things a report says in its own way.
  - Comparing meaning with AI would need its own permission and its own decision.
- **Evidence**: [`checkRequirements.test.ts`](../tests/unit/analysis/requirements/checkRequirements.test.ts),
  [`compareReports.test.ts`](../tests/unit/analysis/earlier/compareReports.test.ts),
  [`readDocx.test.ts`](../tests/unit/analysis/earlier/readDocx.test.ts) and
  [`reportSheets.test.tsx`](../tests/unit/workspace/reportSheets.test.tsx).

## ADR-0191 — A check that cannot tell stays quiet

- **Status**: Accepted (2026-12-27). The owner asked for the checks to be strengthened so that nothing is wrongly
  identified. Read on published reports as plain text: no Word host or live model was used, and no gate is closed.
- **Context**: The checks were built on invented text. On real reports most of what some of them said was wrong. The
  causes were few: numbers side by side, references into other documents, titles, names, and quoted law.
- **Decision**:
  1. **A wrong finding costs more than a missed one.** Where the text does not settle a question, nothing is reported.
  2. What a mark or a number is, is decided once, in [`marks.ts`](../src/shared/utils/marks.ts). Style rules and variant
     scanners share it.
  3. [`otherDocuments.ts`](../src/rules/integrity/otherDocuments.ts) decides whether a reference points outside the report.
     Clauses are never reported as missing. Where many references fail, the numbering was not read, so none is reported.
  4. [`capitalisationTitles.ts`](../src/rules/variants/capitalisationTitles.ts) keeps the titles of other works out of the
     comparison of capitals.
  5. Local Tone raises measured shifts in formality (T3) and word choice (T15) only, from three examples. This narrows
     ADR-0188. Other measures still feed the AI review.
  6. **Every false cause that was corrected has a test in invented words, beside the nearest true slip**, so that a check
     cannot pass by going quiet.
  7. The reports stay outside the repository, and no test repeats their wording.
- **Consequences**:
  - Findings on the five reports used for correcting fell by between two fifths and 99%. All slips planted in earlier
    stages are still found.
  - On four reports read once, 20 of the 48 findings that were judged one by one were still wrong before correction. It
    cannot be said that nothing is wrongly identified.
  - The figures and limits are in [`test-record.md`](test-record.md).
- **Evidence**: [`marks.test.ts`](../tests/unit/shared/utils/marks.test.ts),
  [`lookAlikes.test.ts`](../tests/unit/rules/lookAlikes.test.ts),
  [`lookAlikeForms.test.ts`](../tests/unit/rules/variants/lookAlikeForms.test.ts) and
  [`realReports.test.ts`](../tests/unit/analysis/tone/local/realReports.test.ts).

## ADR-0192 — Four places, and one meaning for each colour

- **Status**: Accepted (2026-12-27). The owner decided the four places and the use of colour. Seen in a browser at 320 and
  600 px, without a document. Not seen in Word, and no gate is closed.
- **Context**: The pane had twelve destinations. Four opened the same review, and Home listed them again. Ribbon names did
  not match page titles. In the dark theme, blue and red text were too faint to read easily.
- **Decision**:
  1. **Four places**: Full review, Selection, Profile and Settings. Their tabs are in [`routes.ts`](../src/taskpane/routes.ts).
     Route keys are unchanged, so ribbon arrival still works. This replaces ADR-0132 (Home) and the drawer groups of
     ADR-0131, and the parent map of ADR-0137.
  2. **The pane opens on Full review.** Home is removed. First-run help is one line.
  3. **A page's title is its place.** The tab says which part. Arrival is spoken as "Profile, Tone".
  4. **Back appears only on Profile and Settings**, when they were opened from another place, and returns there.
  5. **The profile in use is named in the header**, and opens the profile. With none, it reads "Add a profile". Optional
     setup is never called incomplete.
  6. **The ribbon has three buttons**: Full review, Selection and Profile. The two others keep their functions but have no
     button. The group and control ids that `ribbonState.ts` addresses are unchanged.
  7. **Each colour means one thing**, named once in [`tokens.ts`](../src/taskpane/theme/tokens.ts): blue, act here or you are
     here; amber, these words differ; red, fix first or failed; green, done. It appears as a bar, a word or a highlight.
  8. General and quieter text is at least 7:1, other text at least 4.5:1, and bars at least 3:1. A test measures this.
- **Consequences**:
  - The add-in must be loaded into Word again, because the ribbon has changed.
  - Style and Tone profiles are still stored and edited separately, as two tabs. Joining them is the next stage.
  - Older words and filled message panels remain inside Profile and Settings until those pages are rebuilt.
- **Evidence**: [`routes.test.ts`](../tests/unit/taskpane/routes.test.ts),
  [`themeContrast.test.ts`](../tests/unit/taskpane/themeContrast.test.ts),
  [`PaneRouterNoProfile.test.tsx`](../tests/unit/taskpane/pages/PaneRouterNoProfile.test.tsx) and
  [`navigationCopy.test.tsx`](../tests/unit/taskpane/navigationCopy.test.tsx).

## ADR-0193 — The pane is one page that stays loaded, and is usable by ear

- **Status**: Accepted (2026-12-27). The owner asked for the gaps left by ADR-0192 to be closed and the whole interface
  tested with a screen reader. Used in Word 16.0 on Windows with NVDA and `manifest.xml`. Not tried on a Mac, on the web,
  or with `manifest.json`, and no gate is closed.
- **Context**: Running the add-in in Word showed faults that no test had. The ribbon tab did not load. Ribbon buttons
  opened a second page, and left a collapsed pane hidden. The local checks read only the last paragraph. With no profile,
  nothing was checked as the document changed. Outcomes were not spoken. On two pages the Tab key could not leave the
  Back button.
- **Decision**:
  1. **One page, one runtime.** The manifest names one page for the runtime, the function file and every button, as
     Microsoft requires. `semantic.html`, `commands.html` and the pane ids are removed. This replaces ADR-0106, ADR-0107,
     ADR-0108 and ADR-0109.
  2. **Ribbon buttons are always available**, and the page says what is missing. This replaces the greyed button of
     ADR-0082. A button hides the pane and then shows it, because that is what opens a collapsed one.
  3. **Closing the pane hides it.** Watching stops, an earlier report is dropped and the re-check grant ends. A review
     that was confirmed carries on. Findings stay.
  4. **The ToneForge tab is a `CustomTab`** in `manifest.xml`. A test rejects a tab id that Word does not know.
  5. **The document is watched with or without a profile**, and the range of each paragraph includes its mark, so that
     positions match Word.
  6. **Outcomes are spoken with `document.ariaNotify`** where it exists, beside the one live region. This amends ADR-0062.
  7. **Focus never falls to the page body.** [`useFocusKeeper.ts`](../src/taskpane/shell/useFocusKeeper.ts) catches every
     control that removes itself, and Undo returns to what was undone.
  8. **Only one copy of `keyborg` may be installed.** Two copies switched focus tracking off while it was in use, which
     was the cause of the trapped Tab key.
  9. **Settings apply at once**, with one AI connection, plain notices in place of filled boxes, and fewer paragraphs under
     headings.
- **Consequences**:
  - The add-in must be loaded into Word again.
  - Decisions 1, 4 and 5 correct faults that are also in `main`.
  - Style and Tone profiles are still stored and edited separately. Joining them is the next stage (ADR-0194).
- **Evidence**: [`oneTaskpane.test.ts`](../tests/unit/architecture/oneTaskpane.test.ts),
  [`officeTabs.test.ts`](../tests/unit/commands/officeTabs.test.ts),
  [`oneFocusTracker.test.ts`](../tests/unit/architecture/oneFocusTracker.test.ts),
  [`useFocusKeeper.test.tsx`](../tests/unit/taskpane/shell/useFocusKeeper.test.tsx),
  [`announcementSpeech.test.tsx`](../tests/unit/taskpane/shell/announcementSpeech.test.tsx), and the run in
  [`accessibility.md`](accessibility.md).

## ADR-0194 — One profile holds style, tone and protection

- **Status**: Accepted (2026-12-27). The owner decided that Style and Tone profiles become one. Seen in a browser with a
  made-up set of saved data. Not tried in Word or with anybody's real saved profiles, and no gate is closed.
- **Context**: Style and Tone profiles were stored in two maps, each with its own profile in use, history and picker.
  Protection belonged only to Style. Changing one did not change the other, and the header named a different profile on
  each tab.
- **Decision**:
  1. **One map, one profile in use.** State v18 keeps `profileRecords` and `activeProfileId`. `semanticProfileRecords` and
     `activeSemanticProfileId` are gone.
  2. **`StyleProfile.kind` says which halves are set**: `deterministic` is style only, `semantic` is tone only, and
     `combined` is both. Code asks through [`profileHalves.ts`](../src/core/domain/profileHalves.ts). A half that is not
     set is never reviewed against, and is never shown as if its defaults were choices.
  3. **The pair in use becomes one profile**, with the Style profile's name and id. Every other profile stays, with its
     other half not set. If no Style profile was chosen, the first is used, as reviews already did.
  4. **Both histories are kept in one list**, by date, each entry marked "Style" or "Tone". Revision numbers start above
     both old ones, so a change approved earlier can never match a new number. Unpublished changes stay unpublished.
  5. **The old saved copy is removed only after the new one is written and read back.** A record that cannot be joined is
     kept as it was.
  6. **Each tab saves only its own half.** A blank tone goes into the profile in use when it has none. Otherwise it is a
     new profile with the same style and protection.
  7. **Permissions are not touched.** No consent is added, removed or derived.
- **Consequences**:
  - Tone and Selection now follow the protection of the profile in use. Before, they followed the defaults.
  - A profile with a tone and no style has no protection choices. Everything stays protected until its style is set.
  - Publishing, activating or going back applies to style and tone together.
  - The next save after the move applies the ordinary limit on history: the newest 20 changes and every published version.
  - An older version of the add-in cannot read the new copy, and starts as if new.
  - The page still has two editors and its older words. The one Profile page is the next stage.
- **Evidence**: [`profileJoin.test.ts`](../tests/unit/core/state/profileJoin.test.ts),
  [`profileJoinBudget.test.ts`](../tests/unit/core/state/profileJoinBudget.test.ts) (worst case 122,900 bytes, limit
  262,144), [`semanticRecords.test.ts`](../tests/unit/core/state/semanticRecords.test.ts),
  [`persistenceOffice.test.ts`](../tests/unit/core/state/persistenceOffice.test.ts) and
  [`ProfilePage.test.tsx`](../tests/unit/taskpane/profile/ProfilePage.test.tsx).

## ADR-0195 — One Profile page, and three verbs

- **Status**: Accepted (2026-12-27). Seen in a browser. Not tried in Word, and no gate is closed.
- **Context**: Style and Tone still had separate editors, pickers and histories, with six words for going back. A style
  could not be learned. On a profile that had never been published, an edit reached reviews as soon as it was saved.
- **Decision**:
  1. **One page with three tabs** and one picker. Each setting is a row that shows its value. Pressing it opens the
     setting in place, and Back returns to the row. [`rows.ts`](../src/taskpane/profile/rows.ts) is the one list behind
     the page, the count of changes and the history.
  2. **Three verbs.** _Use now_ saves a version and uses it. _Undo_ drops the changes not in use. _Go back to this
     version_ uses an earlier one at once. Changes that were never used stay in the history.
  3. **An edit never reaches a review until _Use now_.** It is kept as a draft while the author works. A profile that was
     never published is published as it stands before its first edit.
  4. **Style is learned on the computer.** The sample is read by the same code that finds mixed conventions. A
     convention is offered after three uses, when one form has at least 80% of them. These limits are not calibrated.
     The author keeps or leaves out each one. A mixed convention is named and not set.
  5. **Tone is learned by an AI provider**, with the existing permission, checked again when the button is pressed.
  6. **A name is a label, not a setting.** Renaming takes effect at once and makes no version. What is in use carries the
     present name; a saved version keeps the name of its day.
  7. **Protection has versions of its own**, so that going back on Style never loosens it. Its changes wait for _Use now_
     as a stored draft (`protectionDrafts`), which reviews and Apply never read and which lapses when another version is
     used. **History** on that tab lists each switch that changed. Going back asks first if it turns an important
     protection off. A refresh of the style copy inside a policy is not a new version, and 20 are kept.
  8. **A choice saved from a finding is in use at once**, and is added to any waiting changes, so that using those later
     does not undo it.
- **Consequences**:
  - A new profile made by learning, copying or a starting point is in use at once. Learning into an existing profile makes
    changes that wait.
  - Learning a style again changes only what was learned and kept. Everything else stays as it was.
  - **"Not set" is stored.** The schema gives 15 settings a value nobody chose, so a learned profile flagged its own
    sample. [`unsetSettings.ts`](../src/core/domain/unsetSettings.ts) lists them; a path in `StyleProfile.unset` is not
    checked. Choosing any value, the default included, takes it off the list. Profiles saved earlier keep their defaults.
  - Learning was tried on four published documents, which showed three wrong findings, now fixed: a time with its "am"
    read as 24-hour, "from 2009 to 2010" marked as a range, and a dash learned for a writer who also writes "10 to 20".
- **Evidence**: [`profileVersions.test.ts`](../tests/unit/core/domain/profileVersions.test.ts),
  [`learnConventions.test.ts`](../tests/unit/analysis/deterministic/learnConventions.test.ts),
  [`rows.test.ts`](../tests/unit/taskpane/profile/rows.test.ts),
  [`ProfilePage.test.tsx`](../tests/unit/taskpane/profile/ProfilePage.test.tsx) and
  [`profilePatch.test.ts`](../tests/unit/rules/variants/profilePatch.test.ts).

## ADR-0196 — Decision models, and a choice of who runs a model

- **Status**: Accepted (2026-12-27). Tried on a live provider with short invented text only. It closes no gate.
- **Context**: OpenRouter offers models that answer set questions and write no text, such as `typesafe/jev-1.16`. They
  suit the second model's job, but refuse a chat request, so one chosen in Settings failed every time. OpenRouter also
  has one model run by many companies, and the author could not say which may receive the report.
- **Decision**:
  1. **A decision model is a kind of model, not another provider.** `modelKind: "decisions"` on the role's binding comes
     from the provider's own list. The adapter then uses the `decisions` route.
  2. **The text and the questions travel apart.** Each request holds one comparison, because such a model reads one text
     for all its questions. The permission gate and redaction are the same as for any other model.
  3. **A middling answer is "unclear".** A yes/no answer needs a likelihood of 60%, and a choice needs 50%. A refusal, or
     anything unexpected, leaves the question open. Neither limit is calibrated.
  4. **It can only be the second model.** Tone, Selection and reading for Substance need written answers. It is not
     offered for the first model, and a request that needs writing is refused before anything is sent.
  5. **The author may choose one company to run a model** (`modelHost`). The request then names only that company and
     allows no other, so a busy company is a failure and never a reason to send the text elsewhere. With no choice,
     OpenRouter decides, as before. The choice is dropped when the model changes.
- **Consequences**:
  - `modelHost` joins the short list of text fields a binding may hold. It is limited to 60 characters, and a value that
    starts like a key is refused.
  - A model name typed by hand is treated as an ordinary model unless it is in the provider's list.
  - Two models reached through OpenRouter still count as one provider, so neither can confirm the other's finding.
    Changing that is an open decision for the owner.
  - The production gateway, when there is one, needs the `decisions` and `hosts` routes.
- **Evidence**: [`decisionModels.test.ts`](../tests/unit/ai/providers/decisionModels.test.ts),
  [`decisionAnswers.test.ts`](../tests/unit/analysis/consistency/decision/systemOne/decisionAnswers.test.ts),
  [`devGatewayOpenRouter.test.ts`](../tests/unit/scripts/devGatewayOpenRouter.test.ts),
  [`modelChoice.test.ts`](../tests/unit/taskpane/settings/modelChoice.test.ts) and
  [`ModelHostPicker.test.tsx`](../tests/unit/taskpane/components/ModelHostPicker.test.tsx).

## ADR-0197 — What the first live runs changed in Substance and Tone

- **Status**: Accepted (2026-12-27). Seen on two short invented reports with one general model. It closes no gate.
- **Context**: Until now every test used scripted answers, which always had the right shape. The first runs with
  `openai/gpt-oss-120b` showed that real answers do not:
  - Substance left up to three of five sections unread, because a party had a name and no `id`, or a figure was text.
  - Substance reported two unrelated figures in one section as a conflict, when the model named no subject for either.
  - Tone judged nothing in its first run. Replies were cut off, or empty because the model used its whole allowance
    thinking. Those that arrived gave a confidence and a quotation with no judgement, and still counted as read.
- **Decision**:
  1. **A slip that leaves no doubt about the meaning is forgiven.** A party with no `id` is known by its name, a figure
     given as text is read as a number, and `"true"` is true. A date among the figures is dropped. A quotation may
     differ in capitals, dashes and quotation marks, and the document's own words are kept. Anything else is still
     refused and counted.
  2. **C9 needs a stated aim.** A bare heading promises nothing, so nothing is asked about it. Two figures in one section
     are compared only when the claims share a subject or are linked. An aim is now kept under the section's full path;
     before, one in a subsection was never used.
  3. **A plain fact is not an opinion** because the model also called it the author's, nor a party's account because it
     names the party. The words of the sentence can still say otherwise.
  4. **Tone sends three passages at a time**, not six, asks for one quotation each, and leaves room for a model to think.
     A cut-off batch is split until each part is answered. A passage left out, or given no judgement, is asked about
     once more and then named as unread.
  5. **Every verdict of Tone's second check is defined.** The model had agreed that a passage broke the tone and
     answered "downgrade".
  6. **A call that needs one JSON object asks the provider for that form.** OpenRouter prefers companies that support it,
     and ignores it when none does.
- **Consequences**:
  - A Tone run makes about twice as many calls as before, each smaller.
  - With this model, checks C1 to C7 still receive no pairs: it leaves out the identifiers they need. The conflicts were
    all found by the check for direct denials. Whether C1 to C7 earn their place needs a run on the full marked set.
- **Evidence**: the runs in [the test record](test-record.md), and
  [`readResponse.test.ts`](../tests/unit/analysis/consistency/extraction/readResponse.test.ts),
  [`sentences.test.ts`](../tests/unit/analysis/consistency/argument/sentences.test.ts),
  [`linkedCandidates.test.ts`](../tests/unit/analysis/consistency/linkedCandidates.test.ts),
  [`profileSegments.test.ts`](../tests/unit/analysis/tone/model/profileSegments.test.ts) and
  [`chatReplies.test.ts`](../tests/unit/ai/providers/chatReplies.test.ts).

## ADR-0198 — Values compared by what they are about, and Tone read twice

- **Status**: Accepted (2026-12-27). Seen on three short invented reports with one general model. It closes no gate.
- **Context**: After ADR-0197 two weaknesses were left. Checks C1 to C7 received nothing, because they pair claims by
  identifiers or by the exact words of a claim, and a live model gives neither reliably. Tone raised between one and six
  other findings beside the real one, different each time, some of them at the top of the list. The owner asked for both
  to be strengthened, and whether sending requests in batches would be cheaper or quicker.
- **Decision**:
  1. **Code pairs the values.** It reads the one date, figure or count in each sentence, and puts forward earlier
     sentences that share words, are held by the same person and give a different value. The AI is asked only whether both
     concern one thing. The result is an ordinary C2 or C3 finding. Equal, converted and rounded values are not asked about.
  2. **One pair is shown once.** A pair found here is left out of the denial and firmness checks.
  3. **A pair is not confirmed by the model that judged it.** Such a finding says "not confirmed" until a different
     provider agrees, as ADR-0164 requires.
  4. **Tone reads a passage again** when a difference rests on one passage and on the AI's judgement. It is not told the
     first answer. A difference not found twice is dropped and counted. One that could not be read again stays low and is
     named as not checked.
  5. **An impersonal voice is usual among facts.** Where the rest of the report says "I", leaving it out of the
     background, chronology, method, evidence, analysis or findings is marked as normal. A voice set in the profile still
     applies there.
  6. **What one passage cites is content, not tone.** A difference in evidence wording needs two steps, or three sections.
  7. **"2 Background" is a numbered heading.** Without a full stop it was read as an unknown section, so the AI had to
     guess its purpose, and guessed differently each time.
  8. **Six requests at a time**, instead of two or three. The old figures were first guesses, not limits set for safety.
     A provider that refuses for being asked too fast is still waited for and asked again.
  9. **No batch service.** OpenRouter's usually costs half as much, but may take 24 hours and keeps the text until then. Nobody
     would wait for that in the pane. It may suit a long measuring run, if the owner accepts the text being held.
- **Consequences**:
  - C1 and C4 to C7 still depend on identifiers, and still received no pairs. Conflicts of names, terms, units and status
    are found only where the denial check meets them.
  - A sentence with two values is not compared here. The denial check still sees it.
  - With one provider, every figure conflict is "not confirmed", so its value cannot be copied across in one press.
  - Tone sends some passages twice.
- **Evidence**: the runs in [the test record](test-record.md), and
  [`statedValues.test.ts`](../tests/unit/analysis/consistency/argument/statedValues.test.ts),
  [`secondReading.test.ts`](../tests/unit/analysis/tone/engine/secondReading.test.ts),
  [`departures.test.ts`](../tests/unit/analysis/tone/compare/departures.test.ts) and
  [`functionLexicon.test.ts`](../tests/unit/analysis/tone/sections/functionLexicon.test.ts).

## ADR-0199 — A decision model reads Tone and compares statements, and another maker confirms

- **Status**: Accepted (2026-12-27). The owner decided point 1. Seen on invented and published reports with one pair of
  models. It closes no gate.
- **Context**: A decision model is quicker, cheaper and steadier than a general one, but was used only for a few doubtful
  Substance pairs. Two models reached through OpenRouter counted as one provider, so nothing was ever confirmed. Checks
  C1 and C4 to C7 still received nothing to compare (ADR-0198).
- **Decision**:
  1. **The maker counts, not the provider.** Two models may confirm each other when their makers are known and differ.
     OpenRouter names a model `maker/model`. A name that hides the maker, such as `openrouter/auto`, confirms nothing,
     and a model never confirms itself. This replaces "a different provider" in ADR-0164 and the consequence in ADR-0196.
  2. **A decision model reads Tone** when it is the second model. This replaces that part of ADR-0196, point 4. It gives
     the same labels, a passage at a time, then answers yes-or-no questions about each paragraph: complete certainty,
     everyday speech, heat, and criticism of a person. Another person's quoted words are left out. A difference is
     checked by asking the opposite question, so the second reading of ADR-0198 is not needed. Tone's own permission
     still applies.
  3. **A decision model compares Substance statements.** The general model still reads the statements out of the report,
     and confirms the conflicts found.
  4. **Two places that cannot both be right** are looked for whatever they concern: names, roles, terms, materials,
     states and causes. Code pairs sentences that share at least two words and are held by the same person. Only a
     decision model is asked, because the pairs are many.
  5. **Such a pair, and a denial, is dropped when the other maker's model does not agree.** If it cannot be asked, the
     finding stays. At most 60 are asked about. Any beyond that are counted as not compared.
  6. **What a court or a named source says is held apart** from what the expert says, as a party's account already was.
  7. **The line beside Send names every model that receives text.** It named only the first.
  8. **With no company chosen, OpenRouter is asked for the fastest.** Its own choice favours the cheapest, whose replies
     often stalled. This was about four times quicker with the same findings, and costs more: 2 to 3 cents instead of half
     a cent for a 3,300-word report. Choosing a company in Settings still sends the text to that one only.
- **Consequences**:
  - With a decision model connected, the second model receives the text of the report for Tone, and its sentences for
    Substance. Before, it received a few pairs.
  - With no decision model, the review works as before, and point 4 does not run.
  - None of the limits is calibrated.
  - A review makes many small requests: about 250 for 3,300 words and 1,000 for 14,000. Nearly all go to the decision
    model and cost little. Reading the statements is most of the cost and the time.
- **Evidence**: the runs in [the test record](test-record.md), and
  [`clashes.test.ts`](../tests/unit/analysis/consistency/argument/clashes.test.ts),
  [`typedRelations.test.ts`](../tests/unit/analysis/consistency/argument/typedRelations.test.ts),
  [`verification.test.ts`](../tests/unit/analysis/consistency/verification/verification.test.ts),
  [`decisionReading.test.ts`](../tests/unit/analysis/tone/model/decisionReading.test.ts),
  [`toneDecisionModel.test.ts`](../tests/integration/toneDecisionModel.test.ts),
  [`toneRole.test.ts`](../tests/unit/taskpane/settings/toneRole.test.ts) and
  [`startPanelDestination.test.ts`](../tests/unit/workspace/startPanelDestination.test.ts).

## ADR-0200 — Explanations on request, one palette, and nothing unused in the pane

- **Status**: Accepted (2026-12-27). Seen in a browser at 320 px in light, dark and high contrast.
- **Context**: Four interface outcomes were left: UX-W3, UX-W4, UX-C4 and UX-D6. Helper lines stood under most profile
  settings, icon buttons relied on the browser's `title`, which a keyboard cannot reach, and the stylesheet kept a second
  set of colours.
- **Decision**:
  1. **`explained()` puts an optional explanation behind ⓘ** beside the label. What a setting will do, why it is
     unavailable and what is sent stay in view, and so do the lines under each protection.
  2. **`IconButton` is the only way to draw an icon alone.** Its spoken name is also its tooltip. A test finds any other.
  3. **The stylesheet has no colours of its own.** It uses the Fluent theme's names, and keeps only its sizes and spaces.
     In high contrast the system chooses the colours, and the current place in the menu has a border.
  4. **Seven unused modules, one unused component and four unused styles were removed**, with the tests that covered only them.
- **Consequences**: a new helper line needs a reason to stay in view. Unused files outside the pane were not removed.
- **Evidence**: [`iconAndInfo.test.tsx`](../tests/unit/taskpane/components/iconAndInfo.test.tsx) and
  [`theme.test.ts`](../tests/unit/taskpane/theme.test.ts).

## ADR-0201 — Edits are heard through Word's paragraph events as well as the cursor

- **Status**: Accepted (2026-12-27). Seen in Word 16.0.20625 on Windows. Amends ADR-0094 and ADR-0193.
- **Context**: the pane followed the document only through `documentSelectionChanged`. In a live session Word accepted the
  subscription and sent no event for typing, moving the cursor or a script, so "No differences found" stayed on screen
  over a changed report. In an earlier session the same event did arrive. The cause is not known.
- **Decision**:
  1. [`changeEvents.ts`](../src/word/changeEvents.ts) listens to `onParagraphChanged`, `onParagraphAdded` and
     `onParagraphDeleted` (WordApi 1.6) as well as the cursor event. The text is still compared before a new review.
  2. Older versions keep the cursor event alone.
  3. The Selection page says "Follows the cursor" only after Word has sent an event.
- **Consequences**: an edit by typing, Undo or a script shows in about 4 seconds. Microsoft documents the events for
  co-authors too, which has not been tried. A version before WordApi 1.6 can still miss edits.
- **Evidence**: [`changeEvents.test.ts`](../tests/unit/word/changeEvents.test.ts) and the
  [test record](test-record.md#the-finished-interface-in-word-27-december-2026).

## ADR-0202 — A decision model reads single sentences for Tone

- **Status**: Accepted (2026-12-27). Extends ADR-0188 and ADR-0199.
- **Context**: the local checks see "in my opinion" and "it is possible that", but not a judgement written as if it were a fact
  (TN-12), nor one point held with two degrees of certainty in different words (TN-16). A short paragraph between two long
  ones was left out, so nothing read it.
- **Decision**:
  1. Code picks the sentences: bare statements in the author's own words, and pairs in one section that differ in certainty.
     A decision model answers yes or no about each. Code words the finding. With no decision model this does not run.
  2. Both are questions to the author, so they are never listed under Fix first. One section gives one finding.
  3. Where most opinions in a report stand without an introduction, none is reported, because that is how it is written.
  4. A paragraph already marked for its tone is not questioned a second time, by the AI or by the local check.
  5. A paragraph too short to stand alone joins a long neighbour, which may then run slightly over the usual limit.
  6. A sentence is known to end even when a footnote mark follows its full stop. Word gives that mark as a control character,
     and every check that splits sentences had joined the two sentences around it.
- **Consequences**: no new permission. The sentences are part of the text that Tone already sends. Sentences left out by a limit,
  or with no usable answer, are counted under What was checked. The limits come from a few invented sentences and are
  uncalibrated.
- **Evidence**: [`toneStatements.test.ts`](../tests/integration/toneStatements.test.ts),
  [`footnoteMarks.test.ts`](../tests/unit/rules/footnoteMarks.test.ts) and the
  [test record](test-record.md#the-ai-inside-word-27-december-2026).

## ADR-0203 — Comparing opinions with an earlier report by AI has its own permission

- **Status**: Accepted (2026-12-27). Amends ADR-0163 and ADR-0190.
- **Context**: the comparison with an earlier report runs on this computer and sees changed figures, dates and some
  conclusions. It cannot see an opinion that changed in other words. ADR-0190 left that part for its own permission.
- **Decision**:
  1. `earlierReviewConsent` is a fourth, independent permission. It is off by default, is never derived from another, and
     is written only by `grantFeatureConsent` and `revokeFeatureConsent`.
  2. Each comparison also needs its own Send. Only opinions the words do not settle are sent, two at a time.
  3. Only a decision model is asked. Without one, the sheet offers to connect it, and the local comparison stands.
  4. An opinion that proves to be the same in other words is taken off the list.
  5. The answers are held beside the earlier file, and go with it, with a change to either report, or with the permission.
- **Consequences**: text from a second document can now leave the computer. The sheet, Settings and the privacy page say so.
  At most 400 pairs are asked about; any beyond that are counted. The limits are uncalibrated.
- **Evidence**: [`askAboutViews.test.ts`](../tests/unit/analysis/earlier/askAboutViews.test.ts) and
  [`askViews.test.tsx`](../tests/unit/workspace/askViews.test.tsx).

## ADR-0204 — A group of changes can be taken back in one step

- **Status**: Accepted (2026-12-27). Seen in Word 16.0 on Windows. Amends ADR-0012.
- **Context**: one Undo in Word takes back one place, so a group of 30 needed 30. Word gives add-ins no way to join them, and
  `document.undo()` can undo the author's own work. Until now ToneForge read tracked changes and never rejected one.
- **Decision**:
  1. After a verified group change, the result line offers **Take back**. It rejects the tracked changes that change made.
  2. [`takeBack.ts`](../src/word/takeBack.ts) is the only place that rejects one. Word gives a tracked change no identity, so the
     whole list is read before and after the write. What is new is ours.
  3. If the list is no longer exactly the one the write left, nothing is rejected, and the line says to use the Review tab.
     If a new change reads like an older one, Take back is not offered.
  4. The text is then read back and compared with the text before the change.
- **Consequences**: adding or altering text still has one path. An edit made after the change ends the offer when it alters the
  list of tracked changes. Versions without the tracked change list do not offer it.
- **Evidence**: [`takeBack.test.ts`](../tests/unit/word/takeBack.test.ts),
  [`takeBack.test.ts`](../tests/unit/reformat/takeBack.test.ts) and the
  [test record](test-record.md#the-ai-inside-word-27-december-2026).

## ADR-0205 — OpenAI and Claude can be connected with a user's own key

- **Status**: Accepted (2026-12-27). Amends ADR-0050. Production custody of keys stays undecided.
- **Context**: only OpenRouter could be connected from Settings. The OpenAI and Claude adapters existed with no way to
  give them a key.
- **Decision**:
  1. **Settings, AI** has one **Company** list: OpenRouter, OpenAI and Claude. All three keys are treated as OpenRouter's
     was: sent once to the service on this computer, cleared from the form, and never saved.
  2. [`dev-gateway-providers.mjs`](../scripts/dev-gateway-providers.mjs) holds each company's address, headers, model list and
     routes. A route that a company does not have is refused before anything is sent.
  3. A key goes to its own company's address. Any other address must be approved, as before.
  4. Only OpenRouter offers a decision model. The second model can use the first model's connection.
- **Consequences**: with OpenAI or Claude alone, the checks that need a decision model do not run, and the older way of reading
  is used.
- **Evidence**: [`directProviders.test.ts`](../tests/unit/ai/providers/directProviders.test.ts) and
  [`devGatewayProviders.test.ts`](../tests/unit/scripts/devGatewayProviders.test.ts). Both adapters answered through
  OpenRouter's matching addresses. **No key from OpenAI or Anthropic has been tried.**

## ADR-0206 — Places are counted the way Word counts them

- **Status**: Accepted (2026-12-28). Seen in Word 16.0 on Windows. Amends ADR-0177.
- **Context**: Word's reviewed text and its positions both count characters that `body.text` leaves out: hidden field codes, the
  edges of a content control, and the anchor of a picture or text box. In a document with a contents list, a field code was read
  as the author's words, and every later place was missed or wrong.
- **Decision**:
  1. [`acceptAllText.ts`](../src/word/acceptAllText.ts) uses the reviewed text only to learn which characters are deleted. The
     text that is checked is `body.text` without them.
  2. [`hostPositions.ts`](../src/word/hostPositions.ts) asks Word how much text lies before a position, and halves until it finds
     the place. This is done only where Word counts more than `body.text` holds.
  3. Every range is still read back, and must hold exactly the expected words, before it is selected or changed.
- **Consequences**: a few more requests to Word in documents with fields, controls or anchored objects, and none in others.
- **Evidence**: [`acceptAllText.test.ts`](../tests/unit/word/acceptAllText.test.ts),
  [`hostPositions.test.ts`](../tests/unit/word/hostPositions.test.ts) and the
  [test record](test-record.md#the-test-pack-in-word-28-december-2026).

## ADR-0207 — A difference has one owner, and more house choices can be applied exactly

- **Status**: Accepted (2026-12-28). Amends ADR-0179.
- **Context**: run against planted deviations in Word, Style reported some differences twice, once by the house rule and once as a
  mixed group. Several changes were offered and then refused, because the check of protected facts read "3" and "three", or
  "GBP 125,000" and "£125,000", as different facts.
- **Decision**:
  1. The check of protected facts treats the same number, or the same currency, written another way as kept. The amount and
     every digit must still be the same.
  2. A small count and a currency marker can be changed exactly. A figure that names or measures something, such as "Clause 3"
     or "3 mm", is not a count.
  3. A heading in the wrong case gives one finding, with a correction to sentence case only where the report's own prose writes
     the word small.
  4. One difference is listed once. The group stays when one press makes the profile's change everywhere; otherwise the house
     rule's findings stay.
  5. The long form of an abbreviation, written again after its short form was given and used, is found and can be shortened.
  6. Two names for one thing can be settled from the finding, which adds a preferred term to the profile.
- **Consequences**: these cannot be set in a profile, so they are only reported when mixed, or not at all: the word form of
  percentages, dots in "U.K.", a preferred long form, party names, and the style of "am" and "pm".
- **Evidence**: [`testPackRules.test.ts`](../tests/unit/rules/testPackRules.test.ts),
  [`oneOwner.test.ts`](../tests/unit/workspace/oneOwner.test.ts) and
  [`preservation.test.ts`](../tests/unit/shared/utils/preservation.test.ts).

## ADR-0208 — What Substance and Tone gained from the test pack

- **Status**: Accepted (2026-12-28). Amends ADR-0165, ADR-0199 and ADR-0202.
- **Context**: with a live model in Word, some planted conflicts were proved by code and then hidden by a confidence limit. In
  some runs, up to 80 statements were dropped because the model named the paragraph next to the one it quoted.
- **Decision**:
  1. A quote is accepted from another paragraph of the same section when that paragraph alone holds the exact words. A paragraph
     label put before the wrong words is dropped. A quote found in two places, or a paragraph never sent, is still refused.
     Plain slips of form, such as `"12000"` for a number, are put right from the schema. When fewer than half of a section's
     statements can be used, it is asked for once more, and the better reply is kept.
  2. A conflict that code has proved is shown whatever the confidence, unless a statement is limited or an exception. The two
     must share at least a third of the shorter one's words, because a model can give unrelated statements one subject.
     Differences under C1 stay with the checks that compare values.
     When a second model also disagrees with a pair that shares so few words, the pair is counted and not listed. One
     difference between the same two paragraphs is listed once.
  3. What was planned is not denied by what happened. The two are not compared.
  4. An opinion on something the report says it leaves out is a question to the author. A named scenario that is never taken up,
     while the others are, is found by code.
  5. A figure the text gives for a row of a table is compared with that row, only where the sentence opens with the row's own name.
  6. Tone reports a manner that changes steadily through six or more sections once (TN-5). The author can correct what a
     section is for, and both the local and the AI checks then use it. The correction lasts for the session.
- **Consequences**: the limits are uncalibrated and come from a few reports. A true conflict whose two statements share few words
  can still be hidden, and is then counted under What was checked.
- **Evidence**: [`scope.test.ts`](../tests/unit/analysis/consistency/argument/scope.test.ts),
  [`clashes.test.ts`](../tests/unit/analysis/consistency/argument/clashes.test.ts),
  [`batchExtractor.test.ts`](../tests/unit/analysis/consistency/extraction/batchExtractor.test.ts),
  [`tableAgainstText.test.ts`](../tests/unit/rules/figures/tableAgainstText.test.ts),
  [`drift.test.ts`](../tests/unit/analysis/tone/local/drift.test.ts) and the
  [test record](test-record.md#the-test-pack-in-word-28-december-2026).

## ADR-0209 — Permission is asked where it is needed

- **Status**: Accepted (2026-12-28). Amends ADR-0170.
- **Context**: Selection and tone learning sent the author to Settings to allow sending. Settings also showed scope choices that
  no engine read.
- **Decision**:
  1. Selection and learning ask for their permission in place. Settings shows each permission and takes it back; it no longer
     grants one. Permissions stay independent, off by default, and written only by `grantFeatureConsent`.
  2. The scope choices for comments, SmartArt and images are gone from the Protection tab, because nothing reads those parts.
  3. The model list puts the models tried with ToneForge first, and warns about a model that cannot promise answers in the form
     ToneForge reads.
  4. Where footnotes were not checked, the switch stands beside that line. It saves to the profile in use and leaves waiting
     changes waiting.
- **Consequences**: a saved profile may still hold the removed choices. They are ignored, as before.
- **Evidence**: [`plainCopy.test.ts`](../tests/unit/taskpane/plainCopy.test.ts),
  [`ModelPicker.test.tsx`](../tests/unit/taskpane/components/ModelPicker.test.tsx) and
  [`GovernancePolicySection.test.tsx`](../tests/unit/taskpane/components/GovernancePolicySection.test.tsx).

## ADR-0210 — A document stays the same document when it is edited

- **Status**: Accepted (2026-12-28). Seen in Word 16.0 on Windows. Amends ADR-0168.
- **Context**: Word gives an add-in no id for a document, and the reader then used a hash of the text. In Word, every edit looked
  like another document. **Re-check** was refused, and answers saved for unchanged text were thrown away, so the whole report was
  sent again. The tests did not show it, because their documents had an id. Text added after a review was not mentioned at all.
- **Decision**:
  1. [`openDocument.ts`](../src/word/openDocument.ts) names the document for a run by the host's id, else by the file's address. A
     document that was never saved keeps its name when it is first saved.
  2. The grant that a Send gives still ends when the document, provider or model changes, and when permission is withdrawn.
     Saving under another name ends it too.
  3. When the words differ from those Substance read, the list says so and offers **Re-check**, as Tone does. A change of
     formatting alone does not count.
- **Consequences**: a re-check after an edit sends the sections that changed, and the comparisons that involve them. Snapshots, plans
  and changes still use the text's hash, so a stale change is refused as before.
- **Evidence**: [`openDocument.test.ts`](../tests/unit/word/openDocument.test.ts),
  [`useWorkspaceSubstanceRun.test.tsx`](../tests/unit/workspace/useWorkspaceSubstanceRun.test.tsx) and the
  [test record](test-record.md#the-test-pack-in-word-28-december-2026).

## ADR-0211 — A suggestion may not change what a statement rests on

- **Status**: Accepted (2026-12-28). Seen in Word 16.0 on Windows with a live model. Extends ADR-0208.
- **Context**: Selection sends the text as a JSON string, so that it is read as data. A live model copied the quotation marks into its
  answer, the exact comparison refused it, and the pane said "nothing to change". With that corrected, the model added "According
  to the records" and "appears to" to plain statements, and at times reported that nothing had changed. Separately, OpenRouter
  reports a model that stops part way inside a successful reply, which ended the whole run.
- **Decision**:
  1. [`readProposal.ts`](../src/analysis/semantic/readProposal.ts) decodes a copy that is still a JSON string, once. The decoded text
     must match the selection exactly, as before.
  2. Phrases that name a source join the qualifiers and negations in [`qualifiers.ts`](../src/analysis/semantic/qualifiers.ts). One that
     appears or goes needs the author's tick. The prompt says that this outranks the profile.
  3. The pane says which it was: nothing to change, no rewording suggested, or a suggestion that could not be used.
  4. A reply that failed part way, or has no text, is a failure that may be asked again, and never half an answer. One about
     payment or permission is not. A malformed reply is still not asked again.
  5. Tone and Substance failures are said in plain words by [`runFailure.ts`](../src/taskpane/workspace/runFailure.ts).
  6. What ought to have happened is not denied by what did, and what the report says of itself is not an opinion.
- **Consequences**: more suggestions need a tick. The word lists are short, so a source worded another way can still pass unmarked.
- **Evidence**: [`readProposal.test.ts`](../tests/unit/analysis/semantic/readProposal.test.ts),
  [`chatReplies.test.ts`](../tests/unit/ai/providers/chatReplies.test.ts),
  [`runFailure.test.ts`](../tests/unit/workspace/runFailure.test.ts) and the
  [test record](test-record.md#the-test-pack-in-word-28-december-2026).

## ADR-0212 — The document is read once for each Style scan

- **Status**: Accepted (2026-12-29). Timed and compared in Word 16.0 on Windows by script, which is not host verification (ADR-0051).
- **Context**: At 56,000 words an edit took 6.8 seconds to show and opening the pane 9.8. The checks were under half a second of
  it. The rest was asking Word what it supports, twice at once on opening and again for every scan, and reading the whole document
  three times before the findings showed.
- **Decision**:
  1. [`sessionCapabilities.ts`](../src/word/sessionCapabilities.ts) asks once and shares the answer. An answer that would leave checks
     out is not kept, because a passing fault reads as "cannot". A change is still tested afresh before it is written.
  2. [`contentHash.ts`](../src/word/contentHash.ts) says whether the text moved, by the hash a report already carries.
  3. The out-of-date check does not read the document when a Style scan is about to. The scan judges the quotations again.
  4. Paragraphs and their properties are asked for in one request. A refusal still falls back to text only.
- **Rejected**: examining only the edited paragraphs, which saves part of half a second and moves the ranges of the rest (ADR-0063,
  ADR-0145); and remembering the style list, which saves 0.8 seconds and would miss a style changed while the pane is open.
- **Consequences**: an edit shows in about 3.7 seconds and opening takes about 5.2. A quotation that has gone is reported after the
  scan, not during it. An edited paragraph whose quotation remains no longer shows a warning that the scan then cleared.
- **Evidence**: [`sessionCapabilities.test.ts`](../tests/unit/word/sessionCapabilities.test.ts),
  [`contentHash.test.ts`](../tests/unit/word/contentHash.test.ts),
  [`useWorkspaceStale.test.tsx`](../tests/unit/workspace/useWorkspaceStale.test.tsx) and the
  [timings](perf-baselines.md#style-findings-in-word-29-december-2026).

## ADR-0213 — CI runs the gate once, in parallel

- **Status**: Accepted (2026-12-29). Amends ADR-0041.
- **Context**: A CI run took about half an hour. It ran the graph, then ran it again in the
  clean-install check, and each pass ran the whole suite twice. Every test file built a page,
  though most never use one.
- **Decision**:
  1. CI does not run `clean-install:check`: a runner already starts from a fresh checkout and
     `npm ci`. The release workflow still runs it.
  2. The graph's `test` stage goes. `coverage` runs the whole suite, and a `budgets` stage runs
     the files with performance budgets, which a coverage run records but does not enforce.
  3. CI shares the graph's stages between three jobs with `npm run verify -- <stages>`. Each stage
     runs once. A partial run never reports the graph as passed, and its summary is not `ok`.
     `npm run verify` and the release workflow still run the whole graph.
  4. `.ts` tests run in Node, and `.tsx` tests in jsdom. A `.ts` test that needs a page says so in
     its first line.
  5. A newer push to a pull request cancels its running check.
- **Consequences**: CI passes only when all three jobs do. A test with a budget must sit under a
  path that `test:budgets` names. Tests without a budget now run only with coverage
  instrumentation in the gate. The suite is not split into shards: that would save under a
  minute, and the 80% threshold would have to move to a merged report.
- **Evidence**: [`verification-graph.mjs`](../scripts/verification-graph.mjs),
  [`verificationSummary.test.ts`](../tests/unit/scripts/verificationSummary.test.ts) and
  [`budgetStage.test.ts`](../tests/unit/scripts/budgetStage.test.ts). With four workers on one
  computer, the coverage run went from 376 s to 219 s with the same coverage.
