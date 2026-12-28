# ToneForge — Privacy & Security

The canonical implementation status and release gates are in
[`ROADMAP.md`](../ROADMAP.md). This document describes the current privacy and
security posture and known limitations.

## Data handling

- **Credentials**: API keys are not ordinary settings, the Settings form never
  persists one (no field in `LlmSettingsDraft` or `ProviderConnection` can hold
  a key), and keys are not compiled into Webpack browser assets. State v18 (the
  v16 migration and later) removes legacy `openAiApiKey` values and purges older
  storage records while preserving user consent; retained profile snapshots are
  hash-verified deltas against one base profile per record and still contain no
  credential field. Settings includes a clear-legacy-credential action that
  selects the offline mock provider.
- **Development gateway**: the local Webpack HTTPS server exposes
  `/__toneforge/gateway/v1/*` routes only during `npm run dev`. The Node
  process reads `.env`; the browser bundle receives no key or full environment
  object. The gateway requires a same-origin loopback request (Host and Origin
  matching, including port and the HTTPS scheme) or a session nonce; an Origin-less loopback GET is
  the same-origin simple-GET case, while any different loopback origin needs the
  nonce. It accepts only `application/json`, validates the bounded chat-completion
  schema, and does not log prompts, document text, request/response bodies, or
  authorization headers. The development gateway holds a deployment-managed
  credential in memory for that route; no user API key is required there.
- **Transient user keys**: OpenRouter, OpenAI and Claude each take a key the user
  holds (ADR-0050, ADR-0205). `ProviderConnectionSettings.tsx`, mounted from the LLM
  Settings page through `RoleConnectionCard.tsx`, holds the key in component
  state only, submits it once over the loopback same-origin (or session-nonce)
  channel, and drops it when that request settles —
  success or failure. The local development gateway holds the key in memory
  only; only the opaque connection reference is persisted, and
  `LlmSettingsDraft` has no field that could retain the key. This remains a
  development arrangement; production custody is a Phase 6 release decision.
- **Production custody**: this repository does not claim an approved production
  browser-credential model. A deployed gateway, identity model, and
  formal threat model remain release decisions; unsupported production live-AI
  use must stay disabled rather than falling back to a browser-held key.
- **Dual-role LLM bindings**: the `llmRoleBindings` persisted in state v15
  contain only opaque connection identifiers (`connectionId`), model names
  (`selectedModel`) and, for OpenRouter, the short name of the one company allowed to
  run the model (`modelHost`, ADR-0196). With a company chosen, a request names it and
  allows no other; without one, OpenRouter chooses who receives the text. No credential, token, or key material is stored. A
  reflection test (`assertRoleSchemasAreSecretFree` in
  `src/core/domain/LlmRole.ts`) enforces this at the schema level — any new
  string field that is not in the known-safe set causes the test to fail.
- **Document text**: read locally for deterministic analysis. It is sent to an
  LLM only after the user explicitly enables the corresponding feature consent
  and, for Tone, a fresh per-run confirmation.
- **Review consents**: four independent flags gate model egress —
  `semanticOptIn` for Selected-text review, `consistencyReviewConsent` for
  Substance (cross-report consistency), `toneReviewConsent` for Tone, and
  `earlierReviewConsent` for comparing opinions with an earlier report (ADR-0203). All
  default to `false`, none is derived from another, and disabling one never
  enables another (introduced in state v16, preserved since). The retired
  spot and full-document consent flags are migration-only (ADR-0055).
- **Consent record**: every grant and revoke writes the latest
  `{ action, at, via }` for that feature into `aiConsentRecord` (`via` is
  `"settings"` or `"run-panel"`). It is metadata only, holds no document text,
  and is never a gate — the boolean flags remain the gates. Settings shows the
  record line and takes the permission back, but does not grant one (ADR-0209), so an inline grant is always visible; a flag
  granted before the record existed reads "Allowed (date not recorded)".
  `grantFeatureConsent` and `revokeFeatureConsent` in
  `src/taskpane/settings/aiConsentActions.ts` are the single writers, and
  revoking clears registered in-memory work for that feature (ADR-0163).
