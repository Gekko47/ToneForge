/**
 * Whether a reply was cut off before it was finished.
 *
 * Three signs, in order of trust: the provider said it stopped at its output
 * limit, the reply used the whole budget it was given, or its JSON never closes.
 */
import type { LlmResponse } from "./LlmProvider";

/** Read a provider's own stop reason: `length` (OpenAI shape) or `max_tokens` (Anthropic). */
export function stoppedAtLimit(reason: unknown): boolean {
  return reason === "length" || reason === "max_tokens";
}

/** Whether the first JSON value in the text is left open at the end. */
function endsInsideJson(text: string): boolean {
  const start = text.search(/[{[]/);
  if (start === -1) return false;
  let depth = 0;
  let inString = false;
  let escaped = false;
  return ![...text.slice(start)].some((character) => {
    if (inString) {
      if (escaped) escaped = false;
      else if (character === "\\") escaped = true;
      else if (character === '"') inString = false;
      return false;
    }
    if (character === '"') inString = true;
    else if (character === "{" || character === "[") depth += 1;
    else if (character === "}" || character === "]") depth -= 1;
    return depth === 0;
  });
}

/**
 * The least a reply is allowed when the model thinks first.
 *
 * Its thinking counts against the same limit, so a caller's figure, which is for the
 * answer alone, would stop the reply before the answer began.
 */
export const ROOM_TO_THINK = 16_000;

export function looksTruncated(response: LlmResponse, maxTokens?: number): boolean {
  if (response.truncated === true) return true;
  // Told that it finished, only an answer left open can say otherwise.
  if (
    response.truncated === undefined &&
    maxTokens !== undefined &&
    (response.usage?.outputTokens ?? 0) >= maxTokens
  )
    return true;
  return endsInsideJson(response.text);
}
