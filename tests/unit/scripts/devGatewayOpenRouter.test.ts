import { Readable } from "node:stream";
import { describe, expect, it, vi } from "vitest";
import { createDevGatewayBroker, GATEWAY_PATH_PREFIX } from "../../../scripts/dev-gateway.mjs";

const NONCE = "a".repeat(64);
const BASE = "https://openrouter.ai/api/v1";
const ENDPOINT = { provider_name: "Groq", tag: "groq", pricing: { prompt: "0.1" } };

/** Call the gateway with a stand-in for OpenRouter, and keep what it was asked. */
async function call(
  method: "GET" | "POST",
  path: string,
  upstream: (url: string) => unknown,
  body?: unknown,
) {
  const asked: { url: string; init: RequestInit | undefined }[] = [];
  const broker = createDevGatewayBroker({
    expectedNonce: NONCE,
    connections: new Map([["or_1", { apiKey: "secret-key", baseUrl: BASE }]]),
    fetchImpl: (url, init) => {
      asked.push({ url: String(url), init });
      const reply = upstream(String(url));
      return Promise.resolve(
        reply instanceof Response ? reply : new Response(JSON.stringify(reply), { status: 200 }),
      );
    },
  });
  const request = Object.assign(Readable.from([Buffer.from(JSON.stringify(body ?? {}))]), {
    method,
    url: `${GATEWAY_PATH_PREFIX}/connections/or_1/${path}`,
    headers: {
      host: "localhost:3000",
      "content-type": "application/json",
      "x-toneforge-session-nonce": NONCE,
    },
  });
  let text = "";
  const response = {
    statusCode: 0,
    setHeader: vi.fn(),
    end: (chunk?: string | Uint8Array) => {
      text = typeof chunk === "string" ? chunk : new TextDecoder().decode(chunk);
    },
  };
  await broker(request as never, response as never, vi.fn());
  return { status: response.statusCode, text, json: JSON.parse(text) as never, asked };
}

const DECISION = {
  model: "typesafe/jev",
  state: "Two statements.",
  questions: { q1: { type: "noul", instructions: "Do they conflict?" } },
};

describe("models", () => {
  const model = (id: string, output: string) => ({
    id,
    architecture: { output_modalities: [output] },
  });
  const lists = (url: string) =>
    url.endsWith("?output_modalities=decisions")
      ? { data: [model("typesafe/jev", "decisions"), model("openai/gpt", "text")] }
      : { data: [model("openai/gpt", "text")] };

  it("lists decision models with the others, each once", async () => {
    const { json } = await call("GET", "models", lists);
    expect(json).toMatchObject({
      models: [
        { id: "openai/gpt", outputModalities: ["text"] },
        { id: "typesafe/jev", outputModalities: ["decisions"] },
      ],
    });
  });

  it("still lists the others when decision models cannot be read", async () => {
    const { status, json } = await call("GET", "models", (url) =>
      url.includes("decisions") ? new Response("{}", { status: 500 }) : lists(url),
    );
    expect(status).toBe(200);
    expect(json).toMatchObject({ models: [{ id: "openai/gpt" }] });
  });
});

describe("the companies that run a model", () => {
  it("gives each short name once, and nothing else of the provider's reply", async () => {
    const { json, asked, text } = await call("GET", "hosts?model=openai%2Fgpt-oss-120b", () => ({
      data: { endpoints: [ENDPOINT, ENDPOINT, { provider_name: "No tag" }] },
    }));
    expect(asked[0]?.url).toBe(`${BASE}/models/openai/gpt-oss-120b/endpoints`);
    expect(json).toEqual({
      connectionId: "or_1",
      model: "openai/gpt-oss-120b",
      hosts: [{ id: "groq", name: "Groq" }],
    });
    expect(text).not.toContain("secret-key");
  });

  it.each(["", "gpt", "../keys", "a/../../keys", "a/b?x=1"])(
    "asks for nothing when the model is %j",
    async (model) => {
      const { status, asked } = await call(
        "GET",
        `hosts?model=${encodeURIComponent(model)}`,
        () => ({}),
      );
      expect(status).toBe(400);
      expect(asked).toHaveLength(0);
    },
  );
});

describe("decisions", () => {
  it("forwards the request and returns the answers", async () => {
    const { json, asked } = await call("POST", "decisions", () => ({ answers: {} }), DECISION);
    expect(asked[0]?.url).toBe(`${BASE}/decisions`);
    expect(JSON.parse(String(asked[0]?.init?.body))).toEqual(DECISION);
    expect(json).toEqual({ answers: {} });
  });

  it.each([
    ["no model", { ...DECISION, model: "" }],
    ["no text", { ...DECISION, state: "" }],
    ["too much text", { ...DECISION, state: "x".repeat(100_001) }],
    ["no questions", { ...DECISION, questions: {} }],
    ["an unknown kind of question", { ...DECISION, questions: { q1: { type: "box" } } }],
  ])("sends nothing with %s", async (_name, body) => {
    const { status, asked } = await call("POST", "decisions", () => ({}), body);
    expect(status).toBe(400);
    expect(asked).toHaveLength(0);
  });
});
