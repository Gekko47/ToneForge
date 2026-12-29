# ToneForge — Onboarding Guide

The canonical roadmap and current status are in [`ROADMAP.md`](../ROADMAP.md).
This guide covers setup, development, verification, and troubleshooting.

## Prerequisites

- Node.js 26.x (tested with `26.12.1`) as pinned by `.nvmrc`; `package.json`
  engines requires `>=26.0.0`.
- npm 12.x or newer.
- Microsoft Word desktop or Microsoft 365 web access for host verification.
  Unified-manifest (`manifest.json`) sideload/registration additionally requires
  a Microsoft 365 work/school account; a personal Microsoft account is not
  supported for `atk auth login m365`.
- Visual Studio Code or another editor.

## Setup

```bash
npm install
Copy-Item .env.example .env
npx office-addin-dev-certs install --machine
npm run validate
npm run build
```

The `.env` file is optional for deterministic development and tests. Do not
commit it or real API keys. `OPENAI_API_KEY` is read only by the local Node-side
development broker; Webpack does not inject it into browser assets.

## Development loop

For terminal-based development, start the add-in and its HTTPS development
server in one command:

```bash
npm run sideload
```

Open a Word document and use the ToneForge task pane. The default
`office-addin-debugging` workflow targets [`manifest.xml`](../manifest.xml).
[`manifest.json`](../manifest.json) is the canonical Microsoft 365 unified
manifest and has its own local debug path:

```bash
# prerequisite: sign in once from an interactive terminal with a Microsoft 365
# work/school account (personal Microsoft accounts are not supported)
npx -p @microsoft/m365agentstoolkit-cli atk auth login m365
npx -p @microsoft/m365agentstoolkit-cli atk auth list m365

npm run sideload:json
npm run stop:json
```

`npm run start:desktop:json` is the matching desktop debug start, and
`npm run start:web:json` starts only the development server (`--no-sideload`)
through the same launcher's web dev-server-only mode. On Windows, the unified
manifest registration path registers through the Agents Toolkit CLI
(`atk install` / `atk uninstall`) invoked by `office-addin-dev-settings`, so it
requires a signed-in Microsoft 365 account and network access.
`atk auth login m365` requires a Microsoft 365 **work/school** (Entra ID)
account; a personal Microsoft account is not supported and there is no
supported non-`atk` unified sideload/install route. If no work/school account is
available, do not attempt workarounds; the unified rows stay blocked while the
add-in-only XML rows can still be collected. Official work/school-account
options are the Visual Studio Professional/Enterprise Microsoft 365 developer
benefit, the Microsoft 365 Developer Program if eligible, a Microsoft 365
business trial or purchase, or an employer/school account (a bare Entra tenant
alone lacks the needed Microsoft 365 licenses). Verify the prerequisite with
`atk auth list m365`; the launcher resolves the installed local CLI at
`node_modules/@microsoft/m365agentstoolkit-cli/cli.js` first (Windows fallback
shim: `node_modules/.bin/atk.cmd`; POSIX: `node_modules/.bin/atk`). It must
report `Your Microsoft 365 account is:` and not
``Use `atk auth login m365` ...``. A cached token can expire; re-run
`npx -p @microsoft/m365agentstoolkit-cli atk auth login m365` if the launcher
reports no usable sign-in.

The unified debug/sideload scripts (`start:desktop:json`, `sideload:json`,
`start:web:json`, `stop:json`) run through
[`scripts/unified-debug.mjs`](../scripts/unified-debug.mjs), a fail-loud
launcher/preflight. For runs that register the add-in, before starting a dev
server or touching the registry it:

- runs `atk auth list m365` non-interactively with a timeout and checks the
  locally installed `@microsoft/m365agentstoolkit-cli` (no token or account
  email is printed);
- rejects an existing registration of the production add-in Id to
  `manifest.xml` — including legacy path-keyed registry entries whose id is
  empty — with the exact `npm run stop` + close-every-Word-window instruction
  instead of clobbering it;
- on failure, exits non-zero quickly with an actionable error (not-signed-in,
  unable-to-check/network, or registration failure are distinguished) and
  mentions the npm 12 install-scripts caveat only when it is relevant.

The sign-in and manifest.xml conflict preflight is skipped for no-registration
modes: `--no-sideload`, `--local` (`sideloadAddIn` uses launch-only and never
calls `registerAddIn`), and the web dev-server-only mode (`start:web:json`,
which calls `startDebugging` with `appType: "web"` and `enableSideload: false`).
Those modes do not call `atk` and cannot clobber a manifest registration mapping
(`startDebugging` may still write other Windows dev-settings keys).

