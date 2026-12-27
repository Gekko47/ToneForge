import { describe, expect, it } from "vitest";
import {
  createOpenRouterConnection,
  OpenRouterAdapter,
} from "../../../../src/ai/providers/openRouterAdapter";
import { looksTruncated } from "../../../../src/ai/providers/truncation";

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
    await expect(adapter(null, "stop").provider.complete({ prompt: "Read this." })).rejects.toThrow(
      "invalid response",
    );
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
