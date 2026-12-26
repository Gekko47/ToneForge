/**
 * Fail-loud launcher/preflight for the Windows unified-manifest debug path
 * (ADR-0159 amendment, 2026-12-18).
 *
 * `office-addin-debugging`'s CLI catches errors, logs them, and still exits 0.
 * On Windows the unified manifest registers through the Agents Toolkit CLI
 * (`atk install` / `atk uninstall`), which returns HTTP 401 when no Microsoft
 * 365 account is signed in. The CLI also starts the detached Webpack dev server
 * before registration, leaving it orphaned on port 3000 after that failure.
 *
 * This wrapper:
 * - checks the local `atk` sign-in non-interactively before starting anything;
 * - fails instead of clobbering an existing manifest.xml registration;
 * - starts and owns the dev server itself, so it can stop only that process on
 *   failure and leave it usable on success;
 * - calls the `office-addin-debugging` library API so exceptions propagate;
 * - records the owned dev server PID in `office-addin-debugging`'s temp debug
 *   info file so the existing stop path can clean it up on success.
 *
 * All side-effecting dependencies are injectable so unit tests never execute
 * `atk`, open Word, bind a port, spawn a server, or touch the registry.
 */
import { spawn } from "node:child_process";
import { existsSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, resolve, win32 } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const repositoryRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");

export const UNIFIED_MANIFEST_PATH = "manifest.json";
export const XML_MANIFEST_PATH = "manifest.xml";
export const SIGN_IN_COMMAND = "npx -p @microsoft/m365agentstoolkit-cli atk auth login m365";
export const AUTH_VERIFY_COMMAND = "npx -p @microsoft/m365agentstoolkit-cli atk auth list m365";
export const DEFAULT_DEV_SERVER_PORT = 3000;
export const DEFAULT_AUTH_TIMEOUT_MS = 30_000;
export const DEFAULT_DEV_SERVER_STARTUP_TIMEOUT_MS = 60_000;
export const DEFAULT_DEV_SERVER_POLL_INTERVAL_MS = 500;
export const DEFAULT_PACKAGER_HOST = "localhost";
export const DEFAULT_PACKAGER_PORT = "8081";
export const DEFAULT_PACKAGER_PROBE_TIMEOUT_MS = 5_000;
export const DEBUG_INFO_FILE_NAME = "office-addin-debugging.json";

export const UNIFIED_DEBUG_ERROR_KINDS = Object.freeze({
  usage: "usage",
  notSignedIn: "not-signed-in",
  authCheckFailed: "auth-check-failed",
  manifestSwitchRequired: "manifest-switch-required",
  devServerFailed: "dev-server-failed",
  registrationFailed: "registration-failed",
  markerFailed: "marker-failed",
  startFailed: "start-failed",
  proxyFailed: "proxy-failed",
  interrupted: "interrupted",
  stopFailed: "stop-failed",
});

/** office-addin-dev-settings DebuggingMethod.Proxy is 1. */
const PROXY_DEBUGGING_METHOD = 1;

export class UnifiedDebugError extends Error {
  /**
   * @param {string} kind
   * @param {string} message
   * @param {{ exitCode?: number }} [options]
   */
  constructor(kind, message, options = {}) {
    super(message);
    this.name = "UnifiedDebugError";
    this.kind = kind;
    this.exitCode = options.exitCode ?? 1;
  }
}

const SIGNED_OUT_PATTERN = /Use `?atk auth login m365`? to log in to Microsoft 365/i;
const SIGNED_IN_PATTERN = /Microsoft 365 account is:/i;
const INSTALL_SCRIPTS_CAVEAT_PATTERN =
  /keytar|msal-node-extensions|approve-scripts|deletePS1|node-gyp|Cannot find module .*keytar/i;
const SIGN_IN_HINT_PATTERN = /401|unauthoriz|not signed in|expired/i;

function messageOf(error) {
  return error instanceof Error ? error.message : String(error);
}

function authFailureMessage(kind, reason, caveatRelevant) {
  const lines = [];
  if (kind === UNIFIED_DEBUG_ERROR_KINDS.notSignedIn) {
    lines.push(
      "Unified-manifest preflight failed: no usable Microsoft 365 sign-in for atk.",
      "The Windows unified-manifest desktop path registers through the Agents Toolkit CLI (atk install / atk uninstall), which requires a signed-in Microsoft 365 account and network access.",
      "The atk auth login m365 sign-in requires a Microsoft 365 work/school account; personal Microsoft accounts are not supported (see docs/onboarding.md).",
      "Sign in from an interactive terminal, then verify:",
      `  ${SIGN_IN_COMMAND}`,
      `  ${AUTH_VERIFY_COMMAND}`,
    );
  } else {
    lines.push(
      `Unified-manifest preflight failed: could not verify the Microsoft 365 sign-in for atk (${reason}).`,
      "Check network access and that the installed @microsoft/m365agentstoolkit-cli works, then verify:",
      `  ${AUTH_VERIFY_COMMAND}`,
      "If it reports signed out, sign in with:",
      `  ${SIGN_IN_COMMAND}`,
    );
  }
  lines.push("No dev server was started and no registry entry was modified.");
  lines.push(
    "If Word currently uses manifest.xml, run `npm run stop` and close every Word window before starting the unified manifest.",
  );
  if (caveatRelevant) {
    lines.push(
      "Secondary caveat: npm 12 blocks the toolkit CLI/keytar/MSAL install scripts; if sign-in succeeds but token persistence still fails, review `npm approve-scripts --allow-scripts-pending`.",
    );
  }
  return lines.join("\n");
}

function parsePortValue(value, label) {
  if (value === undefined || value === null || String(value).trim() === "") {
    throw new UnifiedDebugError(
      UNIFIED_DEBUG_ERROR_KINDS.usage,
      `${label} should specify a number.`,
    );
  }
  const num = Number(value);
  if (Number.isNaN(num)) {
    throw new UnifiedDebugError(
      UNIFIED_DEBUG_ERROR_KINDS.usage,
      `${label} should specify a number.`,
    );
  }
  if (!Number.isInteger(num)) {
    throw new UnifiedDebugError(UNIFIED_DEBUG_ERROR_KINDS.usage, `${label} should be an integer.`);
  }
  if (num < 0 || num > 65535) {
    throw new UnifiedDebugError(
      UNIFIED_DEBUG_ERROR_KINDS.usage,
      `${label} should be between 0 and 65535.`,
    );
  }
  return num;
}

const START_VALUE_FLAGS = new Map([
  ["--app", ["app", "--app"]],
  ["--debug-method", ["debugMethod", "--debug-method"]],
  ["--dev-server", ["devServer", "--dev-server"]],
  ["--dev-server-port", ["devServerPort", "--dev-server-port"]],
  ["--document", ["document", "--document"]],
  ["--packager", ["packager", "--packager"]],
  ["--packager-host", ["packagerHost", "--packager-host"]],
  ["--packager-port", ["packagerPort", "--packager-port"]],
  ["--source-bundle-url-host", ["sourceBundleUrlHost", "--source-bundle-url-host"]],
  ["--source-bundle-url-port", ["sourceBundleUrlPort", "--source-bundle-url-port"]],
  ["--source-bundle-url-path", ["sourceBundleUrlPath", "--source-bundle-url-path"]],
  ["--source-bundle-url-extension", ["sourceBundleUrlExtension", "--source-bundle-url-extension"]],
  ["--source-bundle-override-file", ["sourceBundleOverrideFile", "--source-bundle-override-file"]],
]);

const START_BOOLEAN_FLAGS = new Map([
  ["--no-debug", "noDebug"],
  ["--no-live-reload", "noLiveReload"],
  ["--no-sideload", "noSideload"],
  ["--dev-tools", "devTools"],
  ["--prod", "prod"],
  ["--local", "local"],
]);

