/**
 * Provider gateway client contract (Phase 4).
 *
 * This module defines the *client side* of the production authentication and
 * broker service. No server code lives in this repository: the gateway is an
 * external, deployment-owned service, and everything here is the add-in's
 * typed contract with it.
 *
 * Two properties are load-bearing and are enforced by tests:
 *
 * 1. **Credentials never reach ordinary state.** The session token store is
 *    in-memory only. It has no serialization method, no persistence hook, and
 *    is never written to `Office.roamingSettings`, `localStorage`, the URL, a
 *    log line, or a bundle. A page reload therefore ends the session, which is
 *    the intended behavior.
 * 2. **The browser cannot substitute another user's credential.** Every request
 *    carries the opaque connection reference the service issued, and the
 *    service — not the browser — is responsible for binding that reference to
 *    a session identity.
 *
 * The gateway origin is deployment configuration, never a user-supplied value.
 * A same-origin path or an explicit loopback development origin are both
 * acceptable; anything else must be configured at build time.
 */

import { z } from "zod";
import { logger } from "../../shared/utils/logger";
import { redactSensitiveText } from "../../shared/utils/redaction";
import { isAllowedGatewayOrigin } from "../../shared/utils/gatewayOrigin";
import { assertRetryOptions, withRetry, type RetryOptions } from "../providers/retry";
import {
  ModelCatalogSchema,
  ProviderConnectionSchema,
  type ModelCatalog,
  type ProviderConnection,
  type ProviderId,
} from "../../core/domain/ProviderConnection";

/**
 * Gateway transport error.
 *
 * `retryable` distinguishes a transient failure from a refusal. A refusal is
 * never retried, because retrying a rejected credential or a policy-blocked
 * origin cannot succeed and would mask the real reason from the user.
 */
export class GatewayError extends Error {
  constructor(
    message: string,
    public readonly kind: GatewayErrorKind,
    public readonly retryable: boolean,
    public readonly status?: number,
  ) {
    super(message);
    this.name = "GatewayError";
  }
}

export type GatewayErrorKind =
  | "notConfigured"
  | "unauthorized"
  | "forbidden"
  | "unknownConnection"
  | "rateLimited"
  | "serverError"
  | "network"
  | "timeout"
  | "aborted"
  | "invalidResponse";

/**
 * The result of a connection test.
 *
 * `ok` is the gateway's own verdict. `detail` is a human-readable sentence the
 * dashboard can show verbatim; it never contains a credential or a token.
 */
export interface ConnectionTestResult {
  ok: boolean;
  /** Round-trip time in milliseconds, when the gateway reported one. */
  latencyMs?: number;
  detail: string;
}

/**
 * Map a `GatewayErrorKind` to a sentence the user can act on.
 *
 * The kind is a stable machine value; the sentence is what the dashboard and
 * the troubleshooting panel show. Keeping the mapping here means every surface
 * describes the same failure the same way.
 */
export function describeGatewayError(kind: GatewayErrorKind): string {
  switch (kind) {
    case "notConfigured":
      return "No provider gateway is configured for this deployment.";
    case "unauthorized":
      return "The gateway rejected the session. Reconnect to refresh it.";
    case "forbidden":
      return "The gateway refused the request. The connection may have been revoked.";
    case "unknownConnection":
      return "The gateway no longer knows this connection. Reconnect to establish it again.";
    case "rateLimited":
      return "The gateway rate limit was reached. Wait a moment and try again.";
    case "serverError":
      return "The gateway encountered a server error. Try again shortly.";
    case "network":
      return "Could not reach the provider gateway. Check that the local broker is running.";
    case "timeout":
      return "The gateway request timed out. Try again.";
    case "aborted":
      return "The request was cancelled.";
    case "invalidResponse":
      return "The gateway returned an unexpected response.";
  }
}

