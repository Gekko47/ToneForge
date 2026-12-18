export interface ManifestValidationOptions {
  manifestPath?: string;
  xmlManifestPath?: string;
  commandDefinitionsPath?: string;
  manifest?: unknown;
  xml?: string;
  runOfficialValidator?: boolean;
}

export interface OfficialCliRunnerResult {
  status: number | null;
  stdout?: string | null;
  stderr?: string | null;
  error?: Error;
}

export type OfficialCliRunner = (
  command: string,
  args: string[],
  options: { encoding: "utf8"; timeout: number },
) => OfficialCliRunnerResult;

export interface OfficialCliValidationOptions {
  run?: OfficialCliRunner;
  cliPath?: string;
  nodePath?: string;
}

export interface ManifestValidationRunOptions {
  manifestPath?: string;
  xmlManifestPath?: string;
  commandDefinitionsPath?: string;
  offline?: boolean;
  run?: OfficialCliRunner;
  cliPath?: string;
  nodePath?: string;
  warn?: (message: string) => void;
}

export interface OfficialCliValidationOutcome {
  ok: boolean;
  kind: "ok" | "invalid-manifest" | "service-failure";
  message: string | null;
}

export interface ManifestValidationResult {
  errors: string[];
  serviceFailures: string[];
  warnings: string[];
  exitCode: number;
}

export declare const MANIFEST_VALIDATION_EXIT_CODES: {
  readonly passed: 0;
  readonly invalid: 1;
  readonly serviceFailure: 2;
};

export function validateManifests(options?: ManifestValidationOptions): Promise<string[]>;
export function runOfficialManifestValidation(
  manifestPath: string,
  options?: OfficialCliValidationOptions,
): OfficialCliValidationOutcome;
export function validateManifestWithOfficialCli(
  manifestPath: string,
  options?: OfficialCliValidationOptions,
): string[];
export function runManifestValidation(
  options?: ManifestValidationRunOptions,
): Promise<ManifestValidationResult>;
