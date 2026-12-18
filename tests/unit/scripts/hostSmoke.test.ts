import { EventEmitter } from "node:events";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { describe, expect, it, vi } from "vitest";
import {
  buildDevServerKillCommand,
  classifyHostSmokeResult,
  defaultCreateServer,
  defaultKillDevServerTree,
  DEV_SERVER_PORT,
  DEV_SERVER_URL,
  DEFAULT_PORT,
  executeHostSmoke,
  formatHelp,
  HARNESS_ID,
  HARNESS_VERSION,
  HostSmokeError,
  installHostSmokeSignalHandlers,
  parseHostSmokeArgs,
  RESULT_CLOCK_SKEW_MS,
  resolveDevServerCommand,
  runHostSmoke,
  type HostSmokeDeps,
  type HostSmokeDevServerChild,
  type HostSmokeServer,
} from "../../../scripts/host-smoke.mjs";
import {
  findForbiddenTestArtifacts,
  listFilesRecursive,
} from "../../../scripts/check-build-artifacts.mjs";
import { buildHostSmokeResult, TEST_SERVER_PORT } from "../../host/hostSmokeResult";
import type { WordCapabilities } from "../../../src/word/capabilityProbe";

const MANIFEST = "tests/host/manifest.smoke.xml";
const ROOT_DIR = "C:/toneforge";
const MANIFEST_ABS = resolve(ROOT_DIR, MANIFEST);

function validPayload(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    harness: HARNESS_ID,
    version: HARNESS_VERSION,
    status: "passed",
    ok: true,
    hostName: "Word",
    hostVersion: "16.0.1",
    platform: "PC",
    testServerReachable: true,
    capabilitySummary: {
      supportsInsertText: true,
      supportsReplaceText: true,
      supportsParagraphFormat: true,
      supportsStyles: true,
      supportsRevisions: true,
      supportsSelection: true,
      supportsTrackedChangeInspection: false,
      supportsInsertOoxml: true,
    },
    error: null,
    timestamp: new Date().toISOString(),
    ...overrides,
  };
}

function failedPayload(
  error: unknown = "Word.run is not available in this host.",
  overrides: Record<string, unknown> = {},
): Record<string, unknown> {
  return validPayload({
    status: "failed",
    ok: false,
    hostName: "unknown",
    error,
    ...overrides,
  });
}

function createFakeServer(
  options: {
    result?: unknown;
    resultPromise?: Promise<unknown>;
    startResult?: boolean;
    startError?: Error;
    stopResult?: boolean;
    stopError?: Error;
    state?: boolean;
  } = {},
) {
  const state = { started: false, stopped: false };
  const resultPromise = options.resultPromise ?? Promise.resolve(options.result ?? validPayload());
  const startTestServer = vi.fn(async (): Promise<boolean> => {
    if (options.startError) throw options.startError;
    state.started = options.startResult ?? true;
    return state.started;
  });
  const stopTestServer = vi.fn(async (): Promise<boolean> => {
    if (options.stopError) throw options.stopError;
    state.stopped = true;
    return options.stopResult ?? true;
  });
  const getTestResults = vi.fn(async (): Promise<unknown> => resultPromise);
  const getTestServerState = vi.fn((): boolean => options.state ?? state.started);
  const server: HostSmokeServer = {
    startTestServer,
    stopTestServer,
    getTestResults,
    getTestServerState,
  };
  return {
    server,
    state,
    startTestServer,
    stopTestServer,
    getTestResults,
    getTestServerState,
  };
}

interface FakeChild extends EventEmitter {
  pid: number;
  stdout: EventEmitter;
  stderr: EventEmitter;
  kill: ReturnType<typeof vi.fn>;
}

function asDevServerChild(child: FakeChild): HostSmokeDevServerChild {
  return child as unknown as HostSmokeDevServerChild;
}

function createFakeChild(pid = 4321): FakeChild {
  const child = new EventEmitter() as FakeChild;
  child.pid = pid;
  child.stdout = new EventEmitter();
  child.stderr = new EventEmitter();
  child.kill = vi.fn(() => true);
  return child;
}

interface Harness {
  deps: HostSmokeDeps;
  server: ReturnType<typeof createFakeServer>;
  createServer: ReturnType<typeof vi.fn>;
  spawnDevServer: ReturnType<typeof vi.fn>;
  probeDevServer: ReturnType<typeof vi.fn>;
  isPortInUse: ReturnType<typeof vi.fn>;
  killDevServerTree: ReturnType<typeof vi.fn>;
  launchAddIn: ReturnType<typeof vi.fn>;
  unregisterTestManifest: ReturnType<typeof vi.fn>;
  log: ReturnType<typeof vi.fn>;
  warn: ReturnType<typeof vi.fn>;
  child: FakeChild;
}

function createHarness(
  serverOptions: Parameters<typeof createFakeServer>[0] = {},
  overrides: Partial<HostSmokeDeps> = {},
): Harness {
  const server = createFakeServer(serverOptions);
  const child = createFakeChild();
  const createServer = vi.fn(async (_port: number): Promise<HostSmokeServer> => server.server);
  const spawnDevServer = vi.fn(async (): Promise<HostSmokeDevServerChild> =>
    asDevServerChild(child),
  );
  const probeDevServer = vi.fn(async () => true);
  const isPortInUse = vi.fn(async () => false);
  const killDevServerTree = vi.fn(async () => {});
  const launchAddIn = vi.fn(async () => {});
  const unregisterTestManifest = vi.fn(async () => {});
  const log = vi.fn();
  const warn = vi.fn();
  const deps: HostSmokeDeps = {
    platform: "win32",
    rootDir: ROOT_DIR,
    fileExists: vi.fn(() => true),
    createServer,
    launchAddIn,
    unregisterTestManifest,
    spawnDevServer,
    probeDevServer,
    isPortInUse,
    killDevServerTree,
    sleep: vi.fn(async () => {}),
    now: () => new Date(),
    devServerStartupTimeoutMs: 1000,
    devServerPollIntervalMs: 100,
    setTimeoutFn: vi.fn(() => 1),
    clearTimeoutFn: vi.fn(),
    log,
    warn,
    ...overrides,
  };
  return {
    deps,
    server,
    createServer,
    spawnDevServer,
    probeDevServer,
    isPortInUse,
    killDevServerTree,
    launchAddIn,
    unregisterTestManifest,
    log,
    warn,
    child,
  };
}

