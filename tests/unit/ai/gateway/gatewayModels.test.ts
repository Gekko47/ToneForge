import { describe, expect, it } from "vitest";
import { createProviderGatewayClient, SessionTokenStore } from "../../../../src/ai/gateway";
import { createOpenRouterConnection } from "../../../../src/ai/providers/openRouterAdapter";

function hostsFrom(reply: unknown) {
  const asked: string[] = [];
  const client = createProviderGatewayClient({
    origin: "https://localhost:3000",
    tokenStore: new SessionTokenStore(),
    maxRetries: 0,
    fetchImpl: (url) => {
      asked.push(String(url));
      return Promise.resolve(new Response(JSON.stringify(reply), { status: 200 }));
    },
  });
  return { asked, hosts: client.fetchModelHosts(createOpenRouterConnection("or_1"), "a/b") };
}

describe("fetchModelHosts", () => {
  it("asks about one model and returns the companies that run it", async () => {
    const { asked, hosts } = hostsFrom({ model: "a/b", hosts: [{ id: "groq", name: "Groq" }] });
    await expect(hosts).resolves.toEqual([{ id: "groq", name: "Groq" }]);
    expect(asked).toEqual(["https://localhost:3000/v1/connections/or_1/hosts?model=a%2Fb"]);
  });

  it("leaves out a company whose name could not be saved", async () => {
    const hosts = [
      { id: "groq", name: "Groq" },
      { id: "x".repeat(61), name: "Too long" },
      { id: "sk-or-v1-abc", name: "Looks like a key" },
    ];
    await expect(hostsFrom({ model: "a/b", hosts }).hosts).resolves.toHaveLength(1);
  });

  it("refuses a list for another model", async () => {
    await expect(hostsFrom({ model: "a/c", hosts: [] }).hosts).rejects.toThrow("unreadable");
  });
});
