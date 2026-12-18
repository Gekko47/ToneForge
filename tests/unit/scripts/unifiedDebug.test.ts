import { spawnSync } from "node:child_process";
import { EventEmitter } from "node:events";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, it, vi } from "vitest";
import {
  AUTH_VERIFY_COMMAND,
  buildStartRequest,
  checkAuthPreflight,
  classifyAuthOutput,
  DEBUG_INFO_FILE_NAME,
  DEFAULT_DEV_SERVER_PORT,
  defaultClearDevServerPid,
  defaultSaveDevServerPid,
  formatUsageHelp,
  main,
  parseUnifiedDebugArgs,
  resolveDebugInfoPath,
  runUnifiedDebug,
  SIGN_IN_COMMAND,
  UnifiedDebugError,
  UNIFIED_DEBUG_ERROR_KINDS,
  type UnifiedDebugDeps,
} from "../../../scripts/unified-debug.mjs";

const PRODUCTION_ID = "96df86d6-ce2f-42e9-8fba-916143aeeb5c";
const MANIFEST_PATH = "manifest.json";

function rejectionOf(promise: Promise<unknown>): Promise<UnifiedDebugError> {
  return promise.then(
    () => {
      throw new Error("Expected promise to reject");
    },
    (error: unknown) => {
      if (!(error instanceof UnifiedDebugError)) {
        throw new Error(`Expected UnifiedDebugError, got ${String(error)}`);
      }
      return error;
    },
  );
}

function baseDeps(overrides: Partial<UnifiedDebugDeps> = {}): UnifiedDebugDeps {
  return {
    log: vi.fn(),
    readManifestId: vi.fn(async () => PRODUCTION_ID),
    runAuthCheck: vi.fn(async () => ({
      exitCode: 0,
      stdout: "Your Microsoft 365 account is: someone@example.test.",
      stderr: "",
    })),
    getRegisteredAddIns: vi.fn(async () => []),
    readManifestFileId: vi.fn(async () => PRODUCTION_ID),
    parseApp: vi.fn((text: string) => text.toLowerCase()),
    parseDebuggingMethod: vi.fn((text: string | undefined) =>
      text === "proxy" ? 1 : text === "direct" ? 0 : undefined,
    ),
    getPackageJsonScript: vi.fn((name: string) =>
      name === "dev-server" ? "npm run dev" : undefined,
    ),
    isDevServerRunning: vi.fn(async () => false),
    isPackagerRunning: vi.fn(async () => true),
    spawnDevServer: vi.fn(async () => ({ pid: 4321 })),
    saveDevServerPid: vi.fn(async () => {}),
    saveSessionMarker: vi.fn(async () => {}),
    clearDevServerPid: vi.fn(async () => true),
    killDevServer: vi.fn(async () => {}),
    startDebugging: vi.fn(async () => {}),
    stopDebugging: vi.fn(async () => {}),
    ...overrides,
  };
}

describe("unified debug argument parsing", () => {
  it("normalizes mixed-case platforms before downstream decisions", () => {
    const upper = parseUnifiedDebugArgs(["start", MANIFEST_PATH, "WEB"]);
    expect(upper.command).toBe("start");
    if (upper.command !== "start") return;
    expect(upper.platform).toBe("web");
    const mixed = parseUnifiedDebugArgs(["start", MANIFEST_PATH, "Web"]);
    if (mixed.command !== "start") return;
    expect(mixed.platform).toBe("web");
    const desktop = parseUnifiedDebugArgs(["start", MANIFEST_PATH, "Desktop"]);
    if (desktop.command !== "start") return;
    expect(desktop.platform).toBe("desktop");
    const win32 = parseUnifiedDebugArgs(["start", MANIFEST_PATH, "WiN32"]);
    if (win32.command !== "start") return;
    expect(win32.platform).toBe("desktop");
  });

  it("keeps the VS Code task arguments and maps desktop defaults", () => {
    const parsed = parseUnifiedDebugArgs(["start", "manifest.json", "desktop", "--app", "Word"]);
    expect(parsed.command).toBe("start");
    if (parsed.command !== "start") return;
    expect(parsed.manifestPath).toBe(MANIFEST_PATH);
    expect(parsed.platform).toBe("desktop");
    expect(parsed.options.app).toBe("Word");
  });

  it("defaults the sideload form to desktop and parses every start option", () => {
    const parsed = parseUnifiedDebugArgs([
      "start",
      "manifest.json",
      "--app=Word",
      "--debug-method",
      "proxy",
      "--dev-server",
      "npm run dev",
      "--dev-server-port=4100",
      "--document",
      "https://example.test/doc.docx",
      "--packager",
      "npm run packager",
      "--packager-host",
      "localhost",
      "--packager-port",
      "8081",
      "--source-bundle-url-host",
      "localhost",
      "--source-bundle-url-port",
      "8081",
      "--source-bundle-url-path",
      "bundle",
      "--source-bundle-url-extension",
      ".js",
      "--source-bundle-override-file",
      "override.js",
      "--no-debug",
      "--no-live-reload",
      "--no-sideload",
      "--dev-tools",
      "--local",
      "--prod",
    ]);
    expect(parsed.command).toBe("start");
    if (parsed.command !== "start") return;
    expect(parsed.platform).toBe("desktop");
    expect(parsed.options).toMatchObject({
      app: "Word",
      debugMethod: "proxy",
      devServer: "npm run dev",
      devServerPort: 4100,
      document: "https://example.test/doc.docx",
      packager: "npm run packager",
      packagerHost: "localhost",
      packagerPort: "8081",
      sourceBundleUrlHost: "localhost",
      sourceBundleUrlPort: "8081",
      sourceBundleUrlPath: "bundle",
      sourceBundleUrlExtension: ".js",
      sourceBundleOverrideFile: "override.js",
      noDebug: true,
      noLiveReload: true,
      noSideload: true,
      devTools: true,
      local: true,
      prod: true,
    });
  });

  it("rejects unknown options, missing values, bad ports, and unsupported platforms", () => {
    expect(() => parseUnifiedDebugArgs(["start", "manifest.json", "--nope"])).toThrow(
      /Unknown option: --nope/,
    );
    expect(() => parseUnifiedDebugArgs(["start", "manifest.json", "--app"])).toThrow(
      /--app requires a value/,
    );
    expect(() => parseUnifiedDebugArgs(["start", "manifest.json", "--app", "--dev-tools"])).toThrow(
      /--app requires a value/,
    );
    expect(() =>
      parseUnifiedDebugArgs(["start", "manifest.json", "--dev-server-port", "abc"]),
    ).toThrow(/--dev-server-port should specify a number/);
    expect(() =>
      parseUnifiedDebugArgs(["start", "manifest.json", "--dev-server-port", "1.5"]),
    ).toThrow(/--dev-server-port should be an integer/);
    expect(() =>
      parseUnifiedDebugArgs(["start", "manifest.json", "--dev-server-port", "70000"]),
    ).toThrow(/--dev-server-port should be between 0 and 65535/);
    expect(() => parseUnifiedDebugArgs(["start", "manifest.json", "macos"])).toThrow(
      /Unsupported platform 'macos'/,
    );
    const web = parseUnifiedDebugArgs(["start", "manifest.json", "web", "--no-sideload"]);
    expect(web.command).toBe("start");
    if (web.command !== "start") return;
    expect(web.platform).toBe("web");
    expect(web.options.noSideload).toBe(true);
    expect(() => parseUnifiedDebugArgs(["start"])).toThrow(/manifest path is required/);
    expect(() => parseUnifiedDebugArgs(["start", "manifest.json", "desktop", "extra"])).toThrow(
      /Unexpected argument: extra/,
    );
    expect(() => parseUnifiedDebugArgs(["bogus"])).toThrow(/Unknown command: bogus/);
    expect(() => parseUnifiedDebugArgs([])).toThrow(/Missing command/);
  });

  it("prints help for --help and accepts stop options", () => {
    expect(parseUnifiedDebugArgs(["--help"])).toEqual({ command: "help" });
    expect(parseUnifiedDebugArgs(["start", "--help"])).toEqual({ command: "help" });
    const stop = parseUnifiedDebugArgs(["stop", "manifest.json", "--prod"]);
    expect(stop.command).toBe("stop");
    if (stop.command !== "stop") return;
    expect(stop.options.prod).toBe(true);
    expect(formatUsageHelp()).toContain(SIGN_IN_COMMAND);
    expect(formatUsageHelp()).toContain("work/school account");
    expect(formatUsageHelp()).toContain("personal");
    expect(formatUsageHelp()).toContain("npm run stop");
    expect(formatUsageHelp()).toContain("npm run start:web:json");
    expect(formatUsageHelp()).toContain("desktop/win32 (default) or web");
    expect(formatUsageHelp()).toContain("skip the atk sign-in");
    expect(formatUsageHelp()).toContain("ToneForge session marker");
    expect(formatUsageHelp()).toContain("Legacy temp files without a marker keep");
    expect(formatUsageHelp()).toContain("custom --packager-host/--packager-port values");
    expect(formatUsageHelp()).toContain("bounded timeout");
  });
});