function errorKind(error: unknown): string | undefined {
  return error instanceof HostSmokeError ? error.kind : undefined;
}

describe("host:smoke CLI argument parsing and help", () => {
  it("uses documented defaults with no configurable port", () => {
    expect(parseHostSmokeArgs([])).toEqual({
      help: false,
      dryRun: false,
      timeoutMs: 180_000,
      manifestPath: MANIFEST,
    });
  });

  it("parses help, dry-run/check, timeout, and manifest forms", () => {
    expect(parseHostSmokeArgs(["--help"])).toMatchObject({ help: true, dryRun: false });
    expect(parseHostSmokeArgs(["-h"])).toMatchObject({ help: true });
    expect(parseHostSmokeArgs(["--dry-run"])).toMatchObject({ dryRun: true });
    expect(parseHostSmokeArgs(["--check"])).toMatchObject({ dryRun: true });
    expect(parseHostSmokeArgs(["--timeout-ms=5000"])).toMatchObject({ timeoutMs: 5000 });
    expect(parseHostSmokeArgs(["--manifest", "custom/manifest.xml"])).toMatchObject({
      manifestPath: "custom/manifest.xml",
    });
  });

  it("rejects invalid timeouts, missing values, unknown options, and --port clearly", () => {
    for (const argv of [
      ["--timeout-ms", "0"],
      ["--timeout-ms=-1"],
      ["--timeout-ms"],
      ["--unknown"],
      ["positional"],
    ]) {
      let caught: unknown;
      try {
        parseHostSmokeArgs(argv);
      } catch (error) {
        caught = error;
      }
      expect(errorKind(caught), argv.join(" ")).toBe("usage");
    }
    for (const argv of [["--port", "4201"], ["--port=4300"]]) {
      let caught: unknown;
      try {
        parseHostSmokeArgs(argv);
      } catch (error) {
        caught = error;
      }
      expect(errorKind(caught)).toBe("usage");
      expect((caught as Error).message).toContain("--port is not supported");
      expect((caught as Error).message).toContain(String(DEFAULT_PORT));
    }
  });

  it("formats help with fixed ports, manifest, prerequisites, lifecycle, and non-evidence limits", () => {
    const help = formatHelp();
    expect(help).toContain("npm run host:smoke");
    expect(help).toContain(String(DEFAULT_PORT));
    expect(help).toContain(String(DEV_SERVER_PORT));
    expect(help).toContain(DEV_SERVER_URL);
    expect(help).toContain("--port is not supported");
    expect(help).toContain(MANIFEST);
    expect(help).toContain("office-addin-dev-certs");
    expect(help).toContain("startDebugging");
    expect(help).toContain("fails fast");
    expect(help).toContain("no global stop/PID kill");
    expect(help).toContain("word-host-evidence");
    expect(help).toContain("ADR-0051");
    expect(help).toContain("not part of `npm run verify` or CI");
  });

  it("returns help without creating a server, probing ports, or spawning", async () => {
    const harness = createHarness();
    const outcome = await runHostSmoke({ argv: ["--help"], deps: harness.deps });
    expect(outcome).toEqual({ status: "help", exitCode: 0 });
    expect(harness.createServer).not.toHaveBeenCalled();
    expect(harness.spawnDevServer).not.toHaveBeenCalled();
    expect(harness.isPortInUse).not.toHaveBeenCalled();
    expect(harness.launchAddIn).not.toHaveBeenCalled();
    expect(harness.log.mock.calls.map((call) => String(call[0])).join("\n")).toContain("Usage:");
  });

  it("dry-run prints the owned dev-server, fixed port, launch, and cleanup plan without side effects", async () => {
    const harness = createHarness();
    const outcome = await runHostSmoke({ argv: ["--dry-run"], deps: harness.deps });
    expect(outcome).toEqual({ status: "dry-run", exitCode: 0 });
    expect(harness.createServer).not.toHaveBeenCalled();
    expect(harness.spawnDevServer).not.toHaveBeenCalled();
    expect(harness.isPortInUse).not.toHaveBeenCalled();
    expect(harness.launchAddIn).not.toHaveBeenCalled();
    expect(harness.killDevServerTree).not.toHaveBeenCalled();
    expect(harness.unregisterTestManifest).not.toHaveBeenCalled();
    const output = harness.log.mock.calls.map((call) => String(call[0])).join("\n");
    expect(output).toContain("dry run");
    expect(output).toContain("Dev server (owned child): npm run dev -> https://localhost:3000");
    expect(output).toContain(DEV_SERVER_URL);
    expect(output).toContain("TestServer (fixed port): https://localhost:4201");
    expect(output).toContain("startDebugging");
    expect(output).toContain("no global stop/PID kill");
    expect(output).toContain(MANIFEST);
    expect(output).toContain("No commands were executed.");
  });

  it("dry-run fails when the manifest is missing or the platform is unsupported", async () => {
    const missing = createHarness(undefined, { fileExists: vi.fn(() => false) });
    await expect(runHostSmoke({ argv: ["--dry-run"], deps: missing.deps })).rejects.toMatchObject({
      kind: "launch-failed",
    });
    const linux = createHarness(undefined, { platform: "linux" });
    await expect(runHostSmoke({ argv: ["--dry-run"], deps: linux.deps })).rejects.toMatchObject({
      kind: "unsupported-platform",
    });
  });
});

