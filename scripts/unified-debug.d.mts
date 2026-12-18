/**
 * Type declarations for the unified-manifest debug launcher/preflight.
 */

export type UnifiedDebugErrorKind =
  | "usage"
  | "not-signed-in"
  | "auth-check-failed"
  | "manifest-switch-required"
  | "dev-server-failed"
  | "registration-failed"
  | "marker-failed"
  | "start-failed"
  | "proxy-failed"
  | "interrupted"
  | "stop-failed";

export declare class UnifiedDebugError extends Error {
  kind: UnifiedDebugErrorKind;
  exitCode: number;
  constructor(kind: UnifiedDebugErrorKind, message: string, options?: { exitCode?: number });
}

export interface UnifiedDebugOptions {
  app?: string;
  debugMethod?: string;
  devServer?: string;
  devServerPort?: number;
  document?: string;
  packager?: string;
  packagerHost?: string;
  packagerPort?: string;
  sourceBundleUrlHost?: string;
  sourceBundleUrlPort?: string;
  sourceBundleUrlPath?: string;
  sourceBundleUrlExtension?: string;
  sourceBundleOverrideFile?: string;
  noDebug: boolean;
  noLiveReload: boolean;
  noSideload: boolean;
  devTools: boolean;
  prod: boolean;
  local: boolean;
}

export type ParsedUnifiedDebugArgs =
  | { command: "help" }
  | {
      command: "start" | "stop";
      manifestPath: string;
      platform: string;
      options: UnifiedDebugOptions;
    };

export interface AuthCheckResult {
  exitCode?: number | null;
  stdout?: string;
  stderr?: string;
  timedOut?: boolean;
  spawnError?: unknown;
}

export interface AuthClassification {
  status: "signed-in" | "not-signed-in" | "unable-to-check";
  reason: string | null;
  caveatRelevant: boolean;
}

export interface RegisteredAddin {
  id: string;
  manifestPath: string;
}

export interface UnifiedDebugDevServerChild {
  pid?: number;
}

export interface UnifiedStartDebuggingOptions {
  appType: "desktop" | "web";
  app?: string;
  debuggingMethod?: number;
  sourceBundleUrlComponents?: {
    host?: string;
    port?: string;
    path?: string;
    extension?: string;
  };
  packagerCommandLine?: string;
  packagerHost?: string;
  packagerPort?: string;
  enableDebugging: boolean;
  enableLiveReload: boolean;
  enableSideload: boolean;
  openDevTools: boolean;
  document?: string;
  local: boolean;
  sourceBundleOverrideFile?: string;
}

export interface UnifiedStartRequest {
  manifestPath: string;
  devServerCommandLine?: string;
  devServerPort: number;
  debuggingOptions: UnifiedStartDebuggingOptions;
}

export interface UnifiedDebugSignalTarget {
  on(event: string, listener: (...args: unknown[]) => void): unknown;
  removeListener?(event: string, listener: (...args: unknown[]) => void): unknown;
}

export interface UnifiedDebugDeps {
  log?: (message: string) => void;
  env?: Record<string, string | undefined>;
  rootDir?: string;
  authTimeoutMs?: number;
  runAuthCheck?: (options: {
    rootDir: string;
    timeoutMs: number;
  }) => Promise<AuthCheckResult> | AuthCheckResult;
  getRegisteredAddIns?: () => Promise<RegisteredAddin[]> | RegisteredAddin[];
  readManifestId?: (manifestPath: string, rootDir?: string) => string | Promise<string>;
  readManifestFileId?: (manifestPath: string, rootDir?: string) => string | Promise<string>;
  parseApp?: (text: string) => string | undefined;
  parseDebuggingMethod?: (text: string | undefined) => number | undefined;
  getPackageJsonScript?: (scriptName: string, rootDir?: string) => string | undefined;
  isDevServerRunning?: (port: number) => Promise<boolean> | boolean;
  isPackagerRunning?: (statusUrl: string) => Promise<boolean> | boolean;
  spawnDevServer?: (
    commandLine: string,
    options: { rootDir?: string },
  ) => UnifiedDebugDevServerChild | Promise<UnifiedDebugDevServerChild>;
  saveDevServerPid?: (pid: number) => void | Promise<void>;
  saveSessionMarker?: (session: UnifiedDebugSessionInfo) => void | Promise<void>;
  clearDevServerPid?: (pid: number) => boolean | void | Promise<unknown>;
  killDevServer?: (pid: number) => void | Promise<void>;
  packagerProbeTimeoutMs?: number;
  debugInfoPath?: string;
  tmpdir?: string;
  signalTarget?: UnifiedDebugSignalTarget;
  exitOnSignal?: (signal: string) => void;
  startDebugging?: (
    manifestPath: string,
    options: UnifiedStartDebuggingOptions,
  ) => Promise<void> | void;
  stopDebugging?: (manifestPath: string) => Promise<void> | void;
  devServerStartupTimeoutMs?: number;
  devServerPollIntervalMs?: number;
  now?: () => number;
  sleep?: (milliseconds: number) => Promise<void> | void;
}

