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

export declare const REQUIRED_STAGE_STATUSES: readonly RequiredStageStatus[];

export declare function parseMarkdownRow(line: string): string[];

export declare function extractRoadmapStatuses(roadmap: string): Map<string, string>;

export declare function checkReleaseReadiness(inputs: ReleaseCheckInputs): string[];