describe("result payload validation", () => {
  const fixedTimestamp = "2026-12-18T00:00:00.000Z";

  it("accepts a well-formed passed result", () => {
    const payload = validPayload({ timestamp: fixedTimestamp });
    const classification = classifyHostSmokeResult(payload, {
      startedAt: fixedTimestamp,
      now: "2026-12-18T00:00:01.000Z",
    });
    expect(classification).toEqual({ kind: "passed", error: null, result: payload });
  });

  it("classifies a well-formed failed result as a failed smoke, even when unreachable", () => {
    const classification = classifyHostSmokeResult(
      failedPayload("Office is unavailable", {
        testServerReachable: false,
        timestamp: fixedTimestamp,
      }),
      { startedAt: fixedTimestamp, now: "2026-12-18T00:00:01.000Z" },
    );
    expect(classification).toEqual({
      kind: "failed-smoke",
      error: "Host smoke failed: Office is unavailable",
    });
  });

  it("rejects malformed shapes, wrong harness identity, and inconsistent fields", () => {
    const { supportsSelection: _selection, ...missingCapability } = validPayload()
      .capabilitySummary as Record<string, boolean>;
    const malformed: unknown[] = [
      null,
      "not an object",
      [],
      validPayload({ harness: "other-harness" }),
      validPayload({ version: 2 }),
      validPayload({ status: "unknown" }),
      validPayload({ status: "failed", ok: true }),
      validPayload({ status: "passed", ok: false }),
      validPayload({ hostName: 42 }),
      validPayload({ hostName: "Excel" }),
      validPayload({ testServerReachable: "yes" }),
      validPayload({ capabilitySummary: null }),
      validPayload({ capabilitySummary: missingCapability }),
      validPayload({
        capabilitySummary: {
          ...(validPayload().capabilitySummary as object),
          supportsInsertText: 1,
        },
      }),
      validPayload({ error: 42 }),
      validPayload({ timestamp: "not-a-date" }),
      validPayload({ error: "passed results must not carry an error" }),
      failedPayload(""),
      failedPayload(null),
    ];
    malformed.forEach((payload, index) => {
      expect(classifyHostSmokeResult(payload).kind, `case ${index}`).toBe("malformed-result");
    });
  });

  it("rejects a passed result with false reachability or false required capabilities", () => {
    expect(classifyHostSmokeResult(validPayload({ testServerReachable: false })).kind).toBe(
      "malformed-result",
    );
    for (const key of ["supportsInsertText", "supportsReplaceText"]) {
      const capabilitySummary = {
        ...(validPayload().capabilitySummary as Record<string, boolean>),
        [key]: false,
      };
      expect(classifyHostSmokeResult(validPayload({ capabilitySummary })).kind, key).toBe(
        "malformed-result",
      );
    }
  });

  it("rejects stale and future timestamps outside the clock-skew window", () => {
    const startedAt = "2026-12-18T00:00:00.000Z";
    const now = "2026-12-18T00:01:00.000Z";
    const stale = new Date(Date.parse(startedAt) - RESULT_CLOCK_SKEW_MS - 1).toISOString();
    const future = new Date(Date.parse(now) + RESULT_CLOCK_SKEW_MS + 1).toISOString();
    expect(
      classifyHostSmokeResult(validPayload({ timestamp: stale }), { startedAt, now }),
    ).toMatchObject({ kind: "malformed-result", error: expect.stringContaining("stale") });
    expect(
      classifyHostSmokeResult(validPayload({ timestamp: future }), { startedAt, now }),
    ).toMatchObject({ kind: "malformed-result", error: expect.stringContaining("future") });
    const atBoundary = new Date(Date.parse(startedAt) - RESULT_CLOCK_SKEW_MS).toISOString();
    expect(
      classifyHostSmokeResult(validPayload({ timestamp: atBoundary }), { startedAt, now }).kind,
    ).toBe("passed");
  });

  it("rejects a failed result with a non-string error and a passed result with a missing capability key", () => {
    const { supportsInsertText: _omitted, ...rest } = validPayload().capabilitySummary as Record<
      string,
      boolean
    >;
    expect(classifyHostSmokeResult(validPayload({ capabilitySummary: rest })).kind).toBe(
      "malformed-result",
    );
    expect(
      classifyHostSmokeResult(validPayload({ status: "failed", ok: false, error: 7 })).kind,
    ).toBe("malformed-result");
  });

  it("round-trips buildHostSmokeResult passed and failed payloads through the classifier", () => {
    const capabilities = {
      supportsInsertText: true,
      supportsReplaceText: true,
      supportsParagraphFormat: true,
      supportsStyles: false,
      supportsRevisions: true,
      supportsSelection: true,
      supportsTrackedChangeInspection: true,
      supportsInsertOoxml: true,
      hostName: "Word",
      hostVersion: "16.0.1",
    } as unknown as WordCapabilities;
    const passed = buildHostSmokeResult({
      ok: true,
      hostName: "Word",
      hostVersion: "16.0.1",
      platform: "PC",
      testServerReachable: true,
      capabilities,
      error: null,
      timestamp: fixedTimestamp,
    });
    expect(
      classifyHostSmokeResult(passed, { startedAt: fixedTimestamp, now: fixedTimestamp }).kind,
    ).toBe("passed");

    const failed = buildHostSmokeResult({
      ok: false,
      hostName: null,
      hostVersion: null,
      platform: null,
      testServerReachable: false,
      capabilities: null,
      error: "Office.js runtime is not available. Open this page inside Word.",
      timestamp: fixedTimestamp,
    });
    expect(
      classifyHostSmokeResult(failed, { startedAt: fixedTimestamp, now: fixedTimestamp }),
    ).toMatchObject({
      kind: "failed-smoke",
      error: expect.stringContaining("Office.js runtime is not available"),
    });
  });
});

