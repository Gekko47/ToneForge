/**
 * The Style deterministic review action service (Batch 13 / D15).
 *
 * Non-React controller: probes the host, acquires the analysis context with the
 * supplied policy, then runs the deterministic engine. The document-only scan
 * supplies `documentOnlyPolicy()` and the profile-free rule filter; the
 * active-profile scan supplies the resolved active policy and no filter. It
 * makes no provider call and never mutates Word.
 */
import { acquireAnalysisContext } from "../../../word/analysisAcquisition";
import { toAnalysisCapabilities } from "../../../word/capabilityProbe";
import { sessionCapabilities } from "../../../word/sessionCapabilities";
import {
  documentOnlyPolicy,
  profileFreeRuleFilter,
} from "../../../analysis/deterministic/documentOnlyPolicy";
import {
  runDeterministicReview,
  type DeterministicReviewReport,
} from "../../../analysis/deterministic/deterministicReviewEngine";
import type { ResolvedPolicy } from "../../../core/domain/ResolvedPolicy";
import { markStep, timed } from "../../../shared/utils/stepTimer";

export type { DeterministicReviewReport };

export interface DocumentOnlyScanOptions {
  /** Aborts the scan between stages; late results are discarded by the hook. */
  signal?: AbortSignal;
}

export interface ProfileReviewScanOptions {
  /** The active profile and governance policy resolved into one snapshot. */
  resolvedPolicy: ResolvedPolicy;
  /** Aborts the scan between stages; late results are discarded by the hook. */
  signal?: AbortSignal;
}

type DeterministicRuleFilter = NonNullable<
  Parameters<typeof runDeterministicReview>[0]["ruleFilter"]
>;

interface DeterministicScan {
  resolvedPolicy: ResolvedPolicy;
  ruleFilter?: DeterministicRuleFilter | undefined;
  signal?: AbortSignal | undefined;
}

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted !== true) return;
  const error = new Error("The document scan was cancelled.");
  error.name = "AbortError";
  throw error;
}

/**
 * Acquire the document once and run the deterministic engine under one policy.
 *
 * The host is probed non-destructively first; the resulting capabilities gate
 * the acquisition and the formatting checks. `signal` is checked between every
 * awaited stage so a cancelled scan stops promptly.
 */
async function runScan({
  resolvedPolicy,
  ruleFilter,
  signal,
}: DeterministicScan): Promise<DeterministicReviewReport> {
  throwIfAborted(signal);
  const capabilities = await timed("6 capability test", sessionCapabilities);
  throwIfAborted(signal);
  const context = await timed("7 full read", () =>
    acquireAnalysisContext({
      profile: resolvedPolicy.profile,
      policy: resolvedPolicy.governance,
      capabilities: toAnalysisCapabilities(capabilities),
    }),
  );
  markStep("7 document size", { characters: context.text.length });
  throwIfAborted(signal);
  const report = await timed("8 style checks", () =>
    runDeterministicReview({
      context,
      resolvedPolicy,
      ...(ruleFilter === undefined ? {} : { ruleFilter }),
    }),
  );
  throwIfAborted(signal);
  return report;
}

/**
 * Run the verified profile-free checks against the current document.
 */
export async function runDocumentOnlyScan(
  options: DocumentOnlyScanOptions = {},
): Promise<DeterministicReviewReport> {
  return runScan({
    resolvedPolicy: documentOnlyPolicy(),
    ruleFilter: profileFreeRuleFilter,
    ...(options.signal === undefined ? {} : { signal: options.signal }),
  });
}

/**
 * Run the normal profile-aware deterministic review against the current document.
 */
export async function runProfileReviewScan(
  options: ProfileReviewScanOptions,
): Promise<DeterministicReviewReport> {
  return runScan({
    resolvedPolicy: options.resolvedPolicy,
    ...(options.signal === undefined ? {} : { signal: options.signal }),
  });
}
