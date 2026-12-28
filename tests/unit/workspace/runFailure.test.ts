import { describe, expect, it } from "vitest";
import { LlmError } from "@/ai/providers/LlmProvider";
import { declinedByProvider, invalidProviderResponse } from "@/ai/providers/providerResponses";
import { runFailure } from "@/taskpane/workspace/runFailure";

const http = (status: number) =>
  new LlmError(`openrouter gateway HTTP ${status}: x`, "openrouter", status >= 429, status);

describe("why a run failed", () => {
  it.each([
    [http(401), "OpenRouter refused the connection. Check it in Settings, AI."],
    [http(402), "there is no credit left with OpenRouter. Add some, then try again."],
    [http(429), "OpenRouter is busy. Try again in a minute."],
    [http(502), "OpenRouter did not finish its answer. Try again."],
    [invalidProviderResponse("openai"), "OpenAI did not finish its answer. Try again."],
    [declinedByProvider("anthropic"), "Claude declined to read this text."],
    [
      new LlmError("openrouter network error", "openrouter", true),
      "OpenRouter did not answer in time. Try again.",
    ],
    [new LlmError("Choose a general model.", "openrouter", false), "Choose a general model."],
    [new Error("The document changed."), "The document changed."],
  ])("%s", (error, text) => {
    expect(runFailure(error)).toBe(text);
  });
});
