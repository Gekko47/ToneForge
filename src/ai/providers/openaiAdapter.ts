/**
 * OpenAI adapter (Phase 4), gateway-routed.
 *
 * The previous implementation accepted a browser-supplied `apiKey` and set an
 * `Authorization` header itself. That mode is removed: a credential in the
 * browser bundle is a credential in every user's browser, and its existence
 * created a standing risk of accidental reintroduction. The production
 * credential now lives in the gateway, and this adapter sends an opaque
 * connection reference instead.
 *
 * Requests are OpenAI chat-completions shaped; the gateway performs the
 * provider-native call and returns a normalized response.
 */

import { GatewayRoutedAdapter, type GatewayAdapterOptions } from "./gatewayAdapter";
import {
  ChatCompletionsResponseSchema,
  declinedByProvider,
  invalidProviderResponse,
} from "./providerResponses";
import type { LlmRequest, LlmResponse } from "./LlmProvider";
import { ROOM_TO_THINK, stoppedAtLimit } from "./truncation";
import {
  ProviderConnectionSchema,
  type ProviderConnection,
} from "../../core/domain/ProviderConnection";

/** The older models, which do not think first. Only these accept a chosen temperature. */
const ANSWERS_AT_ONCE = /^(ft:)?gpt-[34]/i;

export type OpenAiAdapterOptions = GatewayAdapterOptions;

export class OpenAiAdapter extends GatewayRoutedAdapter {
  readonly name = "openai";

  constructor(opts: OpenAiAdapterOptions) {
    super(opts);
  }

  protected buildRequestBody(request: LlmRequest): unknown {
    const model = this.connection.selectedModel;
    const answersAtOnce = ANSWERS_AT_ONCE.test(model ?? "");
    const limit = request.maxTokens;
    // OpenAI refuses this unless the messages themselves ask for JSON.
    const asksForJson = /json/i.test(`${request.systemPrompt ?? ""}${request.prompt}`);
    return {
      ...(model ? { model } : {}),
      messages: [
        ...(request.systemPrompt ? [{ role: "system", content: request.systemPrompt }] : []),
        { role: "user", content: request.prompt },
      ],
      // Not kept by OpenAI for later retrieval.
      store: false,
      ...(answersAtOnce ? { temperature: request.temperature ?? 0.3 } : {}),
      ...(limit === undefined
        ? {}
        : { max_completion_tokens: answersAtOnce ? limit : Math.max(limit, ROOM_TO_THINK) }),
      ...(request.jsonObject === true && asksForJson
        ? { response_format: { type: "json_object" } }
        : {}),
    };
  }

  protected parseResponse(payload: unknown): LlmResponse {
    const parsed = ChatCompletionsResponseSchema.safeParse(payload);
    if (!parsed.success) throw invalidProviderResponse(this.name);
    const json = parsed.data;
    const usage: LlmResponse["usage"] = {};
    if (json.usage?.prompt_tokens !== undefined) usage.inputTokens = json.usage.prompt_tokens;
    if (json.usage?.completion_tokens !== undefined) {
      usage.outputTokens = json.usage.completion_tokens;
    }
    const reason = json.choices[0]?.finish_reason;
    if (reason === "content_filter") throw declinedByProvider(this.name);
    return {
      text: json.choices[0]?.message.content ?? "",
      model: json.model ?? this.connection.selectedModel ?? "unknown",
      usage,
      ...(typeof reason === "string" ? { truncated: stoppedAtLimit(reason) } : {}),
    };
  }
}

/** Build an OpenAI connection record for a gateway-issued reference. */
export function createOpenAiConnection(
  connectionId: string,
  overrides: Partial<Record<string, unknown>> = {},
): ProviderConnection {
  return ProviderConnectionSchema.parse({
    connectionId,
    provider: "openai",
    authMode: "brokerApiKey",
    status: "connected",
    ...overrides,
  });
}
