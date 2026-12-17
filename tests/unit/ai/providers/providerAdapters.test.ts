import { describe, expect, it, vi } from "vitest";
import {
  AnthropicAdapter,
  createAnthropicConnection,
} from "../../../../src/ai/providers/anthropicAdapter";
import {
  OpenRouterAdapter,
  createOpenRouterConnection,
} from "../../../../src/ai/providers/openRouterAdapter";
import { LlmError } from "../../../../src/ai/providers/LlmProvider";
import { describeShape } from "../../../../src/ai/providers/gatewayAdapter";
import { ProviderConnectionSchema } from "../../../../src/core/domain/ProviderConnection";

const GATEWAY = "https://localhost:3000";

function connection(provider: "anthropic" | "openrouter", overrides = {}) {
  return ProviderConnectionSchema.parse({
    connectionId: `conn_${provider}`,
    provider,
    authMode: provider === "openrouter" ? "brokerApiKey" : "oauth",
    status: "connected",
    ...overrides,
  });
}

function mockFetch(handler: (url: string, init: RequestInit) => Response | Promise<Response>) {
  return vi.fn(async (url: string, init: RequestInit) =>
    handler(url, init),
  ) as unknown as typeof fetch;
}

function jsonResponse(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    statusText: "OK",
    json: async () => body,
  } as unknown as Response;
}