- **One AI run panel (Substance)**: the page gathers `consistencyReviewConsent`
  inline through the one consent writer (`via: "run-panel"`) and shows
  "Allowed on 19 Dec 2026 · Manage in Settings" (or "Allowed (date not
  recorded)"), so an inline grant is never invisible. Reading the document to
  size the Send label is local and sends nothing; the affirmative Send action is
  the only caller of `mintRunConfirmation`, and the request derives
  `allowUnredacted` from that confirmation, so no UI path can start a run whose
  extraction is skipped. No checkbox remains and no UI copy says "unredacted".
  Revoking consent mid-run aborts it, clears the captured document text and
  pending result, and names **AI providers and features** in the visible notice.
- **Telemetry**: disabled by default. No analytics endpoint is configured.

## Three-engine data flow ( ADR-0160, ADR-0163, ADR-0165, ADR-0168)

All rows describe code in this repository; none has been verified in a Word
host or against a live model. The three engines remain separate reports and
each has its own persisted feature flag; no flag implies another.

| Engine / path                           | What can cross to a provider                                                                                                                                                                                                                                                                                                | Gates and safeguards                                                                                                                                                                                                                                                                                                                                                       | What is kept                                                                                                                                                                                                                                                                                                                          |
| --------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Style** (deterministic, existing)     | Nothing. The document is read locally for rules and formatting checks. Footnotes are read only if you switch that on. The dates and sums shown under Substance are worked out here too, and also send nothing (ADR-0187), as is the part of Tone marked "Found on this computer" (ADR-0188).                                | No provider call; deterministic purity boundaries.                                                                                                                                                                                                                                                                                                                         | Local findings and coverage in the pane; no credential or document text in logs.                                                                                                                                                                                                                                                      |
| **Tone** (advisory)                     | Eligible document text, segmented and batched, for stage-1 profile and bounded adjudication.                                                                                                                                                                                                                                | Persisted `toneReviewConsent === true` **and** a transient per-run confirmation (`allowUnredacted: true`) minted only by Send (or Ask inside the replacement panel); every prompt builder throws unless `includeRawText: true`; responses Zod-validated; calls bounded by caps and abort-aware; session caches in memory only, keyed by text hash/versions/provider/model. | `ToneReport` and review items in the workspace session only; captured revision and profile/governance provenance; no document text or model output persisted or logged; caches cleared on consent revoke, document switch and disposal.                                                                                               |
| **Substance** (C1–C10, existing)        | Claim-extraction batches and bounded adjudication prompts for the reviewed document snapshot. Also its sentences, in requests that ask how questions, opinions, reasons and assumptions relate (ADR-0189). Explanatory footnotes and endnotes only when the note check is on as well, and then the run panel says how many. | Persisted `consistencyReviewConsent === true` **and** the per-run confirmation; extraction is never reached from the typing path or an observer; coverage records sampling, exclusions and skipped work; prompts validate with Zod; provider errors name only a check id and error name.                                                                                   | Report in the pane session; no credential persisted or logged. The session extraction cache (validated batch responses keyed by a hash of batch text plus prompt/schema version, provider and model) is bounded in memory only, never persisted or logged, and cleared on consent revoke, document switch, cancellation and disposal. |
| **Earlier report** (ADR-0190, ADR-0203) | Opinions from the earlier file and from this report that their words do not settle, two at a time, to the decision model only. The comparison itself sends nothing.                                                                                                                                                         | Persisted `earlierReviewConsent === true` **and** a Send for each comparison, both read again at Send; the builder throws unless `includeRawText: true`.                                                                                                                                                                                                                   | In memory only, beside the earlier file; dropped with it, on an edit, and on consent revoke.                                                                                                                                                                                                                                          |
| **Combined review** (Full review)       | Nothing directly: one Send coordinates the ticked engines on one captured document revision.                                                                                                                                                                                                                                | One confirmation lists the selected engines; each selected AI engine still requires its own persisted flag granted inline and its own prompt gate; engine failures are isolated; no flattened score or certificate.                                                                                                                                                        | Separate per-engine reports, coverage and related links; one `AnalysisContext`/revision and one `ResolvedPolicy` with bound provenance.                                                                                                                                                                                               |
| **Consent record** (metadata)           | Nothing.                                                                                                                                                                                                                                                                                                                    | Every grant and revoke records `{feature, action, at, via}` where `via` is `"settings"` or `"run-panel"`; the record is **never a gate** — the boolean flags remain the gates — and holds no document text.                                                                                                                                                                | Shown in Settings (for example "Tone review — allowed from the Review panel on 19 Dec 2026"), so an inline grant is never invisible; flags granted before the record existed read "Allowed (date not recorded)".                                                                                                                      |
| **Re-check session grant**              | Text of the same document, to the same provider and model as the last Send, when the author presses Re-check.                                                                                                                                                                                                               | A Send grants re-checks of that document, provider and model. Nothing runs unless pressed. The grant ends on consent revoke, a change of document, provider or model, pane close, or **Stop AI re-checks**; after that, Send is needed again.                                                                                                                              | In memory only; never persisted or logged.                                                                                                                                                                                                                                                                                            |

