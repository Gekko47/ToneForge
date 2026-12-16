/**
 * Type declarations for release package staging.
 */

export interface ReleasePackagingOptions {
  releaseMode: boolean;
  productionOrigin: string | undefined;
}

export interface ResolveReleasePackagingInput {
  args?: readonly string[];
  env?: Record<string, string | undefined>;
}

export declare function resolveReleasePackaging(
  input?: ResolveReleasePackagingInput,
): ReleasePackagingOptions;

export interface StageReleasePackageOptions {
  rootDir?: string;
  releaseMode?: boolean;
  productionOrigin?: string;
}

export declare function stageReleasePackage(options?: StageReleasePackageOptions): string;
