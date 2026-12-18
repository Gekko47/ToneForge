/**
 * Opt-in, test-only in-host Word smoke harness (ADR-0159 Phase 4).
 *
 * Starts Microsoft's official `office-addin-test-server` on the fixed local
 * HTTPS test port (4201), starts and owns `npm run dev` as a tracked child
 * process, waits for `https://localhost:3000/host-smoke.html` to be reachable,
 * registers the unique test-only manifest through the installed
 * `office-addin-debugging` library API (without letting it start a second dev
 * server), waits for the test-only page in Word to post a structured result,
 * validates it, prints a clear pass/fail summary, and cleans up only what this
 * run owns: the TestServer, the dev-server child it spawned, and the test-only
 * add-in registration.
 *
 * This is a developer smoke aid only:
 * - it is NOT wired into `npm run verify`, CI, or release;
 * - it does NOT satisfy `word-host-evidence` or populate host-matrix evidence;
 * - it does NOT close the human Word-host gate (ADR-0051);
 * - it never opens Word itself, binds a port, or starts a server when invoked
 *   with `--help` or `--dry-run`.
 *
 * All side-effecting dependencies are injectable so unit tests cover the
 * runner logic with fakes and no Office, network, port binding, or GUI.
 */
import { spawn } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import https from "node:https";
import { createRequire } from "node:module";
import net from "node:net";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const repositoryRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");

/** Fixed TestServer port, matching office-addin-test-helpers and test-server defaults. */
export const DEFAULT_PORT = 4201;
export const DEFAULT_TIMEOUT_MS = 180_000;
export const DEFAULT_MANIFEST_PATH = "tests/host/manifest.smoke.xml";
export const HARNESS_ID = "toneforge-host-smoke";
export const HARNESS_VERSION = 1;
export const SUPPORTED_PLATFORM = "win32";
/** Fixed webpack dev-server port and page URL owned by this harness. */
export const DEV_SERVER_PORT = 3000;
export const DEV_SERVER_URL = `https://localhost:${DEV_SERVER_PORT}/host-smoke.html`;
export const DEV_SERVER_STARTUP_TIMEOUT_MS = 60_000;
export const DEV_SERVER_POLL_INTERVAL_MS = 500;
/** Bounded wait for an in-flight startDebugging call to settle after abort. */
export const LAUNCH_SETTLE_TIMEOUT_MS = 5_000;
/** Small clock tolerance for the result timestamp freshness check. */
export const RESULT_CLOCK_SKEW_MS = 5_000;

export const HOST_SMOKE_ERROR_KINDS = Object.freeze({
  usage: "usage",
  unsupportedPlatform: "unsupported-platform",
  launchFailed: "launch-failed",
  timeout: "timeout",
  malformedResult: "malformed-result",
  failedSmoke: "failed-smoke",
  cleanupFailed: "cleanup-failed",
  interrupted: "interrupted",
});

export class HostSmokeError extends Error {
  /**
   * @param {string} kind
   * @param {string} message
   * @param {{ exitCode?: number }} [options]
   */
  constructor(kind, message, options = {}) {
    super(message);
    this.name = "HostSmokeError";
    this.kind = kind;
    this.exitCode = options.exitCode ?? 1;
  }
}

const CAPABILITY_KEYS = [
  "supportsInsertText",
  "supportsReplaceText",
  "supportsParagraphFormat",
  "supportsStyles",
  "supportsRevisions",
  "supportsSelection",
  "supportsTrackedChangeInspection",
  "supportsInsertOoxml",
];

const REQUIRED_PASSED_CAPABILITIES = ["supportsInsertText", "supportsReplaceText"];

function parseTimeoutValue(value) {
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new HostSmokeError(
      HOST_SMOKE_ERROR_KINDS.usage,
      `--timeout-ms must be a positive integer (received ${JSON.stringify(value)}).`,
    );
  }
  return parsed;
}

function optionValue(argv, index, optionName) {
  const value = argv[index + 1];
  if (value === undefined || value.startsWith("--")) {
    throw new HostSmokeError(HOST_SMOKE_ERROR_KINDS.usage, `${optionName} requires a value.`);
  }
  return value;
}

/**
 * Parse runner CLI arguments without side effects.
 *
 * The TestServer port is fixed at 4201 by Microsoft's test helper/test server
 * defaults and by the test page; `--port` is deliberately rejected rather than
 * allowing the runner and page to disagree.
 *
 * @param {readonly string[]} argv
 * @returns {{ help: boolean, dryRun: boolean, timeoutMs: number, manifestPath: string }}
 */
export function parseHostSmokeArgs(argv = []) {
  let help = false;
  let dryRun = false;
  let timeoutMs = DEFAULT_TIMEOUT_MS;
  let manifestPath = DEFAULT_MANIFEST_PATH;

  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    if (argument === "--help" || argument === "-h") {
      help = true;
    } else if (argument === "--dry-run" || argument === "--check") {
      dryRun = true;
    } else if (argument === "--port" || argument.startsWith("--port=")) {
      throw new HostSmokeError(
        HOST_SMOKE_ERROR_KINDS.usage,
        `--port is not supported: the TestServer and smoke page use the fixed default port ${DEFAULT_PORT}. Run with --help for usage.`,
      );
    } else if (argument === "--timeout-ms") {
      timeoutMs = parseTimeoutValue(optionValue(argv, index, "--timeout-ms"));
      index += 1;
    } else if (argument.startsWith("--timeout-ms=")) {
      timeoutMs = parseTimeoutValue(argument.slice("--timeout-ms=".length));
    } else if (argument === "--manifest") {
      manifestPath = optionValue(argv, index, "--manifest");
      index += 1;
    } else if (argument.startsWith("--manifest=")) {
      manifestPath = argument.slice("--manifest=".length);
    } else {
      throw new HostSmokeError(
        HOST_SMOKE_ERROR_KINDS.usage,
        `Unknown option: ${argument}. Run with --help for usage.`,
      );
    }
  }
  return { help, dryRun, timeoutMs, manifestPath };
}