export interface UnifiedDebugSessionInfo {
  registered: boolean;
  mode: string;
  owned?: boolean;
  pid?: number;
  markerOnly?: boolean;
}

export interface UnifiedDebugMainOptions {
  argv?: readonly string[];
  deps?: UnifiedDebugDeps;
  writeError?: (message: string) => void | Promise<void>;
  exit?: (exitCode: number) => void;
  setExitCode?: (exitCode: number) => void;
}

export declare const UNIFIED_MANIFEST_PATH: "manifest.json";
export declare const XML_MANIFEST_PATH: "manifest.xml";
export declare const SIGN_IN_COMMAND: string;
export declare const AUTH_VERIFY_COMMAND: string;
export declare const DEFAULT_DEV_SERVER_PORT: number;
export declare const DEFAULT_AUTH_TIMEOUT_MS: number;
export declare const DEFAULT_DEV_SERVER_STARTUP_TIMEOUT_MS: number;
export declare const DEFAULT_DEV_SERVER_POLL_INTERVAL_MS: number;
export declare const DEFAULT_PACKAGER_HOST: "localhost";
export declare const DEFAULT_PACKAGER_PORT: "8081";
export declare const DEFAULT_PACKAGER_PROBE_TIMEOUT_MS: number;
export declare const DEBUG_INFO_FILE_NAME: "office-addin-debugging.json";
export declare const UNIFIED_DEBUG_ERROR_KINDS: Readonly<Record<string, UnifiedDebugErrorKind>>;

export declare function parseUnifiedDebugArgs(argv?: readonly string[]): ParsedUnifiedDebugArgs;
export declare function formatUsageHelp(): string;
export declare function classifyAuthOutput(
  result: AuthCheckResult,
  options?: { timeoutMs?: number },
): AuthClassification;
export declare function checkAuthPreflight(deps?: UnifiedDebugDeps): Promise<AuthClassification>;
export declare function buildStartRequest(
  parsed: ParsedUnifiedDebugArgs,
  deps?: UnifiedDebugDeps,
): UnifiedStartRequest;
export declare function resolveDebugInfoPath(deps?: UnifiedDebugDeps): string;
export declare function defaultSaveDevServerPid(
  pid: number,
  deps?: UnifiedDebugDeps,
  session?: UnifiedDebugSessionInfo,
): void;
export declare function defaultClearDevServerPid(pid: number, deps?: UnifiedDebugDeps): boolean;
export declare function executeUnifiedStart(
  parsed: ParsedUnifiedDebugArgs,
  deps?: UnifiedDebugDeps,
): Promise<{ status: "started"; exitCode: 0 }>;
export declare function executeUnifiedStop(
  parsed: ParsedUnifiedDebugArgs,
  deps?: UnifiedDebugDeps,
): Promise<{ status: "stopped"; exitCode: 0 }>;
export declare function runUnifiedDebug(options?: {
  argv?: readonly string[];
  deps?: UnifiedDebugDeps;
}): Promise<{ status: "help" | "started" | "stopped"; exitCode: number }>;
export declare function main(options?: UnifiedDebugMainOptions): Promise<number>;