describe("installed dependency contracts", () => {
  const require = createRequire(import.meta.url);

  it("keeps the page, runner, and Microsoft package defaults on port 4201", () => {
    const testHelpers = require("office-addin-test-helpers") as { defaultPort?: number };
    const testServer = require("office-addin-test-server") as { defaultPort?: number };
    expect(DEFAULT_PORT).toBe(4201);
    expect(TEST_SERVER_PORT).toBe(DEFAULT_PORT);
    expect(testHelpers.defaultPort).toBe(DEFAULT_PORT);
    expect(testServer.defaultPort).toBe(DEFAULT_PORT);
  });

  it("contains the real TestServer constructor's initial rejected resultsPromise without listening", async () => {
    const unhandled: unknown[] = [];
    const handler = (reason: unknown) => {
      unhandled.push(reason);
    };
    process.on("unhandledRejection", handler);
    try {
      const server = await defaultCreateServer(DEFAULT_PORT);
      await new Promise((resolveTick) => setTimeout(resolveTick, 0));
      expect(unhandled).toEqual([]);
      expect(server.getTestServerState?.()).toBe(false);
      await expect(server.getTestResults()).rejects.toThrow("No results available");
    } finally {
      process.off("unhandledRejection", handler);
    }
  });

  it("builds platform-safe dev-server spawn and tree-kill commands", async () => {
    expect(resolveDevServerCommand({ platform: "win32", env: { ComSpec: "C:/cmd.exe" } })).toEqual({
      command: "C:/cmd.exe",
      args: ["/d", "/s", "/c", "npm.cmd run dev"],
    });
    expect(resolveDevServerCommand({ platform: "win32", env: {} })).toEqual({
      command: "cmd.exe",
      args: ["/d", "/s", "/c", "npm.cmd run dev"],
    });
    expect(resolveDevServerCommand({ platform: "linux", env: {} })).toEqual({
      command: "npm",
      args: ["run", "dev"],
    });
    expect(buildDevServerKillCommand(1234, "win32")).toEqual({
      command: "taskkill",
      args: ["/pid", "1234", "/T", "/F"],
    });
    const killer = new EventEmitter() as EventEmitter & { once: EventEmitter["once"] };
    const spawnFn = vi.fn(() => killer);
    const killPromise = defaultKillDevServerTree(4321, { platform: "win32", spawnFn });
    expect(spawnFn).toHaveBeenCalledWith("taskkill", ["/pid", "4321", "/T", "/F"], {
      stdio: "ignore",
      windowsHide: true,
      shell: false,
    });
    killer.emit("close", 0);
    await expect(killPromise).resolves.toBeUndefined();
  });
});