/**
 * Whether a gateway origin is acceptable.
 *
 * A same-origin path is fine. A loopback HTTP(S) URL is the local development
 * broker. Everything else must be a production origin supplied by deployment
 * configuration — a user-entered production URL is never accepted here, so the
 * Settings form has no field that can point the add-in at an arbitrary host.
 * The rule lives in one shared helper so env loading and this client cannot
 * disagree about backslashes, control characters, or loopback forms.
 */
export function isValidGatewayOrigin(value: string): boolean {
  return isAllowedGatewayOrigin(value.trim());
}

/**
 * Normalize a configured gateway origin, or return null when it is unusable.
 *
 * A malformed or untrusted origin is dropped rather than passed to `fetch`, so
 * a corrupt setting degrades to "not configured" instead of sending a request
 * to an unexpected host.
 */
export function normalizeGatewayOrigin(value: string | undefined): string | null {
  if (value === undefined) return null;
  const trimmed = value.trim();
  if (!isValidGatewayOrigin(trimmed)) return null;
  // A bare "/" is a valid same-origin path; don't strip its trailing slash.
  return trimmed === "/" ? "/" : trimmed.replace(/\/$/, "");
}

/**
 * In-memory session token store.
 *
 * Deliberately has no `toJSON`, no `serialize`, and no storage write. The
 * `redact()` helper exists so that if a token ever reaches a diagnostic
 * context by accident, it is scrubbed before it can be logged.
 */
export class SessionTokenStore {
  private readonly tokens = new Map<string, string>();

  set(connectionId: string, token: string): void {
    this.tokens.set(connectionId, token);
  }

  get(connectionId: string): string | undefined {
    return this.tokens.get(connectionId);
  }

  has(connectionId: string): boolean {
    return this.tokens.has(connectionId);
  }

  /** Forget one connection's token, e.g. on disconnect or revoke. */
  clear(connectionId: string): void {
    this.tokens.delete(connectionId);
  }

  /** Forget every token, e.g. on sign-out. */
  clearAll(): void {
    this.tokens.clear();
  }

  get size(): number {
    return this.tokens.size;
  }

  /** Diagnostic-safe view: counts only, never a token value. */
  describe(): { connectionCount: number } {
    return { connectionCount: this.tokens.size };
  }
}

/** Schema for a gateway-issued connection response. */
const GatewayConnectionResponseSchema = z.object({
  connectionId: z.string().trim().min(1),
  provider: z.string().trim().min(1),
  authMode: z.string().trim().min(1),
  status: z.string().trim().min(1),
  accountLabel: z.string().trim().min(1).optional(),
  baseOrigin: z
    .object({ origin: z.string().trim().min(1), classification: z.string().trim().min(1) })
    .optional(),
  selectedModel: z.string().trim().min(1).optional(),
  lastVerifiedAt: z.string().trim().min(1).optional(),
  allowCustomModel: z.boolean().optional(),
});

/** Schema for a gateway-issued connection-test response. */
const GatewayTestResponseSchema = z.object({
  ok: z.boolean(),
  latencyMs: z.number().int().nonnegative().optional(),
  detail: z.string().trim().min(1).optional(),
});

/** Schema for a gateway-issued model catalog response. */
const GatewayModelCatalogResponseSchema = z.object({
  connectionId: z.string().trim().min(1),
  fetchedAt: z.string().trim().min(1),
  expiresAt: z.string().trim().min(1).optional(),
  models: z
    .array(
      z.object({
        id: z.string().trim().min(1),
        displayName: z.string().trim().min(1).optional(),
        description: z.string().trim().min(1).optional(),
        contextWindow: z.number().int().nonnegative().nullish(),
        inputModalities: z.array(z.string().trim().min(1)).optional(),
        outputModalities: z.array(z.string().trim().min(1)).optional(),
        supportsStructuredOutput: z.boolean().optional(),
        supportsTools: z.boolean().optional(),
        supportsReasoning: z.boolean().optional(),
        deprecated: z.boolean().optional(),
      }),
    )
    .default([]),
});

/**
 * Typed contract with the production gateway.
 *
 * Implementations are injected, so tests exercise the contract with a stub and
 * never reach a network. The production implementation is supplied by the
 * task-pane composition layer.
 */
