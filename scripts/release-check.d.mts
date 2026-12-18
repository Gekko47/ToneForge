/**
 * Type declarations for the release-readiness check.
 */

export interface ReleaseCheckInputs {
  roadmap: string;
  manual: string;
}

export interface RequiredStageStatus {
  readonly stage: string;
  readonly accepted: readonly string[];
}

export type ManifestVariant = "add-in-only" | "unified";

export interface RequiredHostManifestPair {
  readonly host: string;
  readonly manifest: ManifestVariant;
  readonly label: string;
}

export declare const REQUIRED_STAGE_STATUSES: readonly RequiredStageStatus[];

export declare const REQUIRED_HOST_MANIFEST_PAIRS: readonly RequiredHostManifestPair[];

export declare function parseMarkdownRow(line: string): string[];

export declare function normalizeManifestVariant(
  value: string | null | undefined,
  host?: string,
): ManifestVariant;

export declare function extractRoadmapStatuses(roadmap: string): Map<string, string>;

export declare function checkReleaseReadiness(inputs: ReleaseCheckInputs): string[];
