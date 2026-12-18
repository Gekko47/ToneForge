/**
 * Pure result builder and outcome evaluation for the test-only host smoke page.
 *
 * Kept separate from `host-smoke.ts` (which touches Office.js and the TestServer
 * helper package) so the payload shape and pass/fail rules are unit-testable
 * without Word, a browser, or a test server. The payload deliberately carries
 * only host identity and boolean capability flags — never document text,
 * selection content, or credentials.
 */
import type { WordCapabilities } from "../../src/word/capabilityProbe";

export const HARNESS_ID = "toneforge-host-smoke" as const;
export const HARNESS_VERSION = 1 as const;
/** Fixed TestServer port shared with the runner and Microsoft's test helpers. */
export const TEST_SERVER_PORT = 4201 as const;
/** Client-side timeout for the page's ping and result POST requests. */
export const CLIENT_REQUEST_TIMEOUT_MS = 5_000;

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
  harness: typeof HARNESS_ID;
  version: typeof HARNESS_VERSION;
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

export interface HostSmokeOutcomeInput {
  testServerReachable: boolean;
  officeGlobal: boolean;
  wordRun: boolean;
  hostName: string | null;
  supportsInsertText: boolean;
  supportsReplaceText: boolean;
}

export interface HostSmokeOutcome {
  ok: boolean;
  error: string | null;
}

export interface HostSmokeResultInput {
  ok: boolean;
  hostName: string | null;
  hostVersion: string | null;
  platform: string | null;
  testServerReachable: boolean;
  capabilities: WordCapabilities | null;
  error: string | null;
  timestamp: string;
}

const MAX_ERROR_LENGTH = 500;

const EMPTY_CAPABILITY_SUMMARY: HostSmokeCapabilitySummary = {
  supportsInsertText: false,
  supportsReplaceText: false,
  supportsParagraphFormat: false,
  supportsStyles: false,
  supportsRevisions: false,
  supportsSelection: false,
  supportsTrackedChangeInspection: false,
  supportsInsertOoxml: false,
};

export function withClientTimeout<T>(
  operation: Promise<T>,
  timeoutMs = CLIENT_REQUEST_TIMEOUT_MS,
  label = "TestServer request",
): Promise<T> {
  return new Promise<T>((resolveRequest, rejectRequest) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      rejectRequest(new Error(`${label} timed out after ${timeoutMs} ms.`));
    }, timeoutMs);
    Promise.resolve(operation).then(
      (value) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolveRequest(value);
      },
      (error) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        rejectRequest(error);
      },
    );
  });
}

export function truncateErrorMessage(error: unknown, maxLength = MAX_ERROR_LENGTH): string {
  const raw =
    error instanceof Error
      ? error.message
      : typeof error === "string"
        ? error
        : error === null || error === undefined
          ? ""
          : String(error);
  const normalized = raw.replace(/\s+/g, " ").trim();
  const fallback = normalized.length > 0 ? normalized : "Unknown host smoke error";
  return fallback.length > maxLength
    ? `${fallback.slice(0, Math.max(0, maxLength - 1))}…`
    : fallback;
}

export function summarizeCapabilities(
  capabilities: WordCapabilities | null,
): HostSmokeCapabilitySummary {
  if (capabilities === null) return { ...EMPTY_CAPABILITY_SUMMARY };
  return {
    supportsInsertText: capabilities.supportsInsertText,
    supportsReplaceText: capabilities.supportsReplaceText,
    supportsParagraphFormat: capabilities.supportsParagraphFormat,
    supportsStyles: capabilities.supportsStyles,
    supportsRevisions: capabilities.supportsRevisions,
    supportsSelection: capabilities.supportsSelection,
    supportsTrackedChangeInspection: capabilities.supportsTrackedChangeInspection ?? false,
    supportsInsertOoxml: capabilities.supportsInsertOoxml ?? false,
  };
}

/**
 * Decide whether the minimal read-only smoke succeeded.
 *
 * It passes only when the TestServer was reachable, Office.js and `Word.run`
 * are present, the host identifies as Word, and the non-destructive capability
 * probe actually reached the document object model (confirmed text insertion
 * and replacement methods). Anything else returns a specific error so the
 * runner fails with a reason instead of timing out.
 */
export function evaluateHostSmokeOutcome(input: HostSmokeOutcomeInput): HostSmokeOutcome {
  if (!input.testServerReachable) {
    return { ok: false, error: "TestServer ping failed; the local test server is not reachable." };
  }
  if (!input.officeGlobal) {
    return { ok: false, error: "Office.js runtime is not available. Open this page inside Word." };
  }
  if (!input.wordRun) {
    return { ok: false, error: "Word.run is not available in this host." };
  }
  if (input.hostName !== "Word") {
    return {
      ok: false,
      error: `Host is not Word (reported: ${input.hostName ?? "unknown"}).`,
    };
  }
  if (!input.supportsInsertText || !input.supportsReplaceText) {
    return {
      ok: false,
      error: "Read-only capability probe did not confirm Word text capabilities.",
    };
  }
  return { ok: true, error: null };
}

export function buildHostSmokeResult(input: HostSmokeResultInput): HostSmokeResultPayload {
  const capabilitySummary = summarizeCapabilities(input.capabilities);
  const testServerReachable = input.testServerReachable === true;
  // Never emit a passed payload with false reachability/required capabilities:
  // the page may be opened outside Word or after a failed ping.
  const ok =
    input.ok === true &&
    testServerReachable &&
    capabilitySummary.supportsInsertText &&
    capabilitySummary.supportsReplaceText;
  const status = ok ? "passed" : "failed";
  return {
    harness: HARNESS_ID,
    version: HARNESS_VERSION,
    status,
    ok,
    hostName: input.hostName,
    hostVersion: input.hostVersion,
    platform: input.platform,
    testServerReachable,
    capabilitySummary,
    error: ok ? null : truncateErrorMessage(input.error),
    timestamp: input.timestamp,
  };
}