UI copy never uses the word "unredacted"; the technical field name remains
`allowUnredacted` to avoid a state migration. Preflight makes no provider call
and sends no text.

## Prompt safety

- Prompt builders require `includeRawText: true` and fail closed without it.
- Review requests are Zod-validated before provider use.
- Provider responses are parsed as JSON and validated against structured review
  schemas.
- Out-of-range, invented-text, malformed, and protected-content responses fail
  closed.
- Deterministic governance works without an AI provider.

## Logging and redaction

- `src/shared/utils/logger.ts` recursively removes credential fields, prompt
  and document-content fields, and secret-shaped strings from diagnostic context.
- The OpenAI adapter uses the same redaction contract and logs provider failure
  type rather than untrusted error text.
- Runtime troubleshooting displays allow-listed host capability and runtime
  booleans; it does not display credentials, prompts, or document text.
- Logs should contain operation metadata, hashes, statuses, and error types, not
  raw document text. Review the logger call sites when adding an operation.

## Storage and manifest

- `Office.roamingSettings` is used when available; localStorage is the fallback.
  Neither store is a credential vault.
- Persistence is best-effort: failures in either `localStorage` or Office
  `roamingSettings` are logged via `logger` and never thrown; the asynchronous
  `saveAsync` write is awaited best-effort.
- Both stores are written when available, legacy v1-v4 keys are read through
  the v5 migration path, and those legacy records are removed after migration.
- `manifest.json` v1.30 is the canonical execute-function manifest;
  `manifest.xml` is an intentional `ShowTaskpane` navigation fallback. The
  validator checks shared command IDs, labels, and task-pane destinations while
  preserving the action-mechanism difference. Live sideload of both remains an
  external host gate.
- The production build emits content-hashed bundles through
  [`webpack.prod.js`](../webpack.prod.js). Development and production sentinel
  builds scan every generated artifact and fail on secret-shaped values.
- `npm run secrets:scan` scans committed source/config extensions only. The
  gitignored local `.env` and runtime `*.log` files are deliberately out of
  scope so a developer's real local configuration or logs never fail the scan
  and are never committed.

## Safety boundaries

- [`revisionAdapter.ts`](../src/word/revisionAdapter.ts) is the only mutation
  path.
- The orchestrator re-hashes before apply and refuses unresolved conflicts.
- Protected nodes and preservation literals are rejected before application.
- Coverage gaps block full-document review/export paths.

## Cross-report consistency review (Phase 5)

The consistency engine is the widest data-egress surface in the product and is
governed separately from every other review.

