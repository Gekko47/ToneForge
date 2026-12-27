import { describe, expect, it } from "vitest";
import type { LlmRequest } from "../../../../src/ai/providers/LlmProvider";
import {
  createOpenRouterConnection,
  OpenRouterAdapter,
  type OpenRouterAdapterOptions,
} from "../../../../src/ai/providers/openRouterAdapter";
import { createLlmRegistry } from "../../../../src/ai/providers/registry";

const ANSWERED = { model: "typesafe/jev", answers: { q1: { type: "noul", noul: 0.9 } } };
const QUESTIONS: LlmRequest = {
  prompt: "Two statements.",
  questions: { q1: { type: "noul", instructions: "Do they conflict?" } },
};

function adapter(options: Partial<OpenRouterAdapterOptions>, reply: unknown = ANSWERED) {
  const sent: { url: string; body: Record<string, unknown> }[] = [];
  const provider = new OpenRouterAdapter({
    gatewayBaseUrl: "https://localhost:3000",
    connection: createOpenRouterConnection("or_1", { selectedModel: "typesafe/jev" }),
    fetchImpl: (url, init) => {
      sent.push({ url: String(url), body: JSON.parse(String(init?.body)) as never });
      return Promise.resolve(new Response(JSON.stringify(reply), { status: 200 }));
    },
    ...options,
  });
  return { provider, sent };
}

describe("a decision model on OpenRouter", () => {
  it("is asked on its own route, with the text apart from the questions", async () => {
    const { provider, sent } = adapter({ modelKind: "decisions" });
    const response = await provider.complete(QUESTIONS);
    expect(provider.answersQuestions).toBe(true);
    expect(sent[0]?.url).toBe("https://localhost:3000/v1/connections/or_1/decisions");
    expect(sent[0]?.body).toEqual({
      model: "typesafe/jev",
      state: QUESTIONS.prompt,
      questions: QUESTIONS.questions,
      provider: { sort: "throughput" },
    });
    expect(JSON.parse(response.text)).toEqual(ANSWERED.answers);
  });

  it("sends nothing for a request that needs written text", async () => {
    const { provider, sent } = adapter({ modelKind: "decisions" });
    await expect(provider.complete({ prompt: "Rewrite this." })).rejects.toThrow(
      "answers only set questions",
    );
    expect(sent).toHaveLength(0);
  });

  it("refuses a reply with no answers in it", async () => {
    const { provider } = adapter({ modelKind: "decisions" }, { choices: [] });
    await expect(provider.complete(QUESTIONS)).rejects.toThrow("invalid response");
  });

  it("accepts a reply that leaves its usage blank", async () => {
    const { provider } = adapter({ modelKind: "decisions" }, { ...ANSWERED, usage: null });
    await expect(provider.complete(QUESTIONS)).resolves.toMatchObject({ usage: {} });
  });
});

describe("the company chosen to run a model", () => {
  const chat = { choices: [{ message: { content: "ok" } }] };

  it.each([
    ["a general model", {}, chat],
    ["a decision model", { modelKind: "decisions" as const }, ANSWERED],
  ])("is the only one %s may be sent to", async (_name, kind, reply) => {
    const { provider, sent } = adapter({ ...kind, modelHost: "google-vertex/global" }, reply);
    await provider.complete(QUESTIONS);
    expect(sent[0]?.body["provider"]).toEqual({
      only: ["google-vertex/global"],
      allow_fallbacks: false,
    });
  });

  it("is left to OpenRouter when none was chosen, the fastest first", async () => {
    const { provider, sent } = adapter({}, chat);
    await provider.complete({ prompt: "hi" });
    expect(sent[0]?.body["provider"]).toEqual({ sort: "throughput" });
    expect(sent[0]?.url).toMatch(/\/chat\/completions$/);
  });

  it("reaches the adapter through the registry", () => {
    const registry = createLlmRegistry({
      gatewayBaseUrl: "https://localhost:3000",
      connection: createOpenRouterConnection("or_1"),
      modelKind: "decisions",
      modelHost: "groq",
    });
    expect(registry.activeProvider).toMatchObject({ answersQuestions: true, modelHost: "groq" });
  });
});