export function formatHelp() {
  return [
    "ToneForge host smoke harness (test-only, opt-in; NOT release evidence)",
    "",
    "Usage:",
    "  npm run host:smoke -- [options]",
    "  node scripts/host-smoke.mjs --help",
    "  node scripts/host-smoke.mjs --dry-run",
    "",
    "Options:",
    `  --timeout-ms <ms>       Wait for the in-Word result before failing (default ${DEFAULT_TIMEOUT_MS}).`,
    `  --manifest <path>       Test-only manifest (default ${DEFAULT_MANIFEST_PATH}).`,
    "  --dry-run, --check      Validate arguments/manifest and print the planned harness steps without launching Word, starting a server, or binding a port.",
    "  -h, --help              Print this help.",
    "",
    "Fixed ports:",
    `  - Dev server (owned by this harness): https://localhost:${DEV_SERVER_PORT} (npm run dev).`,
    `  - Microsoft TestServer result channel: https://localhost:${DEFAULT_PORT}.`,
    `  The TestServer port is fixed at ${DEFAULT_PORT}; --port is not supported. The smoke page does not accept a port override.`,
    "",
    "Prerequisites:",
    "  - Windows desktop Word (other platforms are rejected as unsupported).",
    "  - Trusted localhost development certificate (npx office-addin-dev-certs install --machine).",
    `  - Ports ${DEV_SERVER_PORT} and ${DEFAULT_PORT} free. If either is already served by another process, the harness fails fast and does not reuse or stop it.`,
    "  - Close production ToneForge and close every Word window before switching manifests; the test manifest uses a unique add-in Id.",
    "",
    "What it does:",
    `  Starts Microsoft's office-addin-test-server on fixed port ${DEFAULT_PORT}, starts an owned \`npm run dev\` child process on https://localhost:${DEV_SERVER_PORT}, waits until ${DEV_SERVER_URL} is reachable, then registers/sideloads the test-only manifest through office-addin-debugging's startDebugging API without starting a second dev server. Word opens; click "Open Host Smoke" in Word. The page runs a read-only capability probe and posts a small non-content result. Cleanup stops the TestServer, terminates only the dev-server child started by this run, and unregisters only the test-only manifest (no global stop/PID kill).`,
    "",
    "Limits:",
    "  - This harness is not part of `npm run verify` or CI and requires real Word.",
    "  - Passing it does not satisfy `word-host-evidence`, does not populate the host matrix, and does not close the ADR-0051 human Word-host gate.",
  ].join("\n");
}

