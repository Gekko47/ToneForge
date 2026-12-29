import { beforeEach, describe, expect, it, vi } from "vitest";
import { LlmRegistry, createLlmRegistry } from "../../../../src/ai/providers/registry";
import { LlmError } from "../../../../src/ai/providers/LlmProvider";
import { ProviderConnectionSchema } from "../../../../src/core/domain/ProviderConnection";

// The wait between attempts is random, and is tested in `retry.test.ts`. Here it is zero.
beforeEach(() => {
  vi.spyOn(Math, "random").mockReturnValue(0);
});

const GATEWAY = "https://localhost:3000";

function connection(provider: "openai" | "anthropic" | "openrouter", overrides = {}) {
  return ProviderConnectionSchema.parse({
    connectionId: `conn_${provider}`,
    provider,
    authMode: provider === "openrouter" ? "brokerApiKey" : "deploymentManaged",
    status: "connected",
    ...overrides,
  });
}

function jsonResponse(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    statusText: "OK",
    json: async () => body,
  } as unknown as Response;
}

const okFetch = vi.fn(async () =>
  jsonResponse({ choices: [{ message: { content: "ok" } }], model: "m" }),
) as unknown as typeof fetch;

describe("LlmRegistry", () => {
  it("defaults to the offline mock when no connection is configured", () => {
    const registry = new LlmRegistry();
    expect(registry.activeName).toBe("mock");
    expect(registry.availableProviders()).toEqual(["mock"]);
  });

  it("registers only the connected provider, not every named provider", () => {
    const registry = new LlmRegistry({
      gatewayBaseUrl: GATEWAY,
      connection: connection("anthropic"),
    });
    // Registering an unconnected provider would let it be selected and then
    // fail at request time.
    expect(registry.availableProviders()).toEqual(["anthropic", "mock"]);
  });

  it("activates the connected provider when one is supplied", () => {
    const registry = new LlmRegistry({
      gatewayBaseUrl: GATEWAY,
      connection: connection("openrouter"),
      fetchImpl: okFetch,
    });
    expect(registry.activeName).toBe("openrouter");
  });

  it("names its active provider, so a caller does not read an undefined name", () => {
    // The registry is handed to the engines as an `LlmProvider`, which requires
    // `name`. That property used to come from the cast alone — not from this object —
    // so `registry.name` was undefined at runtime and a run recorded no provider at
    // all. The name must also follow a switch, because it is the active one.
    const registry = new LlmRegistry({
      gatewayBaseUrl: GATEWAY,
      connection: connection("openrouter"),
      fetchImpl: okFetch,
    });
    expect(registry.name).toBe("openrouter");
    registry.switch("mock");
    expect(registry.name).toBe("mock");
  });

  it("falls back to the offline mock when the requested provider is unavailable", () => {
    // An explicit request for a provider that is not connected must not be
    // silently satisfied by a different one: the user asked for OpenAI, so
    // falling back to the offline mock is the honest outcome.
    const registry = new LlmRegistry({
      provider: "openai",
      gatewayBaseUrl: GATEWAY,
      connection: connection("anthropic"),
    });
    expect(registry.activeName).toBe("mock");
  });

  it("refuses to switch to an unregistered provider", () => {
    const registry = new LlmRegistry({ gatewayBaseUrl: GATEWAY, connection: connection("openai") });
    expect(() => registry.switch("openrouter")).toThrow(LlmError);
  });

  it("switches between the connected provider and the offline mock", () => {
    const registry = new LlmRegistry({ gatewayBaseUrl: GATEWAY, connection: connection("openai") });
    registry.switch("mock");
    expect(registry.activeName).toBe("mock");
    registry.switch("openai");
    expect(registry.activeName).toBe("openai");
  });

  it.each([
    ["disconnected", { status: "disconnected" }],
    ["revoked", { status: "revoked" }],
    [
      "policy-rejected",
      { baseOrigin: { origin: "https://evil.example", classification: "policyRejected" } },
    ],
  ])("falls back to the offline mock for a %s connection", async (_label, overrides) => {
    const fetchImpl = vi.fn(async () =>
      jsonResponse({ choices: [{ message: { content: "ok" } }] }),
    ) as unknown as typeof fetch;
    const registry = new LlmRegistry({
      gatewayBaseUrl: GATEWAY,
      connection: connection("openai", overrides),
      fetchImpl,
      mock: { defaultResponse: "offline" },
    });
    expect(registry.availableProviders()).toEqual(["mock"]);
    expect(registry.activeName).toBe("mock");
    await expect(registry.complete({ prompt: "hi" })).resolves.toMatchObject({ text: "offline" });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("falls back to the offline mock when no gateway origin is configured", async () => {
    const fetchImpl = vi.fn(async () =>
      jsonResponse({ choices: [{ message: { content: "ok" } }] }),
    ) as unknown as typeof fetch;
    const registry = new LlmRegistry({
      gatewayBaseUrl: "",
      connection: connection("openai"),
      fetchImpl,
      mock: { defaultResponse: "offline" },
    });
    expect(registry.activeName).toBe("mock");
    expect(registry.availableProviders()).toEqual(["mock"]);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("falls back to the offline mock when the active provider fails", async () => {
    const failing = vi.fn(async () => {
      throw new TypeError("network down");
    }) as unknown as typeof fetch;
    const registry = new LlmRegistry({
      gatewayBaseUrl: GATEWAY,
      connection: connection("openai"),
      fetchImpl: failing,
      mock: { defaultResponse: "offline answer" },
    });
    const result = await registry.completeWithFallback({ prompt: "hi" });
    expect(result.text).toBe("offline answer");
  });

  it("restores the previous active provider after a fallback", async () => {
    const failing = vi.fn(async () => {
      throw new TypeError("network down");
    }) as unknown as typeof fetch;
    const registry = new LlmRegistry({
      gatewayBaseUrl: GATEWAY,
      connection: connection("openai"),
      fetchImpl: failing,
      mock: { defaultResponse: "offline" },
    });
    await registry.completeWithFallback({ prompt: "hi" });
    expect(registry.activeName).toBe("openai");
  });

  it("propagates the failure when the fallback is the active provider", async () => {
    const failing = vi.fn(async () => {
      throw new TypeError("network down");
    }) as unknown as typeof fetch;
    const registry = new LlmRegistry({ fetchImpl: failing, mock: { failOn: ["hi"] } });
    await expect(registry.completeWithFallback({ prompt: "hi" })).rejects.toThrow();
  });
});

describe("createLlmRegistry", () => {
  it("attaches only the current semantic helpers", async () => {
    const registry = createLlmRegistry({ mock: { defaultResponse: "profiled" } });
    expect(typeof registry.profile).toBe("function");
    expect(typeof registry.review).toBe("function");
    const methods = registry as unknown as Record<string, unknown>;
    expect(methods.deviations).toBeUndefined();
    expect(methods.rewrite).toBeUndefined();
    const result = await registry.profile({ prompt: "hi" });
    expect(result.text).toBe("profiled");
  });
});