const STOP_BOOLEAN_FLAGS = new Map([["--prod", "prod"]]);

function defaultStartOptions() {
  return {
    app: undefined,
    debugMethod: undefined,
    devServer: undefined,
    devServerPort: undefined,
    document: undefined,
    packager: undefined,
    packagerHost: undefined,
    packagerPort: undefined,
    sourceBundleUrlHost: undefined,
    sourceBundleUrlPort: undefined,
    sourceBundleUrlPath: undefined,
    sourceBundleUrlExtension: undefined,
    sourceBundleOverrideFile: undefined,
    noDebug: false,
    noLiveReload: false,
    noSideload: false,
    devTools: false,
    prod: false,
    local: false,
  };
}

function isHelpArgument(value) {
  return value === "--help" || value === "-h";
}

function parseOptionTokens(tokens, valueFlags, booleanFlags) {
  const options = defaultStartOptions();
  const positionals = [];
  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index];
    if (typeof token !== "string") continue;
    if (isHelpArgument(token)) return { help: true, options, positionals };
    if (token.startsWith("--")) {
      const equalsIndex = token.indexOf("=");
      const flag = equalsIndex === -1 ? token : token.slice(0, equalsIndex);
      const inlineValue = equalsIndex === -1 ? undefined : token.slice(equalsIndex + 1);
      if (valueFlags.has(flag)) {
        const [property, label] = valueFlags.get(flag);
        let value = inlineValue;
        if (value === undefined) {
          const next = tokens[index + 1];
          if (next === undefined || next.startsWith("--")) {
            throw new UnifiedDebugError(
              UNIFIED_DEBUG_ERROR_KINDS.usage,
              `${label} requires a value.`,
            );
          }
          value = next;
          index += 1;
        }
        options[property] = value;
        continue;
      }
      if (booleanFlags.has(flag)) {
        if (inlineValue !== undefined) {
          throw new UnifiedDebugError(
            UNIFIED_DEBUG_ERROR_KINDS.usage,
            `${flag} does not take a value.`,
          );
        }
        options[booleanFlags.get(flag)] = true;
        continue;
      }
      throw new UnifiedDebugError(
        UNIFIED_DEBUG_ERROR_KINDS.usage,
        `Unknown option: ${flag}. Run with --help for usage.`,
      );
    }
    if (token.startsWith("-")) {
      throw new UnifiedDebugError(
        UNIFIED_DEBUG_ERROR_KINDS.usage,
        `Unknown option: ${token}. Run with --help for usage.`,
      );
    }
    positionals.push(token);
  }
  return { help: false, options, positionals };
}

/**
 * Parse the launcher CLI. Mirrors the shape of `office-addin-debugging start`
 * and `stop` so existing script/VS Code arguments pass through unchanged.
 */
export function parseUnifiedDebugArgs(argv = []) {
  if (argv.length === 0) {
    throw new UnifiedDebugError(
      UNIFIED_DEBUG_ERROR_KINDS.usage,
      "Missing command. Run with --help for usage.",
    );
  }
  if (isHelpArgument(argv[0])) return { command: "help" };
  if (argv.some((argument) => isHelpArgument(argument))) return { command: "help" };

  const command = argv[0];
  if (command !== "start" && command !== "stop") {
    throw new UnifiedDebugError(
      UNIFIED_DEBUG_ERROR_KINDS.usage,
      `Unknown command: ${command}. Run with --help for usage.`,
    );
  }
  const parsed = parseOptionTokens(
    argv.slice(1),
    command === "start" ? START_VALUE_FLAGS : new Map(),
    command === "start" ? START_BOOLEAN_FLAGS : STOP_BOOLEAN_FLAGS,
  );
  if (parsed.help) return { command: "help" };
  if (parsed.positionals.length === 0) {
    throw new UnifiedDebugError(
      UNIFIED_DEBUG_ERROR_KINDS.usage,
      `The manifest path is required for '${command}'.`,
    );
  }
  if (parsed.positionals.length > 2) {
    throw new UnifiedDebugError(
      UNIFIED_DEBUG_ERROR_KINDS.usage,
      `Unexpected argument: ${parsed.positionals[2]}. Run with --help for usage.`,
    );
  }
  const [manifestPath, platform] = parsed.positionals;
  let normalizedPlatform = "desktop";
  if (platform !== undefined) {
    const normalized = platform.toLowerCase();
    if (normalized !== "desktop" && normalized !== "win32" && normalized !== "web") {
      throw new UnifiedDebugError(
        UNIFIED_DEBUG_ERROR_KINDS.usage,
        `Unsupported platform '${platform}': the unified-manifest debug launcher supports Windows desktop and the web dev-server-only mode (start:web:json).`,
      );
    }
    normalizedPlatform = normalized === "web" ? "web" : "desktop";
  }
  if (command === "start") {
    if (parsed.options.devServerPort !== undefined) {
      parsed.options.devServerPort = parsePortValue(
        parsed.options.devServerPort,
        "--dev-server-port",
      );
    }
  }
  return {
    command,
    manifestPath,
    platform: normalizedPlatform,
    options: parsed.options,
  };
}

