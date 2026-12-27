import { describe, expect, it } from "vitest";
import {
  AnthropicAdapter,
  createAnthropicConnection,
} from "../../../../src/ai/providers/anthropicAdapter";
import { OpenAiAdapter, createOpenAiConnection } from "../../../../src/ai/providers/openaiAdapter";
import {
  OpenRouterAdapter,
  createOpenRouterConnection,
} from "../../../../src/ai/providers/openRouterAdapter";
import { looksTruncated } from "../../../../src/ai/providers/truncation";

const reply = (text: string) => ({ text, model: "m" });
const answering = (body: unknown) =>
  (async () => ({ ok: true, status: 200, json: async () => body })) as unknown as typeof fetch;
const shared = { gatewayBaseUrl: "https://localhost:3000" };

describe("a reply that was cut off", () => {
  it.each([0.25, 0.5, 0.75])("is recognised when %d of its JSON arrived", (share) => {
    const whole = JSON.stringify([{ a: "x [1]" }, { a: 'say "yes" }' }, { a: "z" }]);
    expect(looksTruncated(reply(whole.slice(0, Math.floor(whole.length * share))))).toBe(true);
    expect(looksTruncated(reply(whole))).toBe(false);
  });

  it("is not claimed for fences, closing remarks or plain text", () => {
    expect(looksTruncated(reply('```json\n{"a":1}\n```'))).toBe(false);
    expect(looksTruncated(reply('{"a":1}\nLet me know if that helps.'))).toBe(false);
    expect(looksTruncated(reply("I cannot answer."))).toBe(false);
  });

  it("is recognised when the reply used its whole budget", () => {
    const full = { ...reply("{}"), usage: { outputTokens: 50 } };
    expect(looksTruncated(full, 50)).toBe(true);
    expect(looksTruncated(full, 51)).toBe(false);
  });

  it.each([
    ["length", true],
    ["stop", false],
    [null, undefined],
  ])("is read from an OpenAI-shaped finish reason %j", async (reason, expected) => {
    const fetchImpl = answering({
      choices: [{ message: { content: "{}" }, finish_reason: reason }],
    });
    const openai = new OpenAiAdapter({
      ...shared,
      fetchImpl,
      connection: createOpenAiConnection("c"),
    });
    const openrouter = new OpenRouterAdapter({
      ...shared,
      fetchImpl,
      connection: createOpenRouterConnection("c"),
    });
    expect((await openai.complete({ prompt: "p" })).truncated).toBe(expected);
    // OpenRouter passes on many companies' reasons, so only its warning is believed.
    expect((await openrouter.complete({ prompt: "p" })).truncated).toBe(expected || undefined);
  });

  it.each([
    ["max_tokens", true],
    ["end_turn", false],
    [null, undefined],
  ])("is read from an Anthropic stop reason %j", async (reason, expected) => {
    const adapter = new AnthropicAdapter({
      ...shared,
      fetchImpl: answering({ content: [{ type: "text", text: "{}" }], stop_reason: reason }),
      connection: createAnthropicConnection("c"),
    });
    expect((await adapter.complete({ prompt: "p" })).truncated).toBe(expected);
  });
});
