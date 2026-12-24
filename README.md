# ToneForge

ToneForge is a **professional document quality review and editorial governance
platform for Microsoft Word**. It is document-centred, profile-aware and
author-controlled: one learned, editable `StyleProfile` plus its
`GovernanceProfile` envelope is resolved into one `ResolvedPolicy` per captured
document revision, and three distinct review engines — **Style** (how it is
written), **Tone** (how it sounds) and **Substance** (what it says) — explain
what deserves attention without scoring or autonomously rewriting the document.
Every applied change goes through a reviewed `ChangePlan` and the single Word
mutation path.

ToneForge is not a generic chatbot, ghostwriter, automatic rewriting service,
document-management system, legal or technical decision-maker, or external
fact-checker. "Document assurance" means an evidence-led review process, not
certification, a guarantee of correctness, or external verification of the
document's truth. Current implementation and release gates are recorded in
[`ROADMAP.md`](ROADMAP.md); the engine ownership contract is in
[`docs/three-engine-ownership.md`](docs/three-engine-ownership.md) and the
baseline coverage audit in
[`docs/three-engine-coverage-matrix.md`](docs/three-engine-coverage-matrix.md).
Tone and Combined review are built and covered by automated tests; neither has been verified in a Word host
or against a live model. See the [user guide](docs/user-guide.md).

## Current status

The canonical roadmap, implementation status, refactor mapping, sequencing, and
release gates are in [`ROADMAP.md`](ROADMAP.md). Read that file before making
planning or release decisions.

The repository contains an unreleased refactor candidate. Automated repository
verification includes 80% exercised-core coverage, source and generated-artifact
secret scans, development/production sentinel builds, production bundle budgets,
manifest, and staging checks. Credentials are excluded from ordinary state and
browser bundles; local live-provider testing uses a Node-side development broker.
The complete Word host matrix (six required host + manifest pairs covering the
add-in-only and unified manifests on Word on Windows, Word on the web Chrome,
and Word on the web Edge), production credential-custody threat model, and
release acceptance remain open. See
[`docs/project-state.md`](docs/project-state.md) for
the evidence index and [`docs/manual-verification.md`](docs/manual-verification.md)
for host results.

## Development

Node.js 26.x from [`.nvmrc`](.nvmrc) (currently `26.12.1`) and npm 12.x are
required.

```bash
npm install
npm run validate
npm run build
```

`npm run validate` checks both manifests, their JSON/XML command parity, the
published v1.30 JSON schema, and invokes the installed Microsoft
`office-addin-manifest` CLI for both manifests. JSON CLI validation is local.
XML CLI validation requires network access and sends `manifest.xml` to
Microsoft's validation gateway; CI and the release workflow keep this official
online validation. For offline work, run `npm run validate -- --offline`: it
still runs the schema/parity checks and local JSON CLI validation, skips only the
remote XML CLI check, and prints a loud warning. The CLI's `-p`
production/store flag rejects the checked-in `https://localhost:3000`
development URLs and is therefore not part of the normal local/CI validation
path.

For the terminal workflow, start the add-in and its HTTPS development server in
one command:

```bash
npm run sideload
```

[`manifest.json`](manifest.json), the canonical unified manifest, has its own
local path: `npm run sideload:json` and `npm run stop:json`. Both manifests share
the add-in Id; before switching, run the stop command for the current manifest
and close every Word window. Unified-manifest sideloading on Windows requires
Office Version 2304 / Build 16320.20000 or later and a signed-in Microsoft 365
account for `atk`: run
`npx -p @microsoft/m365agentstoolkit-cli atk auth login m365` and verify with
`npx -p @microsoft/m365agentstoolkit-cli atk auth list m365`. That sign-in
requires a Microsoft 365 work/school account; a personal Microsoft account is
not supported and there is no supported non-`atk` unified sideload route, so
unified host evidence stays pending until a work/school account is available
(see [`docs/onboarding.md`](docs/onboarding.md)). The unified
debug/sideload scripts run through [`scripts/unified-debug.mjs`](scripts/unified-debug.mjs).
For runs that register the add-in, it preflights that sign-in and the
manifest-switch rule before starting a dev server or touching the registry, and
fails non-zero with cleanup instead of the old silent 0-exit registration error.
Every start that reaches `startDebugging` rewrites a ToneForge session marker in
`%TEMP%\office-addin-debugging.json` recording `registered`, mode, and whether
this run owned the dev server, while preserving the library's
`devServer.processId` record. No-registration modes (`--no-sideload`, `--local`,
and the `start:web:json` dev-server-only mode) skip that sign-in and
manifest-switch preflight; for those sessions `stop:json` never calls
`stopDebugging` or unregisters when the ToneForge marker is present with
`registered: false`. A non-registering stop kills only a dev server that session
owned; when it reused a pre-existing server it leaves that server and its PID
record intact and keeps a non-destructive no-op marker. A non-registering
failure that kills and clears its owned PID state leaves a marker-only
`registered: false` / `owned: false` record with an empty `devServer` so a later
`stop:json` stays a safe no-op and never falls back to unregistering; failing to
write that marker is reported non-zero. Legacy temp files without a marker keep
the prior `stopDebugging` behavior, and a missing marker for a registering
session keeps that fallback. A registering session's stop calls
`stopDebugging`, which unregisters the shared production Id and stops the
recorded dev server — including a server that pre-existed or was owned by an
earlier session, because `stopDebugging` acts on the recorded PID.