export function formatUsageHelp() {
  return [
    "ToneForge unified-manifest debug launcher (fail-loud preflight)",
    "",
    "Usage:",
    "  npm run start:desktop:json -- [options]   # manifest.json desktop debug",
    "  npm run sideload:json -- [options]        # manifest.json desktop sideload",
    "  npm run start:web:json -- [options]       # dev-server-only browser debug session",
    "  npm run stop:json                         # stop and clean up",
    "  node scripts/unified-debug.mjs start manifest.json [platform] [options]",
    "  node scripts/unified-debug.mjs stop manifest.json [platform]",
    "",
    "Platforms (start): desktop/win32 (default) or web (dev-server-only).",
    "  The web platform is dev-server-only: it calls startDebugging with",
    '  appType "web" and enableSideload false and skips the atk sign-in and',
    "  manifest.xml registration preflight.",
    "",
    "Options (start):",
    "  --app <app>                  Office app to launch (for example --app Word).",
    "  --debug-method <method>      direct or proxy.",
    "  --dev-server <command>       Override the dev-server command.",
    "  --dev-server-port <port>     Dev-server port (default 3000).",
    "  --document <document>        Document passed to sideload.",
    "  --no-debug                   Start without debugging.",
    "  --no-live-reload             Disable live reload.",
    "  --no-sideload                Do not start Word or sideload.",
    "  --dev-tools                  Open developer tools when supported.",
    "  --packager <command>         Run the packager.",
    "  --packager-host <host>       Packager host (proxy mode supports localhost only).",
    "  --packager-port <port>       Packager port (proxy mode supports 8081 only).",
    "  --source-bundle-url-host <host>",
    "  --source-bundle-url-port <port>",
    "  --source-bundle-url-path <path>",
    "  --source-bundle-url-extension <extension>",
    "  --local                      Use local disk manifest (no registration).",
    "  --source-bundle-override-file <path>",
    "  --prod                       Production mode flag (accepted for compatibility).",
    "  -h, --help                   Print this help.",
    "",
    "Preflight:",
    "  Registration runs check `atk auth list m365` (non-interactive, timed out)",
    "  and fail before starting the dev server or modifying the registry when no",
    "  Microsoft 365 sign-in is usable. Sign in with:",
    `    ${SIGN_IN_COMMAND}`,
    "  That sign-in requires a Microsoft 365 work/school account; personal",
    "  Microsoft accounts are not supported (see docs/onboarding.md).",
    "",
    "  Registration runs also refuse to clobber an existing manifest.xml",
    "  registration for the production add-in Id. Run `npm run stop` and close",
    "  every Word window before switching from manifest.xml to manifest.json.",
    "",
    "  Runs that do not register the add-in (`--no-sideload`, `--local`, or the",
    "  web dev-server-only mode) skip the atk sign-in and manifest.xml conflict",
    "  preflight because sideloadAddIn does not register the add-in for",
    "  sideloading (startDebugging may still write other dev-settings keys).",
    "",
    "Dev server ownership:",
    "  On success the dev server this launcher started remains running for the",
    "  debug or browser session, and its PID plus a ToneForge session marker",
    "  (registered true/false, mode, and ownership) are recorded in",
    "  office-addin-debugging's temp debug info so `npm run stop:json` cleans it",
    "  up. The marker is updated after every successful startDebugging, even when",
    "  a prior marker or a pre-existing dev server already exists. A registering",
    "  session keeps stopDebugging cleanup: it unregisters/clears dev settings and",
    "  stops the recorded dev server PID (including a pre-existing server owned by",
    "  an earlier session). A non-registering session with a registered false",
    "  marker never calls stopDebugging, unregister, or atk: it stops and clears",
    "  only its own recorded owned PID. Legacy temp files without a marker keep",
    "  the prior stopDebugging fallback.",
    "  If it reused a pre-existing dev server, stop leaves that server and its",
    "  library PID record untouched and keeps a non-destructive marker so repeated",
    "  stop:json calls stay no-ops; a marker-only session clears its temp state.",
    "  On failure it stops only the dev server started by this run and clears its",
    "  temporary PID state after termination succeeds; a PID record is retained for",
    "  retry when termination fails, and a pre-existing dev server is left",
    "  untouched. A non-registering failure that kills/clears its owned PID state",
    "  leaves a non-destructive marker-only record (registered false, owned false,",
    "  empty devServer) so a later stop:json stays a safe no-op and never calls",
    "  stopDebugging/unregister; failing to record that marker is a reported error.",
    "  While an owned dev server is live from PID save through",
    "  readiness, startDebugging, and proxy verification, SIGINT/SIGTERM run a",
    "  one-shot cleanup before re-raising the signal; listeners are removed only",
    "  after all readiness checks succeed.",
    "",
    "Proxy debugging:",
    "  office-addin-debugging catches packager/Node-debugger start errors and",
    "  still resolves. Proxy mode only supports the default localhost:8081",
    "  packager endpoint: custom --packager-host/--packager-port values (including",
    "  npm config env fallbacks) are rejected before the dev server starts because",
    "  installed office-addin-debugging always starts its Node debugger against",
    "  localhost:8081. When proxy mode requests a packager or Node debugger, the",
    "  launcher verifies the packager status endpoint after startDebugging with a",
    "  bounded timeout and fails non-zero if it is unreachable. Node-debugger",
    "  readiness is inferred from that same packager/proxy endpoint rather than",
    "  probed separately.",
    "",
    "Secondary caveat:",
    "  npm 12 blocks the toolkit CLI/keytar/MSAL install scripts. If sign-in works",
    "  but token persistence fails, review `npm approve-scripts --allow-scripts-pending`.",
  ].join("\n");
}

/**
 * Classify the output of `atk auth list m365` without exposing account data.
 * Signed out is a normal exit-0 message from the CLI, so exit code alone is
 * insufficient.
 */
export function classifyAuthOutput(result, options = {}) {
  const exitCode = result?.exitCode ?? null;
  const stdout = String(result?.stdout ?? "");
  const stderr = String(result?.stderr ?? "");
  const combined = `${stdout}\n${stderr}`;
  const caveatRelevant = INSTALL_SCRIPTS_CAVEAT_PATTERN.test(combined);
  if (result?.timedOut) {
    const timeoutMs = options.timeoutMs;
    return {
      status: "unable-to-check",
      reason:
        timeoutMs === undefined
          ? "atk auth list m365 timed out"
          : `atk auth list m365 timed out after ${timeoutMs}ms`,
      caveatRelevant,
    };
  }
  if (result?.spawnError) {
    return {
      status: "unable-to-check",
      reason: `could not run the installed atk CLI (${messageOf(result.spawnError)})`,
      caveatRelevant,
    };
  }
  if (SIGNED_OUT_PATTERN.test(combined)) {
    return {
      status: "not-signed-in",
      reason: "atk reported no signed-in Microsoft 365 account",
      caveatRelevant,
    };
  }
  if (exitCode !== 0) {
    return {
      status: "unable-to-check",
      reason:
        exitCode === null
          ? "atk auth list m365 did not report an exit code"
          : `atk auth list m365 exited with code ${exitCode}`,
      caveatRelevant,
    };
  }
  if (SIGNED_IN_PATTERN.test(combined)) {
    return { status: "signed-in", reason: null, caveatRelevant };
  }
  return {
    status: "unable-to-check",
    reason: "atk auth list m365 returned an unrecognized sign-in status",
    caveatRelevant,
  };
}

function resolveAtkCommand(rootDir, platform = process.platform, env = process.env) {
  const cliPath = resolve(rootDir, "node_modules/@microsoft/m365agentstoolkit-cli/cli.js");
  if (existsSync(cliPath)) {
    return {
      command: process.execPath,
      args: [cliPath, "auth", "list", "m365", "--interactive", "false"],
      shell: false,
    };
  }
  if (platform === "win32") {
    const cmdPath = resolve(rootDir, "node_modules/.bin/atk.cmd");
    if (existsSync(cmdPath)) {
      return {
        command: env.ComSpec ?? env.COMSPEC ?? "cmd.exe",
        args: ["/d", "/s", "/c", `"${cmdPath}" auth list m365 --interactive false`],
        shell: false,
      };
    }
  } else {
    const binPath = resolve(rootDir, "node_modules/.bin/atk");
    if (existsSync(binPath)) {
      return {
        command: binPath,
        args: ["auth", "list", "m365", "--interactive", "false"],
        shell: false,
      };
    }
  }
  return null;
}

function defaultRunAuthCheck({
  rootDir = repositoryRoot,
  timeoutMs = DEFAULT_AUTH_TIMEOUT_MS,
} = {}) {
  const resolved = resolveAtkCommand(rootDir);
  if (!resolved) {
    return Promise.resolve({
      spawnError: new Error(
        "atk CLI not found in node_modules (@microsoft/m365agentstoolkit-cli is the required office-addin-dev-settings peer)",
      ),
      exitCode: null,
      stdout: "",
      stderr: "",
    });
  }
  return new Promise((resolvePromise) => {
    let settled = false;
    let timer;
    let stdout = "";
    let stderr = "";
    const append = (current, chunk) =>
      current.length >= 262_144 ? current : current + chunk.toString();
    const finish = (value) => {
      if (settled) return;
      settled = true;
      if (timer !== undefined) clearTimeout(timer);
      resolvePromise(value);
    };
    let child;
    try {
      child = spawn(resolved.command, resolved.args, {
        cwd: rootDir,
        env: process.env,
        stdio: ["ignore", "pipe", "pipe"],
        windowsHide: true,
        shell: resolved.shell,
      });
    } catch (error) {
      finish({ spawnError: error, exitCode: null, stdout, stderr });
      return;
    }
    timer = setTimeout(() => {
      try {
        child.kill();
      } catch {
        // Ignore: the timeout result is still the outcome.
      }
      finish({ timedOut: true, exitCode: null, stdout, stderr });
    }, timeoutMs);
    if (child.stdout) {
      child.stdout.on("data", (chunk) => {
        stdout = append(stdout, chunk);
      });
    }
    if (child.stderr) {
      child.stderr.on("data", (chunk) => {
        stderr = append(stderr, chunk);
      });
    }
    child.on("error", (error) => {
      finish({ spawnError: error, exitCode: null, stdout, stderr });
    });
    child.on("close", (code) => {
      finish({ exitCode: code ?? null, stdout, stderr });
    });
  });
}

