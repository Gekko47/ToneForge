# ToneForge — Manual Word Verification (Stage 27)

The canonical release status and open gate list are in
[`ROADMAP.md`](../ROADMAP.md). This file is the evidence record for real Word
hosts; it is not a replacement plan.

**Current evidence status: PARTIAL.** Desktop Word with the add-in-only manifest
(`manifest.xml`) has recorded the Stage 01 probe, the Stage 18 text-mutation
smoke, and one end-to-end semantic revision apply (2026-10-16). The unified
manifest (`manifest.json`) is required evidence alongside the add-in-only
manifest for Word on Windows, Word on the web (Chrome), and Word on the web
(Edge); no unified-manifest evidence has been recorded yet. The web add-in-only
paths, Mac (out of scope), and the newer Phase C/E host paths remain open. The
release gate requires all six host + manifest pairs (3 hosts × 2 manifests) to
record Sideload, Task pane, and Probe as PASS.

## Evidence rules

- Record the host product, version, browser/engine, build, and date.
- Record the manifest variant for every row: **Add-in only (manifest.xml)** or
  **Unified (manifest.json)**.
- Record the exact capability result and any exception.
- Mark unsupported behavior explicitly; do not infer it from unit tests.
- Use a fresh disposable document for mutation checks.
- A PASS for a text path does not close break, style, list, protection,
  navigation, ribbon, context-menu, or observer gates.

## Local debugging workflow

ToneForge supports two equivalent local Word debugging entry points, for both
[`manifest.xml`](../manifest.xml) and the unified
[`manifest.json`](../manifest.json):