On Windows, Visual Studio Code also provides the Microsoft-documented Edge
WebView2 debugger: select **Word Desktop (Edge Chromium)** for `manifest.xml`, or
**Word Desktop (Edge Chromium, Unified Manifest)** for `manifest.json`, in
**View** | **Run** and press F5. The repository includes the required
[`launch.json`](.vscode/launch.json) and [`tasks.json`](.vscode/tasks.json)
configuration. The configuration uses Visual Studio Code's built-in `msedge`
debugger with `useWebView: true`, so no extra debugger extension is required;
accept the **WebView Stop On Load** prompt to attach. See
[Microsoft's debug page](https://learn.microsoft.com/office/dev/add-ins/testing/debug-desktop-using-edge-chromium).
The F5 task runs `start:desktop` or `start:desktop:json`, which start their own
development server; skip the manual `npm run dev` command when using F5.

End each debugging session with the matching stop command (`npm run stop` or
`npm run stop:json`). Microsoft 365 Agents Toolkit is Microsoft's primary
project creation/import environment for Microsoft 365 apps and agents; it is
not a drop-in debugger for ToneForge's existing project structure. Migrating
ToneForge into that structure would require a separately approved
import/restructure project. See
[`docs/onboarding.md`](docs/onboarding.md) for the current setup and
[`plans/dependency-remediation-plan.md`](plans/dependency-remediation-plan.md)
for the future migration option.

## Verification

```bash
npm run verify
```

`npm run verify` delegates to `npm run stage:verify`, which runs the ordered
`toneforge-repository-v1` graph: typecheck, lint, format, source secret scanning,
documentation-link validation, skills validation, tests, the 80% coverage gate,
production build and artifact checks, built-artifact secret scanning, manifest
validation, deterministic release staging, and the release package check. The
separate human-evidence gate is `npm run release:check`; it remains blocked until
the Word host matrix (including the required unified-manifest evidence),
accessibility and large-document evidence, and production credential-custody
review are complete.

For an optional, test-only automated in-host smoke aid (Windows Word, dev
certificate, fixed TestServer port 4201 with no `--port` option, owned dev
server on port 3000 that fails fast if the port is already in use; not wired
into `verify` or CI and not release evidence), run `npm run host:smoke` or
`node scripts/host-smoke.mjs`; see [`docs/onboarding.md`](docs/onboarding.md).

## Architecture and privacy

Provider credentials are not stored in ordinary settings. During local
development, `.env` credentials remain in the Webpack Node process and the
browser uses a same-origin broker without an `Authorization` header. No
production browser-held credential support is claimed without an approved threat
model and deployed credential boundary.

- [`docs/architecture.md`](docs/architecture.md) documents module boundaries and
  the current data flow.
- [`docs/privacy-security.md`](docs/privacy-security.md) documents consent,
  minimization, redaction, and storage limitations.
- [`docs/decision-log.md`](docs/decision-log.md) records architectural decisions.
- [`src/analysis/consistency/README.md`](src/analysis/consistency/README.md)
  documents the cross-report consistency engine that Phase 5 delivered in place
  of the reserved Phase H seam. It is opt-in, has its own consent, and is the only
  sanctioned exception to deterministic-first (ADR-0052).