describe("executeHostSmoke orchestration", () => {
  it("starts the server and owned dev server, launches via the library, validates a passed result, and cleans up", async () => {
    const harness = createHarness();
    const result = await executeHostSmoke({ deps: harness.deps });
    expect(result).toMatchObject({
      harness: HARNESS_ID,
      version: HARNESS_VERSION,
      status: "passed",
    });
    expect(harness.isPortInUse).toHaveBeenCalledWith(DEV_SERVER_PORT);
    expect(harness.isPortInUse).toHaveBeenCalledWith(DEFAULT_PORT);
    expect(harness.createServer).toHaveBeenCalledWith(DEFAULT_PORT);
    expect(harness.server.startTestServer).toHaveBeenCalledTimes(1);
    expect(harness.spawnDevServer).toHaveBeenCalledWith({
      cwd: ROOT_DIR,
      env: process.env,
      platform: "win32",
    });
    expect(harness.probeDevServer).toHaveBeenCalled();
    expect(harness.launchAddIn).toHaveBeenCalledWith(MANIFEST_ABS);
    expect(harness.killDevServerTree).toHaveBeenCalledWith(harness.child.pid);
    expect(harness.unregisterTestManifest).toHaveBeenCalledWith(MANIFEST_ABS);
    expect(harness.server.stopTestServer).toHaveBeenCalledTimes(1);
    const output = harness.log.mock.calls.map((call) => String(call[0])).join("\n");
    expect(output).toContain('Click "Open Host Smoke"');
    expect(output).toContain("Host smoke passed");
    expect(harness.deps.clearTimeoutFn).toHaveBeenCalledWith(1);
  });

  it("fails clearly on a failed smoke result and still cleans up", async () => {
    const harness = createHarness({ result: failedPayload("Office.js runtime is not available.") });
    await expect(executeHostSmoke({ deps: harness.deps })).rejects.toMatchObject({
      kind: "failed-smoke",
      message: "Host smoke failed: Office.js runtime is not available.",
    });
    expect(harness.server.stopTestServer).toHaveBeenCalledTimes(1);
    expect(harness.killDevServerTree).toHaveBeenCalledTimes(1);
    expect(harness.unregisterTestManifest).toHaveBeenCalledTimes(1);
  });

  it("fails clearly on a malformed result and still cleans up", async () => {
    const harness = createHarness({ result: validPayload({ harness: "wrong" }) });
    await expect(executeHostSmoke({ deps: harness.deps })).rejects.toMatchObject({
      kind: "malformed-result",
    });
    expect(harness.server.stopTestServer).toHaveBeenCalledTimes(1);
    expect(harness.killDevServerTree).toHaveBeenCalledTimes(1);
    expect(harness.unregisterTestManifest).toHaveBeenCalledTimes(1);
  });

  it("times out with an explicit error and cleans up", async () => {
    const pending = new Promise<unknown>(() => {});
    let tickMs = 0;
    const harness = createHarness(
      { resultPromise: pending },
      { now: () => new Date(1_700_000_000_000 + (tickMs += 100)) },
    );
    harness.deps.setTimeoutFn = vi.fn((callback: () => void) => {
      callback();
      return 99;
    });
    await expect(executeHostSmoke({ timeoutMs: 25, deps: harness.deps })).rejects.toMatchObject({
      kind: "timeout",
      message: expect.stringContaining("Timed out after 25 ms"),
    });
    expect(harness.server.stopTestServer).toHaveBeenCalledTimes(1);
    expect(harness.killDevServerTree).toHaveBeenCalledTimes(1);
    expect(harness.unregisterTestManifest).toHaveBeenCalledTimes(1);
  });

  it("propagates a library launch throw as launch-failed after cleanup", async () => {
    const harness = createHarness();
    harness.launchAddIn.mockRejectedValueOnce(new Error("Unable to sideload the Office Add-in."));
    await expect(executeHostSmoke({ deps: harness.deps })).rejects.toMatchObject({
      kind: "launch-failed",
      message: expect.stringContaining("Unable to sideload the Office Add-in."),
    });
    expect(harness.server.stopTestServer).toHaveBeenCalledTimes(1);
    expect(harness.killDevServerTree).toHaveBeenCalledTimes(1);
    expect(harness.unregisterTestManifest).toHaveBeenCalledTimes(1);
  });

  it("does not rely on CLI exit codes: detects early dev-server exit (even code 0) with error output", async () => {
    const child = createFakeChild();
    const harness = createHarness(undefined, {
      spawnDevServer: vi.fn(async () => asDevServerChild(child)),
      probeDevServer: vi.fn(async () => {
        child.stderr.emit("data", Buffer.from("Error: listen EADDRINUSE: address already in use"));
        child.emit("exit", 0, null);
        return false;
      }),
    });
    await expect(executeHostSmoke({ deps: harness.deps })).rejects.toMatchObject({
      kind: "launch-failed",
      message: expect.stringContaining("already in use"),
    });
    expect(harness.launchAddIn).not.toHaveBeenCalled();
    expect(harness.killDevServerTree).not.toHaveBeenCalled();
    expect(harness.unregisterTestManifest).not.toHaveBeenCalled();
    expect(harness.server.stopTestServer).toHaveBeenCalledTimes(1);
  });

  it("fails when the TestServer cannot start, without spawning or cleaning up anything else", async () => {
    const harness = createHarness({ startError: new Error("missing certificate") });
    await expect(executeHostSmoke({ deps: harness.deps })).rejects.toMatchObject({
      kind: "launch-failed",
      message: expect.stringContaining("missing certificate"),
    });
    expect(harness.spawnDevServer).not.toHaveBeenCalled();
    expect(harness.launchAddIn).not.toHaveBeenCalled();
    expect(harness.killDevServerTree).not.toHaveBeenCalled();
    expect(harness.unregisterTestManifest).not.toHaveBeenCalled();
  });

  it("handles startTestServer returning false cleanly", async () => {
    const harness = createHarness({ startResult: false });
    await expect(executeHostSmoke({ deps: harness.deps })).rejects.toMatchObject({
      kind: "launch-failed",
      message: expect.stringContaining("TestServer did not start"),
    });
    expect(harness.spawnDevServer).not.toHaveBeenCalled();
    expect(harness.launchAddIn).not.toHaveBeenCalled();
    expect(harness.killDevServerTree).not.toHaveBeenCalled();
    expect(harness.unregisterTestManifest).not.toHaveBeenCalled();
    expect(harness.server.stopTestServer).not.toHaveBeenCalled();
  });

  it("handles getTestServerState false cleanly and stops the attempted server", async () => {
    const harness = createHarness({ startResult: true, state: false });
    await expect(executeHostSmoke({ deps: harness.deps })).rejects.toMatchObject({
      kind: "launch-failed",
      message: expect.stringContaining("reported not running"),
    });
    expect(harness.server.stopTestServer).toHaveBeenCalledTimes(1);
    expect(harness.spawnDevServer).not.toHaveBeenCalled();
    expect(harness.launchAddIn).not.toHaveBeenCalled();
    expect(harness.killDevServerTree).not.toHaveBeenCalled();
    expect(harness.unregisterTestManifest).not.toHaveBeenCalled();
  });

  it("reports a TestServer stop rejection as cleanup-failed", async () => {
    const harness = createHarness({ stopError: new Error("stop boom") });
    await expect(executeHostSmoke({ deps: harness.deps })).rejects.toMatchObject({
      kind: "cleanup-failed",
      message: expect.stringContaining("stop boom"),
    });
    expect(harness.server.stopTestServer).toHaveBeenCalledTimes(1);
    expect(harness.killDevServerTree).toHaveBeenCalledTimes(1);
    expect(harness.unregisterTestManifest).toHaveBeenCalledTimes(1);
  });

  it("fails fast when port 3000 is already in use without reusing or killing it", async () => {
    const harness = createHarness(undefined, { isPortInUse: vi.fn(async () => true) });
    await expect(executeHostSmoke({ deps: harness.deps })).rejects.toMatchObject({
      kind: "launch-failed",
      message: expect.stringContaining("Port 3000 is already in use"),
    });
    expect(harness.createServer).not.toHaveBeenCalled();
    expect(harness.spawnDevServer).not.toHaveBeenCalled();
    expect(harness.launchAddIn).not.toHaveBeenCalled();
    expect(harness.killDevServerTree).not.toHaveBeenCalled();
    expect(harness.unregisterTestManifest).not.toHaveBeenCalled();
  });

  it("fails fast when port 4201 is already in use before creating or starting the TestServer", async () => {
    const isPortInUse = vi.fn(async (port: number) => port === DEFAULT_PORT);
    const harness = createHarness(undefined, { isPortInUse });
    await expect(executeHostSmoke({ deps: harness.deps })).rejects.toMatchObject({
      kind: "launch-failed",
      message: expect.stringContaining(`Port ${DEFAULT_PORT} is already in use`),
    });
    expect(isPortInUse).toHaveBeenCalledWith(DEV_SERVER_PORT);
    expect(isPortInUse).toHaveBeenCalledWith(DEFAULT_PORT);
    expect(harness.createServer).not.toHaveBeenCalled();
    expect(harness.server.startTestServer).not.toHaveBeenCalled();
    expect(harness.spawnDevServer).not.toHaveBeenCalled();
    expect(harness.launchAddIn).not.toHaveBeenCalled();
    expect(harness.killDevServerTree).not.toHaveBeenCalled();
    expect(harness.unregisterTestManifest).not.toHaveBeenCalled();
  });

  it("does not kill or unregister when dev-server spawn throws", async () => {
    const harness = createHarness(undefined, {
      spawnDevServer: vi.fn(async () => {
        throw new Error("spawn ENOENT");
      }),
    });
    await expect(executeHostSmoke({ deps: harness.deps })).rejects.toMatchObject({
      kind: "launch-failed",
      message: expect.stringContaining("spawn ENOENT"),
    });
    expect(harness.launchAddIn).not.toHaveBeenCalled();
    expect(harness.killDevServerTree).not.toHaveBeenCalled();
    expect(harness.unregisterTestManifest).not.toHaveBeenCalled();
    expect(harness.server.stopTestServer).toHaveBeenCalledTimes(1);
  });

  it("times out waiting for the owned dev server and kills only that child", async () => {
    let tickMs = 0;
    const harness = createHarness(undefined, {
      probeDevServer: vi.fn(async () => false),
      devServerStartupTimeoutMs: 200,
      devServerPollIntervalMs: 100,
      now: () => new Date(1_700_000_000_000 + (tickMs += 100)),
    });
    await expect(executeHostSmoke({ deps: harness.deps })).rejects.toMatchObject({
      kind: "launch-failed",
      message: expect.stringContaining("Timed out after 200 ms waiting for the owned dev server"),
    });
    expect(harness.killDevServerTree).toHaveBeenCalledWith(harness.child.pid);
    expect(harness.launchAddIn).not.toHaveBeenCalled();
    expect(harness.unregisterTestManifest).not.toHaveBeenCalled();
    expect(harness.server.stopTestServer).toHaveBeenCalledTimes(1);
  });

  it("counts the dev-server startup timeout in wall-clock time including slow probes", async () => {
    const probeDevServer = vi.fn(async () => {
      await new Promise((resolveProbe) => setTimeout(resolveProbe, 80));
      return false;
    });
    const harness = createHarness(undefined, {
      probeDevServer,
      devServerStartupTimeoutMs: 20,
      devServerPollIntervalMs: 10,
      sleep: vi.fn(async () => {}),
    });
    await expect(executeHostSmoke({ deps: harness.deps })).rejects.toMatchObject({
      kind: "launch-failed",
      message: expect.stringContaining("Timed out after 20 ms waiting for the owned dev server"),
    });
    expect(probeDevServer).toHaveBeenCalledTimes(1);
    expect(harness.launchAddIn).not.toHaveBeenCalled();
    expect(harness.killDevServerTree).toHaveBeenCalledWith(harness.child.pid);
  });

  it("rejects unsupported platforms before creating a server or spawning", async () => {
    const harness = createHarness(undefined, { platform: "darwin" });
    await expect(executeHostSmoke({ deps: harness.deps })).rejects.toMatchObject({
      kind: "unsupported-platform",
    });
    expect(harness.createServer).not.toHaveBeenCalled();
    expect(harness.spawnDevServer).not.toHaveBeenCalled();
    expect(harness.isPortInUse).not.toHaveBeenCalled();
  });

  it("fails before launch when the test manifest is missing", async () => {
    const harness = createHarness(undefined, { fileExists: vi.fn(() => false) });
    await expect(executeHostSmoke({ deps: harness.deps })).rejects.toMatchObject({
      kind: "launch-failed",
      message: expect.stringContaining("manifest not found"),
    });
    expect(harness.createServer).not.toHaveBeenCalled();
    expect(harness.spawnDevServer).not.toHaveBeenCalled();
  });

  it("aborts before launch without starting or cleaning up anything", async () => {
    const harness = createHarness();
    const controller = new AbortController();
    controller.abort();
    harness.deps.signal = controller.signal;
    await expect(executeHostSmoke({ deps: harness.deps })).rejects.toMatchObject({
      kind: "interrupted",
      exitCode: 130,
    });
    expect(harness.createServer).not.toHaveBeenCalled();
    expect(harness.spawnDevServer).not.toHaveBeenCalled();
    expect(harness.isPortInUse).not.toHaveBeenCalled();
    expect(harness.killDevServerTree).not.toHaveBeenCalled();
    expect(harness.unregisterTestManifest).not.toHaveBeenCalled();
  });

  it("aborts during the port check without creating a server or spawning the dev server", async () => {
    const harness = createHarness();
    const controller = new AbortController();
    harness.deps.signal = controller.signal;
    harness.isPortInUse.mockImplementationOnce(() => {
      controller.abort();
      return new Promise<boolean>(() => {});
    });
    await expect(executeHostSmoke({ deps: harness.deps })).rejects.toMatchObject({
      kind: "interrupted",
      exitCode: 130,
    });
    expect(harness.createServer).not.toHaveBeenCalled();
    expect(harness.spawnDevServer).not.toHaveBeenCalled();
    expect(harness.launchAddIn).not.toHaveBeenCalled();
    expect(harness.killDevServerTree).not.toHaveBeenCalled();
    expect(harness.unregisterTestManifest).not.toHaveBeenCalled();
  });

  it("aborts while creating the TestServer without starting it or spawning", async () => {
    const harness = createHarness();
    const controller = new AbortController();
    harness.deps.signal = controller.signal;
    harness.createServer.mockImplementationOnce(() => {
      controller.abort();
      return new Promise<HostSmokeServer>(() => {});
    });
    await expect(executeHostSmoke({ deps: harness.deps })).rejects.toMatchObject({
      kind: "interrupted",
      exitCode: 130,
    });
    expect(harness.server.startTestServer).not.toHaveBeenCalled();
    expect(harness.spawnDevServer).not.toHaveBeenCalled();
    expect(harness.launchAddIn).not.toHaveBeenCalled();
    expect(harness.unregisterTestManifest).not.toHaveBeenCalled();
  });

  it("aborts while starting the TestServer and stops a late-started server", async () => {
    const harness = createHarness();
    const controller = new AbortController();
    harness.deps.signal = controller.signal;
    let resolveStart!: (value: boolean) => void;
    harness.server.startTestServer.mockImplementationOnce(() => {
      controller.abort();
      return new Promise<boolean>((resolveStartValue) => {
        resolveStart = resolveStartValue;
      });
    });
    await expect(executeHostSmoke({ deps: harness.deps })).rejects.toMatchObject({
      kind: "interrupted",
      exitCode: 130,
    });
    expect(harness.spawnDevServer).not.toHaveBeenCalled();
    expect(harness.launchAddIn).not.toHaveBeenCalled();
    expect(harness.unregisterTestManifest).not.toHaveBeenCalled();
    resolveStart(true);
    await vi.waitFor(() => expect(harness.server.stopTestServer).toHaveBeenCalledTimes(1));
  });

  it("aborts while spawning the dev server without launching or unregistering", async () => {
    const harness = createHarness();
    const controller = new AbortController();
    harness.deps.signal = controller.signal;
    harness.spawnDevServer.mockImplementationOnce(() => {
      controller.abort();
      return new Promise<HostSmokeDevServerChild>(() => {});
    });
    await expect(executeHostSmoke({ deps: harness.deps })).rejects.toMatchObject({
      kind: "interrupted",
      exitCode: 130,
    });
    expect(harness.launchAddIn).not.toHaveBeenCalled();
    expect(harness.killDevServerTree).not.toHaveBeenCalled();
    expect(harness.unregisterTestManifest).not.toHaveBeenCalled();
    expect(harness.server.stopTestServer).toHaveBeenCalledTimes(1);
  });

  it("aborts during dev-server readiness, kills the owned child, and does not unregister", async () => {
    const harness = createHarness();
    const controller = new AbortController();
    harness.deps.signal = controller.signal;
    harness.probeDevServer.mockImplementationOnce(() => {
      controller.abort();
      return new Promise<boolean>(() => {});
    });
    await expect(executeHostSmoke({ deps: harness.deps })).rejects.toMatchObject({
      kind: "interrupted",
      exitCode: 130,
    });
    expect(harness.killDevServerTree).toHaveBeenCalledTimes(1);
    expect(harness.killDevServerTree).toHaveBeenCalledWith(harness.child.pid);
    expect(harness.unregisterTestManifest).not.toHaveBeenCalled();
    expect(harness.launchAddIn).not.toHaveBeenCalled();
    expect(harness.server.stopTestServer).toHaveBeenCalledTimes(1);
  });

  it("aborts during launch, kills the owned child, and unregisters exactly once", async () => {
    const harness = createHarness();
    const controller = new AbortController();
    harness.deps.signal = controller.signal;
    harness.deps.setTimeoutFn = vi.fn((callback: () => void) => {
      callback();
      return 1;
    });
    harness.launchAddIn.mockImplementationOnce(() => {
      controller.abort();
      return new Promise<void>(() => {});
    });
    await expect(executeHostSmoke({ deps: harness.deps })).rejects.toMatchObject({
      kind: "interrupted",
      exitCode: 130,
    });
    expect(harness.killDevServerTree).toHaveBeenCalledTimes(1);
    expect(harness.unregisterTestManifest).toHaveBeenCalledTimes(1);
    expect(harness.server.stopTestServer).toHaveBeenCalledTimes(1);
  });

  it("waits for an in-flight launch to settle after abort before cleanup and unregister", async () => {
    const order: string[] = [];
    let settleLaunch!: () => void;
    const launchPromise = new Promise<void>((resolveLaunch) => {
      settleLaunch = resolveLaunch;
    });
    let markLaunched!: () => void;
    const launched = new Promise<void>((resolveLaunched) => {
      markLaunched = resolveLaunched;
    });
    const harness = createHarness();
    const controller = new AbortController();
    harness.deps.signal = controller.signal;
    harness.launchAddIn.mockImplementationOnce(() => {
      order.push("launch-started");
      markLaunched();
      return launchPromise;
    });
    harness.server.stopTestServer.mockImplementationOnce(async () => {
      order.push("stop");
      return true;
    });
    harness.killDevServerTree.mockImplementationOnce(async () => {
      order.push("kill");
    });
    harness.unregisterTestManifest.mockImplementationOnce(async () => {
      order.push("unregister");
    });
    const run = executeHostSmoke({ deps: harness.deps });
    await launched;
    controller.abort();
    await Promise.resolve();
    await Promise.resolve();
    expect(order).toEqual(["launch-started"]);
    expect(harness.unregisterTestManifest).not.toHaveBeenCalled();
    order.push("launch-settling");
    settleLaunch();
    order.push("launch-settled");
    await expect(run).rejects.toMatchObject({
      kind: "interrupted",
      exitCode: 130,
    });
    expect(order).toEqual([
      "launch-started",
      "launch-settling",
      "launch-settled",
      "stop",
      "kill",
      "unregister",
    ]);
    expect(harness.unregisterTestManifest).toHaveBeenCalledTimes(1);
  });

  it("aborts during result wait, cleans up once, and ignores an abort during cleanup", async () => {
    const pending = new Promise<unknown>(() => {});
    const harness = createHarness({ resultPromise: pending });
    const controller = new AbortController();
    harness.deps.signal = controller.signal;
    harness.deps.setTimeoutFn = vi.fn(() => {
      controller.abort();
      return 1;
    });
    harness.unregisterTestManifest.mockImplementationOnce(async () => {
      controller.abort();
    });
    await expect(executeHostSmoke({ deps: harness.deps })).rejects.toMatchObject({
      kind: "interrupted",
      exitCode: 130,
    });
    expect(harness.server.stopTestServer).toHaveBeenCalledTimes(1);
    expect(harness.killDevServerTree).toHaveBeenCalledTimes(1);
    expect(harness.unregisterTestManifest).toHaveBeenCalledTimes(1);
  });

  it("warns on a cleanup failure after a primary failure and preserves the primary error", async () => {
    const harness = createHarness({
      result: failedPayload("office missing"),
      stopError: new Error("stop boom"),
    });
    await expect(executeHostSmoke({ deps: harness.deps })).rejects.toMatchObject({
      kind: "failed-smoke",
    });
    expect(harness.server.stopTestServer).toHaveBeenCalledTimes(1);
    expect(harness.warn).toHaveBeenCalledWith(expect.stringContaining("stop boom"));
  });

  it("reports cleanup failure after a passed result", async () => {
    const harness = createHarness({ stopResult: false });
    await expect(executeHostSmoke({ deps: harness.deps })).rejects.toMatchObject({
      kind: "cleanup-failed",
      message: expect.stringContaining("reported not started"),
    });
  });
});

