/**
 * Provider registry: selects the active adapter and exposes a single
 * interface for semantic analysis.
 *
 * Remote providers are constructed from a gateway-issued connection reference.
 * A provider with no usable connection is not registered as selectable, so the
 * registry cannot silently fall back to a partially configured adapter.
 */

import { LlmError, type LlmProvider, type LlmRequest, type LlmResponse } from "./LlmProvider";
import { OpenAiAdapter } from "./openaiAdapter";
import { AnthropicAdapter } from "./anthropicAdapter";
import { OpenRouterAdapter } from "./openRouterAdapter";
import { MockAdapter } from "./mockAdapter";
import { assertRetryOptions } from "./retry";
import { withSemanticHelpers, type LlmSemanticProvider } from "./LlmProvider";
import {
  createDisconnectedConnection,
  type ProviderConnection,
  type ProviderId,
} from "../../core/domain/ProviderConnection";

export type ProviderName = ProviderId;

/** A gateway-issued connection for the active remote provider, if any. */
export interface LlmRegistryOptions {
  provider?: ProviderName;
  /** Deployment-configured gateway origin used by remote adapters. */
  gatewayBaseUrl?: string;
  connection?: ProviderConnection;
  /** OpenRouter only: the model is a decision model. */
  modelKind?: "decisions";
  /** OpenRouter only: the one company allowed to run the model. */
  modelHost?: string;
  mock?: ConstructorParameters<typeof MockAdapter>[0];
  fetchImpl?: typeof fetch;
  /** Request timeout in milliseconds. Defaults to 30s when omitted. */
  timeoutMs?: number;
  /** Maximum retry attempts for transient failures. Defaults to 2 when omitted. */
  maxRetries?: number;
}

function disconnectedFor(provider: ProviderId): ProviderConnection {
  return createDisconnectedConnection(provider);
}

export class LlmRegistry {
  private readonly providers: Map<string, LlmProvider>;
  private active: LlmProvider;

  constructor(opts: LlmRegistryOptions = {}) {
    this.providers = new Map();
    assertRetryOptions({
      maxRetries: opts.maxRetries ?? 0,
      ...(opts.timeoutMs !== undefined ? { timeoutMs: opts.timeoutMs } : {}),
    });
    const gatewayBaseUrl = opts.gatewayBaseUrl ?? "";
    const connection = opts.connection;

    // A remote adapter is only registered when it is actually usable. This is
    // what keeps an unconnected, revoked, policy-rejected, or origin-less
    // provider from being selected and failing at request time.
    const openai =
      connection?.provider === "openai"
        ? new OpenAiAdapter({
            gatewayBaseUrl,
            connection,
            ...(opts.fetchImpl ? { fetchImpl: opts.fetchImpl } : {}),
            ...(opts.timeoutMs !== undefined ? { timeoutMs: opts.timeoutMs } : {}),
            ...(opts.maxRetries !== undefined ? { maxRetries: opts.maxRetries } : {}),
          })
        : null;
    const anthropic =
      connection?.provider === "anthropic"
        ? new AnthropicAdapter({
            gatewayBaseUrl,
            connection,
            ...(opts.fetchImpl ? { fetchImpl: opts.fetchImpl } : {}),
            ...(opts.timeoutMs !== undefined ? { timeoutMs: opts.timeoutMs } : {}),
            ...(opts.maxRetries !== undefined ? { maxRetries: opts.maxRetries } : {}),
          })
        : null;
    const openrouter =
      connection?.provider === "openrouter"
        ? new OpenRouterAdapter({
            gatewayBaseUrl,
            connection,
            ...(opts.modelKind ? { modelKind: opts.modelKind } : {}),
            ...(opts.modelHost ? { modelHost: opts.modelHost } : {}),
            ...(opts.fetchImpl ? { fetchImpl: opts.fetchImpl } : {}),
            ...(opts.timeoutMs !== undefined ? { timeoutMs: opts.timeoutMs } : {}),
            ...(opts.maxRetries !== undefined ? { maxRetries: opts.maxRetries } : {}),
          })
        : null;

    if (openai?.configured) this.providers.set("openai", openai);
    if (anthropic?.configured) this.providers.set("anthropic", anthropic);
    if (openrouter?.configured) this.providers.set("openrouter", openrouter);
    this.providers.set("mock", new MockAdapter(opts.mock ?? {}));

    // An explicit provider request is honoured only when that provider is
    // registered. Otherwise the connected provider is the default, because the
    // caller has already established a usable connection. With neither, the
    // offline mock is used, which always works.
    const requested = opts.provider ?? connection?.provider;
    if (requested && this.providers.has(requested)) {
      this.active = this.providers.get(requested)!;
    } else {
      this.active = this.providers.get("mock")!;
    }
  }

  /**
   * The active provider's name.
   *
   * The registry is handed to the engines as an `LlmProvider`, which requires `name`,
   * and the engines report the provider from it. That property used to be supplied by
   * the cast alone rather than by this object, so `registry.name` was `undefined` at
   * runtime — a real run recorded no provider at all, and a diagnostic report named
   * none. This getter is what makes the declaration true.
   */
  get name(): string {
    return this.active.name;
  }

  get activeProvider(): LlmProvider {
    return this.active;
  }

  get activeName(): string {
    return this.active.name;
  }

  /** Providers that can currently be selected. */
  availableProviders(): ProviderName[] {
    return [...this.providers.keys()] as ProviderName[];
  }

  switch(name: ProviderName): void {
    const p = this.providers.get(name);
    if (!p) throw new LlmError(`Unknown or unavailable provider: ${name}`, name, false);
    this.active = p;
  }

  async complete(request: LlmRequest): Promise<LlmResponse> {
    return this.active.complete(request);
  }

  async completeWithFallback(
    request: LlmRequest,
    fallback: ProviderName = "mock",
  ): Promise<LlmResponse> {
    try {
      return await this.complete(request);
    } catch (err) {
      if (this.active.name === fallback) throw err;
      const previous = this.active;
      const target = this.providers.get(fallback);
      if (!target) throw err;
      this.active = target;
      try {
        return await this.complete(request);
      } finally {
        this.active = previous;
      }
    }
  }
}

/** Build a registry with semantic helpers attached. */
export function createLlmRegistry(
  opts: LlmRegistryOptions = {},
): LlmRegistry & LlmSemanticProvider {
  const registry = new LlmRegistry(opts);
  return withSemanticHelpers(registry as LlmRegistry & LlmProvider);
}

/** Exported for tests that need a disconnected record for a provider. */
export { disconnectedFor };