export async function checkAuthPreflight(deps = {}) {
  const rootDir = deps.rootDir ?? repositoryRoot;
  const timeoutMs = deps.authTimeoutMs ?? DEFAULT_AUTH_TIMEOUT_MS;
  const runAuthCheck = deps.runAuthCheck ?? defaultRunAuthCheck;
  let result;
  try {
    result = await runAuthCheck({ rootDir, timeoutMs });
  } catch (error) {
    result = { spawnError: error, exitCode: null, stdout: "", stderr: "" };
  }
  return classifyAuthOutput(result, { timeoutMs });
}

function defaultGetPackageJsonScript(scriptName, rootDir = repositoryRoot) {
  try {
    const packageJson = JSON.parse(readFileSync(resolve(rootDir, "package.json"), "utf8"));
    const value = packageJson?.scripts?.[scriptName];
    return typeof value === "string" ? value : undefined;
  } catch {
    return undefined;
  }
}

function envPort(value, label) {
  if (value === undefined || value === "") return undefined;
  return parsePortValue(value, label);
}

function sessionModeFor(parsed) {
  if (parsed.platform === "web") return "web-dev-server";
  if (parsed.options.noSideload === true) return "desktop-no-sideload";
  if (parsed.options.local === true) return "desktop-local";
  return "desktop-sideload";
}

function normalizedPackagerHost(value) {
  if (value === undefined || value === null || String(value).trim() === "") {
    return DEFAULT_PACKAGER_HOST;
  }
  return String(value).trim().toLowerCase();
}

function normalizedPackagerPort(value) {
  if (value === undefined || value === null || String(value).trim() === "") {
    return DEFAULT_PACKAGER_PORT;
  }
  return String(value).trim();
}

function assertSupportedProxyPackagerEndpoint(options) {
  if (!proxyReadinessRequired(options)) return;
  const host = normalizedPackagerHost(options.packagerHost);
  const port = normalizedPackagerPort(options.packagerPort);
  if (host === DEFAULT_PACKAGER_HOST && port === DEFAULT_PACKAGER_PORT) return;
  throw new UnifiedDebugError(
    UNIFIED_DEBUG_ERROR_KINDS.usage,
    `Proxy debugging only supports the default packager endpoint localhost:8081. The installed office-addin-debugging runs its Node debugger against localhost:8081 with no arguments and ignores custom packager host/port values (received host '${options.packagerHost ?? ""}', port '${options.packagerPort ?? ""}'). Remove --packager-host/--packager-port or the matching npm config values, or use --debug-method direct.`,
  );
}

/**
 * Translate wrapper options to the `office-addin-debugging` library options.
 * The dev-server command/port are returned separately so the library is never
 * asked to start or probe a second dev server.
 */
export function buildStartRequest(parsed, deps = {}) {
  const env = deps.env ?? process.env;
  const parseApp =
    deps.parseApp ??
    ((text) => {
      const manifest = require("office-addin-manifest");
      return manifest.parseOfficeApp(text);
    });
  const parseDebuggingMethod =
    deps.parseDebuggingMethod ??
    ((text) => {
      const debugging = require("office-addin-debugging");
      return debugging.parseDebuggingMethod(text);
    });
  const getScript = deps.getPackageJsonScript ?? defaultGetPackageJsonScript;
  const options = parsed.options;

  const appText = options.app ?? env.npm_package_config_app_to_debug;
  const app = appText ? parseApp(appText) : undefined;
  const debuggingMethod = parseDebuggingMethod(options.debugMethod);
  const devServerCommandLine = options.devServer ?? getScript("dev-server", deps.rootDir);
  const devServerPort =
    options.devServerPort ??
    envPort(env.npm_package_config_dev_server_port, "npm_package_config_dev_server_port") ??
    DEFAULT_DEV_SERVER_PORT;
  const packagerCommandLine =
    options.packager ?? (env.npm_package_config_packager || getScript("packager", deps.rootDir));
  const document = options.document ?? env.npm_package_config_document;
  const packagerHost = normalizedPackagerHost(
    options.packagerHost ?? env.npm_package_config_packager_host,
  );
  const packagerPort = normalizedPackagerPort(
    options.packagerPort ?? env.npm_package_config_packager_port,
  );
  const sourceBundleOverrideFile =
    options.sourceBundleOverrideFile ?? env.npm_package_config_source_bundle_override_file;

  const appType = parsed.platform === "web" ? "web" : "desktop";
  const enableSideload = appType === "web" ? false : options.noSideload !== true;
  const debuggingOptions = {
    appType,
    app,
    debuggingMethod,
    sourceBundleUrlComponents: {
      host: options.sourceBundleUrlHost,
      port: options.sourceBundleUrlPort,
      path: options.sourceBundleUrlPath,
      extension: options.sourceBundleUrlExtension,
    },
    packagerCommandLine,
    packagerHost,
    packagerPort,
    enableDebugging: options.noDebug !== true,
    enableLiveReload: options.noLiveReload !== true,
    enableSideload,
    openDevTools: options.devTools === true,
    document,
    local: options.local === true,
    sourceBundleOverrideFile,
  };
  assertSupportedProxyPackagerEndpoint(debuggingOptions);

  return {
    manifestPath: parsed.manifestPath,
    devServerCommandLine,
    devServerPort,
    debuggingOptions,
  };
}

function defaultReadManifestId(manifestPath, rootDir = repositoryRoot) {
  const absolutePath = resolve(rootDir, manifestPath);
  const parsed = JSON.parse(readFileSync(absolutePath, "utf8"));
  if (typeof parsed?.id !== "string" || parsed.id.length === 0) {
    throw new Error("manifest JSON is missing an id");
  }
  return parsed.id;
}

async function defaultReadManifestFileId(manifestPath, rootDir = repositoryRoot) {
  const { OfficeAddinManifest } = require("office-addin-manifest");
  const absolutePath = resolve(rootDir, manifestPath);
  const manifestInfo = await OfficeAddinManifest.readManifestFile(absolutePath);
  if (typeof manifestInfo?.id !== "string" || manifestInfo.id.length === 0) {
    throw new Error("manifest is missing an id");
  }
  return manifestInfo.id;
}

async function findXmlRegistrationConflict(manifestId, deps = {}) {
  const getRegisteredAddIns =
    deps.getRegisteredAddIns ??
    (() => {
      const devSettings = require("office-addin-dev-settings");
      return devSettings.getRegisteredAddIns();
    });
  const readManifestFileId = deps.readManifestFileId ?? defaultReadManifestFileId;
  let entries;
  try {
    entries = await getRegisteredAddIns();
  } catch {
    // Read-only diagnostic: a registry read failure must not block preflight.
    return null;
  }
  if (!Array.isArray(entries)) return null;
  for (const entry of entries) {
    if (!entry || typeof entry.manifestPath !== "string") continue;
    if (win32.basename(entry.manifestPath).toLowerCase() !== XML_MANIFEST_PATH) continue;
    let entryId = typeof entry.id === "string" ? entry.id : "";
    if (entryId.length === 0) {
      // Legacy registrations were keyed by manifest path, so
      // getRegisteredAddIns() reports id "" with the path as manifestPath.
      // Resolve the id from that manifest and tolerate stale/unreadable paths.
      try {
        entryId = await readManifestFileId(entry.manifestPath, deps.rootDir ?? repositoryRoot);
      } catch {
        continue;
      }
    }
    if (entryId === manifestId) return entry;
  }
  return null;
}

function defaultIsDevServerRunning(port) {
  const debugging = require("office-addin-debugging");
  return debugging.isDevServerRunning(port);
}

function defaultSpawnDevServer(commandLine, { rootDir = repositoryRoot } = {}) {
  const child = spawn(commandLine, [], {
    cwd: rootDir,
    detached: true,
    shell: true,
    stdio: "ignore",
    windowsHide: false,
  });
  child.on("error", (error) => {
    console.error(`Unable to run dev-server command '${commandLine}': ${messageOf(error)}`);
  });
  child.unref();
  return child;
}

