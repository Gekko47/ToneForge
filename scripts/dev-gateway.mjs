/**
 * Development-only OpenRouter gateway stand-in (Phase 4).
 *
 * NOT a production credential service. The production authentication/broker
 * service is a Phase 6 deliverable and is currently held. This module exists so
 * the OpenRouter provider option can be exercised end-to-end during local
 * development without a user API key ever entering the browser bundle, browser
 * state, a URL, or a log line.
 *
 * The trust model is unchanged from the existing local broker: every route
 * requires a loopback same-origin request (Host and Origin must match including
 * port) or the per-session nonce, the key lives only in this Node process's
 * memory, and only an opaque connection reference travels back to the add-in.
 * An Origin-less loopback GET is accepted because browsers omit Origin on a
 * same-origin simple GET; it cannot read a response without CORS permission.
 *
 * Routes: `POST /connections/api-key` (user key), `POST /connections/authorize`
 * and `POST /connections/callback` (OAuth handshake stubs), `POST
 * /connections/deployment` (deployment-managed credential), `GET
 * /connections/:id/models`, `GET /connections/:id/test`, `POST
 * /connections/:id/chat/completions`, and `DELETE /connections/:id`.
 */
import { randomBytes, timingSafeEqual } from "node:crypto";
import {
  MAX_BROKER_BODY_BYTES,
  readJsonBody,
  validateBrokerOrigin,
  validateSessionNonce,
} from "./dev-broker.mjs";

/** The official OpenRouter API base, used as the pre-filled default. */
export const OPENROUTER_DEFAULT_BASE_URL = "https://openrouter.ai/api/v1";

export const GATEWAY_PATH_PREFIX = "/__toneforge/gateway/v1";

/** Strict same-origin match for the HTTPS dev server: Host, port, and scheme. */
function isSameHttpsOrigin(headers) {
  if (!validateBrokerOrigin(headers).allowed) return false;
  try {
    return new URL(String(headers?.origin ?? "")).protocol === "https:";
  } catch {
    return false;
  }
}

/** Loopback origins are permitted so a locally proxied OpenRouter can be tested. */
function isLoopbackHostname(hostname) {
  return (
    hostname === "localhost" ||
    hostname === "127.0.0.1" ||
    hostname === "[::1]" ||
    hostname === "::1"
  );
}

/**
 * Validate an upstream base URL against deployment policy.
 *
 * A syntactically valid URL is not trusted. The official OpenRouter origin is
 * allowed by default; any other origin is classified as a self-hosted endpoint
 * the caller must explicitly approve, and a plaintext or credential-bearing URL
 * is refused outright.
 */
export function classifyUpstreamBaseUrl(value) {
  let url;
  try {
    url = new URL(String(value ?? "").trim());
  } catch {
    return null;
  }
  if (url.protocol !== "https:") return null;
  if (url.username !== "" || url.password !== "" || url.hash !== "") return null;

  const origin = url.origin;
  const normalized = `${origin}${url.pathname.replace(/\/$/, "")}`;
  if (origin === "https://openrouter.ai") {
    return { baseUrl: normalized, classification: "deploymentDefault" };
  }
  if (isLoopbackHostname(url.hostname)) {
    return { baseUrl: normalized, classification: "loopbackDevelopment" };
  }
  // Some other HTTPS origin. It is permitted only when the caller declares it
  // an approved self-hosted endpoint; the browser never chooses silently.
  return { baseUrl: normalized, classification: "userApprovedSelfHosted" };
}

/**
 * Map one OpenRouter model entry onto the gateway catalog contract.
 *
 * An entry with no usable id is dropped rather than passed on: a model the
 * add-in cannot name is a model it cannot offer. Every other field falls back
 * to a documented default, because one absent optional field should not hide a
 * model the provider actually serves.
 */
