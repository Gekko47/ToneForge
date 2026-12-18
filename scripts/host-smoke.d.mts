/**
 * Type declarations for the opt-in in-host Word smoke harness runner.
 */

export type HostSmokeErrorKind =
  | "usage"
  | "unsupported-platform"
  | "launch-failed"
  | "timeout"
  | "malformed-result"
  | "failed-smoke"
  | "cleanup-failed"
  | "interrupted";

export declare class HostSmokeError extends Error {
  kind: HostSmokeErrorKind;
  exitCode: number;
  constructor(kind: HostSmokeErrorKind, message: string, options?: { exitCode?: number });
}

export interface HostSmokeCapabilitySummary {
  supportsInsertText: boolean;
  supportsReplaceText: boolean;
  supportsParagraphFormat: boolean;
  supportsStyles: boolean;
  supportsRevisions: boolean;
  supportsSelection: boolean;
  supportsTrackedChangeInspection: boolean;
  supportsInsertOoxml: boolean;
}

export interface HostSmokeResultPayload {
  harness: "toneforge-host-smoke";
  version: 1;
  status: "passed" | "failed";
  ok: boolean;
  hostName: string | null;
  hostVersion: string | null;
  platform: string | null;
  testServerReachable: boolean;
  capabilitySummary: HostSmokeCapabilitySummary;
  error: string | null;
  timestamp: string;
}

export interface HostSmokeParsedArgs {
  help: boolean;
  dryRun: boolean;
  timeoutMs: number;
  manifestPath: string;
}

export interface HostSmokeServer {
  startTestServer(mochaTest?: boolean): Promise<boolean>;
  stopTestServer(): Promise<boolean>;
  getTestResults(): Promise<unknown>;
  getTestServerState?(): boolean;
  getTestServerPort?(): number;
  getPlatformName?(): string;
  resultsPromise?: Promise<unknown>;
}

export interface HostSmokeDevServerChild {
  pid?: number;
  stdout?: { on?(event: string, listener: (chunk: unknown) => void): unknown } | null;
  stderr?: { on?(event: string, listener: (chunk: unknown) => void): unknown } | null;
  on?(event: string, listener: (...args: unknown[]) => void): unknown;
  once?(event: string, listener: (...args: unknown[]) => void): unknown;
  kill?(signal?: string): boolean;
}

export interface HostSmokeClassificationOptions {
  startedAt?: string;
  now?: string;
  skewMs?: number;
}

export interface HostSmokeDeps {
  platform?: string;
  rootDir?: string;
  fileExists?: (path: string) => boolean;
  createServer?: (port: number) => HostSmokeServer | Promise<HostSmokeServer>;
  launchAddIn?: (manifestPath: string) => Promise<void> | void;
  unregisterTestManifest?: (manifestPath: string) => Promise<void> | void;
  spawnDevServer?: (options: {
    cwd?: string;
    env?: NodeJS.ProcessEnv;
    platform?: string;
  }) => HostSmokeDevServerChild | Promise<HostSmokeDevServerChild>;
  probeDevServer?: (url?: string) => Promise<boolean> | boolean;
  isPortInUse?: (port: number) => Promise<boolean> | boolean;
  killDevServerTree?: (pid: number) => Promise<void> | void;
  sleep?: (milliseconds: number) => Promise<void> | void;
  now?: () => Date;
  devServerStartupTimeoutMs?: number;
  devServerPollIntervalMs?: number;
  launchSettleTimeoutMs?: number;
  setTimeoutFn?: (callback: () => void, milliseconds: number) => unknown;
  clearTimeoutFn?: (handle: unknown) => void;
  log?: (message: string) => void;
  warn?: (message: string) => void;
  signal?: AbortSignal;
}

export interface HostSmokeClassification {
  kind: "passed" | "failed-smoke" | "malformed-result";
  error: string | null;
  result?: HostSmokeResultPayload;
}

export declare const DEFAULT_PORT: number;
export declare const DEFAULT_TIMEOUT_MS: number;
export declare const DEFAULT_MANIFEST_PATH: string;
export declare const HARNESS_ID: "toneforge-host-smoke";
export declare const HARNESS_VERSION: 1;
export declare const SUPPORTED_PLATFORM: "win32";
export declare const DEV_SERVER_PORT: number;
export declare const DEV_SERVER_URL: string;
export declare const DEV_SERVER_STARTUP_TIMEOUT_MS: number;
export declare const DEV_SERVER_POLL_INTERVAL_MS: number;
export declare const LAUNCH_SETTLE_TIMEOUT_MS: number;
export declare const RESULT_CLOCK_SKEW_MS: number;
export declare const HOST_SMOKE_ERROR_KINDS: Readonly<Record<string, HostSmokeErrorKind>>;

export declare function parseHostSmokeArgs(argv?: readonly string[]): HostSmokeParsedArgs;
export declare function formatHelp(): string;
export declare function classifyHostSmokeResult(
  value: unknown,
  options?: HostSmokeClassificationOptions,
): HostSmokeClassification;
export declare function defaultCreateServer(port?: number): Promise<HostSmokeServer>;
export declare function resolveDevServerCommand(options?: {
  platform?: string;
  env?: NodeJS.ProcessEnv;
}): { command: string; args: string[] };
export declare function buildDevServerKillCommand(
  pid: number,
  platform?: string,
): { command: string; args: string[] };
export declare function defaultKillDevServerTree(
  pid: number,
  options?: {
    platform?: string;
    spawnFn?: (
      command: string,
      args: string[],
      options?: Record<string, unknown>,
    ) => HostSmokeDevServerChild & { once?(event: string, listener: () => void): unknown };
  },
): Promise<void>;
export declare function installHostSmokeSignalHandlers(options?: {
  controller: AbortController;
  processRef?: {
    on(event: string, listener: () => void): unknown;
    off(event: string, listener: () => void): unknown;
  };
  log?: (message: string) => void;
}): { dispose(): void };
export declare function executeHostSmoke(options?: {
  timeoutMs?: number;
  manifestPath?: string;
  deps?: HostSmokeDeps;
}): Promise<HostSmokeResultPayload>;
export declare function runHostSmoke(options?: {
  argv?: readonly string[];
  deps?: HostSmokeDeps;
}): Promise<{
  status: "help" | "dry-run" | "passed";
  exitCode: number;
  result?: HostSmokeResultPayload;
}>;
