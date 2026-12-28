/** Why a Tone or Substance run failed, in plain words with a next step. */
import { LlmError } from "../../ai/providers/LlmProvider";

const COMPANY: Readonly<Record<string, string>> = {
  openrouter: "OpenRouter",
  openai: "OpenAI",
  anthropic: "Claude",
};

export function runFailure(error: unknown): string {
  if (!(error instanceof LlmError)) return error instanceof Error ? error.message : String(error);
  const who = COMPANY[error.provider] ?? "The AI provider";
  const { status } = error;
  if (status === undefined)
    // Without a status, one that may be asked again never answered. The rest say what to do.
    return error.retryable ? `${who} did not answer in time. Try again.` : error.message;
  if (status === 401 || status === 403)
    return `${who} refused the connection. Check it in Settings, AI.`;
  if (status === 402) return `there is no credit left with ${who}. Add some, then try again.`;
  if (status === 429) return `${who} is busy. Try again in a minute.`;
  if (status === 400 || status === 422 || /declined/.test(error.message))
    return `${who} declined to read this text.`;
  return `${who} did not finish its answer. Try again.`;
}