`startDebugging`/`stopDebugging` from `office-addin-debugging` are called as a
library, so exceptions propagate instead of being logged and swallowed with CLI
exit 0; on an error the launcher flushes its message and exits explicitly so a
lingering Node-debugger reconnect timer cannot keep the failed process alive.
The launcher starts and owns the Webpack dev server itself: on success it
intentionally stays running for the debug or browser session (its PID and a
ToneForge session marker recording `registered`, mode, and ownership are written
to `%TEMP%\office-addin-debugging.json`). The marker is rewritten after every
successful `startDebugging`, regardless of any pre-existing legacy or registered
marker, while preserving `devServer.processId` for the library. `npm run
stop:json` uses that marker: registering sessions call `stopDebugging`, which
unregisters/clears dev settings and stops the recorded dev server PID (even when
that server pre-existed or belonged to an earlier session). Non-registering
sessions (`start:web:json`, `--no-sideload`, `--local`) never call
`stopDebugging`, `unregisterAddIn`, or `atk` when the marker is present with
`registered: false`: an owned session stops only its recorded owned PID and
clears temp state; a session that reused a pre-existing server does not kill it,
leaves its library PID record for the owner, and keeps a non-destructive
`registered: false` / unowned no-op marker so repeated `stop:json` calls cannot
unregister the prior manifest. A marker-only session with no PID clears the
marker safely, and a legacy temp file without any marker keeps the prior
`stopDebugging` behavior; a legacy non-registering marker without an `owned`
field keeps the prior owned-PID behavior. On failure, only a dev server started
by that run is stopped and its temporary PID state is cleared after termination
succeeds; if stopping fails, the PID record is retained for retry and the
cleanup failure is reported. For a non-registering failure, after that cleanup
clears the owned PID state it writes a marker-only safe record (`registered:
false`, `mode`, `owned: false`, `devServer: {}`) so a later `stop:json` is a
safe no-op and never calls `stopDebugging`; a reused pre-existing server keeps
its unowned marker and PID record. Failure to write that safe marker, or the
non-registering success marker, is an actionable non-zero error (`marker-failed`
on the success path and a reported cleanup warning on failure paths) rather
than silent success. While an owned dev server is live from PID save through
readiness polling, `startDebugging`, and proxy verification, one-shot
SIGINT/SIGTERM handling runs that same cleanup and re-raises/exits; listeners
are removed only after all readiness checks succeed, and a pre-existing dev
server is never killed.

`office-addin-debugging` also catches packager and Node-debugger start errors
and still resolves. When `--debug-method proxy` requests a packager or Node
debugger, the launcher verifies the packager status endpoint
(`http://localhost:8081/status`) after `startDebugging`, with a bounded timeout,
and fails non-zero when it is unreachable. Installed `office-addin-debugging`
always starts its Node debugger against `localhost:8081` with no arguments, so
proxy mode rejects custom `--packager-host`/`--packager-port` values (including
npm config environment fallbacks) before starting the dev server instead of
probing a different endpoint. Blank packager host/port values from the CLI or
empty npm config environment entries normalize to the default `localhost:8081`
before they are forwarded, instead of passing an empty endpoint. Node-debugger
readiness is inferred from that same packager/proxy endpoint rather than probed
separately, so a working endpoint cannot prove the Node debugger attached. The
launcher also normalizes the manifest platform argument case-insensitively to
`desktop` or `web` before any preflight or mode decision.

That CLI is the dev-only required peer of `office-addin-dev-settings@4.0.1`
(`@microsoft/m365agentstoolkit-cli@1.1.19` with its `@microsoft/teamsfx-*`
packages) used for this registration path only; it is not an Agents Toolkit
project structure or CLI migration. Because
`office-addin-dev-settings/lib/publish.js` runs an unpinned
`npx -p @microsoft/m365agentstoolkit-cli atk ...`, the path can fetch the CLI at
runtime. **Install-script caveat (secondary troubleshooting):** npm 12 blocks
the toolkit CLI `postinstall` (`node deletePS1.js`) and the `keytar` /
`@azure/msal-node-extensions` install scripts, so the native `keytar` binding is
absent. The live diagnosis on 2026-12-18 confirmed the 401 was caused by no
signed-in Microsoft 365 account, not the install-scripts block, so treat the
scripts caveat as a secondary risk if sign-in succeeds but token persistence
still fails (`npm approve-scripts --allow-scripts-pending`); `npm run
start:desktop:json` preflight now blocks until sign-in works. That sign-in
requires a Microsoft 365 work/school account; a personal Microsoft account
cannot complete it, so unified registration/sideload is blocked on the
maintainer's personal-account limitation and is still unverified in a real Word
host so far.
Unified-manifest sideloading on Windows requires Office Version 2304 / Build
16320.20000 or later. In the installed `office-addin-dev-settings@4.0.1` the web
sideload URL generator expects `defaultSettings.sourceLocation`, which the JSON
manifest parser does not populate, so
`office-addin-debugging start manifest.json web` without `--no-sideload` fails;
`start:web:json` therefore runs the launcher's web dev-server-only mode with
`appType: "web"` and `enableSideload: false` via `--no-sideload`. Both manifests are kept in
sync by [`scripts/validate-manifest.mjs`](../scripts/validate-manifest.mjs),
which also invokes Microsoft's installed `office-addin-manifest` CLI for both
manifests. JSON CLI validation is local. XML CLI validation requires network
access and sends [`manifest.xml`](../manifest.xml) to Microsoft's validation
gateway; CI and the release workflow keep this official online validation. For
offline work, run `npm run validate -- --offline`: it still runs the
schema/parity checks and local JSON CLI validation, skips only the remote XML
CLI check, and prints a loud warning. The CLI's `-p` production/store flag
rejects the checked-in `https://localhost:3000` development URLs and is
therefore not part of the normal local/CI validation path.