describe("AnthropicAdapter", () => {
  it("routes to the gateway connection", async () => {
    let seenUrl = "";
    const fetchImpl = mockFetch((url) => {
      seenUrl = url;
      return jsonResponse({ content: [{ type: "text", text: "hi" }] });
    });
    await new AnthropicAdapter({
      gatewayBaseUrl: GATEWAY,
      connection: connection("anthropic"),
      fetchImpl,
    }).complete({ prompt: "hi" });
    expect(seenUrl).toBe(`${GATEWAY}/v1/connections/conn_anthropic/chat/completions`);
  });

  it("sends the system prompt as a top-level field, not as a system message", async () => {
    let body: Record<string, unknown> = {};
    const fetchImpl = mockFetch((_url, init) => {
      body = JSON.parse(String(init.body)) as Record<string, unknown>;
      return jsonResponse({ content: [{ type: "text", text: "ok" }] });
    });
    await new AnthropicAdapter({
      gatewayBaseUrl: GATEWAY,
      connection: connection("anthropic"),
      fetchImpl,
    }).complete({ prompt: "user text", systemPrompt: "system rules" });
    expect(body.system).toBe("system rules");
    expect(body.messages).toEqual([{ role: "user", content: "user text" }]);
  });

  it("concatenates text blocks from the content array", async () => {
    const fetchImpl = mockFetch(() =>
      jsonResponse({
        content: [
          { type: "text", text: "first " },
          { type: "text", text: "second" },
        ],
        model: "claude-x",
      }),
    );
    const result = await new AnthropicAdapter({
      gatewayBaseUrl: GATEWAY,
      connection: connection("anthropic"),
      fetchImpl,
    }).complete({ prompt: "hi" });
    expect(result.text).toBe("first second");
  });

  it("normalizes Anthropic token usage into the provider-agnostic shape", async () => {
    const fetchImpl = mockFetch(() =>
      jsonResponse({
        content: [{ type: "text", text: "ok" }],
        model: "claude-x",
        usage: { input_tokens: 5, output_tokens: 9 },
      }),
    );
    const result = await new AnthropicAdapter({
      gatewayBaseUrl: GATEWAY,
      connection: connection("anthropic"),
      fetchImpl,
    }).complete({ prompt: "hi" });
    expect(result.usage).toEqual({ inputTokens: 5, outputTokens: 9 });
  });

  it("never sends an Authorization header", async () => {
    let headers: Record<string, string> = {};
    const fetchImpl = mockFetch((_url, init) => {
      headers = init.headers as Record<string, string>;
      return jsonResponse({ content: [] });
    });
    await new AnthropicAdapter({
      gatewayBaseUrl: GATEWAY,
      connection: connection("anthropic"),
      fetchImpl,
    }).complete({ prompt: "hi" });
    expect(Object.keys(headers).map((key) => key.toLowerCase())).not.toContain("authorization");
  });

  it("refuses when the connection is not ready", async () => {
    const fetchImpl = mockFetch(() => jsonResponse({}));
    const error = (await new AnthropicAdapter({
      gatewayBaseUrl: GATEWAY,
      connection: connection("anthropic", { status: "reconnectRequired" }),
      fetchImpl,
    })
      .complete({ prompt: "hi" })
      .catch((err: unknown) => err)) as LlmError;
    expect(error).toBeInstanceOf(LlmError);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it.each([
    ["null", null],
    ["scalar", "nope"],
    ["missing content", {}],
    ["wrong content type", { content: "nope" }],
    ["text block without text", { content: [{ type: "text" }] }],
    ["wrong text type", { content: [{ type: "text", text: 42 }] }],
    ["invalid usage", { content: [], usage: { input_tokens: -1 } }],
  ])("rejects a malformed response envelope (%s) without retrying", async (_label, payload) => {
    const fetchImpl = mockFetch(() => jsonResponse(payload));
    const instance = new AnthropicAdapter({
      gatewayBaseUrl: GATEWAY,
      connection: connection("anthropic"),
      fetchImpl,
      maxRetries: 2,
    });
    const error = (await instance
      .complete({ prompt: "hi" })
      .catch((err: unknown) => err)) as LlmError;
    expect(error).toBeInstanceOf(LlmError);
    expect(error.retryable).toBe(false);
    expect(error.status).toBe(200);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });
});

describe("createAnthropicConnection", () => {
  it("builds an OAuth-mode record", () => {
    expect(createAnthropicConnection("conn_1").authMode).toBe("oauth");
  });

  it("has no credential-capable field", () => {
    const forbidden = /key|token|secret|password/i;
    expect(
      Object.keys(createAnthropicConnection("conn_1")).filter((k) => forbidden.test(k)),
    ).toEqual([]);
  });
});

describe("OpenRouterAdapter", () => {
  it("routes to the gateway connection", async () => {
    let seenUrl = "";
    const fetchImpl = mockFetch((url) => {
      seenUrl = url;
      return jsonResponse({ choices: [{ message: { content: "hi" } }] });
    });
    await new OpenRouterAdapter({
      gatewayBaseUrl: GATEWAY,
      connection: connection("openrouter"),
      fetchImpl,
    }).complete({ prompt: "hi" });
    expect(seenUrl).toBe(`${GATEWAY}/v1/connections/conn_openrouter/chat/completions`);
  });

  it("sends the selected model and an OpenAI-compatible message array", async () => {
    let body: Record<string, unknown> = {};
    const fetchImpl = mockFetch((_url, init) => {
      body = JSON.parse(String(init.body)) as Record<string, unknown>;
      return jsonResponse({ choices: [{ message: { content: "ok" } }] });
    });
    await new OpenRouterAdapter({
      gatewayBaseUrl: GATEWAY,
      connection: connection("openrouter", { selectedModel: "vendor/model" }),
      fetchImpl,
    }).complete({ prompt: "user text", systemPrompt: "system rules" });
    expect(body.model).toBe("vendor/model");
    expect(body.messages).toEqual([
      { role: "system", content: "system rules" },
      { role: "user", content: "user text" },
    ]);
  });

  it("never sends an Authorization header, so no user key is in the browser", async () => {
    let headers: Record<string, string> = {};
    const fetchImpl = mockFetch((_url, init) => {
      headers = init.headers as Record<string, string>;
      return jsonResponse({ choices: [] });
    });
    await new OpenRouterAdapter({
      gatewayBaseUrl: GATEWAY,
      connection: connection("openrouter"),
      fetchImpl,
    }).complete({ prompt: "hi" });
    expect(Object.keys(headers).map((key) => key.toLowerCase())).not.toContain("authorization");
  });

  it("refuses a policy-rejected custom base URL", async () => {
    const fetchImpl = mockFetch(() => jsonResponse({}));
    const error = (await new OpenRouterAdapter({
      gatewayBaseUrl: GATEWAY,
      connection: connection("openrouter", {
        baseOrigin: { origin: "https://self-hosted.example", classification: "policyRejected" },
      }),
      fetchImpl,
    })
      .complete({ prompt: "hi" })
      .catch((err: unknown) => err)) as LlmError;
    expect(error).toBeInstanceOf(LlmError);
    expect(error.message).toMatch(/policy refuses/);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("reports each attempt's timing on a failed request", async () => {
    // A request that never answers: the fetch rejects every time, so each attempt's
    // whole wait is in `durationMs` with no headers and no body. This is the shape
    // that explains a review which is slow because it never got a reply.
    const fetchImpl = mockFetch(() => Promise.reject(new TypeError("network")));
    const error = (await new OpenRouterAdapter({
      gatewayBaseUrl: GATEWAY,
      connection: connection("openrouter"),
      fetchImpl,
      maxRetries: 1,
    })
      .complete({ prompt: "hi" })
      .catch((err: unknown) => err)) as LlmError;

    expect(error).toBeInstanceOf(LlmError);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(error.attemptTimings).toHaveLength(2);
    const first = error.attemptTimings?.[0];
    expect(first?.outcome).toBe("error");
    expect(typeof first?.durationMs).toBe("number");
    // No answer arrived, so neither phase was reached and no status was recorded —
    // the signature of a request that hung until it was killed.
    expect(first?.headersMs).toBeUndefined();
    expect(first?.bodyMs).toBeUndefined();
    expect(first?.status).toBeUndefined();
  });

  it("reports a successful attempt's send and receive split", async () => {
    const fetchImpl = mockFetch(() => jsonResponse({ choices: [{ message: { content: "ok" } }] }));
    const response = await new OpenRouterAdapter({
      gatewayBaseUrl: GATEWAY,
      connection: connection("openrouter"),
      fetchImpl,
    }).complete({ prompt: "hi" });

    expect(response.attemptTimings).toHaveLength(1);
    expect(response.attemptTimings?.[0]?.outcome).toBe("ok");
    // An answered request records both halves and the status, so a slow one can be
    // attributed — and an error response is not mistaken for no response.
    expect(typeof response.attemptTimings?.[0]?.headersMs).toBe("number");
    expect(typeof response.attemptTimings?.[0]?.bodyMs).toBe("number");
    expect(response.attemptTimings?.[0]?.status).toBe(200);
  });

  it("rejects a malformed response envelope without retrying", async () => {
    const fetchImpl = mockFetch(() => jsonResponse({}));
    const instance = new OpenRouterAdapter({
      gatewayBaseUrl: GATEWAY,
      connection: connection("openrouter"),
      fetchImpl,
      maxRetries: 2,
    });
    const error = (await instance
      .complete({ prompt: "hi" })
      .catch((err: unknown) => err)) as LlmError;
    expect(error).toBeInstanceOf(LlmError);
    expect(error.retryable).toBe(false);
    expect(error.status).toBe(200);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("allows a user-approved self-hosted base URL", async () => {
    const fetchImpl = mockFetch(() => jsonResponse({ choices: [{ message: { content: "ok" } }] }));
    const instance = new OpenRouterAdapter({
      gatewayBaseUrl: GATEWAY,
      connection: connection("openrouter", {
        baseOrigin: {
          origin: "https://self-hosted.example",
          classification: "userApprovedSelfHosted",
        },
      }),
      fetchImpl,
    });
    expect(instance.configured).toBe(true);
    await expect(instance.complete({ prompt: "hi" })).resolves.toBeTruthy();
  });

  it("retries a timed-out request as a retryable failure", async () => {
    vi.useFakeTimers();
    try {
      const fetchImpl = mockFetch(
        (_url, init) =>
          new Promise<Response>((_resolve, reject) => {
            init?.signal?.addEventListener(
              "abort",
              () => reject(new DOMException("The operation was aborted.", "AbortError")),
              { once: true },
            );
          }),
      );
      const pending = new OpenRouterAdapter({
        gatewayBaseUrl: GATEWAY,
        connection: connection("openrouter"),
        fetchImpl,
        timeoutMs: 25,
        maxRetries: 1,
      })
        .complete({ prompt: "hi" })
        .catch((err: unknown) => err);
      await vi.runAllTimersAsync();
      const error = (await pending) as LlmError;

      expect(error).toBeInstanceOf(LlmError);
      expect(error.retryable).toBe(true);
      expect(error.message).toBe("openrouter request timed out");
      expect(fetchImpl).toHaveBeenCalledTimes(2);
      expect(error.attemptTimings).toHaveLength(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it("does not retry when the caller aborts the request", async () => {
    const controller = new AbortController();
    const fetchImpl = mockFetch(
      (_url, init) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener(
            "abort",
            () => reject(new DOMException("The operation was aborted.", "AbortError")),
            { once: true },
          );
          controller.abort();
        }),
    );
    const error = (await new OpenRouterAdapter({
      gatewayBaseUrl: GATEWAY,
      connection: connection("openrouter"),
      fetchImpl,
      maxRetries: 2,
    })
      .complete({ prompt: "hi", signal: controller.signal })
      .catch((err: unknown) => err)) as LlmError;

    expect(error).toBeInstanceOf(LlmError);
    expect(error.retryable).toBe(false);
    expect(error.message).toBe("openrouter request aborted by caller");
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(error.attemptTimings).toHaveLength(1);
  });

  it("forwards a caller abort when AbortSignal.any is unavailable", async () => {
    const originalAny = AbortSignal.any;
    Object.defineProperty(AbortSignal, "any", {
      value: undefined,
      configurable: true,
      writable: true,
    });
    try {
      const controller = new AbortController();
      let seenSignal: AbortSignal | null | undefined;
      const fetchImpl = mockFetch(
        (_url, init) =>
          new Promise<Response>((_resolve, reject) => {
            seenSignal = init?.signal;
            init?.signal?.addEventListener(
              "abort",
              () => reject(new DOMException("The operation was aborted.", "AbortError")),
              { once: true },
            );
            controller.abort();
            if (init?.signal?.aborted !== true) {
              reject(new DOMException("The operation was aborted.", "AbortError"));
            }
          }),
      );
      const error = (await new OpenRouterAdapter({
        gatewayBaseUrl: GATEWAY,
        connection: connection("openrouter"),
        fetchImpl,
      })
        .complete({ prompt: "hi", signal: controller.signal })
        .catch((err: unknown) => err)) as LlmError;

      expect(fetchImpl).toHaveBeenCalledTimes(1);
      expect(seenSignal?.aborted).toBe(true);
      expect(error).toBeInstanceOf(LlmError);
      expect(error.retryable).toBe(false);
      expect(error.message).toBe("openrouter request aborted by caller");
    } finally {
      Object.defineProperty(AbortSignal, "any", {
        value: originalAny,
        configurable: true,
        writable: true,
      });
    }
  });
});

describe("createOpenRouterConnection", () => {
  it("builds a broker-API-key record", () => {
    const record = createOpenRouterConnection("conn_1");
    expect(record.authMode).toBe("brokerApiKey");
    expect(record.provider).toBe("openrouter");
  });

  it("has no credential-capable field", () => {
    const forbidden = /key|token|secret|password/i;
    expect(
      Object.keys(createOpenRouterConnection("conn_1")).filter((k) => forbidden.test(k)),
    ).toEqual([]);
  });
});

describe("describeShape", () => {
  it("reports key names and string lengths, and never a value", () => {
    // The one thing that must not happen: a shape carrying document-derived text
    // into a log line. Key names and lengths are the entire point of it.
    const shape = describeShape({
      id: "gen-secret-value",
      choices: [{ message: { role: "assistant", content: "", reasoning: "a private sentence" } }],
    });

    const serialised = JSON.stringify(shape);
    expect(serialised).not.toContain("gen-secret-value");
    expect(serialised).not.toContain("private");
    expect(serialised).toContain('"id":"string(16)"');
    expect(serialised).toContain('"content":"string(0)"');
    expect(serialised).toMatch(/"reasoning":"string\(\d+\)"/);
  });
});
