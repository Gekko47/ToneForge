import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const envMock = vi.hoisted(() => ({
  LLM_BROKER_URL: "https://localhost:3000" as string | undefined,
  OPENAI_TIMEOUT_MS: 30000,
  OPENAI_MAX_RETRIES: 2,
}));

vi.mock("../../../../src/core/config/env", () => ({ env: envMock }));

import { ProviderConnectionSchema } from "../../../../src/core/domain/ProviderConnection";
import { LlmRoleBindingsSchema } from "../../../../src/core/domain/LlmRole";
import type { PersistedState } from "../../../../src/core/state/persistence";
import { buildRoleConnectionViews } from "../../../../src/taskpane/settings/llmSettingsModel";
import { generalProviderNameFromState } from "../../../../src/taskpane/settings/providerComposition";

const CONNECTION_ID = "conn-openrouter";

function connected(overrides: Record<string, unknown> = {}) {
  return ProviderConnectionSchema.parse({
    connectionId: CONNECTION_ID,
    provider: "openrouter",
    authMode: "brokerApiKey",
    status: "connected",
    ...overrides,
  });
}

function stateWith(connection: unknown, settings: Record<string, unknown> = {}): PersistedState {
  const bindings = LlmRoleBindingsSchema.parse({
    general: { role: "general", provider: "openrouter", connectionId: CONNECTION_ID },
  });
  return {
    settings: {
      llmProvider: "mock",
      openAiCredentialMode: "broker",
      semanticOptIn: false,
      consistencyReviewConsent: false,
      ...settings,
    },
    llmRoleBindings: bindings,
    providerConnections: { [CONNECTION_ID]: connection },
  } as unknown as PersistedState;
}

function generalConfigured(state: PersistedState): boolean {
  return (
    buildRoleConnectionViews(state).find((view) => view.role === "general")?.configured ?? false
  );
}

describe("effective role connection views", () => {
  beforeEach(() => {
    envMock.LLM_BROKER_URL = "https://localhost:3000";
  });

  afterEach(() => {
    envMock.LLM_BROKER_URL = "https://localhost:3000";
  });

  it("reports a connected, usable role as configured", () => {
    expect(generalConfigured(stateWith(connected()))).toBe(true);
  });

  it("does not claim configured for a policy-rejected connection", () => {
    const rejected = connected({
      baseOrigin: { origin: "https://evil.example", classification: "policyRejected" },
    });
    expect(generalConfigured(stateWith(rejected))).toBe(false);
  });

  it("does not claim configured for a disconnected connection", () => {
    expect(generalConfigured(stateWith(connected({ status: "disconnected" })))).toBe(false);
  });

  it("does not claim configured for an invalid persisted connection", () => {
    expect(
      generalConfigured(stateWith({ connectionId: CONNECTION_ID, provider: "openrouter" })),
    ).toBe(false);
  });

  it("does not claim configured when no gateway origin is available", () => {
    envMock.LLM_BROKER_URL = undefined;
    expect(generalConfigured(stateWith(connected(), { openAiBaseUrl: "" }))).toBe(false);
  });

  it("uses the stored loopback base URL fallback that provider composition uses", () => {
    envMock.LLM_BROKER_URL = undefined;
    expect(
      generalConfigured(stateWith(connected(), { openAiBaseUrl: "http://127.0.0.1:8787" })),
    ).toBe(true);
  });

  it("names the effective general provider only when the runtime will use it", () => {
    expect(generalProviderNameFromState(stateWith(connected()))).toBe("openrouter");
  });

  it("reports mock when the general binding is refused by policy", () => {
    const rejected = connected({
      baseOrigin: { origin: "https://evil.example", classification: "policyRejected" },
    });
    expect(generalProviderNameFromState(stateWith(rejected))).toBe("mock");
  });

  it("reports mock when the general binding has no usable gateway origin", () => {
    envMock.LLM_BROKER_URL = undefined;
    expect(generalProviderNameFromState(stateWith(connected(), { openAiBaseUrl: "" }))).toBe(
      "mock",
    );
  });

  it("reports mock for a disconnected general connection", () => {
    expect(generalProviderNameFromState(stateWith(connected({ status: "disconnected" })))).toBe(
      "mock",
    );
  });
});
