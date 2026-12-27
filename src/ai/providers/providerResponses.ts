/**
 * Zod schemas for provider response envelopes.
 *
 * The gateway transports a provider payload to the browser; that payload is
 * untrusted input at this boundary, so it is parsed rather than cast. A
 * malformed envelope is a non-retryable invalid-response failure, not a network
 * fault.
 */

import { z } from "zod";
import { LlmError } from "./LlmProvider";
import { stoppedAtLimit } from "./truncation";

/** OpenAI-compatible chat-completions envelope (OpenAI and OpenRouter). */
export const ChatCompletionsResponseSchema = z.object({
  choices: z.array(
    z
      .object({
        message: z.object({
          content: z.string().nullish(),
        }),
        /** Read for one known value and never a reason to refuse the answer. */
        finish_reason: z.unknown(),
      })
      // A model can spend its whole allowance thinking. That reply was cut off, not malformed.
      .refine(
        ({ message, finish_reason }) =>
          typeof message.content === "string" || stoppedAtLimit(finish_reason),
      ),
  ),
  model: z.string().nullish(),
  usage: z
    .object({
      prompt_tokens: z.number().int().nonnegative().optional(),
      completion_tokens: z.number().int().nonnegative().optional(),
    })
    .nullish(),
});

/** OpenRouter's decisions envelope. Each answer is checked where its question is known. */
export const DecisionsResponseSchema = z.object({
  answers: z.record(z.unknown()),
  model: z.string().nullish(),
  usage: z
    .object({
      input_tokens: z.number().nonnegative().nullish(),
      output_tokens: z.number().nonnegative().nullish(),
    })
    .nullish(),
});

/** Anthropic Messages envelope with a content-block array. */
const AnthropicContentBlockSchema = z
  .object({
    type: z.string().min(1),
    text: z.string().optional(),
  })
  .superRefine((block, ctx) => {
    if (block.type === "text" && block.text === undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "A text content block requires text",
      });
    }
  });

export const AnthropicResponseSchema = z.object({
  content: z.array(AnthropicContentBlockSchema),
  stop_reason: z.unknown(),
  model: z.string().nullish(),
  usage: z
    .object({
      input_tokens: z.number().int().nonnegative().optional(),
      output_tokens: z.number().int().nonnegative().optional(),
    })
    .nullish(),
});

/**
 * A malformed provider envelope after a successful HTTP answer.
 *
 * Status 200 records that the transport succeeded and the content did not, and
 * `retryable: false` keeps the adapter from repeating the same bad request.
 */
export function invalidProviderResponse(provider: string): LlmError {
  return new LlmError(`${provider} returned an invalid response`, provider, false, 200);
}

/** The provider's own safeguards declined the text. Asking again gets the same reply. */
export function declinedByProvider(provider: string): LlmError {
  return new LlmError(`${provider} declined to answer`, provider, false, 200);
}