export interface ProviderGatewayClient {
  /** Begin an authorization flow and return the URL the user must visit. */
  startAuthorization(provider: ProviderId, signal?: AbortSignal): Promise<string>;
  /** Complete an authorization flow and return the resulting connection. */
  completeAuthorization(
    provider: ProviderId,
    callbackUrl: string,
    signal?: AbortSignal,
  ): Promise<ProviderConnection>;
  /** Submit a user-supplied OpenRouter key once and return the connection. */
  submitBrokerApiKey(
    provider: ProviderId,
    apiKey: string,
    baseUrl: string,
    signal?: AbortSignal,
  ): Promise<ProviderConnection>;
  /** Fetch and normalize the provider's current model catalog. */
  fetchModelCatalog(connection: ProviderConnection, signal?: AbortSignal): Promise<ModelCatalog>;
  /**
   * Test whether the connection can currently serve a request.
   *
   * A lightweight probe the dashboard runs on demand. It never sends document
   * text and never mutates the connection; it only asks the gateway to confirm
   * the credential is live.
   */
  testConnection(
    connection: ProviderConnection,
    signal?: AbortSignal,
  ): Promise<ConnectionTestResult>;
  /** End the server-side connection and invalidate the local reference. */
  disconnect(connection: ProviderConnection, signal?: AbortSignal): Promise<void>;
}

export interface HttpGatewayOptions {
  /** Deployment-configured origin, or a same-origin path. */
  origin: string;
  tokenStore: SessionTokenStore;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  maxRetries?: number;
}

const DEFAULT_TIMEOUT_MS = 30_000;
const DEFAULT_MAX_RETRIES = 2;

function classifyStatus(status: number, statusText: string, connectionId?: string): GatewayError {
  if (status === 401) {
    return new GatewayError("Gateway rejected the session", "unauthorized", false, status);
  }
  if (status === 403) {
    return new GatewayError("Gateway refused the request", "forbidden", false, status);
  }
  if (status === 404) {
    // The gateway holds its connections for the life of its process. A
    // dev-server restart — or any deployment that recycled — leaves a persisted
    // connection reference it can no longer resolve. That is a reconnect, not a
    // retry, so it is classified apart from a generic unexpected response:
    // every connection-scoped route reports it, and the UI must be able to say
    // "reconnect" rather than "try again".
    //
    // Only connection-scoped requests (those carrying an existing connection
    // reference) classify a 404 as `unknownConnection`. Connection-creation
    // routes (POST /v1/connections/api-key, POST /v1/connections/authorize)
    // have no connection to be "unknown" — a 404 there is an unexpected
    // response from the gateway itself.
    if (connectionId !== undefined) {
      return new GatewayError(
        "Gateway does not know this connection",
        "unknownConnection",
        false,
        status,
      );
    }
  }
  if (status === 429) {
    return new GatewayError("Gateway rate limit reached", "rateLimited", true, status);
  }
  if (status >= 500) {
    return new GatewayError(`Gateway server error ${status}`, "serverError", true, status);
  }
  return new GatewayError(
    `Gateway HTTP ${status}: ${statusText || "unexpected response"}`,
    "invalidResponse",
    false,
    status,
  );
}

/**
 * HTTP implementation of the gateway contract.
 *
 * The caller abort is non-retryable; an internal timeout is retryable. The two
 * are distinguished by tracking which signal fired, because both surface as an
 * `AbortError`.
 */
export class HttpProviderGatewayClient implements ProviderGatewayClient {
  private readonly origin: string | null;
  private readonly tokenStore: SessionTokenStore;
  private readonly fetchImpl: typeof fetch;
  private readonly timeoutMs: number;
  private readonly maxRetries: number;