1. **Visual Studio Code / Edge WebView2:** select **Word Desktop (Edge
   Chromium)** for `manifest.xml`, or **Word Desktop (Edge Chromium, Unified
   Manifest)** for `manifest.json`, in **View** | **Run** and press F5. The
   tracked [`launch.json`](../.vscode/launch.json) and
   [`tasks.json`](../.vscode/tasks.json) start the Webpack server, sideload the
   manifest, open Word, and attach Visual Studio Code's built-in `msedge`
   debugger with `useWebView: true`. An extra debugger extension is not required
   for this configuration; follow [Microsoft's debug page](https://learn.microsoft.com/office/dev/add-ins/testing/debug-desktop-using-edge-chromium)
   and accept the **WebView Stop On Load** prompt to attach. The unified-manifest
   path requires Office Version 2304 / Build 16320.20000 or later **and** a
   signed-in Microsoft 365 account for the Agents Toolkit CLI.
2. **Terminal workflow:** the `office-addin-debugging` commands.

```text
npm run dev
npm run sideload        # manifest.xml
npm run sideload:json   # manifest.json (unified manifest)
npm run stop            # manifest.xml
npm run stop:json       # manifest.json (unified manifest)
```

**Unified-manifest prerequisite (2026-12-18 live diagnosis).** Before the
unified debug/sideload path can register, sign in once from an interactive
terminal and verify the account:

```text
npx -p @microsoft/m365agentstoolkit-cli atk auth login m365
npx -p @microsoft/m365agentstoolkit-cli atk auth list m365
```

The second command must report `Your Microsoft 365 account is:`; a cached token
can expire (the 2026-12-18 diagnosis found an expired cached MOS3 token and
`atk 1.1.19` printing ``Use `atk auth login m365` to log in to Microsoft 365
account.``). Do not record a host PASS from sign-in alone, and do not attempt an
interactive sign-in during automated verification.

`start:desktop:json`, `sideload:json`, `start:web:json`, and `stop:json` are
wired through [`scripts/unified-debug.mjs`](../scripts/unified-debug.mjs). For
runs that register the add-in, its preflight runs `atk auth list m365`
non-interactively (with a timeout, resolving the locally installed
`@microsoft/m365agentstoolkit-cli/cli.js` first, then the Windows
`node_modules/.bin/atk.cmd` or POSIX `node_modules/.bin/atk` shim) before
starting a dev server or touching the registry. On failure it exits non-zero
quickly with an actionable error distinguishing not-signed-in,
unable-to-check/network, and registration failure; it prints no token or
account email. The launcher also refuses to clobber an existing `manifest.xml`
registration for the production add-in Id — including legacy path-keyed
registry entries reported with an empty id by reading the registered manifest
path — and prints the exact `npm run stop` + close-every-Word-window steps
instead of forcing Word closed or stopping a user session.

No-registration modes skip the atk sign-in and manifest.xml conflict preflight:
`--no-sideload`, `--local` (the disk/launch-only path never calls
`registerAddIn`), and the web dev-server-only mode. `start:web:json` now runs
through the launcher with platform `web` and `--no-sideload`; the platform
argument is normalized case-insensitively to `desktop` or `web` before mode and
preflight decisions, so `WEB`/`Web` cannot fall through to the registering
desktop path. It calls the library `startDebugging` with `appType: "web"` and
`enableSideload: false`, owns/verifies the dev server, and propagates failures
as non-zero exit codes (instead of the unwrapped CLI's silent exit 0). The
session intentionally leaves the dev server it started running for the browser
debug session; stop it with `npm run stop:json`. Every start that reaches
`startDebugging` rewrites a ToneForge session marker (`registered`, `mode`, and
`owned`) in the temp debug info, replacing any pre-existing legacy or registered
marker while preserving `devServer.processId` for the library. Non-registering
sessions (`start:web:json`, `--no-sideload`, `--local`) never call
`stopDebugging`, unregister, or `atk` when the marker is present with
`registered: false`: an owned session stops only its recorded owned PID and
clears temp state; a session reusing a pre-existing server leaves that server
running and preserves its library PID record while keeping a non-destructive
unowned marker, so repeated `stop:json` remains a no-op and cannot unregister the
prior manifest. When a non-registering owned start fails (readiness,
`startDebugging`, proxy verification, or signal cleanup), cleanup stops the
owned server, clears its PID state, and then writes a marker-only record
(`registered: false`, `mode`, `owned: false`, `devServer: {}`) so a later
`stop:json` is a safe no-op and never calls `stopDebugging`; failure to write
that marker is reported as an actionable error. Registering sessions
(`registered: true`) keep `stopDebugging` cleanup: it unregisters/clears dev
settings and stops the recorded dev server PID, including a pre-existing server
owned by an earlier session. Legacy temp files without any marker keep the
prior stop behavior; a legacy non-registering marker without `owned` keeps the
prior owned-PID behavior. A non-registering marker with no owned PID clears only
the marker and touches no process or registration.

`startDebugging`/`stopDebugging` are called as the `office-addin-debugging`
library API, so exceptions propagate instead of the previous CLI behavior that
logged errors and exited 0; on error the executable flushes its error output and
exits explicitly so a lingering Node-debugger reconnect timer cannot keep a
failed process alive. The launcher owns the dev server it starts: on success the
server stays running for the debug or browser session and its PID plus the
ToneForge session marker are recorded in `%TEMP%\office-addin-debugging.json`
for `npm run stop:json`; the marker is rewritten after every successful
`startDebugging` even when a prior file or pre-existing server exists. On failure
only the dev server started by that run is stopped. Its temporary PID state is
cleared only after termination succeeds (a failed kill retains the PID record
for retry and reports the cleanup failure), a missing PID file is reported
distinctly from a mismatch or clear failure, and a pre-existing dev server is
never killed. For a non-registering failure, once that owned PID state is
cleared the cleanup writes the marker-only safe record (including after
SIGINT/SIGTERM cleanup) so a later `stop:json` cannot fall back to
`stopDebugging`; a failure to write that safe marker, or the non-registering
success marker, is reported as a non-zero error rather than silent success.
While an owned dev server is live from PID save through readiness
polling, `startDebugging`, and proxy verification, one-shot SIGINT/SIGTERM
handling runs that cleanup before re-raising/exiting; listeners are removed only
after all readiness checks succeed. `office-addin-debugging` catches packager
and Node-debugger start errors and still resolves; when `--debug-method proxy`
requests a packager or Node debugger, the launcher verifies the packager status
endpoint (`http://localhost:8081/status`) after `startDebugging` with a bounded
timeout and fails non-zero if it is unreachable. Proxy mode rejects custom
`--packager-host`/`--packager-port` values (and matching npm config env values)
before starting the dev server because the installed `office-addin-debugging`
always starts its Node debugger against `localhost:8081` with no arguments.
Blank packager host/port values from the CLI or empty npm config entries
normalize to `localhost:8081` before they are forwarded, so empty values use
the default endpoint instead of producing an invalid `http://:/status` URL.
Node-debugger readiness is inferred from that endpoint rather than probed
separately.

**Previous silent failure (2026-12-18).** On Word 16.0.20625.20232 with Edge
WebView2 159.0.4402.55 and `atk` 1.1.19, `npm run start:desktop:json -- --app
Word` (and the VS Code **Word Desktop (Edge Chromium, Unified Manifest)** F5
task) failed during registration with HTTP 401 because no Microsoft 365 account
was signed in; `office-addin-debugging` caught that error and its CLI exited 0
after ~30 s, orphaning the detached Webpack dev server on port 3000. Manifests
validated offline and the Office version satisfied the unified-manifest
requirement, so this was not a manifest-structure or Office-version defect.
This diagnosis is tooling context only, not host-gate evidence:
`word-host-evidence` remains pending.

In `office-addin-dev-settings@4.0.1` the web sideload URL generator requires
`defaultSettings.sourceLocation`, which the JSON manifest parser does not
populate, so `office-addin-debugging start manifest.json web` without
`--no-sideload` fails. The unified desktop registration path calls
`atk install` / `atk uninstall` from the Agents Toolkit CLI through
`office-addin-dev-settings`, so it needs a signed-in Microsoft 365 account and
network access. That CLI is a dev-only required peer of
`office-addin-dev-settings@4.0.1`: the package declares
`@microsoft/m365agentstoolkit-cli` `^1.1.11` in `peerDependencies` with no
optional marker, and npm installs `@microsoft/m365agentstoolkit-cli@1.1.19`
with its `@microsoft/teamsfx-api` / `@microsoft/teamsfx-core` packages. This is
a registration dependency only, not an Agents Toolkit project structure or CLI
migration; no Agents Toolkit package is declared in `package.json`. ADR-0159's
pre-upgrade check inspected only direct `dependencies` and missed the peer; the
amended record corrects that. The registration path runs an unpinned
`npx -p @microsoft/m365agentstoolkit-cli atk install/uninstall`, so it can fetch
the CLI at runtime. **Install-script caveat (secondary troubleshooting):** npm
12 blocks the toolkit CLI `postinstall` (`node deletePS1.js`) and the `keytar` /
`@azure/msal-node-extensions` install scripts, so the native `keytar` binding is
absent. The 2026-12-18 live diagnosis confirmed the 401 was the missing sign-in,
not the blocked scripts; treat the scripts caveat as secondary if sign-in
succeeds but token persistence still fails
(`npm approve-scripts --allow-scripts-pending`). `atk install/uninstall` has
not been exercised beyond that failed preflight diagnosis; it may still fail or
degrade, and `npm run sideload:json` is unverified in a real host so far.

**Manifest-switch rule.** Both manifests share the same add-in Id, and Word
retains the registered manifest until it is unregistered and Word is closed
completely. Before switching manifests, run the stop command for the current
manifest and close every Word window:

```text
npm run stop          # current manifest is manifest.xml
npm run stop:json     # current manifest is manifest.json
# close every Word window — a background Word process keeps the registration
npm run sideload      # or npm run sideload:json
```

The unified launcher detects an existing registration of the production add-in
Id to `manifest.xml` (including legacy path-keyed entries with an empty id) and
fails with this exact stop + close-Word sequence rather than silently replacing
it; no-registration modes (`--no-sideload`, `--local`, web dev-server-only) skip
that guard because they do not register. Cleanup: end every session with the
matching stop command (`npm run stop`, `npm run stop:json`, or for the web
dev-server-only session `npm run stop:json`); closing Word or the server window
does not reliably unregister the add-in. `npm run stop:json` respects the
ToneForge session marker: registering sessions invoke `stopDebugging`, which
unregisters/clears dev settings and stops the recorded dev server PID (including
a pre-existing server from an earlier session). Non-registering sessions with a
`registered: false` marker stop only a dev server they own and clear temp state
without calling `stopDebugging` or unregistering; if they reused a pre-existing
server, stop leaves that server and its PID record intact and keeps a
non-destructive no-op marker. Legacy temp files without the marker keep the
prior behavior. Also verify no listener remains
on port 3000 after a failed preflight (`netstat -ano | findstr :3000`) and check
`%TEMP%\office-addin-debugging.json`. A failed registering run cleans it up,
except that a PID record is intentionally retained for retry when stopping the
owned dev server failed; a non-registering failure deliberately leaves a
marker-only safe record (`registered: false`, `owned: false`, `devServer: {}`)
so a later `stop:json` is a safe no-op and never calls `stopDebugging`, and
`stop:json` clears that marker-only state. A failure to write that safe marker
is reported as a non-zero error.

For F5, record whether the pre-launch task started, Word opened, the webview
attached, breakpoints fired, and Shift+F5 completed cleanup. Microsoft documents
that breakpoints inside `Office.initialize` and `Office.onReady` are ignored;
record initialization failures separately through runtime diagnostics or Edge
developer tools.

The `sideload` step loads the add-in in Word; Edge/WebView2 developer tools and
Microsoft runtime logging are used when host-level diagnostics are required.
Enable runtime logging with `npx office-addin-dev-settings runtime-log --enable`
and pass `--dev-tools` to `start` (for example
`npm run start:desktop -- --dev-tools`) where the host supports it. Closing Word
or the server does not reliably unregister the add-in, so every session must
end with the matching stop command (`npm run stop` or `npm run stop:json`).

An optional, test-only automated in-host smoke aid exists (`npm run host:smoke`
or `node scripts/host-smoke.mjs`, ADR-0159 Phase 4). It uses a unique test-only
manifest, an inert dev-only `smoke-commands.html` FunctionFile stub, and a
read-only test page, posts a non-content result to a fixed localhost-only
TestServer on port 4201 (no `--port` option), and reports host readiness only.
The harness owns its dev server on port 3000, fails fast if that port is already
in use rather than reusing or stopping the existing process, and on cleanup
terminates only its own dev-server child and unregisters only the test manifest
through narrow `office-addin-dev-settings` APIs — it does not use the global
stop command or global PID file and does not touch production registration. It
is not wired into `npm run verify` or CI, does **not** replace, populate, or
change any host-matrix row or required evidence below, and does not satisfy the
ADR-0051 human Word-host gate. Do not record its result as host-matrix evidence;
all required rows and pending evidence remain unchanged. See
[`docs/onboarding.md`](onboarding.md) for prerequisites, commands, cleanup, and
the port-conflict behavior.

Microsoft 365 Agents Toolkit is a project creation/import environment for
Microsoft 365 apps, agents, and Office Add-ins. It is not a drop-in debugger for
ToneForge's existing repository. A future Agents Toolkit migration would
require a separately approved import/restructure project and is not part of
this evidence record. See
[`plans/dependency-remediation-plan.md`](../plans/dependency-remediation-plan.md).

### After changing a manifest

A manifest change behaves nothing like a code change, and this has cost real
debugging time: the ribbon tab and the context-menu entry were both absent from
a live Word after being added, correctly, to both
[`manifest.json`](../manifest.json) and [`manifest.xml`](../manifest.xml).

**A manifest change requires a full Word restart, not a pane refresh.** Word
reads and caches the manifest when the add-in is first registered. Closing the
task pane, reloading the webview, or restarting the Webpack dev server changes
none of that — Word is still holding the manifest it read at registration.

The order matters, because stopping after the wrong step leaves a stale
registration behind:

```text
npm run stop          # unregister first, or Word keeps the old manifest
# close every Word window — a background Word process keeps the registration
npm run sideload      # re-register with the new manifest
```

Both manifests now have local sideload paths, but switching between them
requires the manifest-switch rule above: stop the current manifest, close every
Word window, then register the other manifest. Because both manifests share the
add-in Id, Word retains whichever was registered first until it is unregistered
and closed. The controls in both files must still match — which is exactly why a
control added to only one of the two files produces a build that passes every
check and a Word that has never heard of it.

If the ribbon or context menu is still missing after that, the cause is not in
this repository, and an absent control is not by itself evidence of a rejected
manifest: Word can also fail to register a manifest it has already accepted, a
control can fail to render, and a host can silently drop a command the platform
does not support. Treat it as unknown until Word says otherwise, and use Word's
own logs and UI diagnostics to establish the cause. Check, in order:

1. **Both manifests.** `manifest.json` (unified, v1.30) and `manifest.xml` must
   declare the same controls. A control in one and not the other is the most
   common cause, and it fails silently.
2. **`npm run validate`.** `scripts/validate-manifest.mjs` checks the JSON
   against the schema, verifies referenced files exist, and invokes Microsoft's
   installed `office-addin-manifest` CLI for both manifests. JSON CLI validation
   is local; XML CLI validation requires network access and sends `manifest.xml`
   to Microsoft's validation gateway. For offline work use
   `npm run validate -- --offline`, which keeps the schema/parity checks and
   local JSON CLI validation, skips only the remote XML CLI check, and prints a
   loud warning. The schema check in
   `tests/unit/commands/commandContracts.test.ts` catches the shape errors that
   a real Word only reports as "the add-in did not load".
3. **The shared runtime.** The pane and the commands are one page in one long-lived runtime (ADR-0193). The manifest
   declares `SharedRuntime`; the runtime, the function file and every page address must be the same resource. The ribbon
   buttons are always available, so `RibbonApi` is not required.
4. **Word's add-in log.** On Windows this is under
   `%LOCALAPPDATA%\\Microsoft\\Office\\16.0\\Wef\\`.

None of this involves a provider. The ribbon tab and the context-menu entry are
declared statically in the manifest and are present whether or not an LLM is
configured; a missing model affects only the requests that would have been made
after a control is pressed.

## Host matrix

| Host                     | Manifest                   | Version | Browser/engine    | Sideload | Task pane | Probe   | Current evidence                                                                                                                                                                                                                                                                                                  |
| ------------------------ | -------------------------- | ------- | ----------------- | -------- | --------- | ------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Word on Windows          | Add-in only (manifest.xml) | unknown | Edge WebView2 153 | PASS     | PASS      | PARTIAL | Desktop text insert/replace and tracking smoke, and one semantic revision apply (2026-10-16), recorded below. Breaks/styles remain false; Phase C/E and accessibility matrix remain open.                                                                                                                         |
| Word on Windows          | Unified (manifest.json)    | unknown | Edge WebView2     | PENDING  | PENDING   | PENDING | Not recorded. Required unified-manifest evidence is blocked by the personal-account requirement: every supported unified sideload route uses `atk` or a Microsoft 365 tenant catalog and needs a Microsoft 365 work/school account; there is no supported non-`atk` route. Requirement retained; release blocked. |
| Word on the web (Chrome) | Add-in only (manifest.xml) | —       | Chrome            | PENDING  | PENDING   | PENDING | Not recorded. A debug path now exists via **Word on the Web (Chrome)** in [`.vscode/launch.json`](../.vscode/launch.json); no evidence has been collected yet.                                                                                                                                                    |
| Word on the web (Chrome) | Unified (manifest.json)    | —       | Chrome            | PENDING  | PENDING   | PENDING | Not recorded. Required unified-manifest evidence is blocked by the personal-account requirement (unified sideload needs a Microsoft 365 work/school account; there is no supported non-`atk` route). Requirement retained; release blocked.                                                                       |
| Word on the web (Edge)   | Add-in only (manifest.xml) | —       | Edge              | PENDING  | PENDING   | PENDING | Not recorded. A debug path now exists via **Word on the Web (Edge)** in [`.vscode/launch.json`](../.vscode/launch.json); no evidence has been collected yet.                                                                                                                                                      |
| Word on the web (Edge)   | Unified (manifest.json)    | —       | Edge              | PENDING  | PENDING   | PENDING | Not recorded. Required unified-manifest evidence is blocked by the personal-account requirement (unified sideload needs a Microsoft 365 work/school account; there is no supported non-`atk` route). Requirement retained; release blocked.                                                                       |
| Word on Mac              | Add-in only (manifest.xml) | —       | Safari/WebKit     | PENDING  | PENDING   | PENDING | Not recorded. Out of scope: Mac is not a release commitment and no Mac hardware is available; this row is not part of the six required release-gate pairs.                                                                                                                                                        |

## Desktop evidence — 2026-09-22

### Capability probe

The later Desktop probe returned:

```json
{
  "supportsInsertText": true,
  "supportsReplaceText": true,
  "supportsInsertParagraph": true,
  "supportsInsertBreak": false,
  "supportsStyles": false,
  "supportsRevisions": true,
  "hostName": "Word",
  "hostVersion": null
}
```

Interpretation:

- Text insertion/replacement and paragraph insertion were available.
- Tracking manageability was available through the corrected Word API path.
- Break support remained unavailable in the tested host because the required
  `Word.BreakType` value was absent; the probe did not guess an enum.
- Styles remained unavailable under the tested probe; a named-style lookup
  signal requires live re-probe before being trusted.
- Host version was not available through the observed context.
- Web and Mac results were not collected.

### Stage 18 text smoke

On a disposable Lorem Ipsum document with Track Changes enabled in Word:

- Gate refusal returned `applied: false` without fatal exceptions.
- Explicit gate enablement was required before mutation.
- Tracked text applies returned `managed: yes` and recorded counts.
- Repeated runs showed the documented best-effort recorded-count plateau.
- Only `insertText`/`replaceText` were exercised live.
- `insertBreak`, `applyStyle`, `setListLevel`, and formatting paths remain
  mock-verified.
- A fresh-document single-change insert-versus-replace check remains requested.

The abridged run is:

```text
Applied 0 of 1 change(s) — Stage 01 gate blocked.
Applied 0 of 2 change(s) — Stage 01 gate blocked.
Stage 01 gate enabled for this session.
Applied 1 of 1 change(s) — tracking managed: yes.
Applied 2 of 2 change(s) — tracking managed: yes.
Demo plan applied 2 of 2 change(s) — tracking managed: yes.
```

## Local debugging evidence — 2026-09-25

Reported by the maintainer on Windows with Word Desktop, after the dependency
remediation recorded in
[`plans/dependency-remediation-plan.md`](../plans/dependency-remediation-plan.md).

| Check                                | Result            | Notes                                                            |
| ------------------------------------ | ----------------- | ---------------------------------------------------------------- |
| F5 from Visual Studio Code           | **PASS (launch)** | The pre-launch task ran and Word Desktop opened with the add-in. |
| Breakpoint firing in task-pane code  | **Not reported**  | Required before the debugger gate can be called complete.        |
| `npm run sideload` from the terminal | **PASS**          | Manual sideload works with the upgraded tooling chain.           |
| `npm run stop` cleanup               | **Not reported**  | Still required at the end of every session.                      |

This closes the tooling question only: both the `office-addin-debugging@5.1.6`
chain and the VS Code F5 path reach Word Desktop. It does **not** close the
wider host matrix, which still needs break, style, list, tracking, ribbon,
accessibility, provider, and performance evidence, plus the web and Mac hosts.

## Desktop evidence — 2026-10-16

Reported by the maintainer on Windows 11 with Word Desktop (Edge WebView2),
sideloaded with the documented workflow. The Word version and build were not
recorded. This evidence was collected with the add-in-only manifest
(`manifest.xml`); unified-manifest evidence is pending.

### Semantic revision apply

A whole-paragraph Semantic Review revision was approved and applied, and Word
wrote it to the document **as a tracked change**. This is the first recorded
end-to-end apply of the semantic path in a real host, and it is the host evidence
for the two defects ADR-0151 and ADR-0152 describe:

- The atomic precondition no longer refuses an untouched document. Before
  ADR-0151 the same action failed with `Atomic precondition preflight failed:
target node text changed`, because `Paragraph.text` differed from the selection
  only by the trailing paragraph mark — a difference the mocks did not reproduce.
- Apply was reachable and, once pressed, wrote. Before ADR-0152 a proposal the
  model flagged (`meaningPreservation` false) disabled the button with no
  acknowledgement path, so the revision could not be applied at all.

What this does **not** record, and must not be read into it:

- The exact Word version/build, or the browser engine beyond Edge WebView2.
- Whether the applied revision carried soft warnings, and therefore whether the
  acknowledgement control was exercised; only the write itself was observed.
- Any mutation path other than a whole-paragraph text replacement. Break, style,
  list, protection, navigation, ribbon, context-menu, observer, provider, and
  performance gates remain open, as do the web and Mac hosts.

### Rewrite readback — 2026-12-29

Run by an agent in Word 16.0.20625.20254 on Windows, in a temporary document, by calling the pane's own
apply function with a fixed rewrite. No model was used, and the **Apply revision** button was not pressed.

- After a tracked replacement, `Paragraph.text` and `Paragraph.getReviewedText("Current")` read new text
  and then old text. `Body.getReviewedText("Current")` read only the new text, except where the deletion
  followed inserted text at the very start of the body.
- Before the fix, correct rewrites of a whole paragraph and of part of one were reported as not matching.
- After it, with the selection read by the pane's own code, ten rewrites were confirmed: part of a paragraph
  in the middle, at the start of the document, after an earlier tracked change and after a contents list
  field; and whole paragraphs, first, middle, last and after the contents list, with and without the mark.
- Seven spoiled writes (part of the text, no deletion, other text, nothing) were all reported unverified.

Still to do by hand: in **Selection**, review a whole paragraph and then part of one, press **Apply revision**, and
confirm the pane says that the revision was written as a tracked change. Include the document's first paragraph.

## Required remaining procedure

The release gate requires six host + manifest evidence pairs: Word on Windows,
Word on the web (Chrome), and Word on the web (Edge), each with both the
add-in-only manifest (`manifest.xml`) and the unified manifest (`manifest.json`).
Every required row must record Sideload, Task pane, and Probe as PASS. For each
pair, build with `npm run build`, register/sideload using the host-qualified
route below, and record the manifest variant, Word version/build, browser engine,
and date.

**Unified-manifest evidence.** Collect `manifest.json` evidence using the unified
debug/sideload path described in **Local debugging workflow** (`npm run
sideload:json`, the VS Code **Word Desktop (Edge Chromium, Unified Manifest)** F5
configuration, or `npm run start:web:json`, which serves the dev server only).
First complete the explicit `atk auth login m365` prerequisite and verify with
`atk auth list m365`; `atk auth login m365` requires a Microsoft 365 work/school
(Entra ID) account. A personal Microsoft account cannot complete unified
sideload, and there is no supported non-`atk` sideload/install route (the
network-share catalog excludes unified manifests; web **Upload My Add-in** is
XML-only; manual WEF registry edits are unsupported). Do not attempt
workarounds and do not record PASS without a real host run. For runs that
register the add-in, the debug launcher preflights this sign-in and fails
non-zero before starting the dev server or touching the registry if it is not
usable. No-registration modes (`--no-sideload`, `--local`, `start:web:json`)
skip that preflight and their `stop:json` path does not unregister the
manifest. Because of this personal-account blocker the three unified rows stay
PENDING and release stays blocked; the three add-in-only XML rows remain
collectible now (Windows desktop `manifest.xml` and Word on the web via **Upload
My Add-in** in Chrome/Edge).
Unified-manifest sideloading on Word on Windows requires Office Version 2304
(Build 16320.20000) or later, and its Windows registration path carries the
Agents Toolkit CLI caveat noted above. Microsoft documents that sideloading a
unified-manifest add-in on Windows has the effect of sideloading it to Office on
the web in the same account
([Microsoft: sideload with the unified manifest](https://learn.microsoft.com/office/dev/add-ins/testing/sideload-add-in-with-unified-manifest)).
Qualify that in the host: after a Windows unified sideload, open Word on the web
with the same account and browser, confirm the add-in actually appears and runs
its checks, and record the web Word version/build, browser/engine, and date
rather than inferring web evidence from the Windows result. Microsoft also lists
unified-manifest support for current Word on Mac, but Mac remains out of scope
for ToneForge's required pairs. Switching manifests requires stopping the current
manifest and closing every Word window before sideloading the other one (see
**Manifest-switch rule**).

**Host-qualified sideload routes.** The desktop commands `npm run sideload` and
`npm run sideload:json` target Word on Windows only; do not use them for web
rows. Register/sideload using the route for that host:

- **Word on Windows, Add-in only (`manifest.xml`)**: `npm run sideload` (cleanup
  `npm run stop`) or the VS Code **Word Desktop (Edge Chromium)** F5
  configuration.
- **Word on Windows, Unified (`manifest.json`)**: sign in with
  `npx -p @microsoft/m365agentstoolkit-cli atk auth login m365` and verify with
  `npx -p @microsoft/m365agentstoolkit-cli atk auth list m365`, then
  `npm run sideload:json` (cleanup `npm run stop:json`) or the VS Code **Word
  Desktop (Edge Chromium, Unified Manifest)** F5 configuration.
  `atk auth login m365` requires a Microsoft 365 work/school account; a personal
  Microsoft account cannot complete this route and has no supported non-`atk`
  alternative, so this row is blocked until a work/school account is available.
  The unified Windows path carries the Agents Toolkit CLI caveat noted above;
  the launcher preflight distinguishes not-signed-in, unable-to-check, and
  registration failure and never kills a pre-existing dev server.
- **Word on the web (Chrome/Edge), Add-in only (`manifest.xml`)**: use the VS
  Code **Word on the Web (Chrome)** or **Word on the Web (Edge)** launch
  configuration (F5), or the `Debug: Word Web Sideload` task. For manual
  sideloading without the debugger, use **Upload My Add-in** in Chrome or Edge
  with the XML manifest as described in **Manual sideloading without the
  debugger** in [`docs/onboarding.md`](onboarding.md); a personal Microsoft
  account is supported for this XML path. Run one web configuration at a time.
- **Word on the web (Chrome/Edge), Unified (`manifest.json`)**: use the qualified
  Windows unified-sideload route in **Unified-manifest evidence** above and
  confirm the add-in in Word on the web with the same account and matching
  browser. There is no separate local web debug or sideload route for the
  unified manifest (`npm run start:web:json` serves the dev server only). This
  route is blocked for a personal Microsoft account because it requires the
  work/school-account `atk` sign-in; it stays PENDING. The add-in-only XML rows
  remain collectible now: Windows desktop with `manifest.xml`, and Word on the
  web via **Upload My Add-in** with the XML manifest in Chrome or Edge.

1. Register/sideload the required manifest variant in the target host using the
   route above, open Word, and confirm the ToneForge task pane opens. Record the
   manifest variant, Word version/build, browser engine, and date; mark Sideload
   PASS only when registration succeeds.
2. Confirm the task pane loads with compact Office/Fluent styling; the hamburger
   opens navigation at the narrowest task-pane width, Escape/overlay dismissal
   works, and the active profile/version remains in the fixed header.
3. On **General Settings**, change and save Styling, Scanning, and Tracked
   editing independently. Reload and confirm the committed Styling choice
   restores the matching Fluent/CSS palette, and that the Scanning and Tracked
   editing choices survive the reload. On **LLM Settings**, change and save the
   provider connections and consent independently. Confirm neither page offers
   an API-key entry, legacy credentials can be cleared, and no credential or
   document text appears in logs. Confirm the two pages are reachable from the
   drawer and that a consent/provider blocker opens LLM Settings while a
   tracked-editing/host-readiness blocker opens General Settings.
4. In Troubleshooting, turn **Enable tracked editing** off and confirm Apply is
   refused while Preview still works. Turn it on, confirm the fresh host probe,
   then perform the host capability probe and record the full JSON.
5. Create a deterministic formatting deviation that produces a
   `resetCharacterFormatting` change. Confirm Governance counts, Findings, the
   Safe Reformat preview, and Pending Changes all describe the same current scan.
6. Edit the document after preview and confirm stale Apply refusal. Resolve no
   conflicts through mutation; verify protected-content and conflict refusal.
7. Apply a current plan and record managed Track Changes, the exact applied count,
   and successful readback. Any `applied: false`, unsupported operation,
   unverified result, or thrown error must be reported as failure/refusal—not
   success.
8. Verify selection, paragraph, break, style, list, and tracking behavior
   appropriate to the host.
9. Verify Phase C ribbon, navigation/highlight, and context-menu behavior.
10. Verify Phase D consent, provider, and failure states.
11. Verify Phase E preflight, bounded progress, cancellation, and result states.
12. Record failures and limitations; do not mark a host complete without
    evidence.

## Pending UI workflow evidence — cross-surface UX pass

No Word-host evidence has been collected for this UX pass yet. On a fresh
disposable document, record the Word version/build, browser engine, pane width,
theme, and keyboard/screen-reader setup before checking these flows.

1. **First use:** With no profile, the pane opens on Full review with one line of help. **Add a profile** opens Profile.
   Open every place and tab, with and without a profile, and confirm the title and the marked menu item and tab.
2. **Profile:** Follow "Open gate — the Profile page" below.
3. **Tone:** With no provider, choose **Standard settings** on the Tone tab and change a row. With consent withheld,
   **Learn from a sample** asks for permission on the spot.
4. **Permissions and provider settings:** Use Selection, learning a tone, Tone and Substance for the first time. Each asks
   for its own permission on the spot, and allowing one leaves the others off. In **Settings**, **AI**, each allowed one shows
   its date and can be withdrawn, and none can be granted there. Check that missing-provider help
   appears beside the affected role without a duplicate page banner. Confirm
   disconnect Cancel leaves the connection intact and Confirm disconnects it.
   In General Settings, verify each section saves and cancels independently.
5. **Review workflows:** Exercise deterministic stale/coverage blockers and
   apply readiness; Semantic Review selection, keep-original, and tracked
   apply; and Consistency Review consent, whole-document preflight, redaction
   choice, skipped-comparison bound, cancellation, and results. Confirm each
   page states its scope and that no review changes Word before its apply step.
6. **Responsive/accessibility sweep:** At narrow and wide docked widths, verify
   all routes reflow without horizontal scrolling, header marker categories
   remain visible, controls are keyboard reachable, dialogs restore focus, and
   status/refusal announcements are understandable. Repeat in light/dark and
   forced-colors where supported; spot-check screen-reader names and reasons.
7. **Long names:** At 320 px, use a profile with a very long name. It is shortened in the header, does not push the title,
   and shows in full on hover.

Record each result as PASS/FAIL/NOT RUN with host/version evidence. Unit tests
and this checklist are not evidence that a Word-host check has passed.

## Resolved gate — the variadic `Range.load` call (ADR-0100)

**The first gate this project has closed by hand, and the one that justifies
leaving the rest open.**

### What was found

Pressing **Use current document** on Semantic Style, and invoking the semantic
command from the context menu, produced:

> The document could not be read: The property 'start' is not available. Before
> reading the property's value, call the load method on the containing object and
> call `context.sync()` on the associated request context.

`Range.load` had been declared variadic, so `load("text", "start", "end")`
typechecked. Word takes one argument, loaded `"text"`, ignored the rest, and the
next line's read of `.start` threw. Both mocks were more permissive than the
host, so 2 350 tests and thirteen green stages saw nothing.

### Re-test procedure, per host

1. Select one whole paragraph. Press **Use current selection** on Semantic
   Review. Confirm the scope card shows that paragraph **and its word count** —
   a card with no count is the signature of a `start`/`end` that was not read.
2. Press **Use current selection** again on a different paragraph. Confirm the
   offsets are re-read rather than reused.
3. Semantic Style → **Use the current document**. Confirm it either offers a
   sample with a word count, or states a reason. The Office error above must not
   appear.
4. Invoke the semantic command from the right-click menu with a selection active.
   Confirm the pane opens on Semantic Review with the selection already read.
5. Open Troubleshooting and confirm the panel itself reports no read failure. The
   panel reads a selection too, and it is the surface most likely to swallow the
   error into a generic "host unavailable".

### What a pass here does and does not mean

It closes one gate. It says nothing about selection-change **events**
(ADR-0094, still open), the preservation check's false-positive rate, or any
other row in this document.

## Open gate — the structural scopes are host-unverified (ADR-0086)

Every capability this pass added — tables, sections, headers and footers, page
setup — was implemented against Microsoft's **published API reference**, not
against a Word host. The probe can be wrong the same way the old
`paragraphFormat` request was wrong (ADR-0084): it checks that a member exists,
which is not the same as the member serving what was asked of it.

`npm run host:matrix` reports **0 fully passing hosts**. The procedure below is
what would turn "documented limitation" into "verified", and it has not been run.

Run on **Desktop Word** first, on a document that has all four, and record the
result of each. A failure is as useful as a pass here — ADR-0084's defect was
found by a name the API reference did not list, and it cost a scan its whole
paragraph-format family silently.

1. **Tables (§8.3).** In a document containing a table, run a scan. Record
   whether the coverage banner reports `tablesExamined` above zero, and whether a
   table style that differs from the profile produces a `formatting.tableStyle`
   finding. Then check the acquisition log for a `GeneralException`: `style`,
   `styleBuiltIn`, `values`, `rowCount` and `headerRowCount` are the only names
   requested, and Word rejects the whole request if any of them is wrong.
2. **Sections and page setup (§8.5).** Record whether `sectionsExamined` matches
   the section count, and whether a portrait document with a landscape profile
   standard produces a `formatting.pageSetup` finding naming the orientation.
3. **Headers and footers (§8.4).** Add a header, then scan. Record that **six**
   entries appear for a one-section document — three slots × two kinds — and that
   a section with no footer reports it as `required: false` rather than omitting
   it. Reading only the primary slot would make the first-page and even-page
   entries permanently unreported.
4. **Word on the web, same document.** This is the case the second transaction
   exists for. Record whether the scan _completes_ — body text, paragraphs,
   styles and all — with `sectionsExamined: 0` and a `PageSetup` warning in the
   log. A scan that reports text-only here would mean the desktop-only
   `pageSetup` request is still being folded into the shared load.
5. **The scope policy (§9).** With headers and footers switched off in the
   governance policy, confirm the scan does **not** read them and that the
   coverage report lists the scope as excluded rather than as checked. This is
   the assertion that `planAcquisitionLoads` now receives `policy.scope` at all.
6. **`mandatoryScopes` (ADR-0087).** Add a mandatory scope the host cannot read,
   confirm Apply is refused and the banner names the scope; then remove it from
   the mandatory list and confirm Apply is available while the banner still
   reports the gap as a limitation.
7. **The post-apply report (§19).** Apply a plan of two or more changes. Record
   that the result block lists **every** change with its own outcome and that the
   counts add up, and that the remaining-findings line reflects a fresh scan of
   the document rather than the pre-apply list.

## Known limitations

- Desktop Word: break/style limitations and unavailable host version.
- Web and Mac: no evidence yet.
- Full-document AI review, live provider/broker behavior, observer change-range
  behavior, keyboard/screen-reader behavior, and long-document measurements: no
  live evidence yet. The development broker is not production evidence.
- The C1–C10 consistency engines are implemented and unit tested, but none has
  been run against a real document in Word. The unit tests prove the comparison
  logic; only a host run can show that a real document produces the conflicts the
  engine claims it would, and that the model adjudication behaves as reported
  when it is genuinely consulted.
- **The table, section, header/footer and page-setup scopes are host-unverified**
  (ADR-0086). They are implemented, unit tested against strict host doubles, and
  written to fail closed — every capability defaults to `false`, so a host that
  does not serve them reports them as unsupported rather than as compliant. What
  is unverified is whether the property names are right: they come from
  Microsoft's published reference, and ADR-0084 is the record of what a name from
  that reference that the host does not have costs. See the open gate above.
- **The post-apply result block and the deterministic profile sections have not
  been rendered in Word** (ADR-0088, ADR-0089). The unit tests prove what they
  render and when; they cannot show the pane at 320px with the collapsible
  sections open, or the result block beside a list of tracked revisions.

## Open gate — re-test of the live-Word corrections (ADR-0065–0070)

Six defects were found by using the add-in in a real Word document. All six are
fixed and unit-verified. **None has been re-tested in Word**, which is the whole
point of recording them here: a fix verified only by the suite that did not catch
the original bug is not a verified fix.

Re-run, in this order, and record the result of each:

1. **Apply on a list-only document** (ADR-0066). Open a document made entirely
   of list items, scan, review one finding, apply it. The original symptom was
   `Required in-scope node type inaccessible: paragraph/heading` and a permanently
   disabled Apply. Record whether coverage reports complete and whether Apply
   becomes available.
2. **Apply writes only what was reviewed** (ADR-0065). With a plan of several
   changes, review exactly one. Record that the button reads `Apply 1 reviewed
change`, that the preview table shows one row, and — the part that matters —
   that the applied Word revision count is 1, not the plan's length.
3. **A tone needs no provider** (ADR-0068, ADR-0195). On the Tone tab, **Standard settings** gives an editable tone without
   a sample or a provider.
4. **No stale flash while typing** (ADR-0067). Type continuously for several
   seconds. Record whether the stale banner appears at all. It should appear
   only if a refresh genuinely fails — never merely because you are typing.
5. **Every refusal names its control** (ADR-0069). Open Troubleshooting with
   auto-scan off and tracked editing off. Record that each entry names a
   control, and that renaming a control in code now fails a test.
6. **Ribbon and context menu after a clean re-sideload** (ADR-0070). Follow
   **After changing a manifest** above exactly. Record whether the tab and the
   menu entry appear. If they do not, record that as **unknown** — an absent
   control is a symptom with several possible causes (a rejected manifest, a
   stale cached copy of the manifest, or the entry simply being off the screen
   in a collapsed group), and naming the cause here would be a claim the test
   has not earned. Capture `%LOCALAPPDATA%\Temp\OfficeAddins.log.txt` and let
   the host's own diagnostics establish the cause before recording it as a
   rejection.

Until this is recorded, describe these six as "fixed and unit-verified, not yet
confirmed in a host". No release claim rests on them.

## Open gate — incremental scan scope (ADR-0063)

The observer narrows a scan to the paragraphs Word reports as changed when the
host supplies a complete set of local ids. The _decision_ is unit tested
exhaustively; whether Word actually supplies them is not, and cannot be.

Record for each host build:

1. Whether a single-paragraph edit produces a coverage report whose
   `examinedNodeIds` is a strict subset of the acquired nodes, or whether it
   stays whole-document. Record the count in both cases.
2. Whether `source` is reported as `local` for a local edit.
3. Whether an event ever arrives with `requiresFullRescan: true` for an ordinary
   keystroke burst. If it does, the narrowing is inert in practice and the pane
   is running the conservative path, which is correct but is not a speedup.
4. Whether deleting a paragraph triggers a full rescan, and whether a remote
   collaborator edit does. Both are expected to widen to the whole document.

Until this is recorded, describe the behaviour as "incremental where the host
reports complete local ids, conservative full rescan otherwise" and do not
claim a measured speedup.

## Open gate — selection-change events in Word (ADR-0094)

The semantic pane reads the selection on an explicit click, at the size of the
selection. Whether a Word host will _tell_ it when the selection moves is a
different question, and it is open.

What is established from the published requirement sets: `WordApi` and
`WordApiDesktop` expose no document-level selection event — the only Word
`onSelectionChanged` is `ContentControl`'s (WordApi 1.5), which reports
content-control focus. The Office surface does expose one:
`Office.context.document.addHandlerAsync("documentSelectionChanged", …)`, with
Microsoft's own note that in Word "selection events are text or content focused"
and that handlers must be tested per host.

Nothing below may be marked passed from a unit test run. A mock cannot raise an
event the host never raises.

Record for each host build — Word for Windows, desktop Word on the web, Word on
the web:

1. Whether
   `Office.context.document.addHandlerAsync(Office.EventType.DocumentSelectionChanged, handler)`
   resolves. Record the error if it rejects.
2. Whether moving the selection across a paragraph boundary fires the handler,
   and how long after the move it arrives.
3. Whether collapsing and re-expanding the selection fires it.
4. Whether an undo or a remote collaborator's edit fires it.
5. Whether the handler keeps firing after the task pane is closed.

A host that fires gets a subscription in P7 that re-reads and invalidates; a
host that does not keeps the explicit "Use current selection" read, which is the
control that works everywhere. **Record the host and version that declined —
do not record "Word has no selection events", which is a claim about a product
rather than about a build.**

## Open gate — the four places and the ribbon (ADR-0192)

Never seen in Word. Load the add-in again first (`npm run stop`, close every Word window, `npm run sideload`): Word keeps the
old ribbon until then. Older sections of this file use earlier page names: _Deterministic Review_, _Review document_ and
_Home_ are Full review; _Semantic Review_ is Selection; _Semantic Style_ is Profile, Tone; _Governance_ is Profile,
Protection; _LLM Settings_ is Settings, AI; _Troubleshooting_ is Settings, Help.

On Windows, Mac and the web:

1. The ToneForge tab has one group with **Full review**, **Selection** and **Profile**. The right-click entry reads
   **Review with ToneForge**.
2. Press each. The pane opens on the place with the same name, in the same single pane.
3. Selection is always available. With no tone set, its page says so.
4. Press **Selection** with text selected. It is already read. With nothing selected, the pane says so.
5. In light, dark and high contrast, the red and amber bars, the highlighted words and the current tab are all visible.
6. Ask someone who has not seen it what they would do first on Full review. Record the answer.

### Going back (ADR-0192)

1. Full review and Selection have no Back control.
2. From Selection open **Profile**. It reads "Back to Selection". Change tab, then press it; the pane returns to Selection.
3. From Full review open **Profile**, then **Settings**. It reads "Back to Profile", and Profile then reads "Back to Full
   review".

Record the host and version for each. A label that is correct in one manifest and
stale in the other is a passing build and a wrong product, so check both.

## Open gate — the joined profile (ADR-0194)

Never tried in Word. On the first start, the saved Style and Tone profiles in use become one, and there is no way back to an
older version of the add-in. Before starting, write down the names of both, and one setting of each.

1. Open Word and then the pane. The profile named in the header is the old Style profile.
2. **Profile**, **Style** and **Profile**, **Tone** show the settings you wrote down. **Protection** is unchanged.
3. The menu beside the name, **History**, lists the versions of both, and one says they were joined.
4. Every other profile is in the list. Choose one with only a tone: Protection says everything is protected.
5. In **Settings**, each permission is as you left it.
6. Close Word, open it again, and check the first two steps once more. On another computer with the same account, repeat.

## Open gate — the Profile page (ADR-0195)

Never tried in Word. Use a copy of a report you have not checked before, and a new profile, so your own is left alone.

1. **Profile**, **New profile**, **Learn from this document**. The conventions listed are the ones the report uses. Untick
   one and use the rest. The unticked one is not set.
2. Select a paragraph first and repeat. The whole document is still read.
3. Change two rows. The foot says "2 changes". Review again: nothing differs from before.
4. Press **Use now** and review again. The findings follow the new choices.
5. Change a row, close the pane and open it again. The change is still waiting. Press **Undo**.
6. **History**, **Go back to this version** on the oldest. The next review follows it.
7. Rename, copy and delete the copy. The name in the header follows each one.
8. On **Protection**, turn a switch off, close the pane and open it again. The change is still waiting, and takes effect
   only after **Use now**. Its **History** goes back, and asks first if that turns an important protection off.
9. Save a choice from a finding while a change is waiting. Press **Use now**. Both are in the profile.

## Open gate — one page in one runtime (ADR-0193)

This replaces the two procedures below, "one add-in, one task pane" and "one pane, two pages". Their history is kept
because it says what each earlier arrangement did in Word. Do not expect a `TaskpaneId`, `/commands.html` or
`/semantic.html` any more.

Seen on 27 December 2026 in Word 16.0 on Windows with `manifest.xml`. **Not tried: Mac, the web, or `manifest.json`.**
Run the full sideload cycle first, then on each host:

1. With the pane closed, press each of the three ribbon buttons. One pane opens, on the page with that name.
2. Press each with the pane open, then with it collapsed to the side strip. The same pane moves to that page and is
   visible. The findings are kept.
3. Right-click a paragraph and choose **Review with ToneForge**. Selection opens and has already read that paragraph.
4. Close the pane, edit the document, and open it again. The findings are updated.
5. Choose an earlier report, close the pane and open it again. The file has gone.
6. Open two documents, each with the pane. A ribbon button in one does not move the pane in the other.

## History — one add-in, one task pane (P14, ADR-0101; identity per ADR-0108)

A blank second add-in window beside the live one was reported from a real Word. The
live pane was correct throughout, so the fork presented as a rendering fault. All
eight ribbon controls now run a function and reach the one pane.

**The conclusion recorded here until 2026-10-02 was wrong, and removing the fix is
what produced the second pane.** ADR-0104 read the shared-runtime guidance as a
prohibition on naming a pane and deleted `<TaskpaneId>ButtonId1</TaskpaneId>`. It
concerns the **auto-open** convention (`Office.AutoShowTaskpaneWithDocument`), not
naming a pane, and Microsoft's _Action element_ reference says the opposite: _"use
a different `<TaskpaneId>` if you want an **independent** pane for each. **Use the
same `<TaskpaneId>` for different actions that share the same pane.**"_

With no id, the two `ShowTaskpane` actions became **two independent panes**, which
is exactly what the host then reported: _"the context menu currently opens its own
pane which works and the ribbon button runs its own instance."_ The id is restored
and the guard now requires one shared **identity** (ADR-0108). The deep link that
now gives the two commands different pages is ADR-0109, and its procedure is the
next section.

**Requires the full sideload cycle** (`npm run stop` — close every Word window —
`npm run sideload`). The action type is manifest data and Word caches the manifest
at registration; a pane refresh shows the old behaviour.

Per host (Windows desktop, Mac desktop, Word on the web):

1. Open the pane from the Home-tab ToneForge button. Confirm **one** pane opens and
   renders it.
2. With that pane **still open**, press each of the seven ToneForge ribbon controls
   in turn. Each must navigate the pane already open. A second window — blank, or
   showing `/commands.html` — is the pre-ADR-0108 behaviour and means Word is
   holding a cached manifest. A window that is blank _and_ has no ToneForge UI at
   all is the function file being shown as a pane; open its devtools and read
   `location.pathname` to tell the two apart.
3. With the pane still open, right-click a paragraph and choose Semantic Review.
   Confirm **no** new window appears and the pane shows Semantic Review. The
   selection read is procedure in the next section, not a claim here.
4. Close the pane entirely. Repeat step 3. Confirm the pane opens **once**.
5. Press the Home-tab button last, with a pane already open. Confirm it does not
   produce a second pane of its own, and that it lands on the **landing** page —
   the ribbon and the context menu now open different pages of one pane, and if
   they are indistinguishable, `SourceLocation` was not honoured.
6. Confirm no control is inert: every one of the eight must do something visible.
   A control that runs a function nothing exports registers silently and does
   nothing at all — that is the failure mode to look for here.

Record the host and version for each. Two pane identities is a passing build and a
wrong product, so step 2 is the one that matters.

## Open gate — caret tracking (P16, ADR-0103; the read itself per ADR-0105)

Whether a Word host fires `documentSelectionChanged` was ADR-0094's open question
and is still open. The repository side is settled; this procedure settles the host
side. A host that says no is not a failure of this build — the pane says it is
not tracking and the manual control still works.

**Step 2 was reported failing on a real Word and had never run there.** The caret
path was unreachable: a validity guard written for drag selections rejected the
host's inverted caret offsets (`start: 1193, end: 1192`) and returned "nothing is
selected" nine lines above the feature. Run step 2 with the devtools console open
on the task pane, because a refusal is now named rather than silent — look for
`"refusalCategory"` and record which one:

| `refusalCategory`              | Means                                                                                    |
| ------------------------------ | ---------------------------------------------------------------------------------------- |
| `paragraph-get-range-absent`   | The host has no `Paragraph.getRange` (WordApi 1.3, not 1.1 as this project long claimed) |
| `selection-has-no-paragraph`   | A collapsed selection's paragraph collection is empty here                               |
| `paragraph-range-not-usable`   | The paragraph range came back without usable offsets or with empty text                  |
| `paragraph-items-load-refused` | The host refused to enumerate the selection's paragraphs                                 |
| none                           | The read succeeded; `isCaretBranch: true` in an `info` line is the proof                 |

Per host (Windows desktop, Mac desktop, Word on the web):

1. Open Semantic Review. Record which sentence the pane shows about tracking:
   "follows the cursor" or "does not report cursor movement".
2. Click once inside a paragraph with **nothing selected**. Confirm the paragraph
   appears in the Selection card within about a second, and that it is labelled
   _the paragraph the cursor is in, not a selection you made_. Record the
   `refusalCategory` above if the card is empty.
3. Click inside a **different** paragraph. Confirm the card updates to that one,
   and that it does **not** need a button press.
4. Click into an **empty paragraph**. Confirm the pane says there is nothing to
   review rather than reviewing the paragraph before it.
5. Drag-select three words. Confirm the card switches to those words and no longer
   carries the caret sentence. This is the regression that matters: the selection
   path must be untouched.
6. Type a sentence in a new paragraph and stop. Confirm **one** read, not one per
   keystroke — the card should settle rather than flicker.
7. With a selection in the card, press Review. Move the cursor to another paragraph
   while the proposal is on screen. Confirm the proposal is **still there**. The
   tracker must stop while a review is held.
8. Press Keep original, then click into another paragraph. Confirm tracking resumes.
9. Navigate away from Semantic Review and back. Confirm the card reflects the
   current cursor, not the one from before, and that no duplicate pane appears.
10. Repeat step 2 with the caret inside a **table cell** and inside a **text box**.
    Both are places where the selection's paragraph collection may not cover the
    caret, and both are expected to answer "nothing to review" rather than to guess.
    Confirm the pane says so rather than reviewing a neighbouring paragraph.

Record the host and version for each. Steps 2 and 3 are the feature; step 5 and
step 7 are the promises that keep it from costing anything, and step 2 is the one a
green build has already got wrong.

## History — the context menu, one pane, two pages (ADR-0108, ADR-0109)

**This gate is open because every check in this repository passed while the pane
was wrong.** Four diagnoses were made and three changed the manifest; two of the
three guards written to prevent the defect were themselves wrong in the direction
that made it look correct. Nothing below can be closed from an automated run
(ADR-0051) — it needs a person in a real Word.

**Run the full cycle first.** Word caches the manifest at registration, so a pane
refresh or a dev-server restart proves nothing:

```text
npm run stop          # unregister first, or Word keeps the old manifest
# close every Word window — a background Word process keeps the registration
npm run sideload      # re-register with the new manifest
```

Per host (Windows desktop, Mac desktop, Word on the web):

1. **Nothing open.** Right-click a paragraph → **ToneForge → Semantic Review**.
   Expect **one** pane, opening **on Semantic Review**, not on the landing page.
   Record whether the pane was raised or replaced.
2. **The text.** Confirm the Selection card holds the right-clicked paragraph —
   or, with a drag selection before the right-click, the selected words. This is
   the whole original complaint, so record it as PASS or FAIL verbatim.
3. **Already open, on the landing page.** Leave the ribbon pane on the landing
   page, right-click a selection → Semantic Review. Expect **no second window**,
   and the pane showing **Semantic Review**. A second window here means the
   identity is still forking, and its devtools console identifies which page
   booted it — that console line was the only evidence that ever settled this.
4. **Already open, on Semantic Review.** Repeat step 3. Expect no second window.
   Confirm whether the pane re-reads the selection, and record whether it does so
   without a button press. If the card is stale, record whether
   `onVisibilityModeChanged` fired — documented, and **still unverified in any
   host**, which is ADR-0108's standing caveat.
5. **Caret, no selection.** Click inside a paragraph with nothing selected, then
   right-click → Semantic Review. Expect the caret's paragraph in the card
   (ADR-0105, separately verified). Right-clicking places the caret, so this is
   the realistic path a user actually takes.
6. **Both routes, one identity.** Confirm the ribbon entry point still opens the
   **landing** page and not Semantic Review. If the two are indistinguishable in
   the host, record that — it means `SourceLocation` was not honoured, which is a
   different defect from two panes and must not be reported as a pass.
7. **Empty paragraph.** Right-click in an empty paragraph → Semantic Review.
   Expect the pane's "nothing to review" sentence, and **no** paragraph borrowed
   from the neighbouring one.

**What a pass here does and does not mean.** A pass closes the two-pane gate and
the deep-link gate for that host. It does not close the caret gate (its own
procedure above), and it does not close the `word-host-evidence` gate for any
other host.

### Local debugging evidence — 2026-10-02

**Host:** Windows desktop Word, development sideload at `https://localhost:3000`.
**Procedure:** the full cycle above — `npm run stop`, every Word window closed,
`npm run sideload`. **Reported by the maintainer:** the context menu works.

| Gate                                                          | State                           |
| ------------------------------------------------------------- | ------------------------------- |
| No second pane from the context menu                          | **RESOLVED** — reported working |
| Context menu lands on Semantic Review, not the landing page   | **RESOLVED** — reported working |
| The right-clicked text reaches the Selection card             | **RESOLVED** — reported working |
| The ribbon button still lands on the landing page             | **RESOLVED** — reported working |
| Whether the container is **raised** or **replaced** when open | not separately measured         |
| Whether `onVisibilityModeChanged` fires on a raise (ADR-0108) | not separately measured         |

**What this evidence is, precisely.** It is a maintainer's report that the defect
is gone in the host the defect came from, after a full registration cycle. It is
**not** a per-step record: the two rows marked _not separately measured_ were not
observed in isolation, so ADR-0108's caveat about `onVisibilityModeChanged` stands
unchanged — a stale card on an already-open pane remains an untested path rather
than a closed one.

It covers **one host**. Mac desktop and Word on the web are still open, and the
`word-host-evidence` gate stays **pending** for this add-in overall (ADR-0051).

**Why this entry matters more than the fix.** Four diagnoses were made in this
area and three changed the manifest; two guards written to prevent the defect were
themselves wrong in the direction that made it look correct. Every one of those
was argued from documentation and a mock. What settled each was evidence from the
host — first a console line in the window the user did not expect, then a report
of which window opened which. This record exists so the next defect in this area
is read from the host first.

## Open gate — the semantic review path (P12)

Everything below is a **procedure, not a result**. The P12 phase of
[`plans/semantic-review-systematic-implementation-plan.md`](../plans/semantic-review-systematic-implementation-plan.md)
is open, and per ADR-0051 nothing in it may be marked passed from an automated
run. Each procedure is per host: Windows desktop, Mac desktop, Word on the web.

### 1. Selection readback

1. Open a document with at least three paragraphs of distinct text. Select
   exactly the second one.
2. Press **Semantic Review**, then **Use current selection**. Confirm the scope card
   shows the _second_ paragraph and not the first, not the third, and not the whole
   document.
3. Confirm the word count matches. Select a single word and confirm the count
   follows it.
4. Move the caret into another paragraph **without** pressing anything. Confirm
   nothing on screen changes: there is no poller, and a page that re-reads on its
   own is the defect ADR-0094 describes.
5. Press **Use current selection** again in the new paragraph. Confirm the card
   updates and any previous review is cleared rather than left describing text that
   is no longer selected.
6. Select nothing at all and press **Use current selection**. Confirm the page says
   nothing is selected rather than reviewing an empty string.
7. Right-click a paragraph and press the context-menu entry. Confirm the selection is
   already read when the pane opens, with no second press.

### 2. Tracked-revision apply and reject

1. Select one whole paragraph, review it, and press **Apply revision**.
2. Confirm Word records a tracked revision, that the revision appears in Word's own
   reviewing pane, and that the author is attributed.
3. **Reject the revision in Word.** Confirm the original text returns exactly. This is
   the test that matters: the claim is that the write is reversible from Word, not
   that ToneForge believes it is.
4. Repeat with **Keep original**. Confirm nothing is written and the decision is
   recorded in the session outcome.
5. Edit the selected paragraph in Word _after_ the review and _before_ applying.
   Confirm the apply is refused on the live precondition, with the reason stated,
   and that nothing is written.
6. On a host reporting `supportsRangedReplacement: false` (probe it in
   Troubleshooting), select part of a paragraph and confirm the refusal names the
   cause and tells you to select the whole paragraph. Then select the whole
   paragraph and confirm the apply works on the same host.

### 3. Preservation false positives on real expert prose

This is the measurement with the least evidence behind it, and the procedure
exists because the false-positive rate is **unknown**. Take six passages of
published expert prose — technical, legal, medical, or a standards document — and:

1. For each, record every protected fact by hand: dates, numbers, proper nouns,
   negations, quoted terms.
2. Run a review, and record every hard warning the local check raises.
3. Classify each as a **true positive** (the revision really did change a protected
   fact) or a **false positive** (the check objected to something the model preserved).
4. Report the counts. A rate above roughly one in ten is a signal the qualifier
   heuristics need narrowing, not a tuning preference — say so in the report rather
   than adjusting the thresholds until the number looks acceptable.

### 4. The two-page navigation

Covered in full under "Open gate — the two semantic destinations (P9)" above. The
one item not repeated there: confirm that the pane's **Back** from Semantic Style
returns to Semantic Review and not to Deterministic Review, on every host.

### 5. What is deliberately not built

Confirm these do **not** exist, because their absence is a decision rather than an
omission:

1. No poller watching the document or the selection. A timer is a second thing to
   keep running and to stop, which is the reasoning ADR-0079 already applied to
   navigation.
2. No user-visible history of past reviews. The session outcome log is internal
   state, and the plan explicitly withdrew the earlier claim that the user could see
   it.
3. No "3 paragraphs changed since last review" counter. The seam exists; the value
   does not justify it, and it would be the first step toward the continuous review
   the specification forbids.
4. No telemetry. ADR-0060 removed the toggle; `TELEMETRY_DISABLED=1` is the default
   and no analytics endpoint is configured.

## Open gate — live accessibility evidence

The accessibility claims in `docs/accessibility.md` are covered by component and
unit tests that assert roles, names, and state, plus source-scanning guard tests
for structural rules (heading order, one live region, accessible names, and theme
tokens). `npm run lint` has no `jsx-a11y` plugin, so lint does not check JSX
accessibility. These tests are **not** screen-reader evidence, and unit tests
cannot produce any: Testing Library in jsdom checks the markup contract, not
whether a user can hear it work.

Nothing below may be marked passed from a unit test run.

### 1. Task-pane keyboard traversal

With the task pane open and no host interaction:

1. Tab from the browser chrome into the pane. Confirm the first stop is the
   navigation trigger, not the document.
2. Tab through every control. Confirm no stop is invisible or zero-size.
3. Open the navigation drawer, confirm Tab is contained inside it, confirm
   Escape closes it, and confirm focus returns to the trigger.
4. Reach Findings, expand it, and confirm the list, the toolbar, and each card
   are all reachable and that the position readout updates.
5. Repeat on a 320px-wide pane. Confirm nothing is clipped horizontally.

### 2. One live region

With a screen reader running, open the task pane and run a scan.

1. Confirm a scan result is spoken **once**. Three sources write to one region,
   so a burst must collapse into a single sentence rather than three.
2. Confirm an apply refusal and a scan completion in quick succession are spoken
   in the order they happened, not in DOM order.
3. Confirm a rescan of an unchanged document does not repeat the same sentence.

### 3. Disabled controls and their reasons

1. Turn tracked editing off, then attempt to apply. Confirm the disabled reason
   is reachable by keyboard and the Open Settings button is reachable from it.
2. With tracked editing on and an incomplete coverage report, confirm the apply
   refusal names what was not processed.
3. Open a finding whose Accept is blocked — no reviewable change, or incomplete
   coverage — and confirm with a screen reader that focus on the disabled Accept
   reads the reason as its description, and that the same sentence is readable on
   screen above the buttons. A `title` that appears only on hover does not pass.
4. On Governance policy, uncheck a scope the analysis excludes and confirm the
   disabled "must be checked" row states its reason as text naming the control
   that turns the scope back on.
5. On Governance policy, confirm the protection section states how many flags are
   safety-critical, that each such row carries the marker in the same sentence as
   its reason, and that switching one off asks before it is saved.
6. On Deterministic Style, confirm the revision row for the current draft shows a
   visible reason beside its disabled Recall.

### 3b. Narrow-pane copy at 320–480 px

1. At 320 px wide and again at 480 px, open the finding overlay and confirm the
   disabled reason above the actions is not clipped, truncated, or pushed under
   the buttons.
2. At the same widths, open Governance policy and confirm the safety-critical
   marker and each flag's reason wrap rather than overflow, and that the Save and
   Discard buttons remain visible without horizontal scrolling.
3. Confirm the revision trail row with the disabled-Recall reason wraps inside the
   row instead of widening the pane.

None of this is host evidence until a person records it here. A green automated
run does not close any of these steps.

### 4. Dark theme contrast

**This section previously overclaimed.** It said the inline hex values had
been replaced "for exactly this", while two components still carried them — and
both of those had no production caller, so nothing rendered them and nothing
looked wrong. That is now fixed and enforced by a lint rule rather than by a
claim; the check below is what the lint rule cannot do.

1. Switch to dark theme. Confirm no component falls back to a hardcoded light
   palette. `npm run lint` rejects a colour literal in any file under
   `src/taskpane/`, with `src/taskpane/fluentTheme.ts` exempt because it
   _defines_ the palette. Run it before looking, so what you are judging is
   rendering and not a literal someone has not committed yet.
2. **Dropdowns, text fields and buttons must not render light-on-dark.** This is
   the reported defect and **the one no test can settle.**

   The history, because it explains what to look at. `taskpane.css` used to
   style bare `input, select, textarea` **and** bare `button`. Every Fluent
   component renders a real `<input>` or `<button>` underneath, so those rules
   landed on Fluent's own controls as well as on the native ones. The field rules
   were then scoped with `:not([class*="ms-"])` — a deny-list keyed on Fluent's
   internal class prefix, which fails twice over: the prefix is not a public
   contract and changes between versions, and it never covered a Fluent
   component whose root is not an `<input>` (a Dropdown's button, a Switch's
   internals, a SpinButton's buttons). The button rules were never scoped at all.

   Both are gone. Our own controls now carry `.tf-native` (fields) and
   `.tf-native-button` (buttons), and every rule is scoped to one of them
   (`src/taskpane/nativeField.ts`), so a Fluent component is excluded by
   construction rather than by guessing at its class names.

   **Look at the buttons too, and not only the fields.** A follow-up audit
   (2026-10-03) found the replacement had itself left a stray `button,` welded to
   the front of the `.tf-native` rule — the three deny-list selectors were deleted
   out of the _middle_ of a four-entry list — so the supposedly scoped rule still
   reached every button in the add-in. It parsed, it read correctly in the file,
   and every test passed. The same audit found the four bare `button` rules had
   never been scoped at all. Both are now fixed; on the version audited, Fluent
   v8.125.7, the bare rules happened to lose on specificity, so **nothing looked
   wrong** — which is why this item is worth your eyes and not just the tests.

3. Confirm the `:focus-visible` outline still appears on a Fluent control. That
   rule is deliberately left unscoped: a keyboard focus indicator belongs on every
   focusable element in the pane, and removing it from a third-party component
   would be an accessibility regression.

   **What the automated test does and does not establish.**
   `tests/unit/taskpane/nativeFieldMarkers.test.ts` asserts the **selector list**
   of the scoped rules — not merely that `.tf-native {` appears somewhere, which
   is why the stray `button,` slipped through — that no rule anywhere paints a bare
   form element, that the scoped rules declare only theme tokens, and that every
   native control and button in the task pane carries its marker without losing
   its own class. That is a statement about the stylesheet, and it is real
   evidence.

   It is **not** evidence about what Word paints. jsdom computes no styles, so a
   `getComputedStyle` check on `.tf-native` returns an empty background
   identically in the light and dark theme — a test written that way passes
   unconditionally and proves nothing. That is precisely why this step stays
   here, and why no green run may be reported as closing it.

   Open the Deterministic Style tab in dark theme and confirm every
   Dropdown and TextField is legible, including the ones inside a collapsed
   section. Confirm the native fields (`.tf-native`) are equally legible — they
   now follow `--tf-surface` directly, and a regression there is invisible to
   every test in this repository.

4. Open the Semantic tab in dark theme. Confirm the section frames follow the
   theme; one of them was a literal `#edebe9`, the light theme's own neutral,
   so its border stayed light while every other surface followed the token.
5. Confirm focus indicators remain visible in both themes. Focus rings
   deliberately still apply to Fluent's inputs — they are an outline, not a
   palette, and a keyboard focus indicator is not something Fluent should own.
6. Repeat the whole section in light theme. A rule that only works because the
   page happens to be light is not a themed rule.

### 5. Reduced motion

With the OS reduced-motion preference set, confirm no non-essential animation
runs. The theme module derives `reducedMotion` from the media query; confirm it
also suppresses the announcement debounce visual behaviour if any is added.

Record host product, version, browser, screen reader and version, build, and
date for each. Until this is recorded, `docs/accessibility.md` claims markup
conformance only.

## Open gate — the profile page's type ramp and section structure

This gate is **not closed by any automated run.** Everything below is a statement
about a stylesheet rule, a label or a written value; none of it is a statement
about a painted pixel, because jsdom computes no styles (ADR-0124, ADR-0051).

The Word task pane is **329 × 445 px**. Every item below is judged at that width,
in **both themes**, because a page that only works because it happens to be light —
or wide — is not a pane.

1. **The heading ramp, on every page.** `h1` 21px, `h2` 16px, `h3` 14px,
   `h4` 12px, from `taskpane.css`, declared once outside the theme blocks. Walk
   all nine pages and confirm the outline never reads as inverted — a small
   heading above a large one was the original defect (D-3, D-4), and roughly
   twenty-five bare `<h2>`s used to render at the browser's own 24px default
   beside a 14px "h1".
2. **The pane header (ADR-0138).** The brand lockup this item used to describe is
   deleted; what occupies the space now is the page title as the pane's single
   h1, a marker strip of pane-specific metadata, and an optional warning. Confirm
   at 329px that the title truncates with an ellipsis rather than wrapping to a
   second line, that the marker strip wraps instead of overflowing, and that a
   long marker value is recoverable on hover from its `title`. Then dock the pane
   below 300px and confirm the marker labels disappear while the values remain,
   and that the strip never grows past two lines.
   Walk every page: the header must read as the page you are on, not as the
   product name.
3. **The Deterministic Style page's section structure.** Four collapsible
   sections, each divided into groups, with Language opening and the rest closed.
   Confirm each group's disclosure is reachable by keyboard, that the summary is
   the whole header, and that the host-capability marking is readable in the
   **collapsed** header — a collapsed section is exactly the case where a note in
   the body would go unread.
4. **The fifth Typography group, "Whitespace and spacing".** Added because eight
   of the sixteen typography fields had no control anywhere in the pane. Confirm
   the two fieldsets read as two groups and that the note about percent spacing
   points somewhere real.
5. **The detail lines.** `.tf-detail` replaced eleven inline `0.85rem` styles.
   0.85rem of a 16px root is 13.6px, which sat between the body and caption steps
   and so on neither; they are now the caption step. Confirm the detail lines in
   Coverage, Apply result and Pending changes are legible at 329px and do not
   disappear into the panel behind them.
6. **The row of controls** in Consistency Review preflight and results, now
   `.tf-inline-row`. Two of these were byte-identical inline objects and one was
   the same at a different gap; confirm the gap now matches everywhere.

**What a pass here does and does not mean.** A pass means a person looked at the
page in Word at the pane's real width, in both themes, and found the ramp and the
structure readable. It does not mean the ramp is correct against Microsoft's
add-in typography guidance, only that it is applied consistently — the sizes are
Microsoft's table, the weights are 400 rather than Segoe Semilight because
Semilight read as under-weight beside a semibold subhead at this width, and that
substitution is a judgement that has not been reviewed by anyone but the author.

**Not claimed:** migrating the profile page to Fluent's own controls is still
open. Every dropdown there is a native `EnumSelect`; converting Typography alone
would make it the one section that looks different, which is the complaint that
started this work.

## LLM connectivity smoke harness

The automated test suite proves the gateway client, the registry, and the
provider adapters against mocks. [`scripts/llm-smoke.mjs`](../scripts/llm-smoke.mjs)
exercises the same path end to end against the development gateway, but its
upstream provider is a **mock fetch implementation, not a real API call**. It
proves the gateway plumbing works; it does not prove that a specific provider
accepts a specific credential. That requires a real key and a real provider,
which is a human step recorded in this file.

### What it proves

[`scripts/llm-smoke.mjs`](../scripts/llm-smoke.mjs) starts the development
gateway on a loopback port, then exercises the full path a request takes when
the add-in talks to a provider:

1. Issues a deployment-managed connection through the gateway.
2. Fetches the model catalog.
3. Tests the connection.
4. Sends a chat completion (a 50-token prompt).
5. Disconnects.

Each step is a pass/fail check. The harness exits 0 only when all five pass.
Because the upstream is mocked, a pass proves the gateway's own plumbing —
connection issue, catalog normalization, connection test, chat forwarding, and
disconnect — not that any real provider responded.

### Running it

```text
npm run smoke:llm
```

Options:

- `--port <number>` — override the default port (3777).
- `--provider <name>` — override the default provider (`openrouter`).

The harness uses the development gateway's deployment-managed credential. It
never reads a user API key, never touches production, and never sends document
text.

### What a pass means

A pass means the development gateway is reachable and its plumbing works: the
connection was issued, the model catalog was returned, the connection test
succeeded, and a chat completion produced a non-empty response from the mock
upstream. It does **not** mean a real provider accepted a credential — that is
the human step below — and it does not mean the add-in's own UI can reach the
gateway, which requires a live Word host, recorded above.

### What it does not prove

- It does not prove a real provider accepts a real credential (the upstream is a
  mock fetch).
- It does not exercise the browser's `fetch` path (the harness runs in Node).
- It does not prove the add-in's gateway origin configuration is correct.
- It does not prove the OAuth flow (the harness uses deployment-managed).
- It does not send document text or exercise the semantic/consistency engines.

Those gaps are closed by the unit suite (for the client and registry code) and
by manual Word verification with a real key and provider (for the full
add-in-to-provider path).

## Open gate — findings list and sheet (findings UX §10, item 7)

**Status: not run.** Only a person in a real Word may record a result.

1. The pane's real width and whether a scrollbar takes space.
2. 320, 400 and 600 px; 100, 200 and 400% zoom. Footer buttons wrap and nothing scrolls sideways.
3. At 320 × 640: header at most 90 px, and two list rows visible once a review has run.
4. Light, dark and high contrast.
5. Keyboard only: open a finding, decide, go back, and switch lens.
6. A screen reader speaks each outcome while a sheet is open.
7. _Fix it myself_ and _Go to_ select the right passage; a quick fix is one tracked change.
8. Word on Mac and Word on the web.

## Open gate — the range is read back before a write (ADR-0174)

**Partly exercised by an agent, not closed.** Use a throwaway copy of a document, and record the host,
build and result of each step. Repeat per host.

Agent-assisted run, 2026-12-25, desktop Word 16.0.20625.20254 on Windows, temporary add-in document,
no style profile, driven through the pane's own buttons:

- `Range.set` measured: `end` is exclusive. For "color", the exclusive bounds read back `color` and
  the inclusive ones `colo`. Equal bounds read back as empty.
- Seven tracked replacements in five applies, each with the exact deletion and insertion and no
  warning: `color` → `colour` twice, `–` → `—` twice, `organize`, `analyze` and `finalized` once each.
  They ran after earlier tracked changes. The rest of the text and the original view were unchanged.
- _Go to_ selected exactly `color`, and exactly one `"`.
- Not exercised in that run: steps 6, 7 and 9, a quotation mark, deletions and a British profile.

Second agent-assisted run, same day, host and driver, with a British style profile made in the pane:

- Defects found and then retested: a deletion left an inserted space (ADR-0177), a closing single
  quote was written as an opening one (ADR-0176), table cell boundaries were offered as tabs
  (ADR-0178), and words after a tracked change were missed on rescan (ADR-0175), including in the
  final paragraph, whose range ends one past `body.text`.
- Exact after the fixes: insertions (also beside tracked deletions, in the final paragraph, and
  with _Fix all_), deletions, straight-to-curly apostrophes, single quotes and one closing double
  quote, spelling groups across table cells and the final paragraph. Word's own accept-all gave the
  text the pane showed, and reject-all restored the original.
- Refusals changed nothing: a document edited after the scan, tracked editing off, and step 9, which
  was forced by shifting `Range.set` in the page rather than met naturally.
- _Go to_ selected each of five passages in one group.
- Not exercised: a paragraph mark inside a deletion, Tone, Substance and selection review with a
  model, ribbon and context-menu commands, Word on Mac and Word on the web.

Third agent-assisted run, same day, host and driver, for ADR-0179:

- The first profile save stayed on the profile page and announced "Profile saved."
- An ISO date and a banned acronym were reported once each without a fix, the acronym with its reason.
  `centre(((annex)))` became `centre (((annex)))`, and the spelling choice named the British form.
- With quotation protection on, a double space beside `"yes"` was not offered. After it was turned off
  in Governance the review ran again by itself, and the fix was applied exactly.
- After an edit made behind the pane, a fix was refused, the text was unchanged and the earlier success
  message was gone. _Go to_ reported a failure forced by making `Word.run` reject, then selected `very`.
- _Copy review log_ confirmed, and a published Tone profile was still published after a reload.
- Not exercised live: Tone recall, restore and discard, and switching between two style profiles.

Fourth agent-assisted run, same day, host and driver, for ADR-0180:

- With protection on, a banned word and a double space inside “…” were not offered; the same faults in
  the next paragraph were.
- A typography rule with auto-fix off kept the findings, removed their fixes and named the rule. With
  auto-fix on, the fix was applied exactly.
- The style editor reopened on a draft newer than the published version. After a switch between two
  profiles the revision panel and _Publish draft_ acted on the chosen one, and a recall showed at once.
- Not exercised live: Tone and Substance replacements under a policy with protection off.

Fifth agent-assisted run, same day, host and driver, for ADR-0181, with no style profile:

- In `They said “the color is fine” about the color today.` the quoted `color` was counted as not
  checked. The other was offered, and applied as exactly one deletion and one insertion.
- Not exercised live: restyling the marks, a rewrite that carries a quotation over, and the refusals.

Sixth agent-assisted run, 2026-12-26, same host and driver, for ADR-0182, with no style profile:

- A ‘…’ quotation over three paragraphs held `color` once in each. All three were counted as quoted;
  the one after the closing mark was offered and applied as one deletion and one insertion.
- Not exercised live: double marks over several paragraphs, repeated opening marks, and the refusals.

1. New blank document. Type `The color is red. The flavor is mild.` and press Enter.
2. Choose a profile whose spelling is British, run Review, open the "color" → "colour" finding.
   Select it in the document: exactly `color` must be highlighted.
3. Apply. Expected: the text reads `The colour is red.`, never `colourr` or `colou`. Show tracked
   changes: the deletion is `color` and the insertion `colour`. No readback warning.
4. Repeat for "flavor" → "flavour", now after an earlier tracked change.
5. One-character target: type `He said "yes" today.` on a new line, apply a quote-style finding on
   one quote. Only that quote changes.
6. Put a finding's target in the last paragraph with no trailing Enter, and apply it.
7. A finding that inserts text (a missing full stop or comma): the text appears at the right place
   and no neighbouring character is lost.
8. A group of several findings in one apply: every change is exact.
9. If any apply reports "Word did not select the exact text to change", confirm the document is
   unchanged and record the host: neither reading of `end` matched there.

## Open gate — automatic numbering and cross-references (EN-7, ADR-0184)

Never run in Word. Use a report with automatic paragraph numbers, lettered lists, numbered captions and
cross-references, and repeat on every supported version.

1. open **Full review** on a correctly numbered report. There are no numbering findings, and
   _What was checked_ does not say that numbering was not checked.
2. Turn off the number of one paragraph. The next number is not reported as skipped, because Word renumbers; the
   paragraph itself is reported when it has the same style as its neighbours.
3. Set one list to start two numbers later. The gap is reported, with the numbers Word shows on the page.
4. Insert a paragraph above a cross-reference's target and do not update fields. The reference is reported with
   its old and new number. Press F9 and check again: it is gone.
5. Delete a cross-reference's target and update fields. "Error! Reference source not found." is reported.
6. In Word on the web, check whether cross-references are read or named as not checked.

Record the Word version, the numbers on the page and the numbers in the findings.

## Open gate — footnotes against the text (EN-6, ADR-0185)

Tried once in Word 16.0 on Windows, by script on five invented notes (28 December 2026). Not run by a person. Use a copy of a
report with footnotes and endnotes, and repeat on every supported version.

1. Leave **Check footnotes against the text** off and open **Full review**. There are no footnote findings, and
   _What was checked_ says footnotes were not checked.
2. In **Profile**, **Protection**, turn it on, with **Never change footnotes and endnotes** also on, and save. The counts in _What
   was checked_ add up to the number of notes in the document.
3. Change a figure in one note so that it differs from its sentence, and point another at a figure that does not
   exist. Both are reported, with the right note number, sentence and marked words.
4. Press **Go to** on each passage. Word selects the words in the text, then the note itself.
5. Put a tracked deletion before a mark, and a note inside a table. The finding still names the right sentence.
6. Compare the notes with the original. None has changed, and no tracked change was made.
7. Restart numbering in a section. Record what the findings call its notes; this is a known limit.

Record the Word version, the number of notes and the time the scan took with the switch off and on.

## Open gate — expert-report checks on this computer (ADR-0186, ADR-0187)

Never run in Word. Use a copy of a finished report with a list of documents, company names, tables with totals and
exhibits. Connect no AI provider and allow no AI feature.

1. open **Full review**. Read every finding and record which are wrong; a finished report should give few.
2. Add "[TBC]", a doubled word, "Acme Ltd" where the report says "Acme Limited", and "Cl. 5" where it says "clause 5".
   Each is listed once, under **Style**, with the right number of places.
3. Change one table figure so that its total is wrong, and give one date the wrong weekday. Both are listed under
   **Substance**, marked "Worked out on this computer", and **Go to** selects the right words.
4. Correct the date. The finding goes when the document is scanned again.
5. Cite an exhibit that is not in the list. It is reported, and _What was checked_ gives the number of sources compared.
6. Choose one form of the label in step 2 and apply it. Only the label changes, as a tracked change.
7. In **Profile**, **Style**, press **UK expert report** (in the menu, **New profile** first, if you have one), then review again. Record any finding you disagree
   with.

Record the Word version, the length of the report, the time the scan took, and the wrong and missed findings.

## Open gate — tone checks on this computer (ADR-0188)

Never run in Word. Use a copy of a finished expert report. Connect no AI provider and allow no AI feature.

1. open **Full review** and open **Tone**. Read every finding and record which you disagree with.
2. In your own words add "The delay was egregious." Put the same word inside a quotation. Only the first is listed.
3. Put "In my opinion the contractor was slow." in the chronology, and then in the opinion section. Only the first is
   listed as out of place.
4. Press **Go to** on three findings. Each selects the right words.
5. Write "the contractor was negligent". Open the finding and press **Within my instructions**. It goes for the whole report.
6. In **Profile**, **Tone** open **Expert reports**, allow "egregious", and check that its finding goes.
7. Edit a paragraph. The Tone list follows after the next scan, and typing never stalls.

Record the Word version, the length of the report, and the wrong and missed findings.

## Open gate — questions, reasons and assumptions (ADR-0189)

Never run in Word or with a live model. It sends the document to your AI provider, so use a report you may send.

1. Turn on **Check footnotes against the text**, allow **Substance** and read the line beside **Send**. It says how many
   explanatory notes are included. Turn the switch off, and it says that notes are left out.
2. Press **Send**. Open **Questions and answers**. Each question in your instructions is listed. Record any that is
   missing, is not a question, or has the wrong answer beside it.
3. Press **Go to** on a question, on its answer, and on a passage near the end of the report. Word selects the exact words.
4. Mark one row **Not answered** and another **It is answered**. The rows and the list follow.
5. Open **Assumptions**. Record any that is missing, and any whose use is wrong.
6. Read every finding and record which you disagree with. Then weaken one opinion in the body ("may have"), press
   **Re-check with AI**, and see whether the summary is now reported.
7. Withdraw the Substance permission. The findings and both lists go; dates and sums stay.

Record the Word version, the model, the length of the report, the number of requests and the time taken.

## Open gate — requirements and earlier reports (ADR-0190)

Never run in Word. Use a copy of a finished report and an earlier version of it. No AI provider is needed.

1. Open **Report requirements** and tick **Practice Direction 35**. Record every item that is _Not found_ but is in the
   report, with the words your report uses. These are the most useful results of this step.
2. Read the passage shown for each _Found_ item. Press **This is not it** on any that is wrong, and record it.
3. Change one word of the statement of truth. After the next scan it says that the wording is not the same.
4. Close and open the pane. The rules are still ticked, and your corrections are gone.
5. Open **Compare with an earlier report** and choose the earlier file. Record whether Word lets the pane open a file.
6. Read every change. Record any that is only rewording, and any real change that is missing.
7. Press **Go to** on three changes. Word selects the present words.
8. Choose a file with a password, and a PDF. Each is refused with a reason.
9. Press **Remove**. Nothing of the earlier report is left on screen.

Record the Word version, the length of both reports and how long the comparison took.

## Open gate — AI, Take back and connections in Word (ADR-0202 to ADR-0205)

Run once by script in Word 16.0 on Windows ([test record](test-record.md#the-ai-inside-word-27-december-2026)). No person has
done it. Use a copy of a report.

1. In **Settings**, **AI**, connect with your own OpenAI or Claude key. The key field empties, and a model can be chosen.
2. Allow Tone and Substance and press **Send**. Read every finding, and record each one you disagree with and why.
3. Change a group of at least ten places, then press **Take back**. All of them return, and older tracked changes stay.
4. Change a group, type a word elsewhere with tracking on, then press **Take back**. It refuses and changes nothing.
5. Repeat step 3 while a co-author has the document open. Record what happens.
6. With an earlier report chosen, allow comparing opinions and press **Send**. Withdraw the permission in Settings. What the AI
   found goes, and the local comparison stays.
