/** A deterministic provider for tone tests: it reads firmness from the passage. */
import type { LlmRequest } from "../../src/ai/providers/LlmProvider";
import { answerFor, scripted, sent } from "../unit/analysis/tone/model/scripted";

export const FIRM = "unquestionably";

export function scriptedToneProvider(
  extra: (text: string) => Record<string, unknown> = () => ({}),
) {
  return scripted((call: LlmRequest) => {
    if (call.systemPrompt?.startsWith("You check") === true) {
      return JSON.stringify({ results: [{ id: "c1", verdict: "confirmed" }] });
    }
    return answerFor(sent(call), (segment) => ({
      T5: segment.text.includes(FIRM)
        ? { strength: "categorical", c: "high", q: [FIRM] }
        : { strength: "qualified", c: "high", q: [segment.text.slice(0, 40)] },
      ...extra(segment.text),
    }));
  });
}