describe("authentication output classification", () => {
  it("detects the local atk signed-out message despite exit code 0", () => {
    const result = classifyAuthOutput({
      exitCode: 0,
      stdout: "Use `atk auth login m365` to log in to Microsoft 365 account.\n",
      stderr: "",
    });
    expect(result).toMatchObject({
      status: "not-signed-in",
      caveatRelevant: false,
    });
    expect(result.reason).toBe("atk reported no signed-in Microsoft 365 account");
  });

  it("detects a signed-in account without returning account details", () => {
    const result = classifyAuthOutput({
      exitCode: 0,
      stdout: "Your Microsoft 365 account is: someone@example.test.\n",
      stderr: "",
    });
    expect(result).toMatchObject({ status: "signed-in", reason: null, caveatRelevant: false });
  });

  it("distinguishes timeout, spawn failure, non-zero exit, and unrecognized output", () => {
    expect(classifyAuthOutput({ timedOut: true }, { timeoutMs: 2500 })).toMatchObject({
      status: "unable-to-check",
      reason: "atk auth list m365 timed out after 2500ms",
    });
    const spawn = classifyAuthOutput({ spawnError: new Error("ENOENT") });
    expect(spawn.status).toBe("unable-to-check");
    expect(spawn.reason).toContain("could not run the installed atk CLI");
    expect(classifyAuthOutput({ exitCode: 2, stdout: "", stderr: "" })).toMatchObject({
      status: "unable-to-check",
      reason: "atk auth list m365 exited with code 2",
    });
    expect(classifyAuthOutput({ exitCode: 0, stdout: "", stderr: "" })).toMatchObject({
      status: "unable-to-check",
      reason: "atk auth list m365 returned an unrecognized sign-in status",
    });
  });

  it("flags the install-scripts caveat only when the output mentions native install dependencies", () => {
    const plain = classifyAuthOutput({ timedOut: true });
    expect(plain.caveatRelevant).toBe(false);
    const caveat = classifyAuthOutput({
      exitCode: 1,
      stdout: "",
      stderr: "Cannot find module '../build/Release/keytar.node'",
    });
    expect(caveat.caveatRelevant).toBe(true);
  });

  it("runs preflight with the timeout and converts thrown runners to unable-to-check", async () => {
    const runAuthCheck = vi.fn(async () => ({ timedOut: true }));
    const result = await checkAuthPreflight({
      rootDir: "C:/toneforge",
      authTimeoutMs: 1234,
      runAuthCheck,
    });
    expect(runAuthCheck).toHaveBeenCalledWith({ rootDir: "C:/toneforge", timeoutMs: 1234 });
    expect(result.reason).toBe("atk auth list m365 timed out after 1234ms");

    const thrown = await checkAuthPreflight({
      runAuthCheck: vi.fn(async () => {
        throw new Error("boom");
      }),
    });
    expect(thrown.status).toBe("unable-to-check");
    expect(thrown.reason).toContain("boom");
  });
});

describe("start request mapping", () => {
  it("maps parsed CLI options to startDebugging options without a second dev server", () => {
    const parsed = parseUnifiedDebugArgs([
      "start",
      "manifest.json",
      "desktop",
      "--app",
      "Word",
      "--debug-method",
      "proxy",
      "--dev-tools",
      "--document",
      "doc.docx",
    ]);
    if (parsed.command !== "start") throw new Error("expected start");
    const request = buildStartRequest(parsed, baseDeps());
    expect(request.manifestPath).toBe(MANIFEST_PATH);
    expect(request.devServerCommandLine).toBe("npm run dev");
    expect(request.devServerPort).toBe(DEFAULT_DEV_SERVER_PORT);
    expect(request.debuggingOptions).toMatchObject({
      appType: "desktop",
      app: "word",
      debuggingMethod: 1,
      enableDebugging: true,
      enableLiveReload: true,
      enableSideload: true,
      openDevTools: true,
      document: "doc.docx",
      local: false,
    });
    expect("devServerCommandLine" in request.debuggingOptions).toBe(false);
    expect("devServerPort" in request.debuggingOptions).toBe(false);
  });

  it("normalizes blank packager host/port values from the CLI and npm config env", () => {
    const cli = parseUnifiedDebugArgs([
      "start",
      MANIFEST_PATH,
      "--packager-host=",
      "--packager-port=",
    ]);
    if (cli.command !== "start") throw new Error("expected start");
    const cliRequest = buildStartRequest(cli, baseDeps());
    expect(cliRequest.debuggingOptions).toMatchObject({
      packagerHost: "localhost",
      packagerPort: "8081",
    });

    const defaults = parseUnifiedDebugArgs(["start", MANIFEST_PATH]);
    if (defaults.command !== "start") throw new Error("expected start");
    const envRequest = buildStartRequest(defaults, {
      ...baseDeps(),
      env: {
        npm_package_config_packager_host: "",
        npm_package_config_packager_port: "   ",
      },
    });
    expect(envRequest.debuggingOptions).toMatchObject({
      packagerHost: "localhost",
      packagerPort: "8081",
    });
  });

  it("honors --no-* flags and environment fallbacks", () => {
    const parsed = parseUnifiedDebugArgs([
      "start",
      "manifest.json",
      "--no-debug",
      "--no-live-reload",
      "--no-sideload",
      "--dev-server",
      "custom-dev",
      "--dev-server-port",
      "4444",
    ]);
    if (parsed.command !== "start") throw new Error("expected start");
    const request = buildStartRequest(parsed, {
      ...baseDeps(),
      env: {
        npm_package_config_app_to_debug: "Word",
        npm_package_config_packager_host: "localhost",
      },
    });
    expect(request.devServerCommandLine).toBe("custom-dev");
    expect(request.devServerPort).toBe(4444);
    expect(request.debuggingOptions).toMatchObject({
      app: "word",
      packagerHost: "localhost",
      enableDebugging: false,
      enableLiveReload: false,
      enableSideload: false,
    });
  });
});

describe("preflight failure paths", () => {
  it("fails before dev server or registration when signed out", async () => {
    const deps = baseDeps({
      runAuthCheck: vi.fn(async () => ({
        exitCode: 0,
        stdout: "Use `atk auth login m365` to log in to Microsoft 365 account.\n",
        stderr: "",
      })),
    });
    const error = await rejectionOf(runUnifiedDebug({ argv: ["start", MANIFEST_PATH], deps }));
    expect(error.kind).toBe(UNIFIED_DEBUG_ERROR_KINDS.notSignedIn);
    expect(error.exitCode).toBe(1);
    expect(error.message).toContain(SIGN_IN_COMMAND);
    expect(error.message).toContain(AUTH_VERIFY_COMMAND);
    expect(error.message).toContain("work/school account");
    expect(error.message).toContain("personal Microsoft accounts are not supported");
    expect(error.message).toContain("npm run stop");
    expect(error.message).toMatch(/close every Word window/i);
    expect(error.message).toContain("No dev server was started");
    expect(error.message).not.toContain("approve-scripts");
    expect(deps.getRegisteredAddIns).not.toHaveBeenCalled();
    expect(deps.isDevServerRunning).not.toHaveBeenCalled();
    expect(deps.spawnDevServer).not.toHaveBeenCalled();
    expect(deps.saveDevServerPid).not.toHaveBeenCalled();
    expect(deps.startDebugging).not.toHaveBeenCalled();
  });

  it("distinguishes an unable-to-check failure and includes the caveat only when relevant", async () => {
    const timeoutDeps = baseDeps({
      runAuthCheck: vi.fn(async () => ({ timedOut: true })),
    });
    const timeoutError = await rejectionOf(
      runUnifiedDebug({ argv: ["start", MANIFEST_PATH], deps: timeoutDeps }),
    );
    expect(timeoutError.kind).toBe(UNIFIED_DEBUG_ERROR_KINDS.authCheckFailed);
    expect(timeoutError.message).toContain("timed out");
    expect(timeoutError.message).not.toContain("approve-scripts");

    const caveatDeps = baseDeps({
      runAuthCheck: vi.fn(async () => ({
        exitCode: 1,
        stdout: "Cannot find module '../build/Release/keytar.node'",
        stderr: "",
      })),
    });
    const caveatError = await rejectionOf(
      runUnifiedDebug({ argv: ["start", MANIFEST_PATH], deps: caveatDeps }),
    );
    expect(caveatError.message).toContain("approve-scripts");
    expect(timeoutDeps.spawnDevServer).not.toHaveBeenCalled();
    expect(caveatDeps.spawnDevServer).not.toHaveBeenCalled();
  });

  it("refuses to clobber an existing manifest.xml registration for the production id", async () => {
    const deps = baseDeps({
      getRegisteredAddIns: vi.fn(async () => [
        { id: PRODUCTION_ID, manifestPath: "C:\\repos\\ToneForge\\manifest.xml" },
      ]),
    });
    const error = await rejectionOf(runUnifiedDebug({ argv: ["start", MANIFEST_PATH], deps }));
    expect(error.kind).toBe(UNIFIED_DEBUG_ERROR_KINDS.manifestSwitchRequired);
    expect(error.message).toContain(PRODUCTION_ID);
    expect(error.message).toContain("manifest.xml");
    expect(error.message).toContain("npm run stop");
    expect(error.message).toMatch(/close every Word window/i);
    expect(error.message).toContain("No dev server was started");
    expect(deps.isDevServerRunning).not.toHaveBeenCalled();
    expect(deps.spawnDevServer).not.toHaveBeenCalled();
    expect(deps.startDebugging).not.toHaveBeenCalled();
  });

  it("does not block on an unrelated manifest.xml registration", async () => {
    const deps = baseDeps({
      getRegisteredAddIns: vi.fn(async () => [
        { id: "another-add-in", manifestPath: "C:\\other\\manifest.xml" },
      ]),
      isDevServerRunning: vi.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true),
    });
    const result = await runUnifiedDebug({ argv: ["start", MANIFEST_PATH], deps });
    expect(result).toEqual({ status: "started", exitCode: 0 });
    expect(deps.startDebugging).toHaveBeenCalledTimes(1);
  });
});