**Two consents, neither of which implies the other.** `semanticOptIn` gates the
semantic review and `consistencyReviewConsent` gates the cross-report consistency
engine alone. Each defaults to `false`, and `normalizeSettings` re-derives every
consent flag from a strict boolean so a persisted `"yes"` or `1` reads as a
refusal rather than as permission. `consistencyReviewConsent` was introduced at
state v9 (migrated to `false`, never derived), and the retired spot and
full-document consent flags are migration-only (ADR-0055). A user who agreed to
send a selection has not agreed to send a whole document to be compared against
itself.

**One consent governs the one feature that needs it.** Per ADR-0055 the task pane
now presents a single AI Review, the cross-report consistency check, so
`consistencyReviewConsent` is the only consent it depends on. `spotReviewConsent` and
`fullDocumentReviewConsent` no longer have a Settings toggle, and their entry points
are retired, so nothing in the shipped pane can read them. Both retired keys are
**dropped on read**: they are absent from `StateSchema`, the defaults, and the
migrations, and `normalizeSettings` rebuilds settings from an explicit allowlist.
Existing state still loads unchanged — an unknown stored settings key is ignored,
not rejected — and no state version bump is required. Their removal from the UI
relaxes nothing: a consent that no control can read cannot be granted by it.

**Diagnostics are no longer fully redacted, and this is deliberate.** `errorName`,
`errorCode`, and `errorMessage` are exempt from the content-redaction rule so a Word
host failure is diagnosable; a blanket `/error/i` rule previously turned every
failure into `[REDACTED_CONTENT]`. Those three fields still pass through credential
redaction and are capped at 200 characters, so a message that embeds a paragraph is
truncated rather than logged. Every other key — including the bare `error` key, and
every document, prompt, evidence, and text field — is unchanged. See ADR-0056.

**What leaves the add-in.** When a consistency review runs, the whole document's
text (only after the per-run unredacted opt-out), and nothing else. Not the
profile, not the governance policy, not the model catalog, not a credential. The
engine reuses the already-configured provider and model and has no provider
picker of its own.

**What never leaves.** No credential, in any code path. Consistency findings
carry document text in their evidence, so they are subject to the same redaction
rules as any other finding; `logger` and `OpenAiAdapter.redact` continue to apply
and the engine logs only a check id and an error name on failure.

**What the engine will not do without being asked.** It is never invoked from
the typing path, the document observer, or any incremental scan. The entry point
is a button, and the preflight is shown before anything is sent.

**Cost proportionality and what runs.** Retrieval is indexed, not windowed: a
subject contributes at most 400 claims by default (a request may set up to
2000); the rest are counted as `blockOverflowSkipped` and the run reports partial
coverage. No class-level redaction of names, amounts, dates, or quotes is
implemented for consistency extraction. Without a configured provider, or
without the per-run unredacted opt-out, extraction does not run, nothing is sent,
the report carries the blocker, and `usedModel: false` — the engine does not
claim comparisons ran on text it never extracted. No review session is persisted
in production: the encrypted store and TTL wipe classes exist in the repository
but are not wired into the page, and no wrapped-key or device-key lifecycle is
implemented.

## What Semantic Review sends, and what it keeps

The semantic review is the only surface that sends the user's own prose to a
provider, so it is worth stating exactly what crosses the boundary and exactly
what does not.

**Sent, in one request:** the text the user selected, and the semantic profile it
is measured against. Nothing else. **Not sent:** the rest of the document, the
document's name or id, the findings from any earlier scan, the governance policy,
or the review's own outcome history.

Three boundaries are enforced in code rather than in prose:

1. **Explicit selection.** The selection is read only when the user presses
   _Use current selection_, or arrives from the context menu — a local Word call
   that sends nothing. No poller watches the document or the selection.
2. **Explicit opt-in, and only for this feature.** `semanticOptIn` governs the
   semantic review and nothing else; it is re-derived from a strict boolean on every
   load, so a stored `"yes"` cannot read as permission. The consistency review has
   its own separate consent, and neither implies the other.
3. **A size cap, stated above the limit.** A review is refused above
   `MAX_REVIEW_SELECTION_CHARS` rather than truncated, because a review of the
   first 20 000 characters of a passage is not a review of the passage.

