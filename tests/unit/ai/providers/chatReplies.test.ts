import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  createOpenRouterConnection,
  OpenRouterAdapter,
} from "../../../../src/ai/providers/openRouterAdapter";
import { looksTruncated } from "../../../../src/ai/providers/truncation";

// The wait between attempts is random, and is tested in `retry.test.ts`. Here it is zero.
beforeEach(() => {
  vi.spyOn(Math, "random").mockReturnValue(0);
});

function adapter(content: unknown, finish_reason: string) {
  const bodies: Record<string, unknown>[] = [];
  const provider = new OpenRouterAdapter({
    gatewayBaseUrl: "https://localhost:3000",
    connection: createOpenRouterConnection("or_1", { selectedModel: "a/model" }),
    fetchImpl: (_url, init) => {
      bodies.push(JSON.parse(String(init?.body)) as never);
      const reply = { choices: [{ message: { content }, finish_reason }] };
      return Promise.resolve(new Response(JSON.stringify(reply), { status: 200 }));
    },
  });
  return { provider, bodies };
}

describe("a chat reply with no text", () => {
  it("was cut off when the model spent its whole allowance thinking", async () => {
    const reply = await adapter(null, "length").provider.complete({ prompt: "Read this." });
    expect(reply.text).toBe("");
    expect(looksTruncated(reply)).toBe(true);
  });

  it("is refused when the model says that it finished", async () => {
    await expect(
      adapter(null, "stop").provider.complete({ prompt: "Read this." }),
    ).rejects.toMatchObject({
      message: "openrouter returned an invalid response",
      retryable: true,
    });
  });
});

describe("a reply that failed part way, sent as a success", () => {
  const complete = (reply: unknown) =>
    new OpenRouterAdapter({
      gatewayBaseUrl: "https://localhost:3000",
      connection: createOpenRouterConnection("or_1", { selectedModel: "a/model" }),
      fetchImpl: () => Promise.resolve(new Response(JSON.stringify(reply), { status: 200 })),
    }).complete({ prompt: "Read this." });

  it.each([
    ["at the top", { error: { code: 502, message: "Read this." } }],
    [
      "beside half an answer",
      { choices: [{ message: { content: '{"claims": [' }, error: { code: 400 } }] },
    ],
    ["by its reason alone", { choices: [{ message: { content: null }, finish_reason: "error" }] }],
  ])("is worth asking again when it says so %s", async (_where, reply) => {
    await expect(complete(reply)).rejects.toMatchObject({
      retryable: true,
      message: "openrouter stopped before it finished the answer",
    });
  });

  it("is not asked again when there is no credit left", async () => {
    await expect(complete({ error: { code: 402, message: "x" } })).rejects.toMatchObject({
      retryable: false,
      status: 402,
    });
  });
});

describe("a request for one JSON object", () => {
  it("asks for that form only when the caller does", async () => {
    const { provider, bodies } = adapter("{}", "stop");
    await provider.complete({ prompt: "Read this.", jsonObject: true });
    await provider.complete({ prompt: "Read this." });
    expect(bodies.map((body) => body["response_format"])).toEqual([
      { type: "json_object" },
      undefined,
    ]);
  });
});