describe("start success and failure cleanup", () => {
  it("forwards arguments and leaves the owned dev server running on success", async () => {
    const isDevServerRunning = vi.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    const deps = baseDeps({ isDevServerRunning });
    const result = await runUnifiedDebug({
      argv: [
        "start",
        "manifest.json",
        "desktop",
        "--app",
        "Word",
        "--dev-tools",
        "--debug-method",
        "direct",
      ],
      deps,
    });
    expect(result).toEqual({ status: "started", exitCode: 0 });
    expect(deps.spawnDevServer).toHaveBeenCalledWith("npm run dev", expect.any(Object));
    expect(deps.saveDevServerPid).toHaveBeenCalledWith(4321);
    expect(deps.startDebugging).toHaveBeenCalledWith(
      MANIFEST_PATH,
      expect.objectContaining({
        appType: "desktop",
        app: "word",
        debuggingMethod: 0,
        enableDebugging: true,
        enableLiveReload: true,
        enableSideload: true,
        openDevTools: true,
      }),
    );
    const options = vi.mocked(deps.startDebugging!).mock.calls[0]?.[1];
    expect(options).toBeDefined();
    expect(options && "devServerCommandLine" in options).toBe(false);
    expect(options && "devServerPort" in options).toBe(false);
    expect(deps.killDevServer).not.toHaveBeenCalled();
    expect(deps.clearDevServerPid).not.toHaveBeenCalled();
  });

  it("stops and clears only the dev server owned by this run when registration throws", async () => {
    const registrationError = new Error(
      "Unable to sideload the Office Add-in. \nError: Command failed: atk install ... HTTP 401 Unauthorized",
    );
    const deps = baseDeps({
      isDevServerRunning: vi.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true),
      startDebugging: vi.fn(async () => {
        throw registrationError;
      }),
    });
    const error = await rejectionOf(runUnifiedDebug({ argv: ["start", MANIFEST_PATH], deps }));
    expect(error.kind).toBe(UNIFIED_DEBUG_ERROR_KINDS.registrationFailed);
    expect(error.exitCode).toBe(1);
    expect(error.message).toContain("Unified-manifest registration failed");
    expect(error.message).toContain("HTTP 401");
    expect(error.message).toContain("Stopped the dev server started by this run (process id 4321)");
    expect(error.message).toContain(SIGN_IN_COMMAND);
    expect(deps.killDevServer).toHaveBeenCalledWith(4321);
    expect(deps.clearDevServerPid).toHaveBeenCalledWith(4321);
  });

  it("does not kill a pre-existing dev server when registration fails", async () => {
    const deps = baseDeps({
      isDevServerRunning: vi.fn(async () => true),
      startDebugging: vi.fn(async () => {
        throw new Error("Unable to sideload the Office Add-in. \nError: boom");
      }),
    });
    const error = await rejectionOf(runUnifiedDebug({ argv: ["start", MANIFEST_PATH], deps }));
    expect(error.kind).toBe(UNIFIED_DEBUG_ERROR_KINDS.registrationFailed);
    expect(error.message).toContain("pre-existing dev server was left untouched");
    expect(deps.spawnDevServer).not.toHaveBeenCalled();
    expect(deps.saveDevServerPid).not.toHaveBeenCalled();
    expect(deps.killDevServer).not.toHaveBeenCalled();
    expect(deps.clearDevServerPid).not.toHaveBeenCalled();
  });

  it("retains PID state and reports failure when stopping the owned dev server fails", async () => {
    const deps = baseDeps({
      isDevServerRunning: vi.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true),
      startDebugging: vi.fn(async () => {
        throw new Error("registration exploded");
      }),
      killDevServer: vi.fn(async () => {
        throw new Error("taskkill failed");
      }),
    });
    const error = await rejectionOf(runUnifiedDebug({ argv: ["start", MANIFEST_PATH], deps }));
    expect(error.kind).toBe(UNIFIED_DEBUG_ERROR_KINDS.registrationFailed);
    expect(error.message).toContain("registration exploded");
    expect(error.message).toContain(
      "Could not stop the dev server started by this run (process id 4321); its temporary PID state was retained for retry.",
    );
    expect(error.message).not.toContain("Stopped the dev server started by this run");
    expect(error.message).toContain("Cleanup warning: stop process 4321: taskkill failed");
    expect(deps.clearDevServerPid).not.toHaveBeenCalled();
  });

  it("reports a clear failure after termination succeeds without masking registration failure", async () => {
    const deps = baseDeps({
      isDevServerRunning: vi.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true),
      startDebugging: vi.fn(async () => {
        throw new Error("registration exploded");
      }),
      clearDevServerPid: vi.fn(async () => false),
    });
    const error = await rejectionOf(runUnifiedDebug({ argv: ["start", MANIFEST_PATH], deps }));
    expect(error.kind).toBe(UNIFIED_DEBUG_ERROR_KINDS.registrationFailed);
    expect(error.message).toContain(
      "Stopped the dev server started by this run (process id 4321) but did not clear its temporary PID state.",
    );
    expect(error.message).toContain(
      "Cleanup warning: clear temporary PID state: the PID file did not match process 4321 or could not be removed",
    );
  });

  it("reports a thrown clear failure after termination succeeds", async () => {
    const deps = baseDeps({
      isDevServerRunning: vi.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true),
      startDebugging: vi.fn(async () => {
        throw new Error("registration exploded");
      }),
      clearDevServerPid: vi.fn(async () => {
        throw new Error("delete failed");
      }),
    });
    const error = await rejectionOf(runUnifiedDebug({ argv: ["start", MANIFEST_PATH], deps }));
    expect(error.message).toContain(
      "Stopped the dev server started by this run (process id 4321) but did not clear its temporary PID state.",
    );
    expect(error.message).toContain("Cleanup warning: clear temporary PID state: delete failed");
  });

  it("mentions the install-scripts caveat only when the registration error points at it", async () => {
    const deps = baseDeps({
      isDevServerRunning: vi.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true),
      startDebugging: vi.fn(async () => {
        throw new Error("Cannot find module '../build/Release/keytar.node'");
      }),
    });
    const error = await rejectionOf(runUnifiedDebug({ argv: ["start", MANIFEST_PATH], deps }));
    expect(error.message).toContain("approve-scripts");
  });

  it("cleans up and does not register when the dev server never becomes ready", async () => {
    const deps = baseDeps({
      isDevServerRunning: vi.fn(async () => false),
      devServerStartupTimeoutMs: 0,
      devServerPollIntervalMs: 1,
      now: () => 0,
      sleep: vi.fn(async () => {}),
    });
    const error = await rejectionOf(runUnifiedDebug({ argv: ["start", MANIFEST_PATH], deps }));
    expect(error.kind).toBe(UNIFIED_DEBUG_ERROR_KINDS.devServerFailed);
    expect(error.message).toContain("did not become ready on port 3000");
    expect(deps.killDevServer).toHaveBeenCalledWith(4321);
    expect(deps.clearDevServerPid).toHaveBeenCalledWith(4321);
    expect(deps.startDebugging).not.toHaveBeenCalled();
  });

  it("does not call cleanup when spawning the dev server throws before ownership", async () => {
    const deps = baseDeps({
      isDevServerRunning: vi.fn(async () => false),
      spawnDevServer: vi.fn(async () => {
        throw new Error("spawn failed");
      }),
    });
    const error = await rejectionOf(runUnifiedDebug({ argv: ["start", MANIFEST_PATH], deps }));
    expect(error.kind).toBe(UNIFIED_DEBUG_ERROR_KINDS.devServerFailed);
    expect(error.message).toContain("spawn failed");
    expect(deps.killDevServer).not.toHaveBeenCalled();
    expect(deps.clearDevServerPid).not.toHaveBeenCalled();
    expect(deps.startDebugging).not.toHaveBeenCalled();
  });

  it("fails closed when the manifest cannot be read", async () => {
    const deps = baseDeps({
      readManifestId: vi.fn(async () => {
        throw new Error("ENOENT");
      }),
    });
    const error = await rejectionOf(runUnifiedDebug({ argv: ["start", MANIFEST_PATH], deps }));
    expect(error.kind).toBe(UNIFIED_DEBUG_ERROR_KINDS.usage);
    expect(error.message).toContain("Unable to read the unified manifest id");
    expect(deps.runAuthCheck).not.toHaveBeenCalled();
    expect(deps.spawnDevServer).not.toHaveBeenCalled();
  });
});