**What is kept locally, and what is not.** The sample used to learn a style is
**never stored**. What is stored is metadata: its source, its word and sentence
count, when it was captured, and a hash that lets two samples be compared without
keeping either. The review's outcome log carries a session id, the profile id and
revision, the outcome, the time, whether the local check passed, and the selection's
word count — and, since the P1 review, **no document identity at all**, so it is not
a durable record of which document a user ran a model against. A test reflects over
both schemas, mirroring the `ProviderConnection` credential test, so a future field
cannot quietly reintroduce either.

**Where the check runs.** The preservation check that decides whether a revision may
be written is local and deterministic: it compares protected facts and qualifiers in
the original against the proposed revision, on this machine, before any write. Its
report is shown to the user, and its `surface` values must never be logged — the
reason `redactSensitiveText` strips document-content fields from log context.

**What a refusal looks like.** Every refusal names the control that resolves it
(ADR-0069). A permission you have not granted, a provider that is not configured, a
profile that does not exist, a selection that is too long, and a revision the local
check protects are five different sentences with five different remedies, and
Troubleshooting carries all five. None of them is a discovered host exception.

**Test-only host smoke payload.** The opt-in `npm run host:smoke` harness
(ADR-0159 Phase 4) posts a small result from a test-only page to a localhost-only
Microsoft `TestServer` at the fixed `https://localhost:4201` port (no `--port`
override; the page and runner share the same fixed port). The payload carries a
harness/version marker, status, host name/version/platform, eight boolean
capability flags, a TestServer-reachable flag, an error message, and a timestamp;
it never contains document text, selection content, or credentials. A passed
result is accepted only when reachability and the required text capability flags
are true and the timestamp is fresh relative to the run start (stale and
future-dated results are rejected). The page and inert `smoke-commands.html`
FunctionFile stub are emitted only by the development webpack config and the
unique test manifest is not packaged in release artifacts; the production
taskpane and commands bundles carry no test hooks, and the build artifact and
release package checks reject `host-smoke.*` and `smoke-commands.*` artifacts.

## Dependency advisory audit — 2026-12-17

`npm audit --json` reports **42 vulnerabilities**: **24 moderate, 11 high, 7
critical** (0 low, 0 info). `npm audit --omit=dev` reports **1 high** finding, so
41 findings are reachable only through development dependencies. Phase 4 of
ADR-0159 (2026-12-18) added `office-addin-test-helpers@^3.0.1` and
`office-addin-test-server@^3.0.1` as devDependencies; the measured audit result
was **unchanged** at 42 (24 moderate, 11 high, 7 critical; still 1 high
production finding, `zod`). The classification below is by **whether the package
reaches the shipped add-in bundle**, because severity alone does not say whether
a user is exposed.
[`webpack.common.js`](../webpack.common.js) bundles only `src/`, so a package
that no module under `src/` imports cannot appear in `dist/`.

### Reaches the shipped bundle

