import { describe, expect, it } from "vitest";
import type { WordCapabilities } from "../../../src/word/capabilityProbe";
import {
  buildHostSmokeResult,
  CLIENT_REQUEST_TIMEOUT_MS,
  evaluateHostSmokeOutcome,
  HARNESS_ID,
  HARNESS_VERSION,
  summarizeCapabilities,
  TEST_SERVER_PORT,
  truncateErrorMessage,
  withClientTimeout,
} from "../../host/hostSmokeResult";

function capabilities(overrides: Partial<WordCapabilities> = {}): WordCapabilities {
  return {
    supportsInsertText: true,
    supportsReplaceText: true,
    supportsInsertParagraph: true,
    supportsInsertBreak: false,
    supportsStyles: false,
    supportsParagraphFormat: true,
    supportsCharacterFormat: true,
    supportsResetCharacterFormatting: false,
    supportsListLevel: false,
    supportsRevisions: true,
    supportsSelection: true,
    supportsRangedReplacement: false,
    supportsParagraphResolution: true,
    supportsHighlight: false,
    supportsContextMenuApi: false,
    supportsRibbonUpdate: false,
    supportsTables: false,
    supportsHeadersFooters: false,
    supportsSections: false,
    supportsTrackedChangeInspection: true,
    supportsInsertOoxml: true,
    hostName: "Word",
    hostVersion: "16.0.1",
    ...overrides,
  };
}

describe("host smoke outcome evaluation", () => {
  const passing = {
    testServerReachable: true,
    officeGlobal: true,
    wordRun: true,
    hostName: "Word",
    supportsInsertText: true,
    supportsReplaceText: true,
  };

  it("passes only when the server, Office runtime, Word host, and read-only probe are confirmed", () => {
    expect(evaluateHostSmokeOutcome(passing)).toEqual({ ok: true, error: null });
  });

  it("returns a specific error for each failure condition", () => {
    expect(evaluateHostSmokeOutcome({ ...passing, testServerReachable: false }).error).toMatch(
      /TestServer ping failed/,
    );
    expect(evaluateHostSmokeOutcome({ ...passing, officeGlobal: false }).error).toMatch(
      /Office\.js runtime is not available/,
    );
    expect(evaluateHostSmokeOutcome({ ...passing, wordRun: false }).error).toMatch(
      /Word\.run is not available/,
    );
    expect(evaluateHostSmokeOutcome({ ...passing, hostName: "Excel" }).error).toMatch(
      /Host is not Word \(reported: Excel\)/,
    );
    expect(evaluateHostSmokeOutcome({ ...passing, hostName: null }).error).toMatch(
      /Host is not Word \(reported: unknown\)/,
    );
    expect(evaluateHostSmokeOutcome({ ...passing, supportsInsertText: false }).error).toMatch(
      /Read-only capability probe/,
    );
    expect(evaluateHostSmokeOutcome({ ...passing, supportsReplaceText: false }).ok).toBe(false);
  });
});