export function normalizeModelEntry(raw) {
  if (!raw || typeof raw !== "object") return null;
  const id = typeof raw.id === "string" ? raw.id.trim() : "";
  if (id.length === 0) return null;
  const strings = (value) =>
    Array.isArray(value) ? value.filter((item) => typeof item === "string") : [];
  const record = (value) => (value && typeof value === "object" ? value : {});
  const architecture = record(raw.architecture);
  const topProvider = record(raw.top_provider);
  const supported = strings(raw.supported_parameters);
  const number = (value) => (typeof value === "number" && Number.isFinite(value) ? value : null);
  return {
    id,
    displayName: typeof raw.name === "string" && raw.name.trim().length > 0 ? raw.name.trim() : id,
    description: typeof raw.description === "string" ? raw.description : "",
    contextWindow: number(topProvider.context_length) ?? number(raw.context_length),
    inputModalities: strings(architecture.input_modalities),
    outputModalities: strings(architecture.output_modalities),
    supportsTools: supported.includes("tools"),
    supportsStructuredOutput:
      supported.includes("structured_outputs") || supported.includes("response_format"),
    supportsReasoning: supported.includes("reasoning") || supported.includes("include_reasoning"),
    deprecated: typeof raw.expiration_date === "string" && raw.expiration_date.trim().length > 0,
  };
}

function sendJson(res, status, body) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json");
  res.end(JSON.stringify(body));
}

/**
 * Create the development gateway middleware.
 *
 * `connections` is injected so tests can inspect what was retained; production
 * would hold this in an encrypted, tenant-scoped store instead.
 */