function isRecord(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isNullableString(value) {
  return value === null || typeof value === "string";
}

/**
 * Validate and classify a result posted to TestServer.getTestResults().
 *
 * @param {unknown} value
 * @param {{ startedAt?: string, now?: string, skewMs?: number }} [options]
 * @returns {{ kind: "passed" | "failed-smoke" | "malformed-result", error: string | null, result?: Record<string, unknown> }}
 */
export function classifyHostSmokeResult(value, options = {}) {
  if (!isRecord(value)) {
    return {
      kind: HOST_SMOKE_ERROR_KINDS.malformedResult,
      error: "TestServer result must be a JSON object.",
    };
  }
  if (value.harness !== HARNESS_ID) {
    return {
      kind: HOST_SMOKE_ERROR_KINDS.malformedResult,
      error: `Unexpected harness marker ${JSON.stringify(value.harness)} (expected "${HARNESS_ID}").`,
    };
  }
  if (value.version !== HARNESS_VERSION) {
    return {
      kind: HOST_SMOKE_ERROR_KINDS.malformedResult,
      error: `Unexpected harness version ${JSON.stringify(value.version)} (expected ${HARNESS_VERSION}).`,
    };
  }
  if (value.status !== "passed" && value.status !== "failed") {
    return {
      kind: HOST_SMOKE_ERROR_KINDS.malformedResult,
      error: `Result status must be "passed" or "failed"; received ${JSON.stringify(value.status)}.`,
    };
  }
  if (typeof value.ok !== "boolean" || value.ok !== (value.status === "passed")) {
    return {
      kind: HOST_SMOKE_ERROR_KINDS.malformedResult,
      error: "Result ok/status fields are inconsistent.",
    };
  }
  if (
    !isNullableString(value.hostName) ||
    !isNullableString(value.hostVersion) ||
    !isNullableString(value.platform)
  ) {
    return {
      kind: HOST_SMOKE_ERROR_KINDS.malformedResult,
      error: "Result hostName, hostVersion, and platform must be strings or null.",
    };
  }
  if (typeof value.testServerReachable !== "boolean") {
    return {
      kind: HOST_SMOKE_ERROR_KINDS.malformedResult,
      error: "Result testServerReachable must be a boolean.",
    };
  }
  if (!isRecord(value.capabilitySummary)) {
    return {
      kind: HOST_SMOKE_ERROR_KINDS.malformedResult,
      error: "Result capabilitySummary must be an object.",
    };
  }
  const missingCapability = CAPABILITY_KEYS.find(
    (key) => typeof value.capabilitySummary[key] !== "boolean",
  );
  if (missingCapability !== undefined) {
    return {
      kind: HOST_SMOKE_ERROR_KINDS.malformedResult,
      error: `Result capabilitySummary.${missingCapability} must be a boolean.`,
    };
  }
  if (typeof value.error !== "string" && value.error !== null) {
    return {
      kind: HOST_SMOKE_ERROR_KINDS.malformedResult,
      error: "Result error must be a string or null.",
    };
  }
  const timestampMs =
    typeof value.timestamp === "string" ? Date.parse(value.timestamp) : Number.NaN;
  if (Number.isNaN(timestampMs)) {
    return {
      kind: HOST_SMOKE_ERROR_KINDS.malformedResult,
      error: "Result timestamp must be an ISO-8601-compatible date string.",
    };
  }
  const skewMs = options.skewMs ?? RESULT_CLOCK_SKEW_MS;
  if (options.startedAt !== undefined) {
    const startedMs = Date.parse(options.startedAt);
    if (!Number.isNaN(startedMs) && timestampMs < startedMs - skewMs) {
      return {
        kind: HOST_SMOKE_ERROR_KINDS.malformedResult,
        error: `Result timestamp ${value.timestamp} is older than the harness start (${options.startedAt}); stale results are rejected.`,
      };
    }
  }
  if (options.now !== undefined) {
    const nowMs = Date.parse(options.now);
    if (!Number.isNaN(nowMs) && timestampMs > nowMs + skewMs) {
      return {
        kind: HOST_SMOKE_ERROR_KINDS.malformedResult,
        error: `Result timestamp ${value.timestamp} is in the future relative to ${options.now}; future-dated results are rejected.`,
      };
    }
  }
  if (value.status === "failed") {
    if (typeof value.error !== "string" || value.error.trim().length === 0) {
      return {
        kind: HOST_SMOKE_ERROR_KINDS.malformedResult,
        error: "Failed result must include a non-empty error message.",
      };
    }
    return {
      kind: HOST_SMOKE_ERROR_KINDS.failedSmoke,
      error: `Host smoke failed: ${value.error.trim()}`,
    };
  }
  if (value.hostName !== "Word") {
    return {
      kind: HOST_SMOKE_ERROR_KINDS.malformedResult,
      error: `Passed result must report hostName "Word"; received ${JSON.stringify(value.hostName)}.`,
    };
  }
  if (value.testServerReachable !== true) {
    return {
      kind: HOST_SMOKE_ERROR_KINDS.malformedResult,
      error: "Passed result must report testServerReachable: true.",
    };
  }
  for (const key of REQUIRED_PASSED_CAPABILITIES) {
    if (value.capabilitySummary[key] !== true) {
      return {
        kind: HOST_SMOKE_ERROR_KINDS.malformedResult,
        error: `Passed result must report capabilitySummary.${key}: true.`,
      };
    }
  }
  if (value.error !== null) {
    return {
      kind: HOST_SMOKE_ERROR_KINDS.malformedResult,
      error: "Passed result must not include an error message.",
    };
  }
  return { kind: "passed", error: null, result: value };
}

function messageOf(error) {
  if (error instanceof Error) return error.message;
  return String(error);
}

function isSupportedPlatform(platform) {
  return platform === SUPPORTED_PLATFORM;
}

function unsupportedPlatformError(platform) {
  return new HostSmokeError(
    HOST_SMOKE_ERROR_KINDS.unsupportedPlatform,
    `The host smoke harness supports Windows desktop Word only; current platform is ${JSON.stringify(platform)}.`,
  );
}

function resolvedManifestPath(manifestPath, rootDir) {
  return resolve(rootDir, manifestPath);
}

function abortedError(message = "Host smoke interrupted.", exitCode = 130) {
  return new HostSmokeError(HOST_SMOKE_ERROR_KINDS.interrupted, message, { exitCode });
}

/**
 * Await a promise, rejecting promptly when the signal aborts.
 *
 * The original promise is still observed (a rejection handler is attached) so
 * an operation that settles after cancellation cannot produce an unhandled
 * rejection. Optional `onLateSettle` runs if the original promise resolves
 * after the abort, so a late-resolving server or child can still be stopped.
 */
function awaitWithSignal(promise, signal, makeAbortError, onLateSettle) {
  const source = Promise.resolve(promise);
  if (!signal) return source;
  const observeLateSettlement = () => {
    if (onLateSettle) void source.then(onLateSettle, () => {});
    else void source.catch(() => {});
  };
  if (signal.aborted) {
    observeLateSettlement();
    return Promise.reject(makeAbortError());
  }
  return new Promise((resolveAwait, rejectAwait) => {
    let settled = false;
    const cleanup = () => signal.removeEventListener("abort", onAbort);
    const onAbort = () => {
      if (settled) return;
      settled = true;
      cleanup();
      observeLateSettlement();
      rejectAwait(makeAbortError());
    };
    signal.addEventListener("abort", onAbort, { once: true });
    source.then(
      (value) => {
        if (settled) return;
        settled = true;
        cleanup();
        resolveAwait(value);
      },
      (error) => {
        if (settled) return;
        settled = true;
        cleanup();
        rejectAwait(error);
      },
    );
  });
}

/**
 * Wait a bounded time for an in-flight operation to settle after abort.
 *
 * The operation is already aborting; this gives it a short window to finish so
 * cleanup ordering is predictable without letting a stuck launch hang the run.
 */
function awaitSettlementWithTimeout(promise, timeoutMs, setTimeoutFn, clearTimeoutFn) {
  return new Promise((resolveWait) => {
    let settled = false;
    let timer;
    const finish = () => {
      if (settled) return;
      settled = true;
      if (timer !== undefined) clearTimeoutFn(timer);
      resolveWait();
    };
    timer = setTimeoutFn(finish, timeoutMs);
    Promise.resolve(promise).then(finish, finish);
  });
}

export async function defaultCreateServer(port = DEFAULT_PORT) {
  const module = await import("office-addin-test-server");
  const TestServer = module.TestServer ?? module.default?.TestServer;
  if (typeof TestServer !== "function") {
    throw new Error("office-addin-test-server did not export TestServer.");
  }
  const server = new TestServer(port);
  // Node 26 treats the constructor's initial rejected `resultsPromise` as an
  // unhandled rejection and terminates the process. Attach a handler now;
  // getTestResults() still rejects with "No results available" until the page
  // posts a result, which is the intended behavior.
  if (server.resultsPromise && typeof server.resultsPromise.catch === "function") {
    void server.resultsPromise.catch(() => {});
  }
  return server;
}

function defaultLaunchAddIn(manifestPath) {
  const debugging = require("office-addin-debugging");
  const manifest = require("office-addin-manifest");
  if (typeof debugging.startDebugging !== "function") {
    throw new Error("office-addin-debugging did not export startDebugging.");
  }
  return debugging.startDebugging(manifestPath, {
    appType: debugging.AppType?.Desktop ?? "desktop",
    app: manifest.OfficeApp?.Word ?? "word",
    enableDebugging: true,
    enableLiveReload: false,
    enableSideload: true,
    openDevTools: false,
    // Deliberately omit devServerCommandLine/devServerPort so the library does
    // not start or probe a second dev server; this harness owns `npm run dev`.
  });
}

async function defaultUnregisterTestManifest(manifestPath) {
  const devSettings = require("office-addin-dev-settings");
  const manifestModule = require("office-addin-manifest");
  let id;
  try {
    const manifest = await manifestModule.OfficeAddinManifest.readManifestFile(manifestPath);
    id = typeof manifest.id === "string" && manifest.id.length > 0 ? manifest.id : undefined;
  } catch {
    // Still attempt unregisterAddIn(manifestPath), which reads the manifest itself.
  }
  let failure;
  if (id && typeof devSettings.disableDebugging === "function") {
    try {
      await devSettings.disableDebugging(id);
    } catch (error) {
      failure ??= error;
    }
  }
  try {
    await devSettings.unregisterAddIn(manifestPath);
  } catch (error) {
    failure ??= error;
  }
  if (failure) throw failure;
}

/**
 * Resolve the dev-server spawn command without shell interpolation.
 *
 * Windows cannot spawn `npm.cmd` directly with `shell: false` on Node 26, so
 * the fixed command string is passed to `cmd.exe` with `shell: false`. No
 * user-controlled value is interpolated.
 */
export function resolveDevServerCommand({ platform = process.platform, env = process.env } = {}) {
  if (platform === "win32") {
    return {
      command: env.ComSpec ?? env.COMSPEC ?? "cmd.exe",
      args: ["/d", "/s", "/c", "npm.cmd run dev"],
    };
  }
  return { command: "npm", args: ["run", "dev"] };
}

function defaultSpawnDevServer({
  cwd = repositoryRoot,
  env = process.env,
  platform = process.platform,
} = {}) {
  const { command, args } = resolveDevServerCommand({ platform, env });
  return spawn(command, args, {
    cwd,
    env,
    shell: false,
    stdio: ["ignore", "pipe", "pipe"],
    windowsHide: true,
  });
}

function isLoopbackHostname(hostname) {
  return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "::1";
}

function defaultProbeDevServer(url = DEV_SERVER_URL, { timeoutMs = 5_000 } = {}) {
  return new Promise((resolveProbe) => {
    let settled = false;
    const finish = (ready) => {
      if (settled) return;
      settled = true;
      resolveProbe(ready);
    };
    let target;
    try {
      target = new URL(url);
    } catch {
      finish(false);
      return;
    }
    // Narrow local-only exception: the dev certificate is trusted by the host
    // browser but may not be in Node's CA store. Never disable verification for
    // a non-loopback URL.
    const rejectUnauthorized = !isLoopbackHostname(target.hostname);
    let request;
    try {
      request = https.get(target, { timeout: timeoutMs, rejectUnauthorized }, (response) => {
        response.resume?.();
        response.on?.("error", () => finish(false));
        finish(response.statusCode === 200);
      });
    } catch {
      finish(false);
      return;
    }
    request.on?.("timeout", () => {
      request.destroy?.();
      finish(false);
    });
    request.on?.("error", () => finish(false));
  });
}

function defaultIsPortInUse(port, host = "localhost", timeoutMs = 1_500) {
  return new Promise((resolvePort) => {
    let settled = false;
    const socket = net.connect({ port, host });
    const finish = (inUse) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      resolvePort(inUse);
    };
    socket.setTimeout(timeoutMs, () => finish(false));
    socket.once("connect", () => finish(true));
    socket.once("error", () => finish(false));
  });
}

