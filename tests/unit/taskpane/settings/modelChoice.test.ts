import { describe, expect, it } from "vitest";
import {
  LlmRoleBindingSchema,
  LlmRoleBindingsSchema,
  type LlmRoleBinding,
} from "../../../../src/core/domain/LlmRole";
import { loadState, saveState } from "../../../../src/core/state/persistence";
import { createOpenRouterConnection } from "../../../../src/ai/providers/openRouterAdapter";
import { withModel, withModelHost } from "../../../../src/taskpane/settings/llmRoles";
import { createRegistryForRole } from "../../../../src/taskpane/settings/providerComposition";

const SECOND: LlmRoleBinding = LlmRoleBindingSchema.parse({
  role: "consistency_decision",
  provider: "openrouter",
  connectionId: "or_1",
  selectedModel: "typesafe/jev",
  modelKind: "decisions",
  modelHost: "typesafe/zdr",
});

describe("choosing a model and who runs it", () => {
  it("drops the company and the kind with the model they belong to", () => {
    expect(withModel(SECOND, "openai/gpt")).toEqual({
      role: "consistency_decision",
      provider: "openrouter",
      connectionId: "or_1",
      reuseGeneral: false,
      selectedModel: "openai/gpt",
    });
    expect(withModel(SECOND, " ")).not.toHaveProperty("selectedModel");
  });

  it("keeps the company when the same model is chosen again", () => {
    expect(withModel(SECOND, "typesafe/jev", "decisions")).toEqual(SECOND);
  });

  it("can go back to any company", () => {
    expect(withModelHost(SECOND, undefined)).not.toHaveProperty("modelHost");
    expect(withModelHost(SECOND, "groq").modelHost).toBe("groq");
  });

  it.each(["sk-or-v1-0123456789", "x".repeat(61), "has space", ""])(
    "never saves %j as a company",
    (modelHost) => {
      expect(LlmRoleBindingSchema.safeParse({ ...SECOND, modelHost }).success).toBe(false);
    },
  );

  it("survives a save and reaches the provider", () => {
    const llmRoleBindings = LlmRoleBindingsSchema.parse({ consistency_decision: SECOND });
    const providerConnections = { or_1: createOpenRouterConnection("or_1") };
    saveState({ ...loadState(), llmRoleBindings, providerConnections });
    const saved = loadState();
    expect(saved.llmRoleBindings?.consistency_decision).toEqual(SECOND);
    const registry = createRegistryForRole(
      "consistency_decision",
      { ...saved.settings, openAiBaseUrl: "https://localhost:3000" },
      saved.llmRoleBindings,
      saved.providerConnections,
    );
    expect(registry.activeProvider).toMatchObject({
      answersQuestions: true,
      modelHost: "typesafe/zdr",
    });
  });
});
