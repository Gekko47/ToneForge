/**
 * The document-only Style action service (Batch 13 / D15).
 *
 * Non-React controller: probes the host, acquires the analysis context with
 * `documentOnlyPolicy()`, then runs the deterministic engine with the
 * profile-free rule filter. It makes no provider call and never mutates Word.
 */
import { acquireAnalysisContext } from "../../../word/analysisAcquisition";
import { probeWordCapabilities, toAnalysisCapabilities } from "../../../word/capabilityProbe";
import {
  documentOnlyPolicy,
  profileFreeRuleFilter,
} from "../../../analysis/deterministic/documentOnlyPolicy";
import {
  runDeterministicReview,
  type DeterministicReviewReport,
} from "../../../analysis/deterministic/deterministicReviewEngine";

export type { DeterministicReviewReport };

export interface DocumentOnlyScanOptions {
  /** Aborts the scan between stages; late results are discarded by the hook. */
  signal?: AbortSignal;
}

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted !== true) return;
  const error = new Error("The document-only scan was cancelled.");
  error.name = "AbortError";
  throw error;
}

/**
 * Run the verified profile-free checks against the current document.
 *
 * The host is probed non-destructively first; the resulting capabilities gate
 * the acquisition and the formatting checks. `signal` is checked between every
 * awaited stage so a cancelled scan stops promptly.
 */
export async function runDocumentOnlyScan(
  options: DocumentOnlyScanOptions = {},
): Promise<DeterministicReviewReport> {
  const { signal } = options;
  throwIfAborted(signal);
  const capabilities = await probeWordCapabilities();
  throwIfAborted(signal);
  const policy = documentOnlyPolicy();
  const context = await acquireAnalysisContext({
    profile: policy.profile,
    policy: policy.governance,
    capabilities: toAnalysisCapabilities(capabilities),
  });
  throwIfAborted(signal);
  const report = await runDeterministicReview({
    context,
    resolvedPolicy: policy,
    ruleFilter: profileFreeRuleFilter,
  });
  throwIfAborted(signal);
  return report;
}
