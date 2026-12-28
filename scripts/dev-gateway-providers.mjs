/**
 * How the development gateway talks to each company it can connect to: the
 * address, the headers that carry the key, the model list, and the routes.
 *
 * A route that a company does not have is refused here, before anything is sent.
 */
import {
  hasModel,
  listModels as listOpenRouterModels,
  requestHeaders as openRouterHeaders,
  validateChatPayload,
  validateDecisionsPayload,
} from "./dev-gateway-openrouter.mjs";

/** The Claude API version. From this one on, a request with a temperature is refused. */
const ANTHROPIC_VERSION = "2026-10-21";

const CHAT = { path: "chat/completions", validate: validateChatPayload };

const text = (value) => (typeof value === "string" ? value.trim() : "");

/** Read a `{ data: [...] }` list, or give back the status that refused it. */
async function readList(fetchImpl, connection, headers, query = "") {
  const response = await fetchImpl(`${connection.baseUrl}/models${query}`, {
    method: "GET",
    headers,
  });
  if (!response.ok) return { status: response.status };
  const payload = await response.json();
  return { status: 200, payload, data: Array.isArray(payload?.data) ? payload.data : [] };
}

const openAiHeaders = (connection) => ({ Authorization: `Bearer ${connection.apiKey}` });

/** OpenAI lists every model it has, and says only its name. These cannot hold a conversation. */
const NOT_A_CHAT_MODEL =
  /embedding|tts|whisper|transcribe|dall-e|image|sora|audio|realtime|moderation|babbage|davinci|instruct|search|computer-use/i;

async function listOpenAiModels(fetchImpl, connection) {
  const { status, data } = await readList(fetchImpl, connection, openAiHeaders(connection));
  if (data === undefined) return { status };
  const models = data
    .filter((raw) => text(raw?.id) !== "" && !NOT_A_CHAT_MODEL.test(raw.id))
    .map((raw) => ({
      id: text(raw.id),
      displayName: text(raw.id),
      deprecated: text(raw.shutdown_date) !== "",
    }));
  return { status: 200, models };
}

const anthropicHeaders = (connection) => ({
  "x-api-key": connection.apiKey,
  "anthropic-version": ANTHROPIC_VERSION,
});

async function listAnthropicModels(fetchImpl, connection) {
  const { status, data } = await readList(
    fetchImpl,
    connection,
    anthropicHeaders(connection),
    // The most one page can hold, which is many times what is offered.
    "?limit=1000",
  );
  if (data === undefined) return { status };
  const models = data
    .filter((raw) => text(raw?.id) !== "")
    .map((raw) => ({
      id: text(raw.id),
      displayName: text(raw.display_name) || text(raw.id),
      contextWindow: Number.isInteger(raw.max_input_tokens) ? raw.max_input_tokens : null,
    }));
  return { status: 200, models };
}

/** A Claude request: one or more messages, and always a limit on the reply. */
export function validateMessagesPayload(body) {
  const chat = validateChatPayload(body);
  if (!chat.valid) return chat;
  if (body.messages.some((message) => !["user", "assistant"].includes(message.role))) {
    return { valid: false, reason: "Each request message has an invalid role or content" };
  }
  if (!Number.isInteger(body.max_tokens) || body.max_tokens < 1) {
    return { valid: false, reason: "Request max_tokens must be a whole number above zero" };
  }
  if (
    body.system !== undefined &&
    (typeof body.system !== "string" || body.system.length > 100_000)
  ) {
    return { valid: false, reason: "Request system must be text of at most 100000 characters" };
  }
  return { valid: hasModel(body) };
}

const PROVIDERS = {
  openrouter: {
    baseUrl: "https://openrouter.ai/api/v1",
    headers: openRouterHeaders,
    listModels: listOpenRouterModels,
    routes: {
      "chat/completions": CHAT,
      decisions: { path: "decisions", validate: validateDecisionsPayload },
    },
  },
  openai: {
    baseUrl: "https://api.openai.com/v1",
    headers: openAiHeaders,
    listModels: listOpenAiModels,
    routes: { "chat/completions": CHAT },
  },
  anthropic: {
    baseUrl: "https://api.anthropic.com/v1",
    headers: anthropicHeaders,
    listModels: listAnthropicModels,
    routes: { messages: { path: "messages", validate: validateMessagesPayload } },
  },
};

export function isRemoteProvider(value) {
  return typeof value === "string" && Object.hasOwn(PROVIDERS, value);
}

/** A stored connection with no company named is an OpenRouter one. */
export function providerOf(connection) {
  return isRemoteProvider(connection?.provider)
    ? PROVIDERS[connection.provider]
    : PROVIDERS.openrouter;
}

/** Loopback origins are permitted so a locally proxied service can be tested. */
export function isLoopbackHostname(hostname) {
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
 * A syntactically valid URL is not trusted. A company's own origin is allowed for
 * its own keys only; any other origin is classified as a self-hosted endpoint the
 * caller must explicitly approve, and a plaintext or credential-bearing URL is
 * refused outright.
 */
export function classifyUpstreamBaseUrl(value, provider = "openrouter") {
  let url;
  try {
    url = new URL(String(value ?? "").trim());
  } catch {
    return null;
  }
  if (url.protocol !== "https:") return null;
  if (url.username !== "" || url.password !== "" || url.hash !== "") return null;

  const { origin } = url;
  const normalized = `${origin}${url.pathname.replace(/\/$/, "")}`;
  if (origin === new URL(providerOf({ provider }).baseUrl).origin) {
    return { baseUrl: normalized, classification: "deploymentDefault" };
  }
  if (isLoopbackHostname(url.hostname)) {
    return { baseUrl: normalized, classification: "loopbackDevelopment" };
  }
  // Some other HTTPS origin. It is permitted only when the caller declares it
  // an approved self-hosted endpoint; the browser never chooses silently.
  return { baseUrl: normalized, classification: "userApprovedSelfHosted" };
}