export function resolveDebugInfoPath(deps = {}) {
  if (deps.debugInfoPath !== undefined) return resolve(deps.debugInfoPath);
  return resolve(deps.tmpdir ?? tmpdir(), DEBUG_INFO_FILE_NAME);
}

function readDebugInfoRecord(deps = {}) {
  const path = resolveDebugInfoPath(deps);
  if (!existsSync(path)) return { path, exists: false, parsed: undefined, parseError: undefined };
  try {
    return {
      path,
      exists: true,
      parsed: JSON.parse(readFileSync(path, "utf8")),
      parseError: undefined,
    };
  } catch (error) {
    return { path, exists: true, parsed: undefined, parseError: error };
  }
}

export function defaultSaveDevServerPid(pid, deps = {}, session) {
  const record = { devServer: { processId: pid } };
  if (session !== undefined) {
    record.toneforge = {
      registered: session.registered === true,
      mode: session.mode,
      owned: session.owned !== false,
    };
  }
  writeFileSync(resolveDebugInfoPath(deps), JSON.stringify(record, null, 4), "utf8");
}

function readExistingDevServerInfo(path) {
  if (!existsSync(path)) return {};
  try {
    const parsed = JSON.parse(readFileSync(path, "utf8"));
    const devServer = parsed?.devServer;
    if (devServer && typeof devServer === "object" && !Array.isArray(devServer)) {
      return devServer;
    }
  } catch {
    // A corrupt temp file is replaced by the current session marker.
  }
  return {};
}

function defaultPersistSessionMarker(session, deps = {}) {
  const path = resolveDebugInfoPath(deps);
  const markerOnly = session.markerOnly === true;
  const devServer = markerOnly ? {} : { ...readExistingDevServerInfo(path) };
  if (!markerOnly && Number.isInteger(session.pid) && session.pid > 0) {
    devServer.processId = session.pid;
  }
  const record = {
    devServer,
    toneforge: {
      registered: session.registered === true,
      mode: session.mode,
      owned: session.owned === true,
    },
  };
  writeFileSync(path, JSON.stringify(record, null, 4), "utf8");
  return record;
}

function clearDebugInfoForPidDetailed(pid, deps = {}) {
  const path = resolveDebugInfoPath(deps);
  if (!existsSync(path)) return { cleared: false, missing: true, reason: "missing" };
  let parsed;
  try {
    parsed = JSON.parse(readFileSync(path, "utf8"));
  } catch {
    return { cleared: false, missing: false, reason: "unreadable" };
  }
  if (parsed?.devServer?.processId !== pid) {
    return { cleared: false, missing: false, reason: "mismatch" };
  }
  unlinkSync(path);
  return { cleared: true, missing: false, reason: "cleared" };
}

export function defaultClearDevServerPid(pid, deps = {}) {
  return clearDebugInfoForPidDetailed(pid, deps).cleared;
}

async function defaultKillDevServer(pid, { platform = process.platform } = {}) {
  if (!Number.isInteger(pid) || pid <= 0) {
    throw new Error(`Refusing to stop invalid dev-server process id: ${pid}`);
  }
  if (platform === "win32") {
    await new Promise((resolvePromise, reject) => {
      const killer = spawn("taskkill", ["/pid", String(pid), "/T", "/F"], {
        stdio: "ignore",
        windowsHide: true,
      });
      killer.on("error", reject);
      killer.on("close", (code) => {
        if (code === 0 || code === 128) resolvePromise();
        else reject(new Error(`taskkill exited with code ${code}`));
      });
    });
    return;
  }
  try {
    process.kill(-pid, "SIGTERM");
  } catch {
    try {
      process.kill(pid, "SIGTERM");
    } catch (error) {
      if (error?.code !== "ESRCH") throw error;
    }
  }
}

async function cleanupOwnedDevServer({ pid, deps, failureMarker }) {
  const kill = deps.killDevServer ?? defaultKillDevServer;
  const errors = [];
  let killed = false;
  let cleared = false;
  let pidStateMissing = false;
  try {
    await kill(pid);
    killed = true;
  } catch (error) {
    errors.push(`stop process ${pid}: ${messageOf(error)}`);
  }
  if (killed) {
    try {
      if (typeof deps.clearDevServerPid === "function") {
        const result = await deps.clearDevServerPid(pid);
        if (result === false) {
          errors.push(
            `clear temporary PID state: the PID file did not match process ${pid} or could not be removed`,
          );
        } else {
          cleared = true;
        }
      } else {
        const result = clearDebugInfoForPidDetailed(pid, deps);
        if (result.cleared) {
          cleared = true;
        } else if (result.missing) {
          pidStateMissing = true;
        } else if (result.reason === "mismatch") {
          errors.push(`clear temporary PID state: the PID file did not match process ${pid}`);
        } else {
          errors.push(
            `clear temporary PID state: the PID file could not be read or parsed for process ${pid}`,
          );
        }
      }
    } catch (error) {
      errors.push(`clear temporary PID state: ${messageOf(error)}`);
    }
  }
  if (failureMarker && killed && (cleared || pidStateMissing)) {
    try {
      const saveSessionMarker =
        deps.saveSessionMarker ??
        ((activeSession) => defaultPersistSessionMarker(activeSession, deps));
      await saveSessionMarker({
        registered: false,
        mode: failureMarker.mode,
        owned: false,
        markerOnly: true,
      });
    } catch (error) {
      errors.push(`record safe non-registering session marker: ${messageOf(error)}`);
    }
  }
  let summary;
  if (killed && cleared) {
    summary = `Stopped the dev server started by this run (process id ${pid}) and cleared its temporary PID state.`;
  } else if (killed && pidStateMissing) {
    summary = `Stopped the dev server started by this run (process id ${pid}); no temporary PID state was present to clear.`;
  } else if (killed) {
    summary = `Stopped the dev server started by this run (process id ${pid}) but did not clear its temporary PID state.`;
  } else {
    summary = `Could not stop the dev server started by this run (process id ${pid}); its temporary PID state was retained for retry.`;
  }
  return {
    errors,
    killed,
    cleared,
    pidStateMissing,
    summary,
    warning: errors.length === 0 ? "" : ` Cleanup warning: ${errors.join("; ")}.`,
  };
}

