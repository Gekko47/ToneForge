import { describe, expect, it } from "vitest";
import { EnvSchema } from "../../../../src/core/config/env";

function parse(overrides: Record<string, string | undefined> = {}) {
  return EnvSchema.safeParse(overrides);
}

describe("env boolean flags", () => {
  it.each([
    ["1", true],
    ["true", true],
    ["0", false],
    ["false", false],
  ])("parses TELEMETRY_DISABLED=%s", (value, expected) => {
    const parsed = parse({ TELEMETRY_DISABLED: value });
    expect(parsed.success).toBe(true);
    if (parsed.success) expect(parsed.data.TELEMETRY_DISABLED).toBe(expected);
  });

  it("uses safe defaults when the flags are absent", () => {
    const parsed = parse();
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.TELEMETRY_DISABLED).toBe(true);
      expect(parsed.data.DEBUG_CONSISTENCY).toBe(false);
    }
  });

  it.each(["yes", "no", "TRUE", "2", ""])("rejects invalid boolean value %s", (value) => {
    expect(parse({ TELEMETRY_DISABLED: value }).success).toBe(false);
  });
});

describe("LLM timeout and retry bounds", () => {
  it.each(["-1", "0", "1.5", "600001", "abc"])("rejects unsafe OPENAI_TIMEOUT_MS %s", (value) => {
    expect(parse({ OPENAI_TIMEOUT_MS: value }).success).toBe(false);
  });

  it.each(["-1", "1.5", "11", "abc"])("rejects unsafe OPENAI_MAX_RETRIES %s", (value) => {
    expect(parse({ OPENAI_MAX_RETRIES: value }).success).toBe(false);
  });

  it("accepts valid timeout and retry values", () => {
    const timeout = parse({ OPENAI_TIMEOUT_MS: "600000" });
    expect(timeout.success).toBe(true);
    if (timeout.success) expect(timeout.data.OPENAI_TIMEOUT_MS).toBe(600000);

    const retries = parse({ OPENAI_MAX_RETRIES: "0" });
    expect(retries.success).toBe(true);
    if (retries.success) expect(retries.data.OPENAI_MAX_RETRIES).toBe(0);
  });
});

describe("LLM_BROKER_URL validation", () => {
  it.each(["/__toneforge/gateway"])("accepts same-origin path %s", (value) => {
    expect(parse({ LLM_BROKER_URL: value }).success).toBe(true);
  });

  it.each([
    "//evil.example",
    "/\\evil.example",
    "/\tevil.example",
    "https://evil.example",
    "https://localhost:3000#hash",
    "https://localhost:3000?query=1",
    "/__toneforge/llm?v=1",
    "/__toneforge/llm?",
    "https:localhost:3000",
    "https://user:pass@localhost:3000",
  ])("rejects unsafe broker URL %s", (value) => {
    expect(parse({ LLM_BROKER_URL: value }).success).toBe(false);
  });

  it.each(["http://localhost:8787/__toneforge", "https://127.0.0.1:8787", "http://[::1]:8787"])(
    "accepts loopback broker URL %s",
    (value) => {
      expect(parse({ LLM_BROKER_URL: value }).success).toBe(true);
    },
  );
});