export function createDevGatewayBroker({
  fetchImpl = fetch,
  expectedNonce = randomBytes(32).toString("hex"),
  connections = new Map(),
  now = () => new Date(),
  // Deployment-managed credential. When present, `POST /connections/deployment`
  // issues a connection that reuses it, so the add-in can exercise the
  // deployment-managed auth mode without a user-supplied key.
  deploymentManaged = null,
  // OAuth handshake stub. Either `{ authorizationUrl }` or a
  // `(provider) => string` function. The development gateway cannot complete a
  // real provider exchange, so the callback issues a connection whose upstream
  // credential is the deployment-managed key when one is configured.
  authorize = null,
  // Backstop on the upstream provider call. Deliberately *longer* than the add-in's
  // own per-request cap: this exists to stop an indefinite hang, not to race the
  // client, and a bound below the client's would abort a generation the client was
  // still willing to wait for. A client that gives up first closes the response, and
  // that aborts the upstream request too, so an abandoned generation does not linger.
  upstreamTimeoutMs = 120_000,
} = {}) {
  const newConnectionId = () => `or_${randomBytes(16).toString("hex")}`;

  // Pending OAuth authorization states. Maps state → { provider, createdAt }.
  // A callback must present a state that was issued by handleAuthorize and not
  // yet consumed, so a callback cannot be forged by guessing a state value.
  const pendingAuthorizeStates = new Map();
  const AUTHORIZE_STATE_TTL_MS = 10 * 60 * 1000; // 10 minutes

  /** Reject a self-hosted origin unless the caller explicitly approved it. */
  function rejectUnapprovedSelfHosted(classified, response) {
    if (classified.classification === "userApprovedSelfHosted") {
      sendJson(response, 403, {
        error: "This base URL requires explicit self-hosted approval",
      });
      return true;
    }
    return false;
  }

  /**
   * Build the authorization URL with a fresh state parameter.
   *
   * The state is generated here, retained in `pendingAuthorizeStates`, and
   * embedded in the URL so the callback can be bound to this authorization
   * request. A caller-supplied `authorize` URL has its `state` parameter
   * replaced; the default relative callback URL embeds the generated state.
   */
  function buildAuthorizationUrl(provider) {
    const state = randomBytes(16).toString("hex");
    pendingAuthorizeStates.set(state, { provider, createdAt: now().getTime() });

    let baseUrl;
    if (typeof authorize === "function") {
      baseUrl = authorize(provider);
    } else if (authorize && typeof authorize.authorizationUrl === "string") {
      baseUrl = authorize.authorizationUrl;
    } else {
      baseUrl = `${GATEWAY_PATH_PREFIX}/connections/callback?code=dev-authorization-code`;
    }

    // Parse with a base so relative URLs work, then set/replace the state param.
    const url = new URL(baseUrl, "http://localhost");
    url.searchParams.set("state", state);
    return url.toString();
  }

  /**
   * Validate the callback URL's state against the pending authorization states.
   *
   * Returns the matched provider, or null when the state is missing, unknown,
   * or expired. A matched state is consumed so it cannot be replayed.
   */
  function consumeAuthorizeState(callbackUrl) {
    let url;
    try {
      url = new URL(callbackUrl, "http://localhost");
    } catch {
      return null;
    }
    const state = url.searchParams.get("state") ?? "";
    const code = url.searchParams.get("code") ?? "";
    if (state.length === 0 || code.length === 0) return null;

    const pending = pendingAuthorizeStates.get(state);
    if (!pending) return null;

    const elapsed = now().getTime() - pending.createdAt;
    if (elapsed > AUTHORIZE_STATE_TTL_MS) {
      pendingAuthorizeStates.delete(state);
      return null;
    }

    // Consume the state so it cannot be replayed.
    pendingAuthorizeStates.delete(state);
    return pending.provider;
  }

  return async (req, res, next) => {
    const pathname = new URL(req.url ?? "/", "http://localhost").pathname;
    if (!pathname.startsWith(GATEWAY_PATH_PREFIX)) {
      next();
      return;
    }

    // CORS headers only for a request that already passes the same-origin guard.
    // A different loopback port is still a different origin and must not be
    // granted read access just because its hostname is local.
    const headers = req.headers ?? {};
    const requestOrigin = headers.origin;
    if (requestOrigin && isSameHttpsOrigin(headers)) {
      res.setHeader("Access-Control-Allow-Origin", requestOrigin);
      res.setHeader("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS");
      res.setHeader(
        "Access-Control-Allow-Headers",
        "Content-Type, Authorization, X-ToneForge-Session-Nonce",
      );
      res.setHeader("Access-Control-Allow-Credentials", "true");
    }
    if (req.method === "OPTIONS") {
      res.statusCode = 204;
      res.end();
      return;
    }

    // Every gateway route is behind the same loopback/origin or nonce guard as
    // the existing LLM broker. A route that forgot this check would be a
    // credential-forwarding hole.
    const origin = validateBrokerOrigin(headers);
    if (!isSameHttpsOrigin(headers) && !validateSessionNonce(headers, expectedNonce)) {
      // A same-origin GET with no custom headers is a CORS "simple request", so
      // the browser omits the Origin header entirely — the model-catalog fetch
      // arrives with no Origin and would otherwise be refused. No other
      // mismatch is relaxed: a present Origin must match the Host (including
      // port) or present the per-session nonce.
      let hostIsLoopback = false;
      try {
        hostIsLoopback = isLoopbackHostname(
          new URL(`http://${String(headers.host ?? "")}`).hostname,
        );
      } catch {
        hostIsLoopback = false;
      }
      const hasOrigin = typeof headers.origin === "string" && headers.origin.length > 0;
      const method = String(req.method ?? "").toUpperCase();
      const originlessLoopbackGet =
        !hasOrigin && hostIsLoopback && (method === "GET" || method === "HEAD");
      if (!originlessLoopbackGet) {
        res.statusCode = 403;
        res.setHeader("Content-Type", "application/json");
        res.end(
          JSON.stringify({
            error: origin.allowed
              ? "Origin must use the same HTTPS scheme as the development gateway"
              : origin.reason,
          }),
        );
        return;
      }
    }

    const route = pathname.slice(GATEWAY_PATH_PREFIX.length) || "/";
    const segments = route.split("/").filter(Boolean);

    try {
      if (route === "/connections/api-key" && req.method === "POST") {
        await handleApiKey(req, res);
        return;
      }
      if (route === "/connections/authorize" && req.method === "POST") {
        await handleAuthorize(req, res);
        return;
      }
      if (route === "/connections/callback" && req.method === "POST") {
        await handleCallback(req, res);
        return;
      }
      if (route === "/connections/deployment" && req.method === "POST") {
        await handleDeployment(req, res);
        return;
      }
      if (segments[0] === "connections" && segments.length >= 2) {
        const connectionId = decodeURIComponent(segments[1]);
        if (segments[2] === "models" && segments.length === 3 && req.method === "GET") {
          await handleModels(connectionId, res);
          return;
        }
        if (segments[2] === "test" && segments.length === 3 && req.method === "GET") {
          await handleTest(connectionId, res);
          return;
        }
        if (
          segments[2] === "chat" &&
          segments[3] === "completions" &&
          segments.length === 4 &&
          req.method === "POST"
        ) {
          await handleChatCompletions(connectionId, req, res);
          return;
        }
        if (segments.length === 2 && req.method === "DELETE") {
          // Drop the key whether or not it existed, so a retry cannot leave a
          // usable credential in the process.
          connections.delete(connectionId);
          res.statusCode = 204;
          res.end();
          return;
        }
      }
      sendJson(res, 404, { error: "Unknown gateway route" });
    } catch (error) {
      const status = error?.statusCode ?? 502;
      // The error message is a fixed, non-secret string. The upstream body is
      // deliberately not surfaced, because it can echo the request.
      sendJson(res, status, {
        error:
          status === 413
            ? "Request body too large"
            : status === 400
              ? error.message
              : "Development gateway request failed",
      });
    }

    async function handleApiKey(request, response) {
      if (!isJsonContentType(request.headers)) {
        sendJson(response, 415, { error: "Content-Type must be application/json" });
        return;
      }
      const body = await readJsonBody(request);
      if (body?.provider !== "openrouter") {
        sendJson(response, 400, { error: "Unsupported provider for an API-key connection" });
        return;
      }
      const apiKey = typeof body.apiKey === "string" ? body.apiKey.trim() : "";
      if (apiKey.length === 0) {
        sendJson(response, 400, { error: "An API key is required" });
        return;
      }
      const classified = classifyUpstreamBaseUrl(body.baseUrl ?? OPENROUTER_DEFAULT_BASE_URL);
      if (!classified) {
        sendJson(response, 400, { error: "Base URL must be an HTTPS origin without credentials" });
        return;
      }
      // A self-hosted origin is only honoured when the caller explicitly said so.
      if (
        classified.classification === "userApprovedSelfHosted" &&
        body.approveSelfHosted !== true
      ) {
        sendJson(response, 403, { error: "This base URL requires explicit self-hosted approval" });
        return;
      }

      const connectionId = newConnectionId();
      connections.set(connectionId, {
        apiKey,
        provider: "openrouter",
        authMode: "brokerApiKey",
        ...classified,
        createdAt: now().toISOString(),
      });

      // The response carries only non-secret metadata. The key is not echoed.
      sendJson(
        response,
        200,
        connectionResponse(connectionId, "openrouter", "brokerApiKey", classified),
      );
    }

    /** Build the non-secret connection response the add-in validates. */
    function connectionResponse(connectionId, provider, authMode, classified) {
      return {
        connectionId,
        provider,
        authMode,
        status: "connected",
        baseOrigin: { origin: classified.baseUrl, classification: classified.classification },
        lastVerifiedAt: now().toISOString(),
      };
    }

    async function handleAuthorize(request, response) {
      if (!isJsonContentType(request.headers)) {
        sendJson(response, 415, { error: "Content-Type must be application/json" });
        return;
      }
      const body = await readJsonBody(request);
      if (!isRemoteProvider(body?.provider)) {
        sendJson(response, 400, { error: "Unsupported provider for authorization" });
        return;
      }
      sendJson(response, 200, { authorizationUrl: buildAuthorizationUrl(body.provider) });
    }

    async function handleCallback(request, response) {
      if (!isJsonContentType(request.headers)) {
        sendJson(response, 415, { error: "Content-Type must be application/json" });
        return;
      }
      const body = await readJsonBody(request);
      if (!isRemoteProvider(body?.provider)) {
        sendJson(response, 400, { error: "Unsupported provider for authorization" });
        return;
      }
      const callbackUrl = typeof body.callbackUrl === "string" ? body.callbackUrl.trim() : "";
      if (callbackUrl.length === 0) {
        sendJson(response, 400, { error: "A callback URL is required" });
        return;
      }
      const authorizedProvider = consumeAuthorizeState(callbackUrl);
      if (authorizedProvider === null) {
        sendJson(response, 400, {
          error: "Callback URL must contain a valid, unconsumed state and code",
        });
        return;
      }
      if (body.provider !== authorizedProvider) {
        sendJson(response, 400, {
          error: "Callback provider does not match the authorization request",
        });
        return;
      }
      const classified = classifyUpstreamBaseUrl(
        deploymentManaged?.baseUrl ?? OPENROUTER_DEFAULT_BASE_URL,
      );
      if (!classified) {
        sendJson(response, 400, { error: "Base URL must be an HTTPS origin without credentials" });
        return;
      }
      if (rejectUnapprovedSelfHosted(classified, response)) return;
      const connectionId = newConnectionId();
      connections.set(connectionId, {
        // The development gateway cannot exchange a real authorization code, so
        // the upstream credential is the deployment-managed key when present.
        apiKey: deploymentManaged?.apiKey ?? null,
        provider: authorizedProvider,
        authMode: "oauth",
        ...classified,
        createdAt: now().toISOString(),
      });
      sendJson(
        response,
        200,
        connectionResponse(connectionId, authorizedProvider, "oauth", classified),
      );
    }

    async function handleDeployment(request, response) {
      if (!isJsonContentType(request.headers)) {
        sendJson(response, 415, { error: "Content-Type must be application/json" });
        return;
      }
      const body = await readJsonBody(request);
      if (!isRemoteProvider(body?.provider)) {
        sendJson(response, 400, {
          error: "Unsupported provider for a deployment-managed connection",
        });
        return;
      }
      if (!hasUsableCredential(deploymentManaged)) {
        sendJson(response, 503, { error: "Deployment-managed provider is not configured" });
        return;
      }
      const classified = classifyUpstreamBaseUrl(
        deploymentManaged.baseUrl ?? OPENROUTER_DEFAULT_BASE_URL,
      );
      if (!classified) {
        sendJson(response, 400, { error: "Base URL must be an HTTPS origin without credentials" });
        return;
      }
      if (rejectUnapprovedSelfHosted(classified, response)) return;
      const connectionId = newConnectionId();
      connections.set(connectionId, {
        apiKey: deploymentManaged.apiKey,
        provider: body.provider,
        authMode: "deploymentManaged",
        ...classified,
        createdAt: now().toISOString(),
      });
      sendJson(
        response,
        200,
        connectionResponse(connectionId, body.provider, "deploymentManaged", classified),
      );
    }

    async function handleTest(connectionId, response) {
      const connection = connections.get(connectionId);
      if (!connection) {
        sendJson(response, 404, { error: "Unknown connection" });
        return;
      }
      if (!hasUsableCredential(connection)) {
        // A reachable gateway with an unusable credential is a failed test, not
        // a transport error: the client renders `ok: false` as a message.
        sendJson(response, 200, {
          ok: false,
          detail: "This connection has no usable credential in the development gateway.",
        });
        return;
      }
      const started = Date.now();
      try {
        const upstream = await fetchImpl(`${connection.baseUrl}/models`, {
          method: "GET",
          headers: {
            Authorization: `Bearer ${connection.apiKey}`,
            "HTTP-Referer": "https://github.com/Gekko47/ToneForge",
            "X-Title": "ToneForge",
          },
        });
        const latencyMs = Date.now() - started;
        if (upstream.ok) {
          sendJson(response, 200, { ok: true, latencyMs, detail: "Connection is reachable." });
          return;
        }
        sendJson(response, 200, {
          ok: false,
          latencyMs,
          detail: `The provider refused the probe with status ${upstream.status}.`,
        });
      } catch {
        sendJson(response, 200, {
          ok: false,
          detail: "Could not reach the provider from the development gateway.",
        });
      }
    }

    async function handleModels(connectionId, response) {
      const connection = connections.get(connectionId);
      if (!connection) {
        sendJson(response, 404, { error: "Unknown connection" });
        return;
      }
      if (!hasUsableCredential(connection)) {
        sendJson(response, 502, { error: "Connection has no usable credential" });
        return;
      }
      const upstream = await fetchImpl(`${connection.baseUrl}/models`, {
        method: "GET",
        headers: {
          Authorization: `Bearer ${connection.apiKey}`,
          // OpenRouter attributes requests to a site; the add-in does not need
          // to identify itself beyond that.
          "HTTP-Referer": "https://github.com/Gekko47/ToneForge",
          "X-Title": "ToneForge",
        },
      });
      if (!upstream.ok) {
        sendJson(response, upstream.status, { error: "Model list request failed" });
        return;
      }
      const payload = await upstream.json();
      // The response matches the client's catalog contract, not OpenRouter's:
      // the browser validates `models` and would reject a `data` list outright.
      // Normalization happens here rather than in the browser so a raw
      // provider payload never reaches the add-in.
      const models = Array.isArray(payload?.data)
        ? payload.data.map((raw) => normalizeModelEntry(raw)).filter((entry) => entry !== null)
        : [];
      sendJson(response, 200, {
        connectionId,
        fetchedAt: now().toISOString(),
        models,
      });
    }

    async function handleChatCompletions(connectionId, request, response) {
      const connection = connections.get(connectionId);
      if (!connection) {
        sendJson(response, 404, { error: "Unknown connection" });
        return;
      }
      if (!hasUsableCredential(connection)) {
        sendJson(response, 502, { error: "Connection has no usable credential" });
        return;
      }
      if (!isJsonContentType(request.headers)) {
        sendJson(response, 415, { error: "Content-Type must be application/json" });
        return;
      }
      const body = await readJsonBody(request);
      const payload = validateChatPayload(body);
      if (!payload.valid) {
        sendJson(response, 400, { error: payload.reason });
        return;
      }
      /*
       * Time the upstream hop, and bound it.
       *
       * This buffers the whole provider answer before writing a single header back,
       * so a client waiting on *this* response learns nothing until upstream
       * finishes — which made a stalled provider look like a client-side timeout,
       * with no evidence on either side.
       */
      const endpoint = `${connection.baseUrl}/chat/completions`;
      const startedAt = Date.now();
      // Logged *before* the call, not only after. The first question about a review
      // that never returns is whether the gateway reached the provider at all, and a
      // line written only on completion cannot answer it. The endpoint, the model and
      // the two request options a slow completion turns on are named; the key never is.
      //
      // `maxTokens` and `stream` are logged because both can only be checked here: the
      // response is one body either way, so a cap that was not applied looks identical
      // to a cap the provider ignored.
      console.warn(
        `[toneforge-gateway] chat/completions ${connectionId} -> ${safeEndpoint(endpoint)} ` +
          `model=${String(body.model)} requestBytes=${JSON.stringify(body).length} ` +
          `maxTokens=${body.max_tokens === undefined ? "absent" : String(body.max_tokens)} ` +
          `stream=${body.stream === true ? "true" : "false"}`,
      );
      let clientLeftAt = null;
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), upstreamTimeoutMs);
      /*
       * The client closing is recorded, not acted on.
       *
       * Aborting upstream here would hide the very thing being diagnosed: whether the
       * provider ever answers. The add-in caps its own wait at ~30s, so aborting on
       * its close guarantees the true upstream duration is never observed. The timeout
       * above still bounds the work; one development request outliving a cancelled
       * review by up to `upstreamTimeoutMs` is the deliberate trade.
       */
      const onClientClose = () => {
        clientLeftAt = Date.now();
      };
      response.on?.("close", onClientClose);
      response.on?.("error", () => {});
      try {
        const upstream = await fetchImpl(endpoint, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${connection.apiKey}`,
            "HTTP-Referer": "https://github.com/Gekko47/ToneForge",
            "X-Title": "ToneForge",
          },
          body: JSON.stringify(body),
          signal: controller.signal,
        });
        const headersAt = Date.now();
        const buffer = Buffer.from(await upstream.arrayBuffer());
        const bodyDoneAt = Date.now();
        console.warn(
          `[toneforge-gateway] chat/completions ${connectionId} upstream=${upstream.status} ` +
            `headersMs=${headersAt - startedAt} bodyMs=${bodyDoneAt - headersAt} bytes=${buffer.length}` +
            (clientLeftAt === null ? "" : ` clientLeftAfterMs=${clientLeftAt - startedAt}`),
        );
        // A client that already gave up leaves nothing to write to. The timings above
        // are still the answer, so the write is skipped rather than forced.
        if (response.writableEnded || response.destroyed) return;
        response.statusCode = upstream.status;
        response.setHeader(
          "Content-Type",
          upstream.headers.get("content-type") ?? "application/json",
        );
        response.end(buffer);
      } catch (error) {
        const elapsedMs = Date.now() - startedAt;
        console.error(
          `[toneforge-gateway] chat/completions ${connectionId} failed after ${elapsedMs}ms: ` +
            `${error?.name ?? "Error"}`,
        );
        // 504 rather than a hang: this is the backstop firing, so the client gets a
        // definitive answer instead of a connection that outlives its own timeout.
        sendJson(response, 504, { error: "The provider did not answer in time" });
      } finally {
        clearTimeout(timer);
        response.off?.("close", onClientClose);
      }
    }
  };
}

/**
 * A provider endpoint for a log line.
 *
 * The origin and path, never a query, a fragment or a credential: the base URL is
 * policy-validated on the way in, and this is belt-and-braces so a log line cannot
 * become a place a secret appears.
 */
function safeEndpoint(value) {
  try {
    const url = new URL(value);
    return `${url.origin}${url.pathname}`;
  } catch {
    return "(unparseable endpoint)";
  }
}

function isJsonContentType(headers) {
  const value = String(headers?.["content-type"] ?? "")
    .split(";", 1)[0]
    .trim();
  return value.toLowerCase() === "application/json";
}

/** Providers the development gateway can issue a remote connection for. */
const REMOTE_PROVIDERS = new Set(["openai", "anthropic", "openrouter"]);

function isRemoteProvider(value) {
  return typeof value === "string" && REMOTE_PROVIDERS.has(value);
}

/** Whether a stored connection carries a credential the gateway can forward. */
function hasUsableCredential(connection) {
  return typeof connection?.apiKey === "string" && connection.apiKey.length > 0;
}

/** Reuse the bounded chat-completion schema shape the existing broker enforces. */
export function validateChatPayload(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { valid: false, reason: "Request body must be a JSON object" };
  }
  if (typeof body.model !== "string" || body.model.trim().length === 0 || body.model.length > 200) {
    return {
      valid: false,
      reason: "Request model must be a non-empty string of at most 200 characters",
    };
  }
  if (!Array.isArray(body.messages) || body.messages.length === 0 || body.messages.length > 100) {
    return { valid: false, reason: "Request messages must contain between 1 and 100 items" };
  }
  for (const message of body.messages) {
    if (
      !message ||
      typeof message !== "object" ||
      Array.isArray(message) ||
      typeof message.role !== "string" ||
      !["system", "user", "assistant", "tool"].includes(message.role) ||
      typeof message.content !== "string" ||
      message.content.length > 100_000
    ) {
      return { valid: false, reason: "Each request message has an invalid role or content" };
    }
  }
  return { valid: true };
}

export { MAX_BROKER_BODY_BYTES, timingSafeEqual };