describe("signal handling", () => {
  it("aborts on the first signal and ignores later signals without calling process.exit", () => {
    const controller = new AbortController();
    const listeners = new Map<string, () => void>();
    const processRef = {
      on: vi.fn((event: string, listener: () => void) => {
        listeners.set(event, listener);
      }),
      off: vi.fn((event: string) => {
        listeners.delete(event);
      }),
    };
    const log = vi.fn();
    const handlers = installHostSmokeSignalHandlers({ controller, processRef, log });
    listeners.get("SIGINT")?.();
    expect(controller.signal.aborted).toBe(true);
    listeners.get("SIGINT")?.();
    listeners.get("SIGTERM")?.();
    expect(log.mock.calls.map((call) => String(call[0])).join("\n")).toContain(
      "cleanup is already in progress",
    );
    expect(processRef.on).toHaveBeenCalledTimes(2);
    handlers.dispose();
    expect(processRef.off).toHaveBeenCalledTimes(2);
    const source = readFileSync("scripts/host-smoke.mjs", "utf8");
    expect(source).not.toMatch(/process\.exit\(/);
  });
});

describe("production build and release isolation", () => {
  const devConfig = readFileSync("webpack.dev.js", "utf8");
  const prodConfig = readFileSync("webpack.prod.js", "utf8");
  const commonConfig = readFileSync("webpack.common.js", "utf8");
  const smokeManifest = readFileSync(MANIFEST, "utf8");
  const smokeCommandsTemplate = readFileSync("tests/host/smoke-commands.html", "utf8");
  const hostSmokeSource = readFileSync("scripts/host-smoke.mjs", "utf8");
  const hostSmokePage = readFileSync("tests/host/host-smoke.ts", "utf8");
  const productionXml = readFileSync("manifest.xml", "utf8");
  const packageJson = JSON.parse(readFileSync("package.json", "utf8")) as {
    scripts: Record<string, string>;
  };

  it("declares the host-smoke page and inert smoke-commands stub only in the development config", () => {
    expect(devConfig).toContain("./tests/host/host-smoke.ts");
    expect(devConfig).toContain("host-smoke.html");
    expect(devConfig).toContain("./tests/host/smoke-commands.html");
    expect(devConfig).toContain("smoke-commands.html");
    expect(devConfig).toContain("chunks: []");
    expect(prodConfig).not.toContain("host-smoke");
    expect(prodConfig).not.toContain("smoke-commands");
    expect(commonConfig).not.toContain("host-smoke");
    expect(commonConfig).not.toContain("smoke-commands");
    expect(smokeCommandsTemplate).not.toMatch(/<script/i);
    expect(smokeCommandsTemplate).not.toMatch(/office\.js|src=|https?:\/\//i);
  });

  it("keeps the test manifest separate from the production add-in registration", () => {
    const testId = /<Id>([^<]+)<\/Id>/.exec(smokeManifest)?.[1];
    const productionId = /<Id>([^<]+)<\/Id>/.exec(productionXml)?.[1];
    expect(testId).toBeDefined();
    expect(productionId).toBeDefined();
    expect(testId).not.toBe(productionId);
    expect(smokeManifest).toContain("ToneForge Host Smoke (test only)");
    expect(smokeManifest).toContain("<Permissions>ReadDocument</Permissions>");
    expect(smokeManifest).toContain("https://localhost:3000/host-smoke.html");
    expect(smokeManifest).toContain("https://localhost:3000/smoke-commands.html");
    expect(smokeManifest).not.toContain("https://localhost:3000/commands.html");
    expect(smokeManifest).toContain('id="ToneForgeHostSmokeButton"');
  });

  it("uses the fixed port/page contract and never accepts a mismatched page port", () => {
    expect(TEST_SERVER_PORT).toBe(DEFAULT_PORT);
    expect(hostSmokePage).toContain("TEST_SERVER_PORT");
    expect(hostSmokePage).toContain("withClientTimeout");
    expect(hostSmokePage).not.toContain("URLSearchParams");
    expect(hostSmokePage).not.toContain("parseTestServerPort");
    expect(hostSmokePage).not.toMatch(/documentText|selectedText|apiKey/i);
  });

  it("removes CLI stop/global PID-kill paths and uses library boundaries", () => {
    expect(hostSmokeSource).toContain("startDebugging");
    expect(hostSmokeSource).toContain("unregisterAddIn");
    expect(hostSmokeSource).not.toContain("stopDebugging");
    expect(hostSmokeSource).not.toContain("readDevServerProcessId");
    expect(hostSmokeSource).not.toContain("resolveDebuggingCliPath");
    expect(hostSmokeSource).not.toContain("office-addin-debugging.json");
    expect(hostSmokeSource).toContain("shell: false");
    expect(hostSmokeSource).not.toContain("shell: true");
  });

  it("wires the runner npm script but not the verification graph or release packaging", () => {
    expect(packageJson.scripts["host:smoke"]).toBe("node scripts/host-smoke.mjs");
    expect(readFileSync("scripts/verification-graph.mjs", "utf8")).not.toContain("host:smoke");
    expect(readFileSync("scripts/package-release.mjs", "utf8")).not.toContain("tests/host");
    expect(readFileSync("scripts/package-release.mjs", "utf8")).toContain(
      "findForbiddenTestArtifacts",
    );
    expect(readFileSync("scripts/check-build-artifacts.mjs", "utf8")).toContain(
      "findForbiddenTestArtifacts",
    );
    expect(readFileSync("scripts/check-release-package.mjs", "utf8")).toContain(
      "findForbiddenTestArtifacts",
    );
  });

  it("flags host-smoke and smoke-commands artifacts in the shared forbidden-artifact guard", () => {
    expect(
      findForbiddenTestArtifacts([
        "taskpane.html",
        "host-smoke.html",
        "host-smoke.123.js",
        "smoke-commands.html",
        "assets/smoke-commands.html",
        "smoke-commands.123.js",
      ]),
    ).toEqual([
      "host-smoke.html",
      "host-smoke.123.js",
      "smoke-commands.html",
      "assets/smoke-commands.html",
      "smoke-commands.123.js",
    ]);
    expect(
      findForbiddenTestArtifacts(["host-smokeony.js", "smoke-commandsish.js", "runtime.js"]),
    ).toEqual([]);
  });

  it("scans nested dist files recursively so a nested forbidden artifact is found", () => {
    const directory = mkdtempSync(join(tmpdir(), "toneforge-build-artifacts-"));
    try {
      mkdirSync(join(directory, "assets"), { recursive: true });
      writeFileSync(join(directory, "taskpane.html"), "", "utf8");
      writeFileSync(join(directory, "assets", "smoke-commands.html"), "", "utf8");
      const leaked = findForbiddenTestArtifacts(listFilesRecursive(directory));
      expect(leaked.map((name) => name.split(/[\\/]/).join("/"))).toEqual([
        "assets/smoke-commands.html",
      ]);
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });
});
