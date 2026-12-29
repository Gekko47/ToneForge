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
        finish_reason: z.unknown().optional(),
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
  answers: z.record(z.string(), z.unknown()),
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
  stop_reason: z.unknown().optional(),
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
 * asking again is off unless the adapter knows that it can help.
 */
export function invalidProviderResponse(provider: string, retryable = false): LlmError {
  return new LlmError(`${provider} returned an invalid response`, provider, retryable, 200);
}

const FailedReplySchema = z.object({
  error: z.object({ code: z.unknown().optional() }).passthrough().nullish().catch(null),
  choices: z
    .array(
      z.object({
        error: z.object({ code: z.unknown().optional() }).passthrough().nullish().catch(null),
        finish_reason: z.unknown().optional(),
      }),
    )
    .nullish()
    .catch(null),
});

/** Payment and permission. Every other failure may not happen twice. */
const SETTLED = new Set([401, 402, 403]);

/**
 * A failure reported inside a 200, or null.
 *
 * OpenRouter sends the status before the model answers, so a model that stops part way is
 * reported in the body, sometimes beside half an answer. That is not a finished reply, and
 * asking again usually works. Its own message is left out, because it can quote the text.
 */
export function failedPartWay(payload: unknown, provider: string): LlmError | null {
  const parsed = FailedReplySchema.safeParse(payload);
  if (!parsed.success) return null;
  const { error, choices } = parsed.data;
  const failed = choices?.find(
    (choice) => choice.error != null || choice.finish_reason === "error",
  );
  if (error == null && failed === undefined) return null;
  const code = (error ?? failed?.error)?.code;
  const status = typeof code === "number" ? code : 502;
  return new LlmError(
    `${provider} stopped before it finished the answer`,
    provider,
    !SETTLED.has(status),
    status,
  );
}

const NoTextSchema = z.object({
  choices: z.array(z.object({ message: z.object({ content: z.null().optional() }) })).min(1),
});

/** A sound reply with no text in it. Now and then a model does this, and answers when asked again. */
export const gaveNoText = (payload: unknown): boolean => NoTextSchema.safeParse(payload).success;

/** The provider's own safeguards declined the text. Asking again gets the same reply. */
export function declinedByProvider(provider: string): LlmError {
  return new LlmError(`${provider} declined to answer`, provider, false, 200);
}
