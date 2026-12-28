/**
 * What the development gateway knows about OpenRouter's own shapes: its model
 * lists, the companies that run a model, and the two request bodies it accepts.
 *
 * Provider payloads are reduced here, so a raw one never reaches the add-in.
 */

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

/** OpenRouter attributes requests to a site; nothing here identifies the user. */
export function requestHeaders(connection) {
  return {
    Authorization: `Bearer ${connection.apiKey}`,
    "HTTP-Referer": "https://github.com/Gekko47/ToneForge",
    "X-Title": "ToneForge",
  };
}

/**
 * Every model the connection can use, decision models included.
 *
 * OpenRouter leaves decision models out of its ordinary list, so they are asked for
 * apart. Without that second list the first is still worth showing.
 */
export async function listModels(fetchImpl, connection) {
  const ask = (query) =>
    fetchImpl(`${connection.baseUrl}/models${query}`, {
      method: "GET",
      headers: requestHeaders(connection),
    });
  const entries = async (response) => {
    const payload = await response.json();
    return Array.isArray(payload?.data)
      ? payload.data.map((raw) => normalizeModelEntry(raw)).filter((entry) => entry !== null)
      : [];
  };
  const decisionModels = async () => {
    try {
      const response = await ask("?output_modalities=decisions");
      return response.ok ? await entries(response) : [];
    } catch {
      return [];
    }
  };
  const [response, decisions] = await Promise.all([ask(""), decisionModels()]);
  if (!response.ok) return { status: response.status };
  const models = await entries(response);
  const known = new Set(models.map((model) => model.id));
  return { status: 200, models: [...models, ...decisions.filter((model) => !known.has(model.id))] };
}

/** An OpenRouter model id. Checked because it becomes part of a URL. */
const MODEL_ID = /^~?[a-z0-9][a-z0-9._-]*\/[a-z0-9][a-z0-9._:-]*$/i;

/** The companies that run one model, by the short name a request may choose. */
export async function listModelHosts(fetchImpl, connection, model) {
  if (!MODEL_ID.test(model)) return { status: 400 };
  const response = await fetchImpl(`${connection.baseUrl}/models/${model}/endpoints`, {
    method: "GET",
    headers: requestHeaders(connection),
  });
  if (!response.ok) return { status: response.status };
  const payload = await response.json();
  const endpoints = Array.isArray(payload?.data?.endpoints) ? payload.data.endpoints : [];
  const hosts = new Map();
  endpoints.forEach((endpoint) => {
    const id = typeof endpoint?.tag === "string" ? endpoint.tag.trim() : "";
    if (id.length === 0 || hosts.has(id)) return;
    const name = typeof endpoint.provider_name === "string" ? endpoint.provider_name.trim() : "";
    hosts.set(id, { id, name: name.length > 0 ? name : id });
  });
  return { status: 200, hosts: [...hosts.values()] };
}

export const hasModel = (body) =>
  typeof body.model === "string" && body.model.trim().length > 0 && body.model.length <= 200;

/** Reuse the bounded chat-completion schema shape the existing broker enforces. */
export function validateChatPayload(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { valid: false, reason: "Request body must be a JSON object" };
  }
  if (!hasModel(body)) {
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

/** The decisions request: text to judge, and up to 50 typed questions about it. */
export function validateDecisionsPayload(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { valid: false, reason: "Request body must be a JSON object" };
  }
  if (!hasModel(body)) {
    return {
      valid: false,
      reason: "Request model must be a non-empty string of at most 200 characters",
    };
  }
  if (typeof body.state !== "string" || body.state.length === 0 || body.state.length > 100_000) {
    return { valid: false, reason: "Request state must be text of at most 100000 characters" };
  }
  const { questions } = body;
  const entries =
    questions && typeof questions === "object" && !Array.isArray(questions)
      ? Object.values(questions)
      : [];
  if (entries.length === 0 || entries.length > 50) {
    return { valid: false, reason: "Request questions must contain between 1 and 50 items" };
  }
  const known = (question) =>
    ["noul", "choice"].includes(question?.type) && typeof question.instructions === "string";
  if (!entries.every(known)) {
    return { valid: false, reason: "Each request question has an invalid type or instructions" };
  }
  return { valid: true };
}