describe("host smoke result builder", () => {
  it("summarizes the capability flags and defaults missing optional probes to false", () => {
    const {
      supportsTrackedChangeInspection: _tracked,
      supportsInsertOoxml: _ooxml,
      ...withoutOptionalProbes
    } = capabilities();
    const summary = summarizeCapabilities(withoutOptionalProbes);
    expect(summary).toEqual({
      supportsInsertText: true,
      supportsReplaceText: true,
      supportsParagraphFormat: true,
      supportsStyles: false,
      supportsRevisions: true,
      supportsSelection: true,
      supportsTrackedChangeInspection: false,
      supportsInsertOoxml: false,
    });
    expect(summarizeCapabilities(null)).toEqual({
      supportsInsertText: false,
      supportsReplaceText: false,
      supportsParagraphFormat: false,
      supportsStyles: false,
      supportsRevisions: false,
      supportsSelection: false,
      supportsTrackedChangeInspection: false,
      supportsInsertOoxml: false,
    });
  });

  it("builds a passed payload without document content or secrets", () => {
    const payload = buildHostSmokeResult({
      ok: true,
      hostName: "Word",
      hostVersion: "16.0.1",
      platform: "PC",
      testServerReachable: true,
      capabilities: capabilities(),
      error: null,
      timestamp: "2026-12-18T00:00:00.000Z",
    });
    expect(payload).toEqual({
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
        supportsStyles: false,
        supportsRevisions: true,
        supportsSelection: true,
        supportsTrackedChangeInspection: true,
        supportsInsertOoxml: true,
      },
      error: null,
      timestamp: "2026-12-18T00:00:00.000Z",
    });
    const serialized = JSON.stringify(payload);
    expect(serialized).not.toMatch(/documentText|selectedText|content|secret|apiKey/i);
    expect(Object.keys(payload)).toEqual([
      "harness",
      "version",
      "status",
      "ok",
      "hostName",
      "hostVersion",
      "platform",
      "testServerReachable",
      "capabilitySummary",
      "error",
      "timestamp",
    ]);
  });

  it("builds a failed payload with a truncated, normalized error message", () => {
    const longError = `  line one\nline two ${"x".repeat(600)}  `;
    const payload = buildHostSmokeResult({
      ok: false,
      hostName: null,
      hostVersion: null,
      platform: null,
      testServerReachable: false,
      capabilities: null,
      error: longError,
      timestamp: "2026-12-18T00:00:00.000Z",
    });
    expect(payload.status).toBe("failed");
    expect(payload.ok).toBe(false);
    expect(payload.hostName).toBeNull();
    expect(payload.testServerReachable).toBe(false);
    expect(Object.values(payload.capabilitySummary)).toEqual(Array(8).fill(false));
    expect(payload.error).toContain("line one line two");
    expect(payload.error?.length).toBeLessThanOrEqual(500);
    expect(payload.error?.endsWith("…")).toBe(true);
  });

  it("never emits a passed payload when reachability or required capabilities are false", () => {
    const unreachable = buildHostSmokeResult({
      ok: true,
      hostName: "Word",
      hostVersion: "16.0.1",
      platform: "PC",
      testServerReachable: false,
      capabilities: capabilities(),
      error: null,
      timestamp: "2026-12-18T00:00:00.000Z",
    });
    expect(unreachable.status).toBe("failed");
    expect(unreachable.ok).toBe(false);
    expect(unreachable.error).toBe("Unknown host smoke error");

    const missingCapability = buildHostSmokeResult({
      ok: true,
      hostName: "Word",
      hostVersion: "16.0.1",
      platform: "PC",
      testServerReachable: true,
      capabilities: capabilities({ supportsInsertText: false }),
      error: null,
      timestamp: "2026-12-18T00:00:00.000Z",
    });
    expect(missingCapability.status).toBe("failed");
    expect(missingCapability.capabilitySummary.supportsInsertText).toBe(false);
  });

  it("normalizes non-error values and empty messages", () => {
    expect(truncateErrorMessage("  spaced   out  ")).toBe("spaced out");
    expect(truncateErrorMessage(new Error("boom"))).toBe("boom");
    expect(truncateErrorMessage(null)).toBe("Unknown host smoke error");
    expect(truncateErrorMessage("   ")).toBe("Unknown host smoke error");
    expect(truncateErrorMessage(42)).toBe("42");
  });
});

describe("page client request timeout", () => {
  it("uses the fixed TestServer port and a bounded client timeout", () => {
    expect(TEST_SERVER_PORT).toBe(4201);
    expect(CLIENT_REQUEST_TIMEOUT_MS).toBe(5_000);
  });

  it("resolves and rejects pass-through results", async () => {
    await expect(withClientTimeout(Promise.resolve("ok"), 100, "ping")).resolves.toBe("ok");
    await expect(withClientTimeout(Promise.reject(new Error("boom")), 100, "ping")).rejects.toThrow(
      "boom",
    );
  });

  it("rejects a hung ping or send instead of waiting forever", async () => {
    await expect(withClientTimeout(new Promise(() => {}), 10, "TestServer ping")).rejects.toThrow(
      "TestServer ping timed out after 10 ms",
    );
  });
});
