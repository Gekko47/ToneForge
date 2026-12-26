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
import { ChatCompletionsResponseSchema, invalidProviderResponse } from "./providerResponses";
import type { LlmRequest, LlmResponse } from "./LlmProvider";
import { stoppedAtLimit } from "./truncation";
import {
  ProviderConnectionSchema,
  type ProviderConnection,
} from "../../core/domain/ProviderConnection";

export type OpenAiAdapterOptions = GatewayAdapterOptions;

export class OpenAiAdapter extends GatewayRoutedAdapter {
  readonly name = "openai";

  constructor(opts: OpenAiAdapterOptions) {
    super(opts);
  }

  protected buildRequestBody(request: LlmRequest): unknown {
    const model = this.connection.selectedModel;
    return {
      ...(model ? { model } : {}),
      messages: [
        ...(request.systemPrompt ? [{ role: "system", content: request.systemPrompt }] : []),
        { role: "user", content: request.prompt },
      ],
      temperature: request.temperature ?? 0.3,
      ...(request.maxTokens !== undefined ? { max_tokens: request.maxTokens } : {}),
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
    return {
      text: json.choices[0]?.message.content ?? "",
      model: json.model ?? this.connection.selectedModel ?? "unknown",
      usage,
      ...(stoppedAtLimit(json.choices[0]?.finish_reason) ? { truncated: true } : {}),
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
    authMode: "deploymentManaged",
    status: "connected",
    ...overrides,
  });
}