  constructor(opts: HttpGatewayOptions) {
    this.origin = normalizeGatewayOrigin(opts.origin);
    this.tokenStore = opts.tokenStore;
    // Bind `fetch` to the global object: storing the unbound function and
    // calling it as `this.fetchImpl(...)` makes `this` the class instance,
    // which throws "Illegal invocation" in the browser.
    this.fetchImpl = opts.fetchImpl ?? fetch.bind(globalThis);
    this.timeoutMs = opts.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    this.maxRetries = opts.maxRetries ?? DEFAULT_MAX_RETRIES;
    assertRetryOptions({ maxRetries: this.maxRetries, timeoutMs: this.timeoutMs });
  }

  /** True when a usable deployment origin is configured. */
  get configured(): boolean {
    return this.origin !== null && this.origin.length > 0;
  }

  async startAuthorization(provider: ProviderId, signal?: AbortSignal): Promise<string> {
    // Authorization creation is non-idempotent: a retry could issue a second
    // flow, so it is sent once like the key submission.
    const body = await this.request(
      "POST",
      "/v1/connections/authorize",
      { provider },
      signal,
      undefined,
      0,
    );
    const url = (body as { authorizationUrl?: unknown }).authorizationUrl;
    if (typeof url !== "string" || url.length === 0) {
      throw new GatewayError(
        "Gateway did not return an authorization URL",
        "invalidResponse",
        false,
      );
    }
    return url;
  }

  async completeAuthorization(
    provider: ProviderId,
    callbackUrl: string,
    signal?: AbortSignal,
  ): Promise<ProviderConnection> {
    const body = await this.request(
      "POST",
      "/v1/connections/callback",
      { provider, callbackUrl },
      signal,
      undefined,
      0,
    );
    return parseConnection(body, provider);
  }

  /**
   * Submit a user-supplied key exactly once.
   *
   * The key is sent in the request body to the authenticated gateway and is
   * never retained: it is not stored, not logged, and not echoed back. The
   * returned record contains only the opaque connection reference.
   */
  async submitBrokerApiKey(
    provider: ProviderId,
    apiKey: string,
    baseUrl: string,
    signal?: AbortSignal,
  ): Promise<ProviderConnection> {
    const trimmedKey = apiKey.trim();
    if (trimmedKey.length === 0) {
      throw new GatewayError("An API key is required", "invalidResponse", false);
    }
    const body = await this.request(
      "POST",
      "/v1/connections/api-key",
      { provider, apiKey: trimmedKey, baseUrl },
      signal,
      undefined,
      0,
    );
    return parseConnection(body, provider);
  }

  async fetchModelCatalog(
    connection: ProviderConnection,
    signal?: AbortSignal,
  ): Promise<ModelCatalog> {
    const body = await this.request(
      "GET",
      `/v1/connections/${encodeURIComponent(connection.connectionId)}/models`,
      undefined,
      signal,
      connection.connectionId,
    );
    const parsed = GatewayModelCatalogResponseSchema.safeParse(body);
    if (!parsed.success) {
      throw new GatewayError(
        "Gateway returned an unreadable model catalog",
        "invalidResponse",
        false,
      );
    }
    // The catalog is bound to the connection that produced it. A response for
    // a different connection is refused rather than silently accepted.
    if (parsed.data.connectionId !== connection.connectionId) {
      throw new GatewayError(
        "Model catalog does not belong to the requested connection",
        "invalidResponse",
        false,
      );
    }
    const result = ModelCatalogSchema.safeParse({
      provider: connection.provider,
      connectionId: parsed.data.connectionId,
      fetchedAt: parsed.data.fetchedAt,
      expiresAt: parsed.data.expiresAt,
      models: parsed.data.models.map((model) => ({
        id: model.id,
        // A provider that omits a display name still yields a usable label.
        displayName: model.displayName ?? model.id,
        description: model.description ?? "",
        contextWindow: model.contextWindow ?? null,
        inputModalities: model.inputModalities ?? [],
        outputModalities: model.outputModalities ?? [],
        supportsStructuredOutput: model.supportsStructuredOutput ?? false,
        supportsTools: model.supportsTools ?? false,
        supportsReasoning: model.supportsReasoning ?? false,
        deprecated: model.deprecated ?? false,
      })),
    });
    if (!result.success) {
      throw new GatewayError("Gateway model catalog failed validation", "invalidResponse", false);
    }
    return result.data;
  }

