/** Which model reads Tone, and which models are named before Substance is sent. */
import { describe, expect, it, vi } from "vitest";

vi.mock("../../../../src/core/config/env", () => ({
  env: {
    OPENAI_TIMEOUT_MS: 30000,
    OPENAI_MAX_RETRIES: 2,
    LLM_BROKER_URL: "https://localhost:3000",
  },
}));

import { LlmRoleBindingSchema } from "../../../../src/core/domain/LlmRole";
import { ProviderConnectionSchema } from "../../../../src/core/domain/ProviderConnection";
import type { PersistedState } from "../../../../src/core/state/persistence";
import {
  substanceModelsFromState,
  toneProviderFromState,
  toneRoleFromState,
} from "../../../../src/taskpane/settings/toneRole";

const connection = (connectionId: string, status = "connected") =>
  ProviderConnectionSchema.parse({
    connectionId,
    provider: "openrouter",
    authMode: "brokerApiKey",
    status,
    baseOrigin: { origin: "https://localhost:3000", classification: "loopbackDevelopment" },
  });

function stateWith(
  second?: { selectedModel: string; modelKind?: "decisions" },
  status?: string,
): PersistedState {
  const bind = (role: string, connectionId: string, rest: object) =>
    LlmRoleBindingSchema.parse({ role, provider: "openrouter", connectionId, ...rest });
  return {
    settings: { llmProvider: "openrouter" },
    providerConnections: { one: connection("one"), two: connection("two", status) },
    llmRoleBindings: {
      general: bind("general", "one", { selectedModel: "maker-g/writer" }),
      ...(second === undefined
        ? {}
        : { consistency_decision: bind("consistency_decision", "two", second) }),
    },
  } as unknown as PersistedState;
}
const DECIDER = { selectedModel: "maker-d/decider", modelKind: "decisions" as const };

describe("the model that reads Tone", () => {
  it("is the decision model when one is connected", () => {
    const state = stateWith(DECIDER);
    expect(toneRoleFromState(state)).toMatchObject({
      role: "consistency_decision",
      model: "maker-d/decider",
      configured: true,
    });
    expect(toneProviderFromState(state)?.answersQuestions).toBe(true);
  });

  it.each([
    ["there is no second model", stateWith()],
    ["the second one writes text", stateWith({ selectedModel: "maker-s/writer" })],
    ["the decision model is signed out", stateWith(DECIDER, "disconnected")],
  ])("is the first model when %s", (_when, state) => {
    expect(toneRoleFromState(state)).toMatchObject({ role: "general", model: "maker-g/writer" });
    expect(toneProviderFromState(state)?.answersQuestions).not.toBe(true);
  });
});

describe("the models named before Substance is sent", () => {
  it("are both of them when there are two", () => {
    expect(substanceModelsFromState(stateWith(DECIDER))).toBe("maker-g/writer and maker-d/decider");
  });

  it("are the one when there is one", () => {
    expect(substanceModelsFromState(stateWith())).toBe("maker-g/writer");
  });
});
