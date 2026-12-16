import { afterEach, describe, expect, it, vi } from "vitest";
import { env } from "../../../../src/core/config/env";
import { consistencyDebugLog } from "../../../../src/analysis/consistency/debugLog";
import { logger } from "../../../../src/shared/utils/logger";

const ORIGINAL_TELEMETRY_DISABLED = env.TELEMETRY_DISABLED;
const ORIGINAL_DEBUG_CONSISTENCY = env.DEBUG_CONSISTENCY;

function restoreEnv(): void {
  env.TELEMETRY_DISABLED = ORIGINAL_TELEMETRY_DISABLED;
  env.DEBUG_CONSISTENCY = ORIGINAL_DEBUG_CONSISTENCY;
}

describe("diagnostic debug logging", () => {
  afterEach(() => {
    restoreEnv();
  });

  it("emits a structured redacted log with debug enabled even when telemetry is disabled", () => {
    env.TELEMETRY_DISABLED = true;
    env.DEBUG_CONSISTENCY = true;
    const debug = vi.spyOn(console, "debug").mockImplementation(() => {});
    try {
      consistencyDebugLog("extract", {
        operation: "extract",
        prompt: "private document text",
        answer: "private model output",
      });

      expect(debug).toHaveBeenCalledTimes(1);
      const entry = JSON.parse(String(debug.mock.calls[0]?.[0])) as Record<string, unknown>;
      expect(entry.level).toBe("debug");
      expect(entry.message).toBe("[consistency:extract]");
      expect(entry.prompt).toBe("[REDACTED_CONTENT]");
      expect(entry.answer).toBe("[REDACTED_CONTENT]");
      expect(entry.operation).toBe("extract");
    } finally {
      debug.mockRestore();
    }
  });

  it("is silent by default", () => {
    env.TELEMETRY_DISABLED = true;
    env.DEBUG_CONSISTENCY = false;
    const debug = vi.spyOn(console, "debug").mockImplementation(() => {});
    try {
      consistencyDebugLog("extract", { prompt: "private" });
      logger.debug("debug message");
      expect(debug).not.toHaveBeenCalled();
    } finally {
      debug.mockRestore();
    }
  });
});