function defaultSleep(milliseconds) {
  return new Promise((resolveSleep) => {
    setTimeout(resolveSleep, milliseconds);
  });
}

export function buildDevServerKillCommand(pid, platform = process.platform) {
  if (platform === "win32") {
    return { command: "taskkill", args: ["/pid", String(pid), "/T", "/F"] };
  }
  return { command: "kill", args: ["-TERM", String(pid)] };
}

export async function defaultKillDevServerTree(
  pid,
  { platform = process.platform, spawnFn = spawn } = {},
) {
  if (!pid) return;
  if (platform === "win32") {
    const { command, args } = buildDevServerKillCommand(pid, platform);
    await new Promise((resolveKill) => {
      let killer;
      try {
        killer = spawnFn(command, args, {
          stdio: "ignore",
          windowsHide: true,
          shell: false,
        });
      } catch {
        resolveKill();
        return;
      }
      killer.once?.("error", () => resolveKill());
      killer.once?.("close", () => resolveKill());
    });
    return;
  }
  try {
    process.kill(pid, "SIGTERM");
  } catch {
    // Best effort: the owned child may already be gone.
  }
}

function trackDevServerChild(child) {
  const state = {
    child,
    pid: typeof child?.pid === "number" ? child.pid : null,
    exited: false,
    exitCode: null,
    exitSignal: null,
    spawnError: null,
    output: "",
  };
  const appendOutput = (chunk) => {
    if (state.output.length >= 2_000) return;
    state.output += String(chunk);
  };
  child?.stdout?.on?.("data", appendOutput);
  child?.stderr?.on?.("data", appendOutput);
  const listen = (event, handler) => {
    if (typeof child?.once === "function") child.once(event, handler);
    else if (typeof child?.on === "function") child.on(event, handler);
  };
  listen("exit", (code, signal) => {
    state.exited = true;
    state.exitCode = code ?? null;
    state.exitSignal = signal ?? null;
  });
  listen("error", (error) => {
    state.spawnError = error;
    state.exited = true;
  });
  return state;
}

