import { describe, expect, it } from "vitest";
import {
  AnthropicAdapter,
  createAnthropicConnection,
} from "../../../../src/ai/providers/anthropicAdapter";
import type { LlmRequest } from "../../../../src/ai/providers/LlmProvider";
import { createOpenAiConnection, OpenAiAdapter } from "../../../../src/ai/providers/openaiAdapter";
import { looksTruncated } from "../../../../src/ai/providers/truncation";

/** What each company is asked, and what is made of its reply. The replies are written here. */
function ask(company: "openai" | "anthropic", model: string, reply: unknown) {
  let body: Record<string, unknown> = {};
  const options = {
    gatewayBaseUrl: "https://localhost:3000",
    fetchImpl: ((_url: string, init?: RequestInit) => {
      body = JSON.parse(String(init?.body)) as never;
      return Promise.resolve(new Response(JSON.stringify(reply), { status: 200 }));
    }) as typeof fetch,
  };
  const provider =
    company === "openai"
      ? new OpenAiAdapter({
          ...options,
          connection: createOpenAiConnection("c", { selectedModel: model }),
        })
      : new AnthropicAdapter({
          ...options,
          connection: createAnthropicConnection("c", { selectedModel: model }),
        });
  return {
    send: (request: LlmRequest) => provider.complete(request),
    body: () => body,
  };
}

const CHAT = { choices: [{ message: { content: "{}" }, finish_reason: "stop" }] };
const MESSAGE = { content: [{ type: "text", text: "{}" }], stop_reason: "end_turn" };
const REQUEST = { prompt: "Reply in JSON.", temperature: 0, maxTokens: 1_024, jsonObject: true };

describe("a request to OpenAI", () => {
  it("sends a model that thinks first no temperature, and leaves it room", async () => {
    const openai = ask("openai", "gpt-6-luna", CHAT);
    await openai.send(REQUEST);
    expect(openai.body()).toEqual({
      model: "gpt-6-luna",
      messages: [{ role: "user", content: "Reply in JSON." }],
      store: false,
      max_completion_tokens: 16_000,
      response_format: { type: "json_object" },
    });
  });

  it("keeps the caller's temperature and limit for an older model", async () => {
    const openai = ask("openai", "gpt-4.1", CHAT);
    await openai.send(REQUEST);
    expect(openai.body()).toMatchObject({ temperature: 0, max_completion_tokens: 1_024 });
  });

  it("does not require JSON when the messages never mention it", async () => {
    const openai = ask("openai", "gpt-6-luna", CHAT);
    await openai.send({ prompt: "Read this.", jsonObject: true });
    expect(openai.body()).not.toHaveProperty("response_format");
  });

  it("reads a reply whose usage and model are null", async () => {
    const reply = await ask("openai", "gpt-6-luna", { ...CHAT, usage: null, model: null }).send(
      REQUEST,
    );
    expect(reply).toMatchObject({ text: "{}", model: "gpt-6-luna" });
  });
});

describe("a request to Claude", () => {
  it("always gives a limit and never a temperature", async () => {
    const claude = ask("anthropic", "claude-opus-5-6", MESSAGE);
    await claude.send({ prompt: "Read this.", systemPrompt: "Rules.", temperature: 0 });
    expect(claude.body()).toEqual({
      model: "claude-opus-5-6",
      system: "Rules.",
      messages: [{ role: "user", content: "Read this." }],
      max_tokens: 16_000,
    });
  });

  it("reads past the model's thinking", async () => {
    const content = [{ type: "thinking", thinking: "", signature: "s" }, ...MESSAGE.content];
    const reply = await ask("anthropic", "m", { ...MESSAGE, content }).send(REQUEST);
    expect(reply.text).toBe("{}");
  });

  it("does not take a long think for a reply that was cut off", async () => {
    const usage = { input_tokens: 10, output_tokens: 5_000 };
    const reply = await ask("anthropic", "m", { ...MESSAGE, usage }).send(REQUEST);
    expect(looksTruncated(reply, REQUEST.maxTokens)).toBe(false);
  });

  it("says so when Claude declines, and does not ask again", async () => {
    const refused = { content: [], stop_reason: "refusal" };
    await expect(ask("anthropic", "m", refused).send(REQUEST)).rejects.toMatchObject({
      message: expect.stringContaining("declined") as string,
      retryable: false,
    });
  });
});