**Manifest-switch rule.** [`manifest.xml`](../manifest.xml) and
[`manifest.json`](../manifest.json) share the same add-in Id. Word retains the
registered manifest until it is unregistered and Word is closed completely.
Before switching manifests, run the stop command for the current manifest and
close every Word window:

```bash
npm run stop          # current manifest is manifest.xml
npm run stop:json     # current manifest is manifest.json
# close every Word window, a background Word process keeps the registration
npm run sideload      # or npm run sideload:json
```

When the session ends, always run the matching cleanup command. Closing the
server window or Word does not reliably unregister the add-in. The unified
launcher refuses to start while the production add-in Id is still mapped to
`manifest.xml` and tells you to run `npm run stop` and close Word before
retrying; it never force-closes Word or stops a user session automatically.

### Visual Studio Code debugger (Windows/Edge WebView2)

ToneForge includes Microsoft's documented Visual Studio Code configuration for
debugging a Word add-in against the Edge WebView2 runtime, for both manifests.

Prerequisites:

1. Windows 10/11, Node.js from `.nvmrc` (currently `26.12.1`), and a Word
   installation that uses Edge WebView2.
2. Trust the localhost certificate as described in [Setup](#setup).
3. Close Word before starting the F5 session so the add-in can be registered
   cleanly.
4. For the unified manifest only, sign in to Microsoft 365 for the Agents
   Toolkit CLI and verify it before F5:
   `npx -p @microsoft/m365agentstoolkit-cli atk auth login m365` then
   `npx -p @microsoft/m365agentstoolkit-cli atk auth list m365`. That sign-in
   requires a Microsoft 365 work/school account; a personal Microsoft account is
   not supported (there is no supported non-`atk` unified route), so this
   configuration cannot complete with a personal account. If Word is currently
   registered to `manifest.xml`, first run `npm run stop` and close every Word
   window (manifest-switch rule).

The current Microsoft Learn guidance uses Visual Studio Code's built-in
`msedge` debugger with `useWebView: true`; an extra debugger extension is not
required for this configuration. Qualify the **WebView Stop On Load** prompt
against [Microsoft's debug page](https://learn.microsoft.com/office/dev/add-ins/testing/debug-desktop-using-edge-chromium).
The unified manifest configuration also needs Office Version 2304 / Build
16320.20000 or later and a signed-in Microsoft 365 work/school account for the
Agents Toolkit CLI (`atk auth list m365` must report the account; cached tokens
can expire; personal Microsoft accounts are not supported). The unified
pre-launch task now fails loudly with the exact
`npx -p @microsoft/m365agentstoolkit-cli atk auth login m365` command and the
`npm run stop` + close-Word manifest-switch instructions instead of silently
exiting 0 after an HTTP 401 registration failure.

Usage:

1. Open **View** | **Run** in Visual Studio Code.
2. Select **Word Desktop (Edge Chromium)** for
   [`manifest.xml`](../manifest.xml), or **Word Desktop (Edge Chromium, Unified
   Manifest)** for [`manifest.json`](../manifest.json).
3. Press F5. The [`Debug: Word Desktop`](../.vscode/tasks.json) task runs
   [`start:desktop`](../package.json), which uses `office-addin-debugging` to
   start the [`dev-server`](../package.json) Webpack process and sideload
   `manifest.xml`. The **Debug: Word Desktop (Unified Manifest)** task runs
   [`start:desktop:json`](../package.json) and sideloads `manifest.json`
   through [`scripts/unified-debug.mjs`](../scripts/unified-debug.mjs): its
   preflight checks the Microsoft 365 sign-in and the manifest-switch rule
   before starting the dev server or touching the registry, and exits non-zero
   (failing the pre-launch task) if it cannot proceed. Do not run `npm run dev`
   first for this workflow: both start tasks start their own development server.
4. When Word opens, accept the **WebView Stop On Load** prompt so Visual Studio
   Code can attach to the webview.
5. Set breakpoints in TypeScript or JavaScript and run the corresponding task
   pane or ribbon action.
6. End the session with Shift+F5 or **Run** | **Stop Debugging**. If Word or the
   sideload registration remains, close Word and run `npm run stop` (or
   `npm run stop:json` for the unified manifest). For a registering session,
   `npm run stop:json` unregisters the unified manifest and stops the dev server
   recorded in `%TEMP%\office-addin-debugging.json` (including a pre-existing or
   earlier-session server, because `stopDebugging` acts on the recorded PID).
   For a non-registering session (`--no-sideload`, `--local`, or
   `start:web:json`) it stops only a dev server that session owned and clears
   temporary state without unregistering; if it reused a pre-existing server it
   leaves that server and its PID record intact. On a failure the launcher has
   already stopped only the dev server it started and cleared its temporary PID
   state; a non-registering failure leaves a marker-only safe no-op marker so a
   later `stop:json` cannot unregister.

Enable Microsoft runtime logging with
`npx office-addin-dev-settings runtime-log --enable`. The
`office-addin-debugging start` command also supports `--dev-tools` (for example
`npm run start:desktop -- --dev-tools`) where the host supports it.

Microsoft documents that breakpoints inside `Office.initialize` and
`Office.onReady` are ignored. Use runtime diagnostics, Edge developer tools, or
the Troubleshooting view for initialization-time failures that cannot be
captured with an ordinary source breakpoint.

This configuration is additive: `npm run dev`, `npm run sideload`, and
`npm run stop` remain the separate terminal workflow and the supported
recovery path.

### Optional automated in-host smoke (test-only)

`npm run host:smoke` is an opt-in developer smoke aid built on Microsoft's
`office-addin-test-helpers`, `office-addin-test-server`, and
`office-addin-debugging` library APIs. It is not part of `npm run verify`, CI,
or release, and it is **not release evidence**: passing it does not satisfy
`word-host-evidence`, populate the host matrix, or close the ADR-0051 human
Word-host gate.

Prerequisites:

- Windows desktop Word.
- Trusted localhost development certificate (`npx office-addin-dev-certs install --machine`).
- Ports `3000` and `4201` free. The harness owns the Webpack dev server on
  `https://localhost:3000` (it starts `npm run dev` as a tracked child process),
  and the TestServer result channel is fixed at `https://localhost:4201`.
  If port `3000` is already served by another process, the harness fails fast
  and does **not** reuse or stop that process. There is no `--port` option; the
  page and runner both use the fixed port `4201`.
- The test-only manifest is `tests/host/manifest.smoke.xml`, with its own
  unique add-in Id and `ReadDocument` permission. Close production ToneForge and
  close every Word window before switching manifests; Word retains a registered
  manifest until it is unregistered and closed.

Run either the npm script or the script directly:

```bash
npm run host:smoke
# options: --timeout-ms 180000 [--manifest tests/host/manifest.smoke.xml]
node scripts/host-smoke.mjs --help
node scripts/host-smoke.mjs --dry-run
```

Both forms own the dev-server lifecycle: the runner starts Microsoft's
TestServer on fixed port `4201`, spawns `npm run dev` (Windows `npm.cmd` through
`cmd.exe` with no interpolated arguments and `shell: false`), waits until
`https://localhost:3000/host-smoke.html` is reachable, and then registers and
sideloads the test-only manifest through `office-addin-debugging`'s
`startDebugging` API without letting it start a second dev server. `--dry-run`
prints the owned dev server, fixed ports, launch API call, and cleanup plan
without spawning, binding a port, or launching Word. In Word, click
**Open Host Smoke** in the **ToneForge Host Smoke** ribbon group (or open the
task pane if Word shows it). The test page uses the dev-only inert
`smoke-commands.html` FunctionFile stub, pings the TestServer with a client-side
5-second timeout, waits for Office readiness, runs the existing read-only
capability probe, and posts a small non-content result (also with a 5-second
client timeout; no document text or credentials). A pass is reported only when
the server is reachable, the host is Word, `Word.run` is present, the read-only
probe confirms text capabilities, and the result timestamp is fresh relative to
the run start (not stale or future-dated). The runner exits non-zero with a
specific error on timeout, malformed/stale result, failed smoke, launch failure,
port conflict, unsupported platform, or cleanup failure. Errors are caught in
the page and sent as a failed result where the TestServer remains reachable, so
the runner reports them instead of timing out.

Cleanup is automatic on the first error or signal: the runner stops the
TestServer, terminates only the dev-server child process it spawned (Windows
tree kill), and unregisters only `tests/host/manifest.smoke.xml` through
`office-addin-dev-settings` (`disableDebugging` for that test add-in Id and
`unregisterAddIn` for its manifest path). It never calls the global
`stopDebugging` path or reads the global temp PID file, so it cannot kill an
unrelated dev server or touch production manifest registration. A second
SIGINT/SIGTERM is logged and ignored until cleanup finishes rather than
bypassing it with `process.exit`. If the process is force-killed externally,
close every Word window and unregister only the test manifest (for example
`node -e "require('office-addin-dev-settings').unregisterAddIn('tests/host/manifest.smoke.xml')"`)
before switching back to `manifest.xml`/`manifest.json`. The test page, inert
commands stub, and manifest are emitted and registered only for this harness;
the production build and release package reject them.

## AI assistant governance

`.claude/` holds the source and `.roo/` holds an exact copy. Edit the source, copy it
over, and run `npm run skills:validate`, which fails on any difference.

| Content           | Source (Claude Code)                    | Copy (Roo Code)                                                                   |
| ----------------- | --------------------------------------- | --------------------------------------------------------------------------------- |
| Always loaded     | [`CLAUDE.md`](../CLAUDE.md)             | [`zoo-rules-toneforge.md`](../.roo/rules/zoo-rules-toneforge.md)                  |
| Path-scoped rules | [`.claude/rules/`](../.claude/rules/)   | [`.roo/rules/`](../.roo/rules/), prefixed `zoo-rules-` and loaded in every prompt |
| Skills, on demand | [`.claude/skills/`](../.claude/skills/) | [`.roo/skills/`](../.roo/skills/)                                                 |

The skills are of two kinds.

| Skill                         | Covers                                                               |
| ----------------------------- | -------------------------------------------------------------------- |
| `toneforge-implement`         | The coding workflow: scope, reuse, area skill, checks, hand-over     |
| `toneforge-fix`               | Reproduce, find the cause, fix it once, prove it                     |
| `toneforge-review`            | Review a change for document safety, privacy, truth and boundaries   |
| `toneforge-close`             | Verify, record evidence and commit. Runs only when a person types it |
| `toneforge-architecture`      | Where code belongs, imports, new rules and commands                  |
| `toneforge-consistency`       | The Substance engine (C1–C10)                                        |
| `toneforge-domain-state`      | Persisted state, migrations and consent flags                        |
| `toneforge-findings-pipeline` | Findings to reviewed changes, and the gates                          |
| `toneforge-fluent9-ux`        | The pane: findings surface, states, copy and accessibility           |
| `toneforge-llm`               | Providers, roles, prompts and Review selection                       |
| `toneforge-officejs`          | Reading and writing Word                                             |
| `toneforge-style-profile`     | Learning, versioning and using a style profile                       |
| `toneforge-testing`           | Vitest, doubles and diagnosing failures                              |
| `toneforge-tone-review`       | The Tone engine (T1–T16)                                             |

[`.mcp.json`](../.mcp.json) gives Claude Code four servers: `playwright` (the pane in
Edge at 320 px), `playwright-word` (the pane inside desktop Word, as described in the
`toneforge-testing` skill), `context7` (library documentation) and `microsoft-learn`
(Office.js documentation). Claude Code asks for approval the first time. The local servers
start
through `cmd`, so they need Windows. Search text goes to the documentation services; do not
put document text or keys in it.

If you change the credential model, the apply path, the state version, or a
module boundary, update the affected skill and rule **in the same commit**.
Governance files are prose, and the validator only proves they are well-formed
and that their references resolve — it cannot tell you the claim is still true.

### Visual Studio Code debugger (Word on the web, Chrome and Edge)

[`.vscode/launch.json`](../.vscode/launch.json) also provides **Word on the Web
(Chrome)** and **Word on the Web (Edge)** for testing the add-in in Office on
the web. Mac and Word for Mac are deliberately out of scope, so there is no
Safari/WebKit configuration.

#### Why the browser is launched by Visual Studio Code

`office-addin-debugging` v7.0.1 still cannot drive a web debug session. It exposes no
`--browser` option and no remote-debugging-port option, it enables the CDP port
only for the desktop app type on Windows, and for the web app type it opens
your **default** browser without a debug port. There is therefore nothing to
attach to.

So these configurations work the other way around: Visual Studio Code launches
the browser itself with an explicit `--remote-debugging-port`, and the `url` is
the same Office Online sideload URL that `office-addin-debugging` would have
opened. That URL is assembled in the `variables` block of
[`.vscode/launch.json`](../.vscode/launch.json) from
`wdaddindevserverport`, `wdaddinmanifestfile`, `wdaddinmanifestguid`, and
`wdaddintest`, matching the query string the sideload tooling generates.
`wdaddintest=true` suppresses the Office Online consent dialogs.

The dev server is started by the `Debug: Word Web Dev Server`
[`preLaunchTask`](../.vscode/tasks.json), which runs
[`start:web`](../package.json). That script passes `--no-sideload` on purpose:
sideloading would open a second, un-debuggable browser window in your default
browser. The launch configuration is solely responsible for the browser.

#### Prerequisites

1. A Word document in Office on the web in your tenant. Web sideloading needs a
   real document URL; the sideload tooling fails with "For sideload to web, you
   need to specify a document url" without one.
2. The localhost development certificate trusted, as described in
   [Setup](#setup).
3. Sign-in completed in the dedicated browser profile. Each configuration uses
   its own `userDataDir` under `.vscode/.debug-profile/`, so the first run
   requires a separate sign-in.
4. No other session already listening on the same debug port. Chrome uses 9222
   and Edge uses 9223 so they never collide with the 9229 WebView2 port used by
   the **Word Desktop (Edge Chromium)** configurations. Run one web
   configuration at a time.

#### Usage

1. Open **View** | **Run** in Visual Studio Code.
2. Select **Word on the Web (Chrome)** or **Word on the Web (Edge)**.
3. Press F5. When prompted, paste the absolute URL of your Office on the web
   document. The URL is prompted for rather than stored, so your tenant name is
   never committed to the repository.
4. The `Debug: Word Web Dev Server` task starts the Webpack development server,
   and the browser opens to the document with the add-in registered.
5. Set breakpoints in TypeScript or JavaScript and run the corresponding task
   pane or ribbon action. Breakpoints bind to the task pane iframe once it has
   loaded.
6. End the session with Shift+F5. The dedicated browser profile is reused on
   the next run, so the sign-in is not repeated.

The `Office.initialize` and `Office.onReady` breakpoint limitation documented
for the desktop path applies here as well. Use runtime diagnostics or the host
browser developer tools for initialization-time failures.

#### Manual sideloading without the debugger

`Debug: Word Web Sideload` runs the standard
[`sideload`](../package.json) flow for the web app type and opens the document
in your default browser. Use it to confirm registration independently of the
debugger. It cannot select a browser, and it is not a debug session.

For the manual web sideload (including with a personal Microsoft account), use
**Upload My Add-in** with the add-in-only XML manifest:

1. Open Word on the web in Chrome or Edge.
2. Go to **Home** > **Add-ins** > **More Settings** > **Upload My Add-in**.
3. Select [`manifest.xml`](../manifest.xml). Personal Microsoft accounts are
   supported for this XML manifest; the tenant-document prerequisite above
   belongs to the VS Code web debug path, not **Upload My Add-in**.

### Microsoft 365 Agents Toolkit is not the current ToneForge workflow

Microsoft 365 Agents Toolkit is Microsoft's primary environment for **creating
or importing** Microsoft 365 apps, agents, and Office Add-ins. It is not a
drop-in debugger for an existing repository whose project structure, build
configuration, and manifest layout it did not create.

Do not use **View** | **Run** against the current ToneForge repository as if it
were a generated Agents Toolkit project. Microsoft documents a project
import/restructure flow for existing add-ins, including generated
`appPackage` and `src/<runtime>` folders and project-setting adjustments. That
would be a separately approved migration, not routine dependency cleanup. The
unified-manifest sideload path calls `atk install` / `atk uninstall`
indirectly through `office-addin-dev-settings`; that is a registration
mechanism, not adopting the Agents Toolkit project workflow.

The pre-upgrade ADR-0159 check inspected only direct `dependencies` and missed
the required peer; the amended record corrects that. The installed
`office-addin-dev-settings@4.0.1` declares `@microsoft/m365agentstoolkit-cli`
`^1.1.11` in `peerDependencies` with no optional marker, so `npm install` brings
in `@microsoft/m365agentstoolkit-cli@1.1.19` and its `@microsoft/teamsfx-api` /
`@microsoft/teamsfx-core` packages as dev-only peer dependencies. The
maintainer approved this dev-only registration dependency; no Agents Toolkit
package is declared in `package.json`, and no Agents Toolkit project structure
or CLI migration is adopted.

Agents Toolkit may be evaluated later in an isolated worktree through
Microsoft's **Upgrade an Existing Office Add-in** import flow. It must not
replace the current workflow until the imported project, canonical unified
manifest, build output, host matrix, and rollback have all been proven. See
[`plans/dependency-remediation-plan.md`](../plans/dependency-remediation-plan.md)
for that future option.

### Optional local live-provider test

1. Put an API key in the gitignored `.env` as `OPENAI_API_KEY=...`.
2. Set the Settings broker URL to
   `https://localhost:3000/__toneforge/llm/v1`.
3. Select OpenAI and retain the relevant explicit content-review consent.
4. Start `npm run dev`; the same-origin broker attaches the key only in the
   development-server Node process.

Do not paste the key into Settings. The broker is development-only. The
production broker/authentication architecture and formal threat model remain
open; this repository does not claim a supported production browser-held key.

### Deploying the OAuth path

**The gateway is not in this repository.** ToneForge's add-in is a client of a
broker it does not contain. What follows is the contract that client expects,
so whoever deploys the broker knows what to build. It is not a deployment guide
and not a security review.

The rule the whole design rests on: **the add-in never runs the
authorization-code exchange.** It owns no client secret, generates no PKCE
verifier, and holds no token. The browser legitimately cannot keep a secret —
anything in the bundle is in every user's browser — so the exchange, the
encryption at rest, and the refresh all belong to the broker. The add-in
receives an opaque connection reference and non-secret metadata, and stores
only that. See `src/ai/gateway/oauthState.ts` and ADR-0049/ADR-0050.

Three endpoints, all relative to the broker base URL configured in
**Settings → AI**:

| Endpoint                    | Method | Request                         | Response                    |
| --------------------------- | ------ | ------------------------------- | --------------------------- |
| `/v1/connections/authorize` | POST   | `{ provider }`                  | `{ authorizationUrl }`      |
| `/v1/connections/callback`  | POST   | `{ provider, callbackUrl }`     | opaque `ProviderConnection` |
| `/v1/connections/api-key`   | POST   | `{ provider, apiKey, baseUrl }` | opaque `ProviderConnection` |

Deployment requirements the client depends on:

1. **`authorizationUrl` is the provider's real authorization endpoint**, on the
   provider's origin. The add-in opens it; the user authenticates there.
2. **The callback lands somewhere the broker can observe**, and the broker
   completes the exchange before returning. The add-in posts the URL it
   received and receives a finished connection, never a code to redeem.
3. **`state` and `nonce` are minted, validated, and consumed server-side**, per
   attempt. A replayed callback must be rejected. This is enforced in the
   client's state machine too, but the client cannot be the only thing checking
   it.
4. **The callback origin is validated against what the broker expects.** An
   unexpected origin is refused.
5. **Refresh is the broker's job.** The add-in never holds a refresh token, so
   it cannot refresh one, and a connection the broker has revoked fails at the
   broker rather than in the browser.

Which provider supports what is fixed in
`PROVIDER_OAUTH_SUPPORT` and is a product decision, not a deployment one:

- **Anthropic — `supported`.** The OAuth path is the provider's own
  Developer/Console flow. Third-party authorization-code with PKCE, and token
  refresh behaviour in particular, are **not established by Anthropic's public
  API documentation**, so they must be confirmed with the provider before this
  value is relied on for a production deployment. Treat it as a deployment
  decision that needs provider confirmation, not as a documented capability.
- **OpenAI — `featureGated`.** Official API documentation confirms API-key and
  workload-identity authentication for ordinary model requests, not a general
  third-party end-user OAuth equivalent. It therefore uses a
  deployment-managed connection by default. Enabling user OAuth requires
  official registration _and_ a verified production flow, and is a deployment
  decision, not a user setting. A ChatGPT subscription login, an MCP connector,
  workload identity, or an API key is never relabelled as "OpenAI OAuth".
- **OpenRouter — `unsupported`.** API key through the broker, once.
- **Mock — `notApplicable`.** Offline, no authentication.

Do not build a broker that presents a feature-gated provider as a working
option. The client's `canStartOAuth` refuses it, and a UI that offers the
button anyway is the defect the gate exists to prevent.

## Verification

```bash
npm run typecheck
npm run lint
npm run format
npm run test
npm run build:check
npm run validate
npm run stage:verify
npm run verify
```

`npm run verify` delegates to `npm run stage:verify`, which runs the named
`toneforge-repository-v1` graph: typecheck → lint → format → source secret scan
→ documentation links → skills validation → tests with coverage → performance
budgets → build/artifact checks → built-secret scan → manifest validation → release staging → release
package checks. `npm run clean-install:check` is a separate reproducibility
check. The Word host matrix (six required host + manifest pairs: the add-in-only
and unified manifests each on Word on Windows, Word on the web Chrome, and Word
on the web Edge), accessibility/provider/performance evidence, and production
credential-custody review remain human evidence gates; see
[`ROADMAP.md`](../ROADMAP.md) before making a release claim.

## Troubleshooting

| Symptom                                                                                   | Likely cause                                                                                                                                                                                                                                                                                                    | Fix                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| ----------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Dev server will not start over HTTPS                                                      | Development certificate is not trusted                                                                                                                                                                                                                                                                          | Run `npx office-addin-dev-certs install --machine` and restart Word.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| Unified debug task silently ends after ~30s, or registration reports HTTP 401 with exit 0 | Previously `office-addin-debugging` caught the `atk install` registration error, logged it, and exited 0; the cause was no usable Microsoft 365 sign-in for `atk` (e.g. an expired cached token), leaving the detached Webpack dev server orphaned on port 3000. It was not a manifest or Office-version defect | The unified scripts now preflight `atk auth list m365` and fail non-zero before starting the dev server or changing the registry. Sign in with `npx -p @microsoft/m365agentstoolkit-cli atk auth login m365`, verify with `npx -p @microsoft/m365agentstoolkit-cli atk auth list m365`, then retry. If an older orphan remains, run `npm run stop:json` and close Word; when switching from `manifest.xml`, run `npm run stop` and close every Word window first. Check the install-scripts caveat only if sign-in succeeds but token persistence still fails. |
| Unified sign-in rejects a personal Microsoft account or prompts for a work/school account | `atk auth login m365` requires a Microsoft 365 work/school (Entra ID) account; a personal Microsoft account is not supported and there is no supported non-`atk` unified sideload route                                                                                                                         | Do not attempt workarounds and do not record a unified host PASS. Obtain a work/school account if the unified rows are needed (Visual Studio Pro/Enterprise Microsoft 365 developer benefit, Microsoft 365 Developer Program if eligible, Microsoft 365 business trial/purchase, or an employer/school account). The add-in-only XML rows remain collectible now with a personal account (Windows desktop `manifest.xml`; Word web via **Upload My Add-in**); see [`manual-verification.md`](manual-verification.md).                                          |
| Add-in is not in the ribbon                                                               | Manifest was not sideloaded or Office cached the old manifest                                                                                                                                                                                                                                                   | Run `npm run sideload`; if needed run `npm run stop`, close Word, and retry.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| **"This add-in is no longer available"**                                                  | Almost always the manifest, never the cache. Word refuses a manifest it will not load and says only this, so the whole ribbon disappears over one defect. Causes seen so far: a `resid` over 32 characters (ADR-0080), a `Control` with no `xsi:type` (ADR-0080), and a ribbon element id used twice (ADR-0082) | Run `npm run validate`, then read `%LOCALAPPDATA%\Temp\OfficeAddins.log.txt`, which names the element or line. Only if both are clean: `npx office-addin-cache clear`, close every Word window, `npm run sideload`.                                                                                                                                                                                                                                                                                                                                            |
| Add-in remains after closing Word                                                         | The debug session was not explicitly stopped                                                                                                                                                                                                                                                                    | Run `npm run stop`; closing Word alone does not reliably unregister the add-in.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| Blank task pane                                                                           | Office.js failed to load, the dev server is unavailable, or the task-pane HTML/bundle is stale                                                                                                                                                                                                                  | Verify `https://localhost:3000/taskpane.html`, inspect the browser/developer console, and rebuild.                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `Office` is undefined in a normal browser                                                 | Expected outside Word                                                                                                                                                                                                                                                                                           | Use the task pane inside Word; use the runtime diagnostics button for evidence.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| Capability probe reports unsupported                                                      | The host does not expose the inspected object model                                                                                                                                                                                                                                                             | Treat the result as truthful; use the documented safe no-op/fallback.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| TypeScript errors mention `Office`                                                        | Local Office declarations are missing or not included                                                                                                                                                                                                                                                           | Confirm `src/types/office.d.ts` and `tsconfig.json`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| Tests emit warnings                                                                       | Tests intentionally exercise refusal, stale, retry, and redaction paths                                                                                                                                                                                                                                         | Review the warning and test assertion; do not suppress operational guard evidence globally.                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |

### "This add-in is no longer available"

This dialog is Word reporting that a manifest it was asked to register is not
usable. It names neither the file nor the field, so it reads like a sideloading
procedure fault when it is usually a manifest fault. The two have different
remedies and the wrong one costs an afternoon.

**1. Check the manifest, not the cache.** Two defects in
[`manifest.xml`](../manifest.xml) have each produced this exact dialog, and
neither was visible to any check in the repository at the time:

- a `resid` or resource `id` longer than **32 characters** — commit `c240784`
  produced `ToneForge.DeterministicReviewGroupLabel` at 39;
- a `<Control>` with no `xsi:type` — commit `8a4878f` added a context-menu
  control without it, and `xsi:type` is required (`Button`, `Menu`, or
  `MobileButton`).

`npm run validate` now checks both. The second is worth understanding on its
own: Word does not fail the one bad control, it fails to parse the manifest and
refuses the **entire** add-in. A fault introduced to add a context-menu entry
removed the whole ribbon, and the only symptom was a control that went missing.

**2. Read Word's own log.** It names the line, which the dialog never does:

```
type "%LOCALAPPDATA%\Temp\OfficeAddins.log.txt"
```

```
Unexpected  Manifest  Add-in manifest parsing encountered an unexpected child
                         node, Line=266, CharPosition=16
```

Runtime logging is enabled by the `RuntimeLogging` value under
`HKCU\Software\Microsoft\Office\16.0\WEF\Developer`. Enable it with
`npx office-addin-dev-settings runtime-log --enable` (or disable it with
`--disable`) instead of editing the registry by hand. This is the step that
turns a guess into a specific line, and it is what identified the missing
`xsi:type` after the resource-id fix alone had not restored the add-in.

**3. Only then clear the cache.** Once `npm run validate` passes and the log is
clean, a stale registration is the remaining explanation:

```bash
npx office-addin-cache clear
npm run stop
# close every Word window — a background Word process holds the registration
npm run sideload
```

## Project layout

See [`docs/architecture.md`](architecture.md) for module boundaries and the
current data flow. Tests mirror `src/` under `tests/`.

## Stage protocol

1. Read the applicable stage file and the canonical roadmap.
2. Load only the relevant skill.
3. Inspect the current implementation before modifying it.
4. Implement only the agreed scope.
5. Run targeted tests and the ordered verification chain.
6. Record architectural decisions in [`docs/decision-log.md`](decision-log.md).
7. Update the evidence index in [`docs/project-state.md`](project-state.md) and
   the authoritative status in [`ROADMAP.md`](../ROADMAP.md).
8. Commit only after the applicable gate passes.