  async testConnection(
    connection: ProviderConnection,
    signal?: AbortSignal,
  ): Promise<ConnectionTestResult> {
    // A probe is a one-shot check, not a retrying operation: a transient failure
    // must surface as a failed test, not silently re-run, or a flaky gateway would
    // make a broken connection look healthy.
    const body = await this.request(
      "GET",
      `/v1/connections/${encodeURIComponent(connection.connectionId)}/test`,
      undefined,
      signal,
      connection.connectionId,
      0,
    );
    const parsed = GatewayTestResponseSchema.safeParse(body);
    if (!parsed.success) {
      throw new GatewayError(
        "Gateway returned an unreadable connection test result",
        "invalidResponse",
        false,
      );
    }
    const detail =
      parsed.data.detail ??
      (parsed.data.ok ? "Connection is reachable." : "Connection test failed.");
    return {
      ok: parsed.data.ok,
      ...(parsed.data.latencyMs !== undefined ? { latencyMs: parsed.data.latencyMs } : {}),
      detail,
    };
  }

  async disconnect(connection: ProviderConnection, signal?: AbortSignal): Promise<void> {
    // Forget the local token in `finally`, not after a successful call. The user
    // asked to end this connection, so the browser must stop being able to use
    // it even when the network request fails. Clearing only on success would
    // leave a usable credential in memory after a failed disconnect.
    try {
      await this.request(
        "DELETE",
        `/v1/connections/${encodeURIComponent(connection.connectionId)}`,
        undefined,
        signal,
        connection.connectionId,
      );
    } finally {
      this.tokenStore.clear(connection.connectionId);
    }
  }

  /** Store a session token issued by the gateway. Never persisted. */
  setSessionToken(connectionId: string, token: string): void {
    this.tokenStore.set(connectionId, token);
  }

  private async request(
    method: "GET" | "POST" | "DELETE",
    path: string,
    payload: unknown,
    signal?: AbortSignal,
    connectionId?: string,
    maxRetriesOverride?: number,
  ): Promise<unknown> {
    if (this.origin === null || this.origin.length === 0) {
      throw new GatewayError(
        "No provider gateway is configured for this deployment",
        "notConfigured",
        false,
      );
    }
    if (signal?.aborted) {
      throw new GatewayError("Gateway request aborted by caller", "aborted", false);
    }

    const token = connectionId ? this.tokenStore.get(connectionId) : undefined;
    const retryOptions: RetryOptions = {
      // A per-call override lets a caller that must not retry (a connection
      // probe, credential submission, or authorization creation) opt out
      // without changing the client's default for every request.
      maxRetries: maxRetriesOverride ?? this.maxRetries,
      baseDelayMs: 500,
      maxDelayMs: 4000,
      isRetryable: (err: unknown) => err instanceof GatewayError && err.retryable,
      ...(signal ? { signal } : {}),
    };

    try {
      return await withRetry(
        () =>
          this.performRequest(
            method,
            this.origin === "/" ? path : `${this.origin}${path}`,
            payload,
            signal,
            token,
            connectionId,
          ),
        retryOptions,
      );
    } catch (err) {
      // An abort during the backoff wait surfaces as AbortError; normalise it
      // to the same non-retryable caller-abort error as an in-flight abort.
      if (signal?.aborted && err instanceof DOMException && err.name === "AbortError") {
        throw new GatewayError("Gateway request aborted by caller", "aborted", false);
      }
      throw err;
    }
  }