function devServerExitError(state) {
  const detail = state.output.replace(/\s+/g, " ").trim();
  if (/EADDRINUSE|already in use/i.test(detail)) {
    return new HostSmokeError(
      HOST_SMOKE_ERROR_KINDS.launchFailed,
      `Dev server could not bind https://localhost:${DEV_SERVER_PORT} because the port is already in use. Stop the process using port ${DEV_SERVER_PORT} and retry; this harness will not reuse or stop it.`,
    );
  }
  const exitDescription = state.spawnError
    ? `failed to start: ${messageOf(state.spawnError)}`
    : `exited early (code ${state.exitCode ?? "unknown"}${state.exitSignal ? `, signal ${state.exitSignal}` : ""})`;
  const suffix = detail.length > 0 ? `: ${detail.slice(0, 300)}` : "";
  return new HostSmokeError(
    HOST_SMOKE_ERROR_KINDS.launchFailed,
    `Dev server ${exitDescription}${suffix}`,
  );
}

async function waitForDevServerReady({
  probeDevServer,
  getDevServerState,
  timeoutMs,
  pollIntervalMs,
  sleep,
  signal,
  makeAbortError,
  nowMs = Date.now,
}) {
  const startedMs = nowMs();
  const elapsedMs = () => Math.max(0, nowMs() - startedMs);
  const timeoutError = (state) => {
    const detail = state.output.replace(/\s+/g, " ").trim();
    return new HostSmokeError(
      HOST_SMOKE_ERROR_KINDS.launchFailed,
      `Timed out after ${timeoutMs} ms waiting for the owned dev server to serve ${DEV_SERVER_URL}.${detail ? ` Output: ${detail.slice(0, 300)}` : ""}`,
    );
  };
  while (true) {
    if (signal?.aborted) throw makeAbortError();
    const before = getDevServerState();
    if (before.exited) throw devServerExitError(before);
    let ready = false;
    try {
      ready = await awaitWithSignal(Promise.resolve(probeDevServer()), signal, makeAbortError);
    } catch (error) {
      if (error instanceof HostSmokeError) throw error;
      ready = false;
    }
    if (signal?.aborted) throw makeAbortError();
    if (ready) return;
    const after = getDevServerState();
    if (after.exited) throw devServerExitError(after);
    const elapsedAfterProbeMs = elapsedMs();
    if (elapsedAfterProbeMs >= timeoutMs) throw timeoutError(after);
    const remainingMs = Math.max(0, timeoutMs - elapsedAfterProbeMs);
    await awaitWithSignal(
      Promise.resolve(sleep(Math.min(pollIntervalMs, remainingMs))),
      signal,
      makeAbortError,
    );
    const afterSleep = getDevServerState();
    if (afterSleep.exited) throw devServerExitError(afterSleep);
    if (elapsedMs() >= timeoutMs) throw timeoutError(afterSleep);
  }
}