describe("stop and package wiring", () => {
  it("routes legacy stop through the library API without auth preflight or dev-server management", async () => {
    const dir = mkdtempSync(join(tmpdir(), "toneforge-debuginfo-"));
    try {
      const file = join(dir, DEBUG_INFO_FILE_NAME);
      writeFileSync(file, JSON.stringify({ devServer: { processId: 777 } }, null, 4), "utf8");
      const deps = baseDeps({ debugInfoPath: file });
      const result = await runUnifiedDebug({ argv: ["stop", MANIFEST_PATH], deps });
      expect(result).toEqual({ status: "stopped", exitCode: 0 });
      expect(deps.stopDebugging).toHaveBeenCalledWith(MANIFEST_PATH);
      expect(deps.runAuthCheck).not.toHaveBeenCalled();
      expect(deps.spawnDevServer).not.toHaveBeenCalled();
      expect(deps.killDevServer).not.toHaveBeenCalled();
      expect(existsSync(file)).toBe(true);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("keeps stopDebugging for registering sessions with a ToneForge marker", async () => {
    const dir = mkdtempSync(join(tmpdir(), "toneforge-debuginfo-"));
    try {
      const file = join(dir, DEBUG_INFO_FILE_NAME);
      writeFileSync(
        file,
        JSON.stringify(
          {
            devServer: { processId: 4321 },
            toneforge: { registered: true, mode: "desktop-sideload" },
          },
          null,
          4,
        ),
        "utf8",
      );
      const deps = baseDeps({ debugInfoPath: file });
      const result = await runUnifiedDebug({ argv: ["stop", MANIFEST_PATH], deps });
      expect(result).toEqual({ status: "stopped", exitCode: 0 });
      expect(deps.stopDebugging).toHaveBeenCalledWith(MANIFEST_PATH);
      expect(deps.killDevServer).not.toHaveBeenCalled();
      expect(existsSync(file)).toBe(false);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("reports stop failures as non-zero", async () => {
    const dir = mkdtempSync(join(tmpdir(), "toneforge-debuginfo-"));
    try {
      const deps = baseDeps({
        debugInfoPath: join(dir, DEBUG_INFO_FILE_NAME),
        stopDebugging: vi.fn(async () => {
          throw new Error("stop exploded");
        }),
      });
      const error = await rejectionOf(runUnifiedDebug({ argv: ["stop", MANIFEST_PATH], deps }));
      expect(error.kind).toBe(UNIFIED_DEBUG_ERROR_KINDS.stopFailed);
      expect(error.exitCode).toBe(1);
      expect(error.message).toContain("stop exploded");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("rejects unknown stop options", () => {
    expect(() => parseUnifiedDebugArgs(["stop", MANIFEST_PATH, "--app", "Word"])).toThrow(
      /Unknown option: --app/,
    );
  });

  it("wires the unified debug scripts through the launcher and keeps web dev-server-only", () => {
    const packageJson = JSON.parse(readFileSync("package.json", "utf8")) as {
      scripts: Record<string, string>;
    };
    expect(packageJson.scripts["start:desktop:json"]).toBe(
      "node scripts/unified-debug.mjs start manifest.json desktop",
    );
    expect(packageJson.scripts["sideload:json"]).toBe(
      "node scripts/unified-debug.mjs start manifest.json",
    );
    expect(packageJson.scripts["stop:json"]).toBe(
      "node scripts/unified-debug.mjs stop manifest.json",
    );
    expect(packageJson.scripts["start:web:json"]).toBe(
      "node scripts/unified-debug.mjs start manifest.json web --no-sideload",
    );
    expect(packageJson.scripts["start:desktop"]).toBe(
      "office-addin-debugging start manifest.xml desktop",
    );
  });
});

describe("web dev-server-only mode", () => {
  it("builds a web request with sideload disabled", () => {
    const parsed = parseUnifiedDebugArgs(["start", "manifest.json", "web"]);
    if (parsed.command !== "start") throw new Error("expected start");
    const request = buildStartRequest(parsed, baseDeps());
    expect(request.debuggingOptions).toMatchObject({
      appType: "web",
      enableSideload: false,
    });
  });

  it.each(["WEB", "Web"])(
    "treats mixed-case platform %s as web dev-server-only with no preflight",
    async (platform) => {
      const runAuthCheck = vi.fn(async () => {
        throw new Error("auth must not run in web mode");
      });
      const deps = baseDeps({
        runAuthCheck,
        isDevServerRunning: vi.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true),
      });
      const result = await runUnifiedDebug({ argv: ["start", MANIFEST_PATH, platform], deps });
      expect(result).toEqual({ status: "started", exitCode: 0 });
      expect(runAuthCheck).not.toHaveBeenCalled();
      expect(deps.readManifestId).not.toHaveBeenCalled();
      expect(deps.getRegisteredAddIns).not.toHaveBeenCalled();
      expect(deps.startDebugging).toHaveBeenCalledWith(
        MANIFEST_PATH,
        expect.objectContaining({ appType: "web", enableSideload: false }),
      );
    },
  );

  it("owns the dev server and starts web debugging without auth or registry preflight", async () => {
    const runAuthCheck = vi.fn(async () => {
      throw new Error("auth must not run in web mode");
    });
    const deps = baseDeps({
      runAuthCheck,
      isDevServerRunning: vi.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true),
    });
    const result = await runUnifiedDebug({
      argv: ["start", "manifest.json", "web", "--no-sideload"],
      deps,
    });
    expect(result).toEqual({ status: "started", exitCode: 0 });
    expect(runAuthCheck).not.toHaveBeenCalled();
    expect(deps.readManifestId).not.toHaveBeenCalled();
    expect(deps.getRegisteredAddIns).not.toHaveBeenCalled();
    expect(deps.spawnDevServer).toHaveBeenCalledWith("npm run dev", expect.any(Object));
    expect(deps.saveDevServerPid).toHaveBeenCalledWith(4321);
    expect(deps.startDebugging).toHaveBeenCalledWith(
      MANIFEST_PATH,
      expect.objectContaining({
        appType: "web",
        enableSideload: false,
      }),
    );
    expect(deps.killDevServer).not.toHaveBeenCalled();
    expect(deps.clearDevServerPid).not.toHaveBeenCalled();
    expect(deps.log).toHaveBeenCalledWith(expect.stringContaining("npm run stop:json"));
  });

  it("fails non-zero and cleans only the owned server when readiness fails", async () => {
    const deps = baseDeps({
      isDevServerRunning: vi.fn(async () => false),
      devServerStartupTimeoutMs: 0,
      devServerPollIntervalMs: 1,
      now: () => 0,
      sleep: vi.fn(async () => {}),
    });
    const error = await rejectionOf(
      runUnifiedDebug({ argv: ["start", "manifest.json", "web", "--no-sideload"], deps }),
    );
    expect(error.kind).toBe(UNIFIED_DEBUG_ERROR_KINDS.devServerFailed);
    expect(error.exitCode).toBe(1);
    expect(deps.runAuthCheck).not.toHaveBeenCalled();
    expect(deps.spawnDevServer).toHaveBeenCalledTimes(1);
    expect(deps.saveDevServerPid).toHaveBeenCalledWith(4321);
    expect(deps.killDevServer).toHaveBeenCalledWith(4321);
    expect(deps.clearDevServerPid).toHaveBeenCalledWith(4321);
    expect(deps.startDebugging).not.toHaveBeenCalled();
  });

  it("fails non-zero and cleans the owned server when web startDebugging throws", async () => {
    const deps = baseDeps({
      isDevServerRunning: vi.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true),
      startDebugging: vi.fn(async () => {
        throw new Error("manifest parse failed");
      }),
    });
    const error = await rejectionOf(
      runUnifiedDebug({ argv: ["start", "manifest.json", "web", "--no-sideload"], deps }),
    );
    expect(error.kind).toBe(UNIFIED_DEBUG_ERROR_KINDS.startFailed);
    expect(error.exitCode).toBe(1);
    expect(error.message).toContain("Unified-manifest web debug start failed");
    expect(error.message).toContain("manifest parse failed");
    expect(deps.killDevServer).toHaveBeenCalledWith(4321);
    expect(deps.clearDevServerPid).toHaveBeenCalledWith(4321);
  });

  it("leaves a pre-existing web dev server untouched and still needs no auth", async () => {
    const dir = mkdtempSync(join(tmpdir(), "toneforge-debuginfo-"));
    try {
      const deps = baseDeps({
        debugInfoPath: join(dir, DEBUG_INFO_FILE_NAME),
        runAuthCheck: vi.fn(async () => {
          throw new Error("auth must not run");
        }),
        isDevServerRunning: vi.fn(async () => true),
      });
      const result = await runUnifiedDebug({
        argv: ["start", "manifest.json", "web", "--no-sideload"],
        deps,
      });
      expect(result).toEqual({ status: "started", exitCode: 0 });
      expect(deps.runAuthCheck).not.toHaveBeenCalled();
      expect(deps.spawnDevServer).not.toHaveBeenCalled();
      expect(deps.saveDevServerPid).not.toHaveBeenCalled();
      expect(deps.startDebugging).toHaveBeenCalledWith(
        MANIFEST_PATH,
        expect.objectContaining({ appType: "web", enableSideload: false }),
      );
      expect(deps.killDevServer).not.toHaveBeenCalled();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("non-registration desktop modes", () => {
  it("skips atk auth and manifest.xml conflict preflight for --no-sideload", async () => {
    const runAuthCheck = vi.fn(async () => {
      throw new Error("auth must not run");
    });
    const deps = baseDeps({
      runAuthCheck,
      isDevServerRunning: vi.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true),
    });
    const result = await runUnifiedDebug({
      argv: ["start", MANIFEST_PATH, "--no-sideload"],
      deps,
    });
    expect(result).toEqual({ status: "started", exitCode: 0 });
    expect(runAuthCheck).not.toHaveBeenCalled();
    expect(deps.readManifestId).not.toHaveBeenCalled();
    expect(deps.getRegisteredAddIns).not.toHaveBeenCalled();
    expect(deps.startDebugging).toHaveBeenCalledWith(
      MANIFEST_PATH,
      expect.objectContaining({ appType: "desktop", enableSideload: false }),
    );
  });

  it("skips atk auth and manifest.xml conflict preflight for --local launch-only mode", async () => {
    const runAuthCheck = vi.fn(async () => {
      throw new Error("auth must not run");
    });
    const deps = baseDeps({
      runAuthCheck,
      isDevServerRunning: vi.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true),
      getRegisteredAddIns: vi.fn(async () => [
        { id: PRODUCTION_ID, manifestPath: "C:\\repos\\ToneForge\\manifest.xml" },
      ]),
    });
    const result = await runUnifiedDebug({
      argv: ["start", MANIFEST_PATH, "--local"],
      deps,
    });
    expect(result).toEqual({ status: "started", exitCode: 0 });
    expect(runAuthCheck).not.toHaveBeenCalled();
    expect(deps.readManifestId).not.toHaveBeenCalled();
    expect(deps.getRegisteredAddIns).not.toHaveBeenCalled();
    expect(deps.startDebugging).toHaveBeenCalledWith(
      MANIFEST_PATH,
      expect.objectContaining({ appType: "desktop", local: true, enableSideload: true }),
    );
  });
});

describe("non-registering session stop path", () => {
  it.each([
    {
      label: "web dev-server-only",
      argv: ["start", MANIFEST_PATH, "web", "--no-sideload"],
      mode: "web-dev-server",
    },
    {
      label: "desktop --no-sideload",
      argv: ["start", MANIFEST_PATH, "--no-sideload"],
      mode: "desktop-no-sideload",
    },
    {
      label: "desktop --local",
      argv: ["start", MANIFEST_PATH, "--local"],
      mode: "desktop-local",
    },
  ])("stops only the owned PID and persists the marker for $label", async ({ argv, mode }) => {
    const dir = mkdtempSync(join(tmpdir(), "toneforge-debuginfo-"));
    try {
      const file = join(dir, DEBUG_INFO_FILE_NAME);
      const killDevServer = vi.fn(async () => {});
      const deps = baseDeps({
        debugInfoPath: file,
        isDevServerRunning: vi.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true),
        killDevServer,
      });
      delete deps.saveDevServerPid;
      delete deps.saveSessionMarker;
      delete deps.clearDevServerPid;

      const start = await runUnifiedDebug({ argv, deps });
      expect(start).toEqual({ status: "started", exitCode: 0 });
      expect(JSON.parse(readFileSync(file, "utf8"))).toEqual({
        devServer: { processId: 4321 },
        toneforge: { registered: false, mode, owned: true },
      });

      const stop = await runUnifiedDebug({ argv: ["stop", MANIFEST_PATH], deps });
      expect(stop).toEqual({ status: "stopped", exitCode: 0 });
      expect(deps.stopDebugging).not.toHaveBeenCalled();
      expect(killDevServer).toHaveBeenCalledWith(4321);
      expect(existsSync(file)).toBe(false);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("records a non-registering marker when no dev server is owned and stops safely", async () => {
    const dir = mkdtempSync(join(tmpdir(), "toneforge-debuginfo-"));
    try {
      const file = join(dir, DEBUG_INFO_FILE_NAME);
      const deps = baseDeps({
        debugInfoPath: file,
        isDevServerRunning: vi.fn(async () => true),
      });
      delete deps.saveSessionMarker;
      delete deps.clearDevServerPid;

      const start = await runUnifiedDebug({
        argv: ["start", MANIFEST_PATH, "web", "--no-sideload"],
        deps,
      });
      expect(start).toEqual({ status: "started", exitCode: 0 });
      expect(JSON.parse(readFileSync(file, "utf8"))).toEqual({
        devServer: {},
        toneforge: { registered: false, mode: "web-dev-server", owned: false },
      });

      const stop = await runUnifiedDebug({ argv: ["stop", MANIFEST_PATH], deps });
      expect(stop).toEqual({ status: "stopped", exitCode: 0 });
      expect(deps.stopDebugging).not.toHaveBeenCalled();
      expect(deps.killDevServer).not.toHaveBeenCalled();
      expect(existsSync(file)).toBe(false);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("clears non-registering marker state with no owned PID and does not unregister", async () => {
    const dir = mkdtempSync(join(tmpdir(), "toneforge-debuginfo-"));
    try {
      const file = join(dir, DEBUG_INFO_FILE_NAME);
      writeFileSync(
        file,
        JSON.stringify(
          {
            devServer: {},
            toneforge: { registered: false, mode: "web-dev-server", owned: false },
          },
          null,
          4,
        ),
        "utf8",
      );
      const deps = baseDeps({ debugInfoPath: file });
      const stop = await runUnifiedDebug({ argv: ["stop", MANIFEST_PATH], deps });
      expect(stop).toEqual({ status: "stopped", exitCode: 0 });
      expect(deps.stopDebugging).not.toHaveBeenCalled();
      expect(deps.killDevServer).not.toHaveBeenCalled();
      expect(existsSync(file)).toBe(false);
      expect(deps.log).toHaveBeenCalledWith(expect.stringContaining("No owned dev server"));
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("retains the marker and fails when stopping the non-registering owned PID fails", async () => {
    const dir = mkdtempSync(join(tmpdir(), "toneforge-debuginfo-"));
    try {
      const file = join(dir, DEBUG_INFO_FILE_NAME);
      writeFileSync(
        file,
        JSON.stringify(
          {
            devServer: { processId: 4321 },
            toneforge: { registered: false, mode: "desktop-no-sideload" },
          },
          null,
          4,
        ),
        "utf8",
      );
      const deps = baseDeps({
        debugInfoPath: file,
        killDevServer: vi.fn(async () => {
          throw new Error("kill failed");
        }),
      });
      const error = await rejectionOf(runUnifiedDebug({ argv: ["stop", MANIFEST_PATH], deps }));
      expect(error.kind).toBe(UNIFIED_DEBUG_ERROR_KINDS.stopFailed);
      expect(error.message).toContain("Failed to stop non-registering unified-manifest debugging");
      expect(error.message).toContain("kill failed");
      expect(deps.stopDebugging).not.toHaveBeenCalled();
      expect(existsSync(file)).toBe(true);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("non-registering failure safe marker", () => {
  it.each([
    {
      label: "readiness failure",
      mode: "web-dev-server",
      argv: ["start", MANIFEST_PATH, "web", "--no-sideload"],
      expectedKind: UNIFIED_DEBUG_ERROR_KINDS.devServerFailed,
      depsFactory: () => ({
        isDevServerRunning: vi.fn(async () => false),
        devServerStartupTimeoutMs: 0,
        devServerPollIntervalMs: 1,
        now: () => 0,
        sleep: vi.fn(async () => {}),
      }),
    },
    {
      label: "startDebugging failure",
      mode: "web-dev-server",
      argv: ["start", MANIFEST_PATH, "web", "--no-sideload"],
      expectedKind: UNIFIED_DEBUG_ERROR_KINDS.startFailed,
      depsFactory: () => ({
        isDevServerRunning: vi.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true),
        startDebugging: vi.fn(async () => {
          throw new Error("start exploded");
        }),
      }),
    },
    {
      label: "proxy failure",
      mode: "desktop-no-sideload",
      argv: [
        "start",
        MANIFEST_PATH,
        "--no-sideload",
        "--debug-method",
        "proxy",
        "--packager",
        "npm run packager",
      ],
      expectedKind: UNIFIED_DEBUG_ERROR_KINDS.proxyFailed,
      depsFactory: () => ({
        isDevServerRunning: vi.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true),
        isPackagerRunning: vi.fn(async () => false),
      }),
    },
    {
      label: "signal cleanup",
      mode: "web-dev-server",
      argv: ["start", MANIFEST_PATH, "web", "--no-sideload"],
      expectedKind: UNIFIED_DEBUG_ERROR_KINDS.interrupted,
      depsFactory: () => {
        const signalTarget = new EventEmitter();
        return {
          isDevServerRunning: vi.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true),
          signalTarget,
          exitOnSignal: vi.fn(),
          startDebugging: vi.fn(async () => {
            signalTarget.emit("SIGINT");
          }),
        };
      },
    },
  ])(
    "leaves marker-only state after $label and a later stop is a safe no-op",
    async ({ mode, argv, expectedKind, depsFactory }) => {
      const dir = mkdtempSync(join(tmpdir(), "toneforge-debuginfo-"));
      try {
        const file = join(dir, DEBUG_INFO_FILE_NAME);
        const deps = baseDeps({ debugInfoPath: file, ...depsFactory() });
        delete deps.saveDevServerPid;
        delete deps.saveSessionMarker;
        delete deps.clearDevServerPid;

        const error = await rejectionOf(runUnifiedDebug({ argv, deps }));
        expect(error.kind).toBe(expectedKind);
        expect(error.exitCode).toBe(1);
        expect(JSON.parse(readFileSync(file, "utf8"))).toEqual({
          devServer: {},
          toneforge: { registered: false, mode, owned: false },
        });

        const stop = await runUnifiedDebug({ argv: ["stop", MANIFEST_PATH], deps });
        expect(stop).toEqual({ status: "stopped", exitCode: 0 });
        expect(deps.stopDebugging).not.toHaveBeenCalled();
        expect(existsSync(file)).toBe(false);
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
    },
  );

  it("records a safe non-registering marker when a reused pre-existing server fails", async () => {
    const dir = mkdtempSync(join(tmpdir(), "toneforge-debuginfo-"));
    try {
      const file = join(dir, DEBUG_INFO_FILE_NAME);
      writeFileSync(file, JSON.stringify({ devServer: { processId: 777 } }, null, 4), "utf8");
      const deps = baseDeps({
        debugInfoPath: file,
        isDevServerRunning: vi.fn(async () => true),
        startDebugging: vi.fn(async () => {
          throw new Error("start failed");
        }),
      });
      delete deps.saveSessionMarker;

      const error = await rejectionOf(
        runUnifiedDebug({ argv: ["start", MANIFEST_PATH, "web", "--no-sideload"], deps }),
      );
      expect(error.kind).toBe(UNIFIED_DEBUG_ERROR_KINDS.startFailed);
      expect(JSON.parse(readFileSync(file, "utf8"))).toEqual({
        devServer: { processId: 777 },
        toneforge: { registered: false, mode: "web-dev-server", owned: false },
      });

      const stop = await runUnifiedDebug({ argv: ["stop", MANIFEST_PATH], deps });
      expect(stop).toEqual({ status: "stopped", exitCode: 0 });
      expect(deps.stopDebugging).not.toHaveBeenCalled();
      expect(deps.killDevServer).not.toHaveBeenCalled();
      expect(JSON.parse(readFileSync(file, "utf8"))).toEqual({
        devServer: { processId: 777 },
        toneforge: { registered: false, mode: "web-dev-server", owned: false },
      });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("surfaces a non-registering success marker write failure as marker-failed", async () => {
    const dir = mkdtempSync(join(tmpdir(), "toneforge-debuginfo-"));
    try {
      const file = join(dir, DEBUG_INFO_FILE_NAME);
      const deps = baseDeps({
        debugInfoPath: file,
        isDevServerRunning: vi.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true),
        saveSessionMarker: vi.fn(async () => {
          throw new Error("disk full");
        }),
      });
      delete deps.saveDevServerPid;
      delete deps.clearDevServerPid;

      const error = await rejectionOf(
        runUnifiedDebug({ argv: ["start", MANIFEST_PATH, "web", "--no-sideload"], deps }),
      );
      expect(error.kind).toBe(UNIFIED_DEBUG_ERROR_KINDS.markerFailed);
      expect(error.exitCode).toBe(1);
      expect(error.message).toContain("disk full");
      expect(deps.killDevServer).toHaveBeenCalledWith(4321);
      expect(existsSync(file)).toBe(false);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("surfaces a safe marker write failure during failure cleanup as an actionable error", async () => {
    const deps = baseDeps({
      isDevServerRunning: vi.fn(async () => false),
      devServerStartupTimeoutMs: 0,
      devServerPollIntervalMs: 1,
      now: () => 0,
      sleep: vi.fn(async () => {}),
      saveSessionMarker: vi.fn(async () => {
        throw new Error("disk full");
      }),
    });
    const error = await rejectionOf(
      runUnifiedDebug({ argv: ["start", MANIFEST_PATH, "web", "--no-sideload"], deps }),
    );
    expect(error.kind).toBe(UNIFIED_DEBUG_ERROR_KINDS.devServerFailed);
    expect(error.exitCode).toBe(1);
    expect(error.message).toContain("record safe non-registering session marker: disk full");
  });
});

describe("session marker persistence and ownership", () => {
  it("updates a pre-existing legacy file for a non-registering start and preserves the pre-existing PID", async () => {
    const dir = mkdtempSync(join(tmpdir(), "toneforge-debuginfo-"));
    try {
      const file = join(dir, DEBUG_INFO_FILE_NAME);
      writeFileSync(file, JSON.stringify({ devServer: { processId: 777 } }, null, 4), "utf8");
      const deps = baseDeps({
        debugInfoPath: file,
        isDevServerRunning: vi.fn(async () => true),
      });
      delete deps.saveSessionMarker;

      const start = await runUnifiedDebug({
        argv: ["start", MANIFEST_PATH, "web", "--no-sideload"],
        deps,
      });
      expect(start).toEqual({ status: "started", exitCode: 0 });
      expect(deps.saveDevServerPid).not.toHaveBeenCalled();
      expect(JSON.parse(readFileSync(file, "utf8"))).toEqual({
        devServer: { processId: 777 },
        toneforge: { registered: false, mode: "web-dev-server", owned: false },
      });

      for (const _attempt of [0, 1]) {
        const stop = await runUnifiedDebug({ argv: ["stop", MANIFEST_PATH], deps });
        expect(stop).toEqual({ status: "stopped", exitCode: 0 });
      }
      expect(deps.stopDebugging).not.toHaveBeenCalled();
      expect(deps.killDevServer).not.toHaveBeenCalled();
      expect(deps.clearDevServerPid).not.toHaveBeenCalled();
      expect(JSON.parse(readFileSync(file, "utf8"))).toEqual({
        devServer: { processId: 777 },
        toneforge: { registered: false, mode: "web-dev-server", owned: false },
      });
      expect(deps.log).toHaveBeenCalledWith(expect.stringContaining("left running"));
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("replaces a pre-existing registered marker on a non-registering start without unregistering", async () => {
    const dir = mkdtempSync(join(tmpdir(), "toneforge-debuginfo-"));
    try {
      const file = join(dir, DEBUG_INFO_FILE_NAME);
      writeFileSync(
        file,
        JSON.stringify(
          {
            devServer: { processId: 888 },
            toneforge: { registered: true, mode: "desktop-sideload", owned: true },
          },
          null,
          4,
        ),
        "utf8",
      );
      const deps = baseDeps({
        debugInfoPath: file,
        isDevServerRunning: vi.fn(async () => true),
      });
      delete deps.saveSessionMarker;

      const start = await runUnifiedDebug({
        argv: ["start", MANIFEST_PATH, "--no-sideload"],
        deps,
      });
      expect(start).toEqual({ status: "started", exitCode: 0 });
      expect(JSON.parse(readFileSync(file, "utf8"))).toEqual({
        devServer: { processId: 888 },
        toneforge: { registered: false, mode: "desktop-no-sideload", owned: false },
      });

      const stop = await runUnifiedDebug({ argv: ["stop", MANIFEST_PATH], deps });
      expect(stop).toEqual({ status: "stopped", exitCode: 0 });
      expect(deps.stopDebugging).not.toHaveBeenCalled();
      expect(deps.killDevServer).not.toHaveBeenCalled();
      expect(existsSync(file)).toBe(true);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("changes a non-registering marker to registered:true for a registering start", async () => {
    const dir = mkdtempSync(join(tmpdir(), "toneforge-debuginfo-"));
    try {
      const file = join(dir, DEBUG_INFO_FILE_NAME);
      writeFileSync(
        file,
        JSON.stringify(
          {
            devServer: {},
            toneforge: { registered: false, mode: "web-dev-server", owned: false },
          },
          null,
          4,
        ),
        "utf8",
      );
      const deps = baseDeps({
        debugInfoPath: file,
        isDevServerRunning: vi.fn(async () => true),
      });
      delete deps.saveSessionMarker;

      const start = await runUnifiedDebug({ argv: ["start", MANIFEST_PATH], deps });
      expect(start).toEqual({ status: "started", exitCode: 0 });
      expect(JSON.parse(readFileSync(file, "utf8"))).toEqual({
        devServer: {},
        toneforge: { registered: true, mode: "desktop-sideload", owned: false },
      });

      const stop = await runUnifiedDebug({ argv: ["stop", MANIFEST_PATH], deps });
      expect(stop).toEqual({ status: "stopped", exitCode: 0 });
      expect(deps.stopDebugging).toHaveBeenCalledWith(MANIFEST_PATH);
      expect(deps.killDevServer).not.toHaveBeenCalled();
      expect(existsSync(file)).toBe(false);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("records a registering marker with an earlier server PID and stops it through stopDebugging", async () => {
    const dir = mkdtempSync(join(tmpdir(), "toneforge-debuginfo-"));
    try {
      const file = join(dir, DEBUG_INFO_FILE_NAME);
      writeFileSync(
        file,
        JSON.stringify(
          {
            devServer: { processId: 4321 },
            toneforge: { registered: false, mode: "web-dev-server", owned: true },
          },
          null,
          4,
        ),
        "utf8",
      );
      const deps = baseDeps({
        debugInfoPath: file,
        isDevServerRunning: vi.fn(async () => true),
      });
      delete deps.saveSessionMarker;

      const start = await runUnifiedDebug({ argv: ["start", MANIFEST_PATH], deps });
      expect(start).toEqual({ status: "started", exitCode: 0 });
      expect(JSON.parse(readFileSync(file, "utf8"))).toEqual({
        devServer: { processId: 4321 },
        toneforge: { registered: true, mode: "desktop-sideload", owned: false },
      });

      const stop = await runUnifiedDebug({ argv: ["stop", MANIFEST_PATH], deps });
      expect(stop).toEqual({ status: "stopped", exitCode: 0 });
      expect(deps.stopDebugging).toHaveBeenCalledWith(MANIFEST_PATH);
      expect(deps.killDevServer).not.toHaveBeenCalled();
      expect(existsSync(file)).toBe(false);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("keeps legacy non-registering marker ownership behavior when owned is absent", async () => {
    const dir = mkdtempSync(join(tmpdir(), "toneforge-debuginfo-"));
    try {
      const file = join(dir, DEBUG_INFO_FILE_NAME);
      writeFileSync(
        file,
        JSON.stringify(
          {
            devServer: { processId: 4321 },
            toneforge: { registered: false, mode: "desktop-no-sideload" },
          },
          null,
          4,
        ),
        "utf8",
      );
      const deps = baseDeps({ debugInfoPath: file });
      delete deps.clearDevServerPid;
      const stop = await runUnifiedDebug({ argv: ["stop", MANIFEST_PATH], deps });
      expect(stop).toEqual({ status: "stopped", exitCode: 0 });
      expect(deps.stopDebugging).not.toHaveBeenCalled();
      expect(deps.killDevServer).toHaveBeenCalledWith(4321);
      expect(existsSync(file)).toBe(false);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("legacy manifest.xml registry entries", () => {
  it("blocks a legacy path-keyed registration with an empty id by reading its manifest", async () => {
    const readManifestFileId = vi.fn(async () => PRODUCTION_ID);
    const deps = baseDeps({
      getRegisteredAddIns: vi.fn(async () => [
        { id: "", manifestPath: "C:\\repos\\ToneForge\\manifest.xml" },
      ]),
      readManifestFileId,
    });
    const error = await rejectionOf(runUnifiedDebug({ argv: ["start", MANIFEST_PATH], deps }));
    expect(error.kind).toBe(UNIFIED_DEBUG_ERROR_KINDS.manifestSwitchRequired);
    expect(error.message).toContain(PRODUCTION_ID);
    expect(error.message).toContain("manifest.xml");
    expect(readManifestFileId).toHaveBeenCalledWith(
      "C:\\repos\\ToneForge\\manifest.xml",
      expect.any(String),
    );
    expect(deps.isDevServerRunning).not.toHaveBeenCalled();
    expect(deps.startDebugging).not.toHaveBeenCalled();
  });

  it("tolerates read errors for stale legacy manifest.xml entries", async () => {
    const deps = baseDeps({
      getRegisteredAddIns: vi.fn(async () => [{ id: "", manifestPath: "C:\\stale\\manifest.xml" }]),
      readManifestFileId: vi.fn(async () => {
        throw new Error("ENOENT");
      }),
      isDevServerRunning: vi.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true),
    });
    const result = await runUnifiedDebug({ argv: ["start", MANIFEST_PATH], deps });
    expect(result).toEqual({ status: "started", exitCode: 0 });
    expect(deps.startDebugging).toHaveBeenCalledTimes(1);
  });
});

describe("signal cleanup for an owned dev server", () => {
  it("runs one-shot SIGINT cleanup while startDebugging is in flight and re-raises/ exits", async () => {
    const signalTarget = new EventEmitter();
    const exitOnSignal = vi.fn();
    let sigintListenersDuringStart = 0;
    const deps = baseDeps({
      isDevServerRunning: vi.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true),
      signalTarget,
      exitOnSignal,
      startDebugging: vi.fn(async () => {
        sigintListenersDuringStart = signalTarget.listenerCount("SIGINT");
        signalTarget.emit("SIGINT");
        signalTarget.emit("SIGTERM");
      }),
    });
    const error = await rejectionOf(runUnifiedDebug({ argv: ["start", MANIFEST_PATH], deps }));
    expect(sigintListenersDuringStart).toBe(1);
    expect(error.kind).toBe(UNIFIED_DEBUG_ERROR_KINDS.interrupted);
    expect(error.message).toContain("Interrupted by SIGINT");
    expect(deps.killDevServer).toHaveBeenCalledTimes(1);
    expect(deps.killDevServer).toHaveBeenCalledWith(4321);
    expect(deps.clearDevServerPid).toHaveBeenCalledTimes(1);
    expect(deps.clearDevServerPid).toHaveBeenCalledWith(4321);
    expect(exitOnSignal).toHaveBeenCalledTimes(1);
    expect(exitOnSignal).toHaveBeenCalledWith("SIGINT");
    expect(signalTarget.listenerCount("SIGINT")).toBe(0);
    expect(signalTarget.listenerCount("SIGTERM")).toBe(0);
  });

  it("installs the guard before readiness polling and aborts a hanging readiness probe", async () => {
    const signalTarget = new EventEmitter();
    const exitOnSignal = vi.fn();
    let listenersDuringReadiness = 0;
    const isDevServerRunning = vi
      .fn()
      .mockResolvedValueOnce(false)
      .mockImplementationOnce(() => {
        listenersDuringReadiness = signalTarget.listenerCount("SIGINT");
        signalTarget.emit("SIGINT");
        return new Promise<boolean>(() => {});
      });
    const deps = baseDeps({
      isDevServerRunning,
      signalTarget,
      exitOnSignal,
    });
    const error = await rejectionOf(runUnifiedDebug({ argv: ["start", MANIFEST_PATH], deps }));
    expect(listenersDuringReadiness).toBe(1);
    expect(error.kind).toBe(UNIFIED_DEBUG_ERROR_KINDS.interrupted);
    expect(error.message).toContain("Interrupted by SIGINT");
    expect(deps.saveDevServerPid).toHaveBeenCalledWith(4321);
    expect(deps.killDevServer).toHaveBeenCalledTimes(1);
    expect(deps.killDevServer).toHaveBeenCalledWith(4321);
    expect(deps.clearDevServerPid).toHaveBeenCalledTimes(1);
    expect(deps.startDebugging).not.toHaveBeenCalled();
    expect(exitOnSignal).toHaveBeenCalledTimes(1);
    expect(exitOnSignal).toHaveBeenCalledWith("SIGINT");
    expect(signalTarget.listenerCount("SIGINT")).toBe(0);
    expect(signalTarget.listenerCount("SIGTERM")).toBe(0);
  });

  it("keeps the guard through proxy readiness and aborts a hanging probe", async () => {
    const signalTarget = new EventEmitter();
    const exitOnSignal = vi.fn();
    let listenersDuringProxy = 0;
    const deps = baseDeps({
      isDevServerRunning: vi.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true),
      signalTarget,
      exitOnSignal,
      isPackagerRunning: vi.fn(() => {
        listenersDuringProxy = signalTarget.listenerCount("SIGTERM");
        signalTarget.emit("SIGTERM");
        return new Promise<boolean>(() => {});
      }),
    });
    const error = await rejectionOf(
      runUnifiedDebug({
        argv: ["start", MANIFEST_PATH, "--debug-method", "proxy", "--packager", "npm run packager"],
        deps,
      }),
    );
    expect(listenersDuringProxy).toBe(1);
    expect(error.kind).toBe(UNIFIED_DEBUG_ERROR_KINDS.interrupted);
    expect(error.message).toContain("Interrupted by SIGTERM");
    expect(deps.startDebugging).toHaveBeenCalledTimes(1);
    expect(deps.killDevServer).toHaveBeenCalledTimes(1);
    expect(deps.killDevServer).toHaveBeenCalledWith(4321);
    expect(deps.clearDevServerPid).toHaveBeenCalledTimes(1);
    expect(exitOnSignal).toHaveBeenCalledTimes(1);
    expect(exitOnSignal).toHaveBeenCalledWith("SIGTERM");
    expect(signalTarget.listenerCount("SIGINT")).toBe(0);
    expect(signalTarget.listenerCount("SIGTERM")).toBe(0);
  });

  it("removes signal listeners and leaves the owned server running on success", async () => {
    const signalTarget = new EventEmitter();
    const deps = baseDeps({
      isDevServerRunning: vi.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true),
      signalTarget,
    });
    const result = await runUnifiedDebug({ argv: ["start", MANIFEST_PATH], deps });
    expect(result).toEqual({ status: "started", exitCode: 0 });
    expect(signalTarget.listenerCount("SIGINT")).toBe(0);
    expect(signalTarget.listenerCount("SIGTERM")).toBe(0);
    expect(deps.killDevServer).not.toHaveBeenCalled();
    expect(deps.clearDevServerPid).not.toHaveBeenCalled();
  });
});

describe("proxy and packager readiness", () => {
  it("fails non-zero and cleans the owned server when the proxy packager is unreachable", async () => {
    const deps = baseDeps({
      isDevServerRunning: vi.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true),
      isPackagerRunning: vi.fn(async () => false),
    });
    const error = await rejectionOf(
      runUnifiedDebug({
        argv: ["start", MANIFEST_PATH, "--debug-method", "proxy", "--packager", "npm run packager"],
        deps,
      }),
    );
    expect(error.kind).toBe(UNIFIED_DEBUG_ERROR_KINDS.proxyFailed);
    expect(error.exitCode).toBe(1);
    expect(deps.isPackagerRunning).toHaveBeenCalledWith("http://localhost:8081/status");
    expect(error.message).toContain("not reachable");
    expect(error.message).toContain("office-addin-debugging catches packager and Node-debugger");
    expect(deps.killDevServer).toHaveBeenCalledWith(4321);
    expect(deps.clearDevServerPid).toHaveBeenCalledWith(4321);
  });

  it("normalizes blank CLI and env packager values to the default proxy endpoint", async () => {
    const isPackagerRunning = vi.fn(async () => true);
    const deps = baseDeps({
      isDevServerRunning: vi.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true),
      isPackagerRunning,
      env: { npm_package_config_packager_host: "", npm_package_config_packager_port: " " },
    });
    const result = await runUnifiedDebug({
      argv: [
        "start",
        MANIFEST_PATH,
        "--debug-method",
        "proxy",
        "--packager",
        "npm run packager",
        "--packager-host=",
        "--packager-port=",
      ],
      deps,
    });
    expect(result).toEqual({ status: "started", exitCode: 0 });
    expect(deps.startDebugging).toHaveBeenCalledWith(
      MANIFEST_PATH,
      expect.objectContaining({ packagerHost: "localhost", packagerPort: "8081" }),
    );
    expect(isPackagerRunning).toHaveBeenCalledWith("http://localhost:8081/status");
  });

  it("succeeds when the default proxy packager endpoint is reachable", async () => {
    const isPackagerRunning = vi.fn(async () => true);
    const deps = baseDeps({
      isDevServerRunning: vi.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true),
      isPackagerRunning,
    });
    const result = await runUnifiedDebug({
      argv: [
        "start",
        MANIFEST_PATH,
        "--debug-method",
        "proxy",
        "--packager",
        "npm run packager",
        "--packager-host",
        "localhost",
        "--packager-port",
        "8081",
      ],
      deps,
    });
    expect(result).toEqual({ status: "started", exitCode: 0 });
    expect(deps.startDebugging).toHaveBeenCalledWith(
      MANIFEST_PATH,
      expect.objectContaining({
        debuggingMethod: 1,
        packagerCommandLine: "npm run packager",
        packagerHost: "localhost",
        packagerPort: "8081",
      }),
    );
    expect(isPackagerRunning).toHaveBeenCalledWith("http://localhost:8081/status");
    expect(deps.killDevServer).not.toHaveBeenCalled();
  });

  it("rejects custom proxy packager host/port before starting the dev server", async () => {
    const deps = baseDeps();
    const error = await rejectionOf(
      runUnifiedDebug({
        argv: [
          "start",
          MANIFEST_PATH,
          "--debug-method",
          "proxy",
          "--packager",
          "npm run packager",
          "--packager-host",
          "127.0.0.1",
          "--packager-port",
          "9090",
        ],
        deps,
      }),
    );
    expect(error.kind).toBe(UNIFIED_DEBUG_ERROR_KINDS.usage);
    expect(error.message).toContain("localhost:8081");
    expect(error.message).toContain("127.0.0.1");
    expect(error.message).toContain("9090");
    expect(deps.isDevServerRunning).not.toHaveBeenCalled();
    expect(deps.spawnDevServer).not.toHaveBeenCalled();
    expect(deps.startDebugging).not.toHaveBeenCalled();
  });

  it("rejects custom proxy packager env values from buildStartRequest", () => {
    const parsed = parseUnifiedDebugArgs([
      "start",
      MANIFEST_PATH,
      "--debug-method",
      "proxy",
      "--packager",
      "npm run packager",
    ]);
    if (parsed.command !== "start") throw new Error("expected start");
    expect(() =>
      buildStartRequest(parsed, {
        ...baseDeps(),
        env: { npm_package_config_packager_host: "127.0.0.1" },
      }),
    ).toThrow(/localhost:8081/);
    expect(() =>
      buildStartRequest(parsed, {
        ...baseDeps(),
        env: { npm_package_config_packager_port: "9090" },
      }),
    ).toThrow(/localhost:8081/);
  });

  it("times out a hanging packager status probe, cleans up, and reports the timeout", async () => {
    const deps = baseDeps({
      isDevServerRunning: vi.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true),
      isPackagerRunning: vi.fn(() => new Promise<boolean>(() => {})),
      packagerProbeTimeoutMs: 20,
    });
    const error = await rejectionOf(
      runUnifiedDebug({
        argv: ["start", MANIFEST_PATH, "--debug-method", "proxy", "--packager", "npm run packager"],
        deps,
      }),
    );
    expect(error.kind).toBe(UNIFIED_DEBUG_ERROR_KINDS.proxyFailed);
    expect(error.message).toContain("timed out after 20ms");
    expect(error.message).toContain("bounded timeout");
    expect(deps.killDevServer).toHaveBeenCalledWith(4321);
    expect(deps.clearDevServerPid).toHaveBeenCalledWith(4321);
  });

  it("reports a thrown packager readiness probe as unreachable", async () => {
    const deps = baseDeps({
      isDevServerRunning: vi.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true),
      isPackagerRunning: vi.fn(async () => {
        throw new Error("ECONNREFUSED");
      }),
    });
    const error = await rejectionOf(
      runUnifiedDebug({
        argv: ["start", MANIFEST_PATH, "--debug-method", "proxy"],
        deps,
      }),
    );
    expect(error.kind).toBe(UNIFIED_DEBUG_ERROR_KINDS.proxyFailed);
    expect(error.message).toContain("ECONNREFUSED");
    expect(deps.killDevServer).toHaveBeenCalledWith(4321);
    expect(deps.clearDevServerPid).toHaveBeenCalledWith(4321);
  });

  it("does not probe packager readiness in direct mode", async () => {
    const isPackagerRunning = vi.fn(async () => false);
    const deps = baseDeps({
      isDevServerRunning: vi.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true),
      isPackagerRunning,
    });
    const result = await runUnifiedDebug({
      argv: ["start", MANIFEST_PATH, "--debug-method", "direct", "--packager", "npm run packager"],
      deps,
    });
    expect(result).toEqual({ status: "started", exitCode: 0 });
    expect(isPackagerRunning).not.toHaveBeenCalled();
  });
});

describe("temporary debug info files and error branches", () => {
  it("matches office-addin-debugging's debug info path and JSON shape", () => {
    const require = createRequire(import.meta.url);
    const debugInfo = require("office-addin-debugging/lib/debugInfo") as {
      getDebuggingInfoPath(): string;
    };
    expect(resolveDebugInfoPath()).toBe(debugInfo.getDebuggingInfoPath());

    const dir = mkdtempSync(join(tmpdir(), "toneforge-debuginfo-"));
    try {
      expect(resolveDebugInfoPath({ tmpdir: dir })).toBe(resolve(dir, DEBUG_INFO_FILE_NAME));
      expect(defaultClearDevServerPid(4321, { tmpdir: dir })).toBe(false);
      defaultSaveDevServerPid(4321, { tmpdir: dir }, { registered: false, mode: "web-dev-server" });
      const file = join(dir, DEBUG_INFO_FILE_NAME);
      expect(JSON.parse(readFileSync(file, "utf8"))).toEqual({
        devServer: { processId: 4321 },
        toneforge: { registered: false, mode: "web-dev-server", owned: true },
      });
      const debugInfoModulePath = require.resolve("office-addin-debugging/lib/debugInfo");
      const child = spawnSync(
        process.execPath,
        [
          "-e",
          `const d = require(${JSON.stringify(debugInfoModulePath)}); process.stdout.write(String(d.readDevServerProcessId()));`,
        ],
        {
          cwd: process.cwd(),
          env: {
            ...process.env,
            TEMP: dir,
            TMP: dir,
            TMPDIR: dir,
            OfficeAddinDevServerProcessId: "",
          },
          encoding: "utf8",
        },
      );
      expect(child.status).toBe(0);
      expect(child.stdout).toBe("4321");
      expect(defaultClearDevServerPid(4321, { tmpdir: dir })).toBe(true);
      expect(existsSync(file)).toBe(false);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("does not delete a mismatched temporary PID file and reports the mismatch", async () => {
    const dir = mkdtempSync(join(tmpdir(), "toneforge-debuginfo-"));
    try {
      const file = join(dir, DEBUG_INFO_FILE_NAME);
      writeFileSync(file, JSON.stringify({ devServer: { processId: 9999 } }, null, 4), "utf8");
      expect(defaultClearDevServerPid(4321, { debugInfoPath: file })).toBe(false);
      expect(existsSync(file)).toBe(true);

      const deps = baseDeps({
        isDevServerRunning: vi.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true),
        debugInfoPath: file,
        saveDevServerPid: vi.fn(async () => {
          writeFileSync(file, JSON.stringify({ devServer: { processId: 9999 } }, null, 4), "utf8");
        }),
        startDebugging: vi.fn(async () => {
          throw new Error("registration exploded");
        }),
      });
      delete deps.clearDevServerPid;
      const error = await rejectionOf(runUnifiedDebug({ argv: ["start", MANIFEST_PATH], deps }));
      expect(error.message).toContain(
        "Stopped the dev server started by this run (process id 4321) but did not clear its temporary PID state.",
      );
      expect(error.message).toContain(
        "clear temporary PID state: the PID file did not match process 4321",
      );
      expect(error.message).not.toContain("or was missing");
      expect(existsSync(file)).toBe(true);
      expect(JSON.parse(readFileSync(file, "utf8"))).toEqual({
        devServer: { processId: 9999 },
      });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("retains the temporary PID file when stopping the owned server fails", async () => {
    const dir = mkdtempSync(join(tmpdir(), "toneforge-debuginfo-"));
    try {
      const file = join(dir, DEBUG_INFO_FILE_NAME);
      const deps = baseDeps({
        isDevServerRunning: vi.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true),
        debugInfoPath: file,
        killDevServer: vi.fn(async () => {
          throw new Error("kill failed");
        }),
        startDebugging: vi.fn(async () => {
          throw new Error("registration exploded");
        }),
      });
      delete deps.saveDevServerPid;
      delete deps.clearDevServerPid;
      const error = await rejectionOf(runUnifiedDebug({ argv: ["start", MANIFEST_PATH], deps }));
      expect(error.message).toContain(
        "Could not stop the dev server started by this run (process id 4321); its temporary PID state was retained for retry.",
      );
      expect(existsSync(file)).toBe(true);
      expect(JSON.parse(readFileSync(file, "utf8"))).toEqual({
        devServer: { processId: 4321 },
        toneforge: { registered: true, mode: "desktop-sideload", owned: true },
      });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("cleans up and fails when saving the dev server PID throws", async () => {
    const deps = baseDeps({
      isDevServerRunning: vi.fn(async () => false),
      saveDevServerPid: vi.fn(async () => {
        throw new Error("disk full");
      }),
    });
    const error = await rejectionOf(runUnifiedDebug({ argv: ["start", MANIFEST_PATH], deps }));
    expect(error.kind).toBe(UNIFIED_DEBUG_ERROR_KINDS.devServerFailed);
    expect(error.message).toContain("Unable to record the dev server process id (4321)");
    expect(error.message).toContain("disk full");
    expect(deps.killDevServer).toHaveBeenCalledWith(4321);
    expect(deps.clearDevServerPid).toHaveBeenCalledWith(4321);
    expect(deps.startDebugging).not.toHaveBeenCalled();
  });

  it("does not report a missing PID file as a cleanup failure after save throws", async () => {
    const dir = mkdtempSync(join(tmpdir(), "toneforge-debuginfo-"));
    try {
      const file = join(dir, DEBUG_INFO_FILE_NAME);
      const deps = baseDeps({
        isDevServerRunning: vi.fn(async () => false),
        debugInfoPath: file,
        saveDevServerPid: vi.fn(async () => {
          throw new Error("disk full");
        }),
      });
      delete deps.clearDevServerPid;
      const error = await rejectionOf(runUnifiedDebug({ argv: ["start", MANIFEST_PATH], deps }));
      expect(error.kind).toBe(UNIFIED_DEBUG_ERROR_KINDS.devServerFailed);
      expect(error.message).toContain(
        "Stopped the dev server started by this run (process id 4321); no temporary PID state was present to clear.",
      );
      expect(error.message).not.toContain("did not clear its temporary PID state");
      expect(error.message).not.toContain("Cleanup warning");
      expect(deps.killDevServer).toHaveBeenCalledWith(4321);
      expect(existsSync(file)).toBe(false);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("fails when checking whether the dev server is already running throws", async () => {
    const deps = baseDeps({
      isDevServerRunning: vi.fn(async () => {
        throw new Error("netstat failed");
      }),
    });
    const error = await rejectionOf(runUnifiedDebug({ argv: ["start", MANIFEST_PATH], deps }));
    expect(error.kind).toBe(UNIFIED_DEBUG_ERROR_KINDS.devServerFailed);
    expect(error.message).toContain(
      "Unable to check whether the dev server is already running on port 3000: netstat failed",
    );
    expect(deps.spawnDevServer).not.toHaveBeenCalled();
    expect(deps.killDevServer).not.toHaveBeenCalled();
  });

  it("cleans up when the dev-server readiness probe throws", async () => {
    const deps = baseDeps({
      isDevServerRunning: vi
        .fn()
        .mockResolvedValueOnce(false)
        .mockRejectedValueOnce(new Error("probe exploded")),
    });
    const error = await rejectionOf(runUnifiedDebug({ argv: ["start", MANIFEST_PATH], deps }));
    expect(error.kind).toBe(UNIFIED_DEBUG_ERROR_KINDS.devServerFailed);
    expect(error.message).toContain("Unable to verify the dev server on port 3000: probe exploded");
    expect(deps.killDevServer).toHaveBeenCalledWith(4321);
    expect(deps.clearDevServerPid).toHaveBeenCalledWith(4321);
    expect(deps.startDebugging).not.toHaveBeenCalled();
  });
});

describe("executable main exit handling", () => {
  it("writes the error, sets the exit code, and explicitly exits non-zero on failure", async () => {
    const writeError = vi.fn(async () => {});
    const exit = vi.fn();
    const setExitCode = vi.fn();
    const code = await main({
      argv: ["start", MANIFEST_PATH],
      deps: baseDeps({
        runAuthCheck: vi.fn(async () => ({
          exitCode: 0,
          stdout: "Use `atk auth login m365` to log in to Microsoft 365 account.\n",
          stderr: "",
        })),
      }),
      writeError,
      exit,
      setExitCode,
    });
    expect(code).toBe(1);
    expect(writeError).toHaveBeenCalledWith(expect.stringContaining("[not-signed-in]"));
    expect(setExitCode).toHaveBeenCalledWith(1);
    expect(exit).toHaveBeenCalledWith(1);
  });

  it("sets the exit code without forcing exit on success", async () => {
    const writeError = vi.fn(async () => {});
    const exit = vi.fn();
    const setExitCode = vi.fn();
    const code = await main({
      argv: ["start", MANIFEST_PATH],
      deps: baseDeps({
        isDevServerRunning: vi.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true),
      }),
      writeError,
      exit,
      setExitCode,
    });
    expect(code).toBe(0);
    expect(writeError).not.toHaveBeenCalled();
    expect(setExitCode).toHaveBeenCalledWith(0);
    expect(exit).not.toHaveBeenCalled();
  });

  it("terminates a child process despite an active node-debugger-like timer on proxy failure", () => {
    const dir = mkdtempSync(join(tmpdir(), "toneforge-debuginfo-"));
    try {
      const moduleUrl = pathToFileURL(resolve("scripts/unified-debug.mjs")).href;
      const script = `
        import { main } from ${JSON.stringify(moduleUrl)};
        let checks = 0;
        await main({
          argv: ["start", "manifest.json", "--debug-method", "proxy", "--packager", "npm run packager"],
          deps: {
            log: () => {},
            readManifestId: async () => ${JSON.stringify(PRODUCTION_ID)},
            runAuthCheck: async () => ({
              exitCode: 0,
              stdout: "Your Microsoft 365 account is: someone@example.test.",
              stderr: "",
            }),
            getRegisteredAddIns: async () => [],
            parseApp: (text) => text.toLowerCase(),
            parseDebuggingMethod: (text) => (text === "proxy" ? 1 : text === "direct" ? 0 : undefined),
            getPackageJsonScript: (name) => (name === "dev-server" ? "npm run dev" : undefined),
            isDevServerRunning: async () => (++checks === 1 ? false : true),
            isPackagerRunning: () => new Promise(() => {}),
            packagerProbeTimeoutMs: 25,
            spawnDevServer: async () => ({ pid: 4321 }),
            saveDevServerPid: async () => {},
            saveSessionMarker: async () => {},
            clearDevServerPid: async () => true,
            killDevServer: async () => {},
            startDebugging: async () => {
              globalThis.nodeDebuggerTimer = setInterval(() => {}, 1000);
            },
          },
        });
      `;
      const child = spawnSync(process.execPath, ["--input-type=module", "-e", script], {
        cwd: process.cwd(),
        env: {
          ...process.env,
          TEMP: dir,
          TMP: dir,
          TMPDIR: dir,
        },
        encoding: "utf8",
        timeout: 15_000,
      });
      expect(child.error).toBeUndefined();
      expect(child.status).toBe(1);
      expect(child.stderr).toContain("[proxy-failed]");
      expect(child.stderr).toContain("timed out after 25ms");
      expect(child.stderr).toContain(
        "Stopped the dev server started by this run (process id 4321)",
      );
      expect(existsSync(join(dir, DEBUG_INFO_FILE_NAME))).toBe(false);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
