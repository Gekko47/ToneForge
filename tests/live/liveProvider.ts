/**
 * A real provider for a measuring run, reached the way the add-in reaches one:
 * the add-in's own adapter, through the development gateway, on this machine.
 * The key is read from the environment, held by the gateway and never written.
 */
import { randomBytes } from "node:crypto";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { createDevGatewayBroker, GATEWAY_PATH_PREFIX } from "../../scripts/dev-gateway.mjs";
import type { LlmProvider } from "../../src/ai/providers/LlmProvider";
import {
  createOpenRouterConnection,
  OpenRouterAdapter,
} from "../../src/ai/providers/openRouterAdapter";

/** The provider this tool can use, as document approvals must name it. */
export const LIVE_PROVIDER = "openrouter";
const UPSTREAM = "https://openrouter.ai/api/v1";

export interface LiveGateway {
  readonly provider: (model: string) => LlmProvider;
  /** The same for a second model, which may be one that answers only set questions. */
  readonly secondModel: (model: string) => Promise<LlmProvider>;
  readonly sent: () => number;
  readonly atLimit: () => boolean;
  readonly close: () => Promise<void>;
}

export async function openLiveGateway(options: {
  readonly apiKey: string;
  /** Requests are refused after this many, retries included. */
  readonly maxRequests: number;
  /** Stands in for the provider in tests. */
  readonly fetchImpl?: typeof fetch;
  /** Stands in for the call to this machine's own gateway in tests. */
  readonly localFetch?: typeof fetch;
}): Promise<LiveGateway> {
  let sent = 0;
  let refused = false;
  const upstream = options.fetchImpl ?? fetch;
  const local = options.localFetch ?? fetch;
  const limited: typeof fetch = (input, init) => {
    if (sent >= options.maxRequests) {
      refused = true;
      return Promise.resolve(new Response("{}", { status: 400 }));
    }
    sent += 1;
    return upstream(input, init);
  };
  // The gateway answers only a caller that knows this run's token.
  const nonce = randomBytes(32).toString("hex");
  const broker = createDevGatewayBroker({
    expectedNonce: nonce,
    fetchImpl: limited,
    deploymentManaged: { apiKey: options.apiKey, baseUrl: UPSTREAM },
  });
  const server = http.createServer((request, response) => {
    void broker(request, response, () => {
      response.statusCode = 404;
      response.end();
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const headers = { "Content-Type": "application/json", "X-ToneForge-Session-Nonce": nonce };
  const close = (): Promise<void> =>
    new Promise((resolve) => {
      server.close(() => resolve());
      server.closeAllConnections();
    });
  const issued = await local(`${origin}${GATEWAY_PATH_PREFIX}/connections/deployment`, {
    method: "POST",
    headers,
    body: JSON.stringify({ provider: LIVE_PROVIDER }),
  });
  if (!issued.ok) {
    await close();
    throw new Error("The development gateway did not accept the key");
  }
  const { connectionId } = (await issued.json()) as { connectionId: string };
  const adapter = (model: string, kind: { readonly modelKind?: "decisions" }): LlmProvider =>
    new OpenRouterAdapter({
      ...kind,
      gatewayBaseUrl: `${origin}${GATEWAY_PATH_PREFIX.replace(/\/v1$/, "")}`,
      connection: createOpenRouterConnection(connectionId, {
        authMode: "deploymentManaged",
        selectedModel: model,
      }),
      fetchImpl: (input, init) =>
        local(input, { ...init, headers: { ...init?.headers, ...headers } }),
    });
  return {
    provider: (model) => adapter(model, {}),
    secondModel: async (model) => {
      const response = await local(
        `${origin}${GATEWAY_PATH_PREFIX}/connections/${connectionId}/models`,
        { headers },
      );
      const { models = [] } = (await response.json()) as {
        models?: { id: string; outputModalities: string[] }[];
      };
      const listed = models.find((entry) => entry.id === model);
      return adapter(
        model,
        listed?.outputModalities.includes("decisions") === true ? { modelKind: "decisions" } : {},
      );
    },
    sent: () => sent,
    atLimit: () => refused,
    close,
  };
}