async function startOwnedDevServer(request, deps, session) {
  const log = deps.log ?? ((message) => console.log(message));
  const port = request.devServerPort;
  const isRunning = deps.isDevServerRunning ?? defaultIsDevServerRunning;
  let alreadyRunning;
  try {
    alreadyRunning = await isRunning(port);
  } catch (error) {
    throw new UnifiedDebugError(
      UNIFIED_DEBUG_ERROR_KINDS.devServerFailed,
      `Unable to check whether the dev server is already running on port ${port}: ${messageOf(error)}`,
    );
  }
  if (alreadyRunning) {
    log(`The dev server is already running on port ${port}.`);
    return { owned: false, pid: undefined, alreadyRunning: true };
  }
  if (!request.devServerCommandLine) {
    return { owned: false, pid: undefined, alreadyRunning: false };
  }

  log(`Starting the dev server... (${request.devServerCommandLine})`);
  const spawnDevServer = deps.spawnDevServer ?? defaultSpawnDevServer;
  let child;
  try {
    child = await spawnDevServer(request.devServerCommandLine, {
      rootDir: deps.rootDir ?? repositoryRoot,
    });
  } catch (error) {
    throw new UnifiedDebugError(
      UNIFIED_DEBUG_ERROR_KINDS.devServerFailed,
      `Unable to start the dev server (${request.devServerCommandLine}): ${messageOf(error)}`,
    );
  }
  const pid = child && Number.isInteger(child.pid) ? child.pid : undefined;
  if (pid === undefined) {
    throw new UnifiedDebugError(
      UNIFIED_DEBUG_ERROR_KINDS.devServerFailed,
      `Unable to determine the process id of the dev server started for '${request.devServerCommandLine}'.`,
    );
  }
  const failureMarker = session?.registered === false ? { mode: session.mode } : undefined;
  const savePid =
    deps.saveDevServerPid ??
    ((ownedPid) => defaultSaveDevServerPid(ownedPid, deps, { ...session, owned: true }));
  try {
    await savePid(pid);
  } catch (error) {
    const cleanup = await cleanupOwnedDevServer({ pid, deps, failureMarker });
    throw new UnifiedDebugError(
      UNIFIED_DEBUG_ERROR_KINDS.devServerFailed,
      `Unable to record the dev server process id (${pid}); ${cleanup.summary}${cleanup.warning} Original error: ${messageOf(error)}`,
    );
  }

  const signalGuard = installOwnedDevServerSignalCleanup(pid, deps, failureMarker);
  const timeoutMs = deps.devServerStartupTimeoutMs ?? DEFAULT_DEV_SERVER_STARTUP_TIMEOUT_MS;
  const pollIntervalMs = deps.devServerPollIntervalMs ?? DEFAULT_DEV_SERVER_POLL_INTERVAL_MS;
  const now = deps.now ?? Date.now;
  const sleep =
    deps.sleep ?? ((milliseconds) => new Promise((done) => setTimeout(done, milliseconds)));
  const deadline = now() + timeoutMs;
  let ready = false;
  let readinessError;
  try {
    // Bounded polling; the dev server is local and the loop stops at the deadline.
    while (true) {
      const probe = await raceWithSignal(isRunning(port), signalGuard);
      if (signalGuard.triggered || probe === SIGNAL_INTERRUPTED) break;
      if (probe) {
        ready = true;
        break;
      }
      if (now() >= deadline) break;
      const pause = await raceWithSignal(sleep(pollIntervalMs), signalGuard);
      if (signalGuard.triggered || pause === SIGNAL_INTERRUPTED) break;
    }
  } catch (error) {
    readinessError = error;
  }

  if (signalGuard.triggered) {
    const cleanup = await signalGuard.waitForCleanup();
    signalGuard.remove();
    throw new UnifiedDebugError(
      UNIFIED_DEBUG_ERROR_KINDS.interrupted,
      `Interrupted by ${signalGuard.signal} while waiting for the dev server on port ${port}. ${cleanup?.summary ?? ""}${cleanup?.warning ?? ""}`,
    );
  }
  if (readinessError) {
    const cleanup = await signalGuard.cleanup();
    signalGuard.remove();
    if (signalGuard.triggered) {
      const interruptedCleanup = await signalGuard.waitForCleanup();
      throw new UnifiedDebugError(
        UNIFIED_DEBUG_ERROR_KINDS.interrupted,
        `Interrupted by ${signalGuard.signal} while verifying the dev server on port ${port}. ${interruptedCleanup?.summary ?? ""}${interruptedCleanup?.warning ?? ""}`,
      );
    }
    throw new UnifiedDebugError(
      UNIFIED_DEBUG_ERROR_KINDS.devServerFailed,
      `Unable to verify the dev server on port ${port}: ${messageOf(readinessError)} ${cleanup.summary}${cleanup.warning}`,
    );
  }
  if (!ready) {
    const cleanup = await signalGuard.cleanup();
    signalGuard.remove();
    if (signalGuard.triggered) {
      const interruptedCleanup = await signalGuard.waitForCleanup();
      throw new UnifiedDebugError(
        UNIFIED_DEBUG_ERROR_KINDS.interrupted,
        `Interrupted by ${signalGuard.signal} while waiting for the dev server on port ${port}. ${interruptedCleanup?.summary ?? ""}${interruptedCleanup?.warning ?? ""}`,
      );
    }
    throw new UnifiedDebugError(
      UNIFIED_DEBUG_ERROR_KINDS.devServerFailed,
      `The dev server did not become ready on port ${port} within ${timeoutMs}ms. ${cleanup.summary}${cleanup.warning}`,
    );
  }
  log(`The dev server is running on port ${port}. Process id: ${pid}`);
  return { owned: true, pid, alreadyRunning: false, signalGuard };
}

function defaultStartDebugging(manifestPath, options) {
  const debugging = require("office-addin-debugging");
  if (typeof debugging.startDebugging !== "function") {
    throw new Error("office-addin-debugging did not export startDebugging.");
  }
  return debugging.startDebugging(manifestPath, options);
}

function defaultStopDebugging(manifestPath) {
  const debugging = require("office-addin-debugging");
  if (typeof debugging.stopDebugging !== "function") {
    throw new Error("office-addin-debugging did not export stopDebugging.");
  }
  return debugging.stopDebugging(manifestPath);
}

function registrationFailureMessage({
  error,
  owned,
  cleanup,
  preexisting,
  caveatRelevant,
  heading = "Unified-manifest registration failed",
}) {
  const lines = [`${heading}: ${messageOf(error)}`];
  if (owned && cleanup) {
    lines.push(cleanup.summary);
    if (cleanup.errors.length > 0) {
      lines.push(`Cleanup warning: ${cleanup.errors.join("; ")}.`);
    }
  } else if (preexisting) {
    lines.push("A pre-existing dev server was left untouched.");
  }
  if (SIGN_IN_HINT_PATTERN.test(messageOf(error))) {
    lines.push(
      `If the registration error reports HTTP 401 or an expired token, renew the sign-in:\n  ${SIGN_IN_COMMAND}`,
    );
  }
  if (caveatRelevant) {
    lines.push(
      "Secondary caveat: npm 12 blocks the toolkit CLI/keytar/MSAL install scripts; if sign-in works but token persistence fails, review `npm approve-scripts --allow-scripts-pending`.",
    );
  }
  return lines.join("\n");
}

function defaultExitOnSignal(signal) {
  try {
    process.kill(process.pid, signal);
  } catch {
    // Fall through to the conventional exit code below.
  }
  process.exit(signal === "SIGINT" ? 130 : signal === "SIGTERM" ? 143 : 1);
}

const SIGNAL_INTERRUPTED = Symbol("unified-debug-signal-interrupted");

function raceWithSignal(promise, signalGuard) {
  if (!signalGuard) return promise;
  return Promise.race([Promise.resolve(promise), signalGuard.interrupted]);
}

function installOwnedDevServerSignalCleanup(pid, deps, failureMarker) {
  const target = deps.signalTarget ?? process;
  const exit = deps.exitOnSignal ?? defaultExitOnSignal;
  const log = deps.log ?? ((message) => console.log(message));
  const signals = ["SIGINT", "SIGTERM"];
  const handlers = new Map();
  let triggeredSignal;
  let cleanupPromise;
  let resolveInterrupted;
  const interrupted = new Promise((resolvePromise) => {
    resolveInterrupted = resolvePromise;
  });
  const remove = () => {
    for (const signal of signals) {
      const handler = handlers.get(signal);
      if (handler && typeof target.removeListener === "function") {
        target.removeListener(signal, handler);
      }
    }
    handlers.clear();
  };
  const cleanup = () => {
    if (cleanupPromise === undefined) {
      cleanupPromise = cleanupOwnedDevServer({ pid, deps, failureMarker });
    }
    return cleanupPromise;
  };
  const handle = (signal) => {
    // One-shot: ignore a second signal until cleanup and re-raise complete.
    if (triggeredSignal !== undefined) return;
    triggeredSignal = signal;
    resolveInterrupted(SIGNAL_INTERRUPTED);
    cleanupPromise = cleanup().then((result) => {
      log(`Received ${signal}; ${result.summary}${result.warning}`);
      remove();
      try {
        exit(signal);
      } catch (error) {
        log(`Unable to exit after ${signal} cleanup: ${messageOf(error)}`);
      }
      return result;
    });
  };
  for (const signal of signals) {
    const handler = () => handle(signal);
    handlers.set(signal, handler);
    target.on(signal, handler);
  }
  return {
    remove,
    cleanup,
    interrupted,
    get triggered() {
      return triggeredSignal !== undefined;
    },
    get signal() {
      return triggeredSignal;
    },
    waitForCleanup() {
      return cleanupPromise ?? Promise.resolve(undefined);
    },
  };
}

