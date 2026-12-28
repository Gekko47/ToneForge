import { Readable } from "node:stream";
import { describe, expect, it, vi } from "vitest";
import { createDevGatewayBroker, GATEWAY_PATH_PREFIX } from "../../../scripts/dev-gateway.mjs";

const NONCE = "a".repeat(64);
const KEY = "secret-key-of-this-company";

/** A gateway with one company connected through its own form, and what it then asks. */
async function connect(provider: string, reply: unknown = {}, baseUrl?: string) {
  const asked: { url: string; headers: Record<string, string>; body: unknown }[] = [];
  const broker = createDevGatewayBroker({
    expectedNonce: NONCE,
    fetchImpl: (url, init) => {
      asked.push({
        url: String(url),
        headers: init?.headers as Record<string, string>,
        body: init?.body === undefined ? undefined : JSON.parse(String(init.body)),
      });
      return Promise.resolve(new Response(JSON.stringify(reply), { status: 200 }));
    },
  });
  const call = async (method: string, path: string, body: unknown = {}) => {
    let text = "";
    const response = {
      statusCode: 0,
      setHeader: vi.fn(),
      end: (chunk?: string | Uint8Array) => {
        text = typeof chunk === "string" ? chunk : new TextDecoder().decode(chunk);
      },
    };
    const request = Object.assign(Readable.from([Buffer.from(JSON.stringify(body))]), {
      method,
      url: `${GATEWAY_PATH_PREFIX}/connections/${path}`,
      headers: {
        host: "localhost:3000",
        "content-type": "application/json",
        "x-toneforge-session-nonce": NONCE,
      },
    });
    await broker(request as never, response as never, vi.fn());
    return {
      status: response.statusCode,
      text,
      json: JSON.parse(text) as { [key: string]: never },
    };
  };
  const issued = await call("POST", "api-key", { provider, apiKey: KEY, baseUrl });
  const id = String(issued.json["connectionId"]);
  return {
    issued,
    asked,
    call: (m: string, path: string, body?: unknown) => call(m, `${id}/${path}`, body),
  };
}

const CHAT = { model: "gpt-6-luna", messages: [{ role: "user", content: "Read this." }] };
const MESSAGE = { ...CHAT, model: "claude-opus-5-6", max_tokens: 16_000 };

describe("OpenAI", () => {
  it("is asked at its own address, with its own key", async () => {
    const { issued, asked, call } = await connect("openai", { choices: [] });
    expect(issued.json).toMatchObject({ provider: "openai", status: "connected" });
    expect(issued.text).not.toContain(KEY);
    await call("POST", "chat/completions", CHAT);
    expect(asked[0]).toEqual({
      url: "https://api.openai.com/v1/chat/completions",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${KEY}` },
      body: CHAT,
    });
  });

  it("lists only the models that can hold a conversation", async () => {
    const data = ["gpt-6-luna", "text-embedding-3-large", "whisper-1", "gpt-image-2"].map((id) => ({
      id,
    }));
    const { call } = await connect("openai", {
      data: [...data, { id: "gpt-4.1", shutdown_date: "2027-01-01" }],
    });
    expect((await call("GET", "models")).json["models"]).toEqual([
      { id: "gpt-6-luna", displayName: "gpt-6-luna", deprecated: false },
      { id: "gpt-4.1", displayName: "gpt-4.1", deprecated: true },
    ]);
  });
});

describe("Claude", () => {
  it("is asked at its own address, in its own way", async () => {
    const { asked, call } = await connect("anthropic", { content: [] });
    await call("POST", "messages", MESSAGE);
    expect(asked[0]).toEqual({
      url: "https://api.anthropic.com/v1/messages",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": KEY,
        "anthropic-version": "2026-10-21",
      },
      body: MESSAGE,
    });
  });

  it("lists its models by the name people know", async () => {
    const { call } = await connect("anthropic", {
      data: [{ id: "claude-opus-5-6", display_name: "Claude Opus 5.6", max_input_tokens: 1000000 }],
    });
    expect((await call("GET", "models")).json["models"]).toEqual([
      { id: "claude-opus-5-6", displayName: "Claude Opus 5.6", contextWindow: 1_000_000 },
    ]);
  });

  it.each([
    ["no limit on the reply", { ...MESSAGE, max_tokens: undefined }],
    [
      "instructions among the messages",
      { ...MESSAGE, messages: [{ role: "system", content: "x" }] },
    ],
    ["instructions that are not text", { ...MESSAGE, system: 4 }],
  ])("is sent nothing with %s", async (_name, body) => {
    const { asked, call } = await connect("anthropic");
    expect((await call("POST", "messages", body)).status).toBe(400);
    expect(asked).toHaveLength(0);
  });
});

describe("a company's key", () => {
  it.each([
    ["openai", "messages"],
    ["openai", "decisions"],
    ["anthropic", "chat/completions"],
    ["openrouter", "messages"],
    ["openai", "constructor"],
  ])("is not used when %s has no route %s", async (provider, route) => {
    const { asked, call } = await connect(provider);
    expect((await call("POST", route, MESSAGE)).status).toBe(404);
    expect(asked).toHaveLength(0);
  });

  it("is not accepted for another company's address without approval", async () => {
    const { issued } = await connect("openai", {}, "https://openrouter.ai/api/v1");
    expect(issued.status).toBe(403);
  });
});
