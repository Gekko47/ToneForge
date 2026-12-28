/**
 * OpenRouter adapter (Phase 4), gateway-routed.
 *
 * OpenRouter exposes an OpenAI-compatible chat-completions protocol, so this
 * adapter speaks that shape. The difference that matters is not the protocol
 * but the credential: the user supplies an OpenRouter API key once, it goes
 * straight to the gateway, and the add-in retains only the opaque connection
 * reference. The key is never stored, logged, or placed in a URL.
 *
 * The configured base URL is recorded on the connection with its policy
 * classification, and the shared base refuses a `policyRejected` origin, so a
 * syntactically valid but unapproved self-hosted endpoint cannot be used.
 */

import { GatewayRoutedAdapter, type GatewayAdapterOptions } from "./gatewayAdapter";
import {
  ChatCompletionsResponseSchema,
  DecisionsResponseSchema,
  failedPartWay,
  gaveNoText,
  invalidProviderResponse,
} from "./providerResponses";
import { LlmError, type LlmRequest, type LlmResponse } from "./LlmProvider";
import { stoppedAtLimit } from "./truncation";
import {
  ProviderConnectionSchema,
  type ProviderConnection,
} from "../../core/domain/ProviderConnection";

export interface OpenRouterAdapterOptions extends GatewayAdapterOptions {
  /** Set for a decision model, which has its own route and answers only typed questions. */
  modelKind?: "decisions";
  /** The one company allowed to run the model. Without it, OpenRouter chooses, fastest first. */
  modelHost?: string;
}

export class OpenRouterAdapter extends GatewayRoutedAdapter {
  readonly name = "openrouter";

  readonly answersQuestions: boolean;
  protected override readonly route: string;
  private readonly modelHost: string | undefined;

  constructor(opts: OpenRouterAdapterOptions) {
    super(opts);
    this.answersQuestions = opts.modelKind === "decisions";
    this.route = this.answersQuestions ? "decisions" : "chat/completions";
    this.modelHost = opts.modelHost;
  }

  protected buildRequestBody(request: LlmRequest): unknown {
    const model = this.connection.selectedModel;
    // The author chose this company, so a busy one is a failure and never a reason to
    // send the text to another.
    const routing =
      this.modelHost === undefined
        ? // Left to itself it favours the cheapest companies, whose replies often stall.
          { provider: { sort: "throughput" } }
        : { provider: { only: [this.modelHost], allow_fallbacks: false } };
    if (this.answersQuestions) {
      if (request.questions === undefined) {
        throw new LlmError(
          "A decision model answers only set questions. Choose a general model for this.",
          this.name,
          false,
        );
      }
      return {
        ...(model ? { model } : {}),
        state: request.prompt,
        questions: request.questions,
        ...routing,
      };
    }
    return {
      ...(model ? { model } : {}),
      ...routing,
      messages: [
        ...(request.systemPrompt ? [{ role: "system", content: request.systemPrompt }] : []),
        { role: "user", content: request.prompt },
      ],
      temperature: request.temperature ?? 0.3,
      ...(request.maxTokens !== undefined ? { max_tokens: request.maxTokens } : {}),
      // OpenRouter prefers companies that support this, and ignores it when none does.
      ...(request.jsonObject === true ? { response_format: { type: "json_object" } } : {}),
    };
  }

  /** The answers travel as text, so that every reader checks them as it does any reply. */
  private parseDecisions(payload: unknown): LlmResponse {
    const parsed = DecisionsResponseSchema.safeParse(payload);
    if (!parsed.success) throw invalidProviderResponse(this.name);
    const { answers, model, usage } = parsed.data;
    return {
      text: JSON.stringify(answers),
      model: model ?? this.connection.selectedModel ?? "unknown",
      usage: {
        ...(typeof usage?.input_tokens === "number" ? { inputTokens: usage.input_tokens } : {}),
        ...(typeof usage?.output_tokens === "number" ? { outputTokens: usage.output_tokens } : {}),
      },
    };
  }

  protected parseResponse(payload: unknown): LlmResponse {
    const failure = failedPartWay(payload, this.name);
    if (failure !== null) throw failure;
    if (this.answersQuestions) return this.parseDecisions(payload);
    const parsed = ChatCompletionsResponseSchema.safeParse(payload);
    if (!parsed.success) throw invalidProviderResponse(this.name, gaveNoText(payload));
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

/** Build an OpenRouter connection record for a gateway-issued reference. */
export function createOpenRouterConnection(
  connectionId: string,
  overrides: Partial<Record<string, unknown>> = {},
): ProviderConnection {
  return ProviderConnectionSchema.parse({
    connectionId,
    provider: "openrouter",
    authMode: "brokerApiKey",
    status: "connected",
    ...overrides,
  });
}