function waitForResult(
  resultPromise,
  { timeoutMs, setTimeoutFn, clearTimeoutFn, signal, makeTimeoutError, makeAbortError },
) {
  return new Promise((resolveWait, rejectWait) => {
    let settled = false;
    let timer;
    const finish = (resolveOrReject, value) => {
      if (settled) return;
      settled = true;
      if (timer !== undefined) clearTimeoutFn(timer);
      if (signal) signal.removeEventListener("abort", handleAbort);
      resolveOrReject(value);
    };
    const handleAbort = () => finish(rejectWait, makeAbortError());
    timer = setTimeoutFn(() => finish(rejectWait, makeTimeoutError()), timeoutMs);
    if (signal && !settled) {
      if (signal.aborted) {
        handleAbort();
      } else {
        signal.addEventListener("abort", handleAbort, { once: true });
      }
    }
    Promise.resolve(resultPromise).then(
      (value) => finish(resolveWait, value),
      (error) => finish(rejectWait, error),
    );
  });
}

function runDryRun(parsed, deps) {
  const {
    platform = process.platform,
    rootDir = repositoryRoot,
    fileExists = existsSync,
    log = (message) => console.log(message),
  } = deps;
  if (!isSupportedPlatform(platform)) throw unsupportedPlatformError(platform);
  const manifestAbs = resolvedManifestPath(parsed.manifestPath, rootDir);
  if (!fileExists(manifestAbs)) {
    throw new HostSmokeError(
      HOST_SMOKE_ERROR_KINDS.launchFailed,
      `Test-only manifest not found: ${parsed.manifestPath}`,
    );
  }
  log(
    "ToneForge host smoke dry run (no Word launch, no TestServer start, no dev-server spawn, no port binding)",
  );
  log(`Platform: ${platform}`);
  log(`Dev server (owned child): npm run dev -> https://localhost:${DEV_SERVER_PORT}`);
  log(`Dev server readiness URL: ${DEV_SERVER_URL}`);
  log(`TestServer (fixed port): https://localhost:${DEFAULT_PORT}`);
  log(`Timeout: ${parsed.timeoutMs} ms`);
  log(`Manifest: ${manifestAbs}`);
  log(
    `Launch: office-addin-debugging startDebugging(${parsed.manifestPath}) without a dev-server command line`,
  );
  log(
    `Cleanup: stop TestServer; terminate only the owned dev-server child on port ${DEV_SERVER_PORT}; disable debugging and unregister only the test manifest ${parsed.manifestPath} (no global stop/PID kill)`,
  );
  log(
    "No commands were executed. This harness is not part of npm run verify or CI and does not satisfy word-host-evidence (ADR-0051).",
  );
  return { status: "dry-run", exitCode: 0 };
}

/**
 * Install SIGINT/SIGTERM handlers for the CLI process.
 *
 * The first signal aborts the run so its single cleanup path executes. Later
 * signals are logged and ignored rather than terminating the process, which
 * would bypass cleanup or interrupt it mid-flight.
 */
export function installHostSmokeSignalHandlers({
  controller,
  processRef = process,
  log = (message) => console.error(message),
} = {}) {
  let signalReceived = false;
  const handleSignal = (signalName) => {
    if (signalReceived) {
      log(
        `Received ${signalName} again; cleanup is already in progress. Waiting for cleanup to finish.`,
      );
      return;
    }
    signalReceived = true;
    log(`\nReceived ${signalName}; cleaning up host smoke...`);
    controller.abort();
  };
  const onSigint = () => handleSignal("SIGINT");
  const onSigterm = () => handleSignal("SIGTERM");
  processRef.on("SIGINT", onSigint);
  processRef.on("SIGTERM", onSigterm);
  return {
    dispose() {
      processRef.off("SIGINT", onSigint);
      processRef.off("SIGTERM", onSigterm);
    },
  };
}

/**
 * Run the complete harness with injectable dependencies.
 *
 * @param {{ timeoutMs?: number, manifestPath?: string, deps?: Record<string, unknown> }} [options]
 */