  private async performRequest(
    method: "GET" | "POST" | "DELETE",
    url: string,
    payload: unknown,
    signal: AbortSignal | undefined,
    token: string | undefined,
    connectionId?: string,
  ): Promise<unknown> {
    logger.warn("Gateway request", { method, url });
    let abortedByCaller = signal?.aborted === true;
    const onAbort = (): void => {
      abortedByCaller = true;
    };
    signal?.addEventListener("abort", onAbort, { once: true });

    const timeoutController = new AbortController();
    const timer = setTimeout(() => timeoutController.abort(), this.timeoutMs);

    let combined: AbortSignal;
    if (typeof AbortSignal.any === "function") {
      combined = AbortSignal.any([timeoutController.signal, signal ?? timeoutController.signal]);
    } else {
      combined = timeoutController.signal;
    }

    try {
      // Build the init object without an explicit `undefined` body:
      // `exactOptionalPropertyTypes` is on, so passing `undefined` for an
      // optional property is a type error rather than an implicit omission.
      const init: RequestInit = {
        method,
        headers: {
          "Content-Type": "application/json",
          // The browser presents its own session reference; the gateway is
          // responsible for binding it to a real user identity server-side.
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        signal: combined,
      };
      if (payload !== undefined) {
        init.body = JSON.stringify(payload);
      }
      const res = await this.fetchImpl(url, init);

      if (!res.ok) {
        throw classifyStatus(res.status, res.statusText, connectionId);
      }
      if (res.status === 204) return {};
      return (await res.json()) as unknown;
    } catch (err) {
      if (err instanceof GatewayError) throw err;
      if (err instanceof DOMException && err.name === "AbortError") {
        if (abortedByCaller || signal?.aborted === true) {
          throw new GatewayError("Gateway request aborted by caller", "aborted", false);
        }
        throw new GatewayError("Gateway request timed out", "timeout", true);
      }
      if (err instanceof TypeError) {
        // A TypeError from fetch() usually means a network-level failure:
        // CORS, DNS, connection refused, or an invalid URL. Include the URL
        // and the underlying error message so the user can diagnose it.
        const detail = err instanceof Error ? err.message : String(err);
        logger.error("Gateway network error", {
          url,
          detail: redactSensitiveText(detail),
        });
        throw new GatewayError(
          `Gateway network error: ${detail}. Check that the dev server is running and the gateway URL is correct.`,
          "network",
          true,
        );
      }
      // Log the error type only. Untrusted error text may embed a response body
      // that contained a key, so it is redacted before it could be recorded.
      logger.error("Provider gateway request failed", {
        errorType: err instanceof Error ? err.name : "Unknown",
        detail: redactSensitiveText(err instanceof Error ? err.message : String(err)),
      });
      throw new GatewayError("Provider gateway request failed", "invalidResponse", false);
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener("abort", onAbort);
    }
  }
}

function parseConnection(body: unknown, expectedProvider: ProviderId): ProviderConnection {
  const parsed = GatewayConnectionResponseSchema.safeParse(body);
  if (!parsed.success) {
    throw new GatewayError("Gateway returned an unreadable connection", "invalidResponse", false);
  }
  const raw = parsed.data;
  if (raw.provider !== expectedProvider) {
    // A connection for a different provider than the user selected would make
    // the connection reference meaningless to the rest of the workflow.
    throw new GatewayError(
      "Gateway returned a connection for a different provider",
      "invalidResponse",
      false,
    );
  }
  const result = ProviderConnectionSchema.safeParse({
    connectionId: raw.connectionId,
    provider: raw.provider,
    authMode: raw.authMode,
    status: raw.status,
    accountLabel: raw.accountLabel,
    baseOrigin: raw.baseOrigin,
    selectedModel: raw.selectedModel,
    lastVerifiedAt: raw.lastVerifiedAt,
    allowCustomModel: raw.allowCustomModel,
  });
  if (!result.success) {
    throw new GatewayError("Gateway connection failed validation", "invalidResponse", false);
  }
  return result.data;
}

/** Convenience factory used by composition code. */
export function createProviderGatewayClient(
  opts: HttpGatewayOptions,
): ProviderGatewayClient & { configured: boolean } {
  return new HttpProviderGatewayClient(opts);
}