async function defaultIsPackagerRunning(statusUrl, timeoutMs = DEFAULT_PACKAGER_PROBE_TIMEOUT_MS) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  if (typeof timer.unref === "function") timer.unref();
  try {
    const response = await fetch(statusUrl, { signal: controller.signal });
    const text = await response.text();
    return text === "packager-status:running";
  } finally {
    clearTimeout(timer);
  }
}

function proxyReadinessRequired(options) {
  return (
    options.appType === "desktop" &&
    options.debuggingMethod === PROXY_DEBUGGING_METHOD &&
    (Boolean(options.packagerCommandLine) || options.enableDebugging === true)
  );
}

function probeTimeoutError(timeoutMs) {
  return new Error(`packager status probe timed out after ${timeoutMs}ms`);
}

async function runProbeWithTimeout(promise, timeoutMs) {
  let timer;
  try {
    return await Promise.race([
      promise,
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(probeTimeoutError(timeoutMs)), timeoutMs);
        if (typeof timer.unref === "function") timer.unref();
      }),
    ]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

function probeFailureReason(error, timeoutMs) {
  const name = error?.name;
  if (name === "AbortError" || name === "TimeoutError") {
    return `packager status probe timed out after ${timeoutMs}ms`;
  }
  return messageOf(error);
}

async function checkProxyReadiness(request, deps) {
  const options = request.debuggingOptions;
  if (!proxyReadinessRequired(options)) return { required: false, ok: true };
  const host = normalizedPackagerHost(options.packagerHost);
  const port = normalizedPackagerPort(options.packagerPort);
  const statusUrl = `http://${host}:${port}/status`;
  const timeoutMs = deps.packagerProbeTimeoutMs ?? DEFAULT_PACKAGER_PROBE_TIMEOUT_MS;
  const isPackagerRunning =
    deps.isPackagerRunning ?? ((targetUrl) => defaultIsPackagerRunning(targetUrl, timeoutMs));
  try {
    const running = await runProbeWithTimeout(
      Promise.resolve().then(() => isPackagerRunning(statusUrl)),
      timeoutMs,
    );
    if (running) return { required: true, ok: true, statusUrl };
    return { required: true, ok: false, statusUrl, reason: "not reachable" };
  } catch (error) {
    return { required: true, ok: false, statusUrl, reason: probeFailureReason(error, timeoutMs) };
  }
}

function proxyFailureMessage({ check, owned, cleanup, preexisting }) {
  const lines = [
    `Unified-manifest proxy debug failed: the packager/Node-debugger status endpoint ${check.statusUrl} is not reachable (${check.reason}).`,
    "office-addin-debugging catches packager and Node-debugger start errors, logs them, and still resolves startDebugging; the launcher verifies the packager status endpoint with a bounded timeout after startDebugging returns and fails non-zero instead.",
    "Installed office-addin-debugging starts its Node debugger against localhost:8081 with no arguments, so proxy mode only supports that default packager endpoint.",
    "Node-debugger readiness is inferred from this same packager/proxy endpoint rather than probed separately.",
  ];
  if (owned && cleanup) {
    lines.push(cleanup.summary);
    if (cleanup.errors.length > 0) {
      lines.push(`Cleanup warning: ${cleanup.errors.join("; ")}.`);
    }
  } else if (preexisting) {
    lines.push("A pre-existing dev server was left untouched.");
  }
  return lines.join("\n");
}

function parsedRegistersAddIn(parsed) {
  return (
    parsed.platform !== "web" && parsed.options.noSideload !== true && parsed.options.local !== true
  );
}

export async function executeUnifiedStart(parsed, deps = {}) {
  const registersAddIn = parsedRegistersAddIn(parsed);
  const devServerOnly = parsed.platform === "web";
  const session = { registered: registersAddIn, mode: sessionModeFor(parsed) };

  if (registersAddIn) {
    const readManifestId = deps.readManifestId ?? defaultReadManifestId;
    let manifestId;
    try {
      manifestId = await readManifestId(parsed.manifestPath, deps.rootDir ?? repositoryRoot);
    } catch (error) {
      throw new UnifiedDebugError(
        UNIFIED_DEBUG_ERROR_KINDS.usage,
        `Unable to read the unified manifest id from '${parsed.manifestPath}': ${messageOf(error)}`,
      );
    }

    const auth = await checkAuthPreflight(deps);
    if (auth.status === "not-signed-in") {
      throw new UnifiedDebugError(
        UNIFIED_DEBUG_ERROR_KINDS.notSignedIn,
        authFailureMessage(UNIFIED_DEBUG_ERROR_KINDS.notSignedIn, auth.reason, auth.caveatRelevant),
      );
    }
    if (auth.status !== "signed-in") {
      throw new UnifiedDebugError(
        UNIFIED_DEBUG_ERROR_KINDS.authCheckFailed,
        authFailureMessage(
          UNIFIED_DEBUG_ERROR_KINDS.authCheckFailed,
          auth.reason,
          auth.caveatRelevant,
        ),
      );
    }

    const conflict = await findXmlRegistrationConflict(manifestId, deps);
    if (conflict) {
      throw new UnifiedDebugError(
        UNIFIED_DEBUG_ERROR_KINDS.manifestSwitchRequired,
        [
          `Unified-manifest start blocked: add-in Id ${manifestId} is currently registered to manifest.xml (${conflict.manifestPath}).`,
          "Both manifests share the same add-in Id, and Word keeps the registered manifest until it is unregistered and every Word window is closed.",
          "Run:",
          "  npm run stop",
          "Then close every Word window (a background Word process keeps the registration) and retry the unified-manifest command.",
          "No dev server was started and no registry entry was modified.",
        ].join("\n"),
      );
    }
  }

  let request;
  try {
    request = buildStartRequest(parsed, deps);
  } catch (error) {
    throw new UnifiedDebugError(UNIFIED_DEBUG_ERROR_KINDS.usage, messageOf(error));
  }

  const devServer = await startOwnedDevServer(request, deps, session);
  const log = deps.log ?? ((message) => console.log(message));
  const signalGuard = devServer.signalGuard;
  const startDebugging = deps.startDebugging ?? defaultStartDebugging;
  const failureMarker = registersAddIn ? undefined : { mode: session.mode };
  const persistSessionMarker = async (owned, pid) => {
    const saveSessionMarker =
      deps.saveSessionMarker ??
      ((activeSession) => defaultPersistSessionMarker(activeSession, deps));
    try {
      await saveSessionMarker({
        ...session,
        owned,
        ...(Number.isInteger(pid) && pid > 0 ? { pid } : {}),
      });
      return { ok: true };
    } catch (error) {
      return { ok: false, error };
    }
  };

  const cleanupOwnedForFailure = async () => {
    if (!devServer.owned) return undefined;
    if (signalGuard) {
      const cleanup = await signalGuard.cleanup();
      signalGuard.remove();
      return cleanup;
    }
    return cleanupOwnedDevServer({ pid: devServer.pid, deps, failureMarker });
  };
  const throwIfInterrupted = async (context) => {
    if (!signalGuard?.triggered) return;
    const cleanup = await signalGuard.waitForCleanup();
    signalGuard.remove();
    throw new UnifiedDebugError(
      UNIFIED_DEBUG_ERROR_KINDS.interrupted,
      `Interrupted by ${signalGuard.signal} while ${context}. ${cleanup?.summary ?? ""}${cleanup?.warning ?? ""}`,
    );
  };

  let startError;
  try {
    const startResult = await raceWithSignal(
      startDebugging(request.manifestPath, request.debuggingOptions),
      signalGuard,
    );
    if (startResult === SIGNAL_INTERRUPTED) startError = undefined;
  } catch (error) {
    startError = error;
  }
  await throwIfInterrupted("starting unified-manifest debugging");

  if (startError) {
    const cleanup = await cleanupOwnedForFailure();
    await throwIfInterrupted("starting unified-manifest debugging");
    let markerWarning = "";
    if (!registersAddIn && !devServer.owned) {
      const markerResult = await persistSessionMarker(false, undefined);
      if (!markerResult.ok) {
        markerWarning = ` Unable to record the non-registering safe session marker: ${messageOf(markerResult.error)}.`;
      }
    }
    const caveatRelevant = INSTALL_SCRIPTS_CAVEAT_PATTERN.test(messageOf(startError));
    throw new UnifiedDebugError(
      registersAddIn
        ? UNIFIED_DEBUG_ERROR_KINDS.registrationFailed
        : UNIFIED_DEBUG_ERROR_KINDS.startFailed,
      `${registrationFailureMessage({
        error: startError,
        owned: devServer.owned,
        cleanup,
        preexisting: devServer.alreadyRunning,
        caveatRelevant,
        heading: registersAddIn
          ? "Unified-manifest registration failed"
          : devServerOnly
            ? "Unified-manifest web debug start failed"
            : "Unified-manifest debug start failed",
      })}${markerWarning}`,
    );
  }

  const markerResult = await persistSessionMarker(devServer.owned, devServer.pid);
  if (!markerResult.ok) {
    log(`Unable to record the unified-manifest session marker: ${messageOf(markerResult.error)}`);
    if (!registersAddIn) {
      const cleanup = await cleanupOwnedForFailure();
      await throwIfInterrupted("recording the unified-manifest session marker");
      throw new UnifiedDebugError(
        UNIFIED_DEBUG_ERROR_KINDS.markerFailed,
        [
          `Unable to record the non-registering unified-manifest session marker: ${messageOf(markerResult.error)}.`,
          "Without the marker a later `npm run stop:json` could fall back to stopDebugging and unregister the production add-in Id, so the start is treated as failed.",
          cleanup?.summary,
          cleanup?.warning,
        ]
          .filter((line) => typeof line === "string" && line.length > 0)
          .join(" "),
      );
    }
  }

  const proxyCheck = await raceWithSignal(checkProxyReadiness(request, deps), signalGuard);
  await throwIfInterrupted("verifying proxy debugging readiness");

  if (proxyCheck.required && !proxyCheck.ok) {
    const cleanup = await cleanupOwnedForFailure();
    await throwIfInterrupted("verifying proxy debugging readiness");
    throw new UnifiedDebugError(
      UNIFIED_DEBUG_ERROR_KINDS.proxyFailed,
      proxyFailureMessage({
        check: proxyCheck,
        owned: devServer.owned,
        cleanup,
        preexisting: devServer.alreadyRunning,
      }),
    );
  }

  signalGuard?.remove();
  log("Debugging started.");
  if (devServerOnly || parsed.options.noSideload === true) {
    log(
      "The dev server remains running for the debug session; stop it with `npm run stop:json` when finished.",
    );
  }
  return { status: "started", exitCode: 0 };
}