export async function executeHostSmoke({
  timeoutMs = DEFAULT_TIMEOUT_MS,
  manifestPath = DEFAULT_MANIFEST_PATH,
  deps = {},
} = {}) {
  const {
    platform = process.platform,
    rootDir = repositoryRoot,
    fileExists = existsSync,
    createServer = defaultCreateServer,
    launchAddIn = defaultLaunchAddIn,
    unregisterTestManifest = defaultUnregisterTestManifest,
    spawnDevServer = defaultSpawnDevServer,
    probeDevServer = defaultProbeDevServer,
    isPortInUse = defaultIsPortInUse,
    killDevServerTree = defaultKillDevServerTree,
    sleep = defaultSleep,
    now = () => new Date(),
    devServerStartupTimeoutMs = DEV_SERVER_STARTUP_TIMEOUT_MS,
    devServerPollIntervalMs = DEV_SERVER_POLL_INTERVAL_MS,
    launchSettleTimeoutMs = LAUNCH_SETTLE_TIMEOUT_MS,
    setTimeoutFn = setTimeout,
    clearTimeoutFn = clearTimeout,
    log = (message) => console.log(message),
    warn = (message) => console.error(message),
    signal,
  } = deps;

  if (!isSupportedPlatform(platform)) throw unsupportedPlatformError(platform);
  const manifestAbs = resolvedManifestPath(manifestPath, rootDir);
  if (!fileExists(manifestAbs)) {
    throw new HostSmokeError(
      HOST_SMOKE_ERROR_KINDS.launchFailed,
      `Test-only manifest not found: ${manifestPath}`,
    );
  }
  if (signal?.aborted) {
    throw abortedError("Host smoke interrupted before launch.");
  }

  const makeAbortError = (message = "Host smoke interrupted while starting the dev server.") =>
    abortedError(message);
  const portCheckAbortError = () =>
    abortedError("Host smoke interrupted while checking the fixed ports.");
  const isPortBusy = (port) =>
    awaitWithSignal(
      Promise.resolve()
        .then(() => isPortInUse(port))
        .catch(() => false),
      signal,
      portCheckAbortError,
    );
  const runStartedAt = now().toISOString();
  if (await isPortBusy(DEV_SERVER_PORT)) {
    throw new HostSmokeError(
      HOST_SMOKE_ERROR_KINDS.launchFailed,
      `Port ${DEV_SERVER_PORT} is already in use. Stop the existing process (for example another ToneForge dev server) and retry; this harness will not reuse or kill it.`,
    );
  }
  if (await isPortBusy(DEFAULT_PORT)) {
    throw new HostSmokeError(
      HOST_SMOKE_ERROR_KINDS.launchFailed,
      `Port ${DEFAULT_PORT} is already in use. Stop the process using the fixed TestServer port (for example another office-addin-test-server or host smoke run) and retry; this harness will not reuse or stop it.`,
    );
  }

  let server;
  let serverStarted = false;
  let devServer = null;
  let launchAttempted = false;
  let cleanupDone = false;
  let primaryError = null;
  let passedResult = null;
  const cleanupErrors = [];

  const runCleanup = async () => {
    if (cleanupDone) return;
    cleanupDone = true;
    if (server && serverStarted) {
      try {
        const stopped = await server.stopTestServer();
        if (stopped === false) {
          cleanupErrors.push(`TestServer stop reported not started on port ${DEFAULT_PORT}.`);
        }
      } catch (error) {
        cleanupErrors.push(`TestServer stop failed: ${messageOf(error)}`);
      }
    }
    if (devServer && !devServer.exited && devServer.pid) {
      try {
        await killDevServerTree(devServer.pid);
      } catch (error) {
        cleanupErrors.push(`Dev server termination failed: ${messageOf(error)}`);
      }
    }
    if (launchAttempted) {
      try {
        await unregisterTestManifest(manifestAbs);
      } catch (error) {
        cleanupErrors.push(`Test manifest unregister failed: ${messageOf(error)}`);
      }
    }
    cleanupErrors.forEach((message) => warn(`ToneForge host smoke cleanup warning: ${message}`));
  };

  try {
    try {
      if (signal?.aborted) {
        throw abortedError("Host smoke interrupted before creating the TestServer.");
      }
      const serverPromise = Promise.resolve().then(() => createServer(DEFAULT_PORT));
      server = await awaitWithSignal(serverPromise, signal, () =>
        abortedError("Host smoke interrupted while creating the TestServer."),
      );
      if (signal?.aborted) {
        throw abortedError("Host smoke interrupted before starting the TestServer.");
      }
      const startPromise = Promise.resolve().then(() => server.startTestServer());
      const started = await awaitWithSignal(
        startPromise,
        signal,
        () => abortedError("Host smoke interrupted while starting the TestServer."),
        (lateStarted) => {
          if (lateStarted !== false) {
            void Promise.resolve(server.stopTestServer()).catch(() => {});
          }
        },
      );
      serverStarted = started !== false;
      if (started === false) {
        throw new HostSmokeError(
          HOST_SMOKE_ERROR_KINDS.launchFailed,
          `TestServer did not start on port ${DEFAULT_PORT}.`,
        );
      }
      if (
        typeof server.getTestServerState === "function" &&
        server.getTestServerState() === false
      ) {
        throw new HostSmokeError(
          HOST_SMOKE_ERROR_KINDS.launchFailed,
          `TestServer reported not running after start on port ${DEFAULT_PORT}.`,
        );
      }
    } catch (error) {
      if (error instanceof HostSmokeError) throw error;
      throw new HostSmokeError(
        HOST_SMOKE_ERROR_KINDS.launchFailed,
        `Unable to start TestServer on port ${DEFAULT_PORT}: ${messageOf(error)}`,
      );
    }

    log(
      `ToneForge host smoke: starting owned dev server (npm run dev) on https://localhost:${DEV_SERVER_PORT}`,
    );
    if (signal?.aborted) {
      throw abortedError("Host smoke interrupted before starting the dev server.");
    }
    let child;
    try {
      const spawnPromise = Promise.resolve().then(() =>
        spawnDevServer({ cwd: rootDir, env: process.env, platform }),
      );
      child = await awaitWithSignal(
        spawnPromise,
        signal,
        () => abortedError("Host smoke interrupted while spawning the dev server."),
        (lateChild) => {
          const late = trackDevServerChild(lateChild);
          if (!late.exited && late.pid) {
            void Promise.resolve(killDevServerTree(late.pid)).catch(() => {});
          }
        },
      );
    } catch (error) {
      if (error instanceof HostSmokeError) throw error;
      throw new HostSmokeError(
        HOST_SMOKE_ERROR_KINDS.launchFailed,
        `Unable to spawn the dev server (npm run dev): ${messageOf(error)}`,
      );
    }
    devServer = trackDevServerChild(child);
    await waitForDevServerReady({
      probeDevServer,
      getDevServerState: () => devServer,
      timeoutMs: devServerStartupTimeoutMs,
      pollIntervalMs: devServerPollIntervalMs,
      sleep,
      signal,
      makeAbortError,
      nowMs: () => now().getTime(),
    });
    if (signal?.aborted) {
      throw abortedError("Host smoke interrupted after starting the dev server.");
    }
    log(`ToneForge host smoke: dev server ready at ${DEV_SERVER_URL}`);
    log(`ToneForge host smoke: TestServer listening on https://localhost:${DEFAULT_PORT}`);
    log(`Manifest: ${manifestAbs}`);
    log(
      'Instructions: Word opens with the test-only add-in registered. Click "Open Host Smoke" in the "ToneForge Host Smoke" ribbon group (or open the task pane if Word shows it). The page runs a read-only capability check and posts its result automatically.',
    );
    log(
      "No document text or credentials are read or sent. This harness is not release evidence and does not satisfy word-host-evidence (ADR-0051).",
    );

    launchAttempted = true;
    if (signal?.aborted) {
      throw abortedError("Host smoke interrupted before launching Word.");
    }
    const launchPromise = Promise.resolve().then(() => launchAddIn(manifestAbs));
    try {
      await awaitWithSignal(launchPromise, signal, () =>
        abortedError("Host smoke interrupted while launching Word."),
      );
    } catch (error) {
      if (error instanceof HostSmokeError && error.kind === HOST_SMOKE_ERROR_KINDS.interrupted) {
        await awaitSettlementWithTimeout(
          launchPromise,
          launchSettleTimeoutMs,
          setTimeoutFn,
          clearTimeoutFn,
        );
        throw error;
      }
      throw new HostSmokeError(
        HOST_SMOKE_ERROR_KINDS.launchFailed,
        `Failed to launch Word via office-addin-debugging startDebugging: ${messageOf(error)}`,
      );
    }

    let rawResult;
    try {
      rawResult = await waitForResult(Promise.resolve(server.getTestResults()), {
        timeoutMs,
        setTimeoutFn,
        clearTimeoutFn,
        signal,
        makeTimeoutError: () =>
          new HostSmokeError(
            HOST_SMOKE_ERROR_KINDS.timeout,
            `Timed out after ${timeoutMs} ms waiting for the smoke result. Did you open the test-only task pane in Word?`,
          ),
        makeAbortError: () => abortedError("Host smoke interrupted while waiting for the result."),
      });
    } catch (error) {
      if (error instanceof HostSmokeError) throw error;
      throw new HostSmokeError(
        HOST_SMOKE_ERROR_KINDS.malformedResult,
        `TestServer result promise rejected: ${messageOf(error)}`,
      );
    }

    const classification = classifyHostSmokeResult(rawResult, {
      startedAt: runStartedAt,
      now: now().toISOString(),
    });
    if (classification.kind === HOST_SMOKE_ERROR_KINDS.failedSmoke) {
      throw new HostSmokeError(HOST_SMOKE_ERROR_KINDS.failedSmoke, classification.error);
    }
    if (classification.kind !== "passed") {
      throw new HostSmokeError(
        HOST_SMOKE_ERROR_KINDS.malformedResult,
        classification.error ?? "Malformed host smoke result.",
      );
    }
    passedResult = classification.result;
    const host = passedResult.hostName;
    const version = passedResult.hostVersion ? ` ${passedResult.hostVersion}` : "";
    log(
      `Host smoke passed: host=${host}${version}; harness=${passedResult.harness}@${passedResult.version}; timestamp=${passedResult.timestamp}`,
    );
  } catch (error) {
    primaryError = error;
  } finally {
    await runCleanup();
  }

  if (primaryError) throw primaryError;
  if (cleanupErrors.length > 0) {
    throw new HostSmokeError(
      HOST_SMOKE_ERROR_KINDS.cleanupFailed,
      `Host smoke cleanup failed: ${cleanupErrors.join("; ")}`,
    );
  }
  return passedResult;
}

