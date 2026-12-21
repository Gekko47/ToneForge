import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import type { LlmProvider, LlmRequest, LlmResponse } from "../../src/ai/providers/LlmProvider";
import Home from "../../src/taskpane/pages/Home";
import ConsistencyReview from "../../src/taskpane/pages/ConsistencyReview";
import type { HomeState } from "../../src/taskpane/pages/homeState";
import type { ConsistencyReport } from "../../src/analysis/consistency";
import { AnnouncementProvider } from "../../src/taskpane/shell/announcementContext";
import { loadState, saveState } from "../../src/core/state/persistence";
import { countUserEvents } from "../helpers/journey";

const mocks = vi.hoisted(() => ({
  getStructuredSnapshot: vi.fn(),
  provider: null as unknown as LlmProvider | undefined,
  providerConfigured: true,
  providerName: "openrouter",
  modelName: "gpt-test",
}));

vi.mock("../../src/word/documentReader", () => ({
  getStructuredSnapshot: () => mocks.getStructuredSnapshot(),
}));

vi.mock("../../src/taskpane/settings/providerComposition", () => ({
  generalProviderFromState: () => mocks.provider,
  decisionProviderFromState: () => undefined,
  generalModelFromState: () => mocks.modelName,
  decisionModelFromState: () => undefined,
  generalProviderNameFromState: () => mocks.providerName,
  isGeneralRoleConfigured: () => mocks.providerConfigured,
}));

const SNAPSHOT = {
  contentHash: "hash-j2",
  nodes: [
    { type: "heading", text: "Programme" },
    { type: "paragraph", text: "The works were delayed by six weeks." },
  ],
};

function homeState(): HomeState {
  return {
    setup: { items: [], complete: true, blocksScanning: false },
    deterministic: null,
    semantic: null,
    consistency: null,
    activeDeterministicProfile: null,
    activeSemanticProfile: null,
  };
}

function installConsent(consent: boolean): void {
  const current = loadState();
  saveState({
    ...current,
    settings: {
      ...current.settings,
      consistencyReviewConsent: consent,
      aiConsentRecord: {},
    },
  });
}

function installProvider(): ReturnType<typeof vi.fn> {
  const complete = vi.fn(async (_request: LlmRequest): Promise<LlmResponse> => ({
    text: JSON.stringify({ claims: [] }),
    model: "spy-model",
  }));
  mocks.provider = { name: "spy", complete };
  return complete;
}

function JourneyHost(): React.ReactNode {
  const [page, setPage] = React.useState<"home" | "consistency">("home");
  const [result, setResult] = React.useState<ConsistencyReport | null>(null);
  return (
    <AnnouncementProvider>
      {page === "home" ? (
        <Home
          state={homeState()}
          onNavigate={(destination) => {
            if (destination === "consistency") setPage("consistency");
          }}
        />
      ) : (
        <ConsistencyReview
          onBack={() => setPage("home")}
          onOpenSettings={vi.fn()}
          result={result}
          onResult={setResult}
        />
      )}
    </AnnouncementProvider>
  );
}

describe("J2 — first Substance result", () => {
  beforeEach(() => {
    mocks.getStructuredSnapshot.mockReset();
    mocks.getStructuredSnapshot.mockResolvedValue(SNAPSHOT);
    mocks.providerConfigured = true;
    installProvider();
  });

  it("reaches a result in at most four actions the first time", async () => {
    installConsent(false);
    const complete = installProvider();
    const counter = countUserEvents();
    render(<JourneyHost />);

    await counter.user.click(
      within(screen.getByLabelText("Substance")).getByRole("button", {
        name: "Run Substance check",
      }),
    );
    expect(complete).not.toHaveBeenCalled();
    expect(screen.getByRole("switch", { name: "Allow" })).toBeInTheDocument();

    await counter.user.click(screen.getByRole("switch", { name: "Allow" }));
    const send = await screen.findByRole("button", { name: /Send \d+ words and review/ });
    expect(complete).not.toHaveBeenCalled();

    await counter.user.click(send);
    await waitFor(() => expect(complete).toHaveBeenCalled());
    expect(counter.count).toBeLessThanOrEqual(4);
  });

  it("reaches a result in at most two actions afterwards", async () => {
    installConsent(true);
    const complete = installProvider();
    const counter = countUserEvents();
    render(<JourneyHost />);

    await counter.user.click(
      within(screen.getByLabelText("Substance")).getByRole("button", {
        name: "Run Substance check",
      }),
    );
    const send = await screen.findByRole("button", { name: /Send \d+ words and review/ });
    expect(complete).not.toHaveBeenCalled();

    await counter.user.click(send);
    await waitFor(() => expect(complete).toHaveBeenCalled());
    expect(counter.count).toBeLessThanOrEqual(2);
  });
});