| Package | Version | Severity | Advisory                                                                                              | Assessment                                                                                                                                                                                                   |
| ------- | ------- | -------- | ----------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `zod`   | 3.25.76 | high     | [GHSA-mrhx-c7xc-m3w5](https://github.com/advisories/GHSA-mrhx-c7xc-m3w5) (advisory 1243066, CVSS 7.5) | Memory exhaustion when validating oversized constrained collections (`<4.6.6`). `zod` is a direct runtime dependency and validates boundary data; the fix is the major `zod@4.6.7` upgrade, outside Phase 1. |

`uuid@14.0.2` is no longer flagged; the remaining `uuid` advisory is on a
dev-only transitive `uuid@8.3.2` under `sockjs`.

### Does not reach the shipped bundle

| Group                                        | Packages                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | Severity                 |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------ |
| Test runner                                  | `vitest`, `@vitest/coverage-v8`, `@vitest/mocker`, `vite`, `vite-node`, `tinypool`, `test-exclude`                                                                                                                                                                                                                                                                                                                                                                                                                  | critical, moderate       |
| Office / sideload / unified-manifest tooling | `office-addin-debugging@7.0.1`, `office-addin-dev-settings@4.0.1`, `office-addin-manifest@3.0.1`, `office-addin-dev-certs@3.0.1`, `office-addin-test-helpers@3.0.1`, `office-addin-test-server@3.0.1`, required peer `@microsoft/m365agentstoolkit-cli@1.1.19`, `@microsoft/teamsfx-api@0.24.4`, `@microsoft/teamsfx-core@3.1.5`, `@azure/msal-node@6.0.1`, `@azure/msal-node-extensions@1.5.32`, `keytar@7.9.0`, `node-forge`, `tar`, `body-parser`, `qs`, `uuid`, `adm-zip`, `tmp`, and other transitive packages | high, moderate, low      |
| Development server / build tooling           | `webpack-dev-server`, `sockjs`, `websocket-driver`, `esbuild`, `http-proxy-middleware`, `launch-editor`, `html-webpack-plugin`, `terser`, `source-map-js`                                                                                                                                                                                                                                                                                                                                                           | critical, high, moderate |
| Lint / test tooling                          | `eslint`, `@typescript-eslint/*`, `minimatch`, `glob`, `semver`, `fast-uri`, `shell-quote`, `ws`                                                                                                                                                                                                                                                                                                                                                                                                                    | critical, high, moderate |

These execute on a developer's machine during `npm run sideload`, `npm run dev`,
or `npm test`. They are not installed on an end user's machine and are not in
`dist/`. Their residual risk is to the developer and to CI, not to a user of the
add-in. The `esbuild` and `vite` dev-server advisories in particular describe a
local development server accepting requests it should not; that server is bound
to `localhost` and is not part of any shipped artifact.

The installed Office testing-toolkit chain is
`office-addin-debugging@7.0.1`, `office-addin-dev-settings@4.0.1`,
`office-addin-manifest@3.0.1`, and `office-addin-dev-certs@3.0.1`. The
`dev-settings` package declares `@microsoft/m365agentstoolkit-cli@^1.1.11` as a
required peer dependency (no `peerDependenciesMeta` optional marker), resolved
here to `@microsoft/m365agentstoolkit-cli@1.1.19` with
`@microsoft/teamsfx-api@0.24.4` and `@microsoft/teamsfx-core@3.1.5`; the lockfile
marks that closure dev + peer. The high `@azure/msal-node` advisory 1243111
([GHSA-xcx6-jx8p-x3h5](https://github.com/advisories/GHSA-xcx6-jx8p-x3h5), range
`>=5.0.0-beta.0 <7.1.0`) is reached through `@azure/msal-node@6.0.1` under the
toolkit CLI, and propagates as the high finding on
`@microsoft/m365agentstoolkit-cli@1.1.19`. A second `@azure/msal-node@7.2.4`
instance nested under `@azure/identity` is outside the advisory range.
`office-addin-dev-settings/lib/publish.js` invokes
`npx -p @microsoft/m365agentstoolkit-cli atk install/uninstall` without a
version pin, so the unified-manifest registration path can fetch the latest CLI
at runtime rather than the installed `1.1.19`.

**Blocked install scripts (npm 12.0.2).**
`npm approve-scripts --allow-scripts-pending` reports four packages whose
install scripts are blocked by npm's allow-scripts policy:
`@azure/msal-node-extensions@1.5.32` (`install: exit 0`),
`@microsoft/m365agentstoolkit-cli@1.1.19` (`postinstall: node deletePS1.js`),
`keytar@7.9.0` (`install: node-gyp rebuild`), and `esbuild@0.21.5`
(`postinstall: node install.js`). The native `keytar` binding was not built
(`build/Release/keytar.node` is absent), and loading
`@azure/msal-node-extensions` fails with
`Cannot find module '../build/Release/keytar.node'`. The toolkit CLI's
postinstall did not run. `atk install/uninstall` has not been exercised and may
fail or degrade; `npm run sideload:json` is unverified in a host so far. Unified
sideload also requires a Microsoft 365 work/school account for `atk auth login
m365`; a personal Microsoft account is not supported and there is no supported
non-`atk` route (ADR-0159 2026-12-18 amendment). No real-host claim is made.

### Decision

The Phase 1 testing-toolkit review changes no additional dependency versions
beyond the Office testing-toolkit upgrade already recorded above and in
ADR-0159. `zod` remains at `3.25.76`; its fix is the major `zod@4.6.7` upgrade,
recorded as remaining remediation rather than applied here. All Office
testing-toolkit findings are dev-only and do not ship in `dist/`. The toolkit
upgrade was approved by the maintainer with the required Agents Toolkit CLI
peer accepted as a dev-only registration dependency (ADR-0159).
`office-addin-mock@4.0.1` does not call `office-addin-usage-data` at runtime,
and the installed `office-addin-usage-data@3.0.1` is a no-op compatibility stub
whose reporting is removed, so the test mock emits no telemetry.

**This is a deferral, not a clearance.** Before release, the `zod` advisory and
the remaining dev-only audit findings should be addressed through separately
tested upgrades, and the sideload tooling should be re-audited when Microsoft
publishes fixed lines or removes the required Agents Toolkit peer.

## Open work

- Complete the formal credential-custody threat model and approve the production
  broker/authentication architecture. Repository tests do not close that
  product/security decision.
- Complete live browser and host-specific data-flow verification; no live
  browser credential experiment is claimed by this change.
- Complete the host matrix and release acceptance checklist in
  [`ROADMAP.md`](../ROADMAP.md).
- Address the `zod@3.25.76` high advisory (major `zod@4.6.7` migration) and the
  remaining dev-only audit findings before any Phase 6 work begins.

## Which model receives the text (ADR-0199)

Substance sends the report to the first model. If a second model is set, it also receives sentences or quotations from
the report. If the second model is a decision model, Tone sends the text to it and not to the first. The line beside
**Send** names every model that will receive text. Each review still needs its own permission.

## Tone session grant and cache (Batch 43)

A Tone **Send** grants **Re-check** for the same document, provider and model. Re-check runs only when pressed,
and sends only passages whose text changed; unchanged passages are answered from an in-memory cache. The grant,
the cache and the results are cleared when Tone consent is withdrawn. The author's replacement wording is never
sent, stored or logged.

## Closing the pane (ADR-0193)

The pane and the ribbon commands share one page, which Word keeps running until the document closes. So closing the pane
hides it; it does not unload it. On closing, ToneForge stops watching the document, drops an earlier report and ends the
re-check grant. Findings and decisions stay in memory, so they are there when the pane is opened again. **A review that
was already confirmed carries on**, within what was confirmed, until it finishes or the document closes. Collapsing the
pane to Word's side strip sends no event, so nothing is dropped then.

## An earlier report (SB-22, ADR-0190)

The author can choose one Word file to compare with the open document. It is unpacked and read in the task pane, with no
library and no network. Its text and name are held in memory by one hook (`useEarlierReport.ts`), and dropped on **Remove**,
when another file is chosen, and when the pane is closed or another add-in's pane takes its place. Neither is stored, logged, put in the review log or given to a
provider. The size of the file, and of what it unpacks to, is limited. `reportSheets.test.tsx` checks storage, logs and
requests. The choice of rules for the requirements checklist is stored; what the checklist finds is not.

## Substance re-check and decision cache (Batch 52)

After an edit, a Substance item is re-checked by comparing its two quoted statements with the live document. This
is local and sends nothing. **Re-check with AI** appears only when a statement was edited or removed. It runs
within the grant of the last **Send** for the same document, provider and model; otherwise it asks for Send.
Model answers for unchanged statement pairs are reused from memory, keyed by a hash of the statements, questions,
prompt version, provider and model. That cache is never persisted or logged, and is cleared on consent revoke,
document switch and disposal.

The answers about questions, reasons and assumptions (ADR-0189) are kept in the same cache under the same rules. Their
re-check only looks for the quoted words in the document. The note switch is read again when Send is pressed, so
notes are not sent after it has been turned off.