/**
 * Entry point used by the CLI and tests. Help and dry-run never start a server
 * or spawn a command; a normal run throws HostSmokeError on failure.
 */
export async function runHostSmoke({ argv = process.argv.slice(2), deps = {} } = {}) {
  const parsed = parseHostSmokeArgs(argv);
  const log = deps.log ?? ((message) => console.log(message));
  if (parsed.help) {
    log(formatHelp());
    return { status: "help", exitCode: 0 };
  }
  if (parsed.dryRun) {
    return runDryRun(parsed, { ...deps, log });
  }
  const result = await executeHostSmoke({
    timeoutMs: parsed.timeoutMs,
    manifestPath: parsed.manifestPath,
    deps: { ...deps, log, warn: deps.warn ?? ((message) => console.error(message)) },
  });
  return { status: "passed", exitCode: 0, result };
}

async function main() {
  const controller = new AbortController();
  const handlers = installHostSmokeSignalHandlers({ controller });
  try {
    const outcome = await runHostSmoke({ deps: { signal: controller.signal } });
    process.exitCode = outcome.exitCode;
  } catch (error) {
    if (error instanceof HostSmokeError) {
      console.error(`ToneForge host smoke failed [${error.kind}]: ${error.message}`);
      process.exitCode = error.exitCode ?? 1;
    } else {
      console.error(`ToneForge host smoke failed: ${error?.stack ?? error}`);
      process.exitCode = 1;
    }
  } finally {
    handlers.dispose();
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  void main();
}