export async function executeUnifiedStop(parsed, deps = {}) {
  const record = readDebugInfoRecord(deps);
  const marker = record.parsed?.toneforge;
  if (marker && marker.registered === false) {
    return stopNonRegisteringSession(record, deps);
  }
  const stopDebugging = deps.stopDebugging ?? defaultStopDebugging;
  try {
    await stopDebugging(parsed.manifestPath);
  } catch (error) {
    throw new UnifiedDebugError(
      UNIFIED_DEBUG_ERROR_KINDS.stopFailed,
      `Failed to stop unified-manifest debugging: ${messageOf(error)}`,
    );
  }
  clearSessionMarkerAfterStop(deps);
  return { status: "stopped", exitCode: 0 };
}

export async function runUnifiedDebug({ argv = process.argv.slice(2), deps = {} } = {}) {
  const parsed = parseUnifiedDebugArgs(argv);
  if (parsed.command === "help") {
    const log = deps.log ?? ((message) => console.log(message));
    log(formatUsageHelp());
    return { status: "help", exitCode: 0 };
  }
  if (parsed.command === "stop") {
    return executeUnifiedStop(parsed, deps);
  }
  return executeUnifiedStart(parsed, deps);
}

function stopNonRegisteringSession(record, deps) {
  const log = deps.log ?? ((message) => console.log(message));
  const marker = record.parsed?.toneforge;
  const rawPid = record.parsed?.devServer?.processId;
  const pid = Number.isInteger(rawPid) && rawPid > 0 ? rawPid : undefined;
  if (marker?.owned === false && pid !== undefined) {
    log(
      `Pre-existing dev server (process id ${pid}) was not started by this non-registering unified-manifest session; it was left running, its temporary PID record was preserved, and registration was not changed.`,
    );
    return Promise.resolve({ status: "stopped", exitCode: 0 });
  }
  if (pid === undefined) {
    try {
      unlinkSync(record.path);
    } catch (error) {
      if (error?.code !== "ENOENT") {
        throw new UnifiedDebugError(
          UNIFIED_DEBUG_ERROR_KINDS.stopFailed,
          `Failed to clear non-registering unified-manifest session state '${record.path}': ${messageOf(error)}. No process was stopped and registration was not changed.`,
        );
      }
    }
    log(
      "No owned dev server was recorded for this non-registering unified-manifest session; registration was not changed.",
    );
    return Promise.resolve({ status: "stopped", exitCode: 0 });
  }
  return cleanupOwnedDevServer({ pid, deps }).then((cleanup) => {
    if (!cleanup.killed || (!cleanup.cleared && !cleanup.pidStateMissing)) {
      throw new UnifiedDebugError(
        UNIFIED_DEBUG_ERROR_KINDS.stopFailed,
        `Failed to stop non-registering unified-manifest debugging: ${cleanup.summary}${cleanup.warning}`,
      );
    }
    log(`${cleanup.summary}${cleanup.warning}`);
    return { status: "stopped", exitCode: 0 };
  });
}

function clearSessionMarkerAfterStop(deps = {}) {
  const record = readDebugInfoRecord(deps);
  if (!record.exists || record.parsed?.toneforge === undefined) return;
  try {
    unlinkSync(record.path);
  } catch {
    // The stop path already succeeded; marker cleanup is best effort.
  }
}

function defaultWriteError(message) {
  return new Promise((resolvePromise) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      resolvePromise();
    };
    try {
      process.stderr.write(`${message}\n`, finish);
    } catch {
      finish();
    }
  });
}

export async function main({
  argv = process.argv.slice(2),
  deps = {},
  writeError = defaultWriteError,
  exit = (exitCode) => process.exit(exitCode),
  setExitCode = (exitCode) => {
    process.exitCode = exitCode;
  },
} = {}) {
  try {
    const outcome = await runUnifiedDebug({ argv, deps });
    setExitCode(outcome.exitCode);
    return outcome.exitCode;
  } catch (error) {
    let exitCode;
    let message;
    if (error instanceof UnifiedDebugError) {
      exitCode = error.exitCode;
      message = `ToneForge unified-manifest debug failed [${error.kind}]: ${error.message}`;
    } else {
      exitCode = 1;
      message = `ToneForge unified-manifest debug failed: ${error?.stack ?? error}`;
    }
    try {
      await writeError(message);
    } catch {
      // Best effort: still terminate with the computed code.
    }
    setExitCode(exitCode);
    exit(exitCode);
    return exitCode;
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  void main();
}
