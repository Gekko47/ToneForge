import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import type * as CapabilityProbeModule from "../../src/word/capabilityProbe";
import type { LlmProvider, LlmRequest, LlmResponse } from "../../src/ai/providers/LlmProvider";
import Home from "../../src/taskpane/pages/Home";
import type { HomeState } from "../../src/taskpane/pages/homeState";
import WorkspaceRoute from "../../src/taskpane/workspace/WorkspaceRoute";
import { WorkspaceStoreProvider } from "../../src/taskpane/workspace/WorkspaceStoreProvider";
import { AnnouncementProvider } from "../../src/taskpane/shell/announcementContext";
import { loadState, saveState } from "../../src/core/state/persistence";
import { countUserEvents } from "../helpers/journey";
import {
  createNoProfileDocumentContext,
  NO_PROFILE_WORD_CAPABILITIES,
} from "../fixtures/noProfileDocument";

const mocks = vi.hoisted(() => ({
  getStructuredSnapshot: vi.fn(),
  acquire: vi.fn(),
  probe: vi.fn(),
  provider: null as unknown as LlmProvider | undefined,
  providerConfigured: true,
  providerName: "openrouter",
  modelName: "gpt-test",
}));

vi.mock("../../src/word/documentReader", () => ({
  getStructuredSnapshot: () => mocks.getStructuredSnapshot(),
}));

vi.mock("../../src/word/analysisAcquisition", () => ({
  acquireAnalysisContext: () => mocks.acquire(),
}));

vi.mock("../../src/word/capabilityProbe", async (importOriginal) => {
  const actual = await importOriginal<typeof CapabilityProbeModule>();
  return { ...actual, probeWordCapabilities: () => mocks.probe() };
});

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
  documentId: "doc-fixture",
  capturedAt: "2026-01-01T00:00:00.000Z",
  nodes: [
    { nodeId: "node-0", type: "heading", text: "Programme" },
    { nodeId: "node-1", type: "paragraph", text: "The works were delayed by six weeks." },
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
  const [page, setPage] = React.useState<"home" | "workspace">("home");
  return (
    <AnnouncementProvider>
      <WorkspaceStoreProvider>
        {page === "home" ? (
          <Home
            state={homeState()}
            onNavigate={(destination) => {
              if (destination === "workspace") setPage("workspace");
            }}
          />
        ) : (
          <WorkspaceRoute
            page="workspace"
            hasProfile={false}
            onNavigate={vi.fn()}
            onOpenProfile={vi.fn()}
            onOpenSettings={vi.fn()}
          />
        )}
      </WorkspaceStoreProvider>
    </AnnouncementProvider>
  );
}

describe("J2 — first Substance result", () => {
  beforeEach(() => {
    mocks.getStructuredSnapshot.mockReset();
    mocks.acquire.mockReset();
    mocks.probe.mockReset();
    mocks.getStructuredSnapshot.mockResolvedValue(SNAPSHOT);
    mocks.probe.mockResolvedValue(NO_PROFILE_WORD_CAPABILITIES);
    mocks.acquire.mockResolvedValue(createNoProfileDocumentContext());
    mocks.providerConfigured = true;
    installProvider();
  });

  it("reaches a result in at most four actions the first time", async () => {
    installConsent(false);
    const complete = installProvider();
    const counter = countUserEvents();
    render(<JourneyHost />);

    await counter.user.click(screen.getByRole("button", { name: "Review document" }));
    expect(complete).not.toHaveBeenCalled();

    await counter.user.click(
      await screen.findByRole("button", { name: "Add Tone and Substance ›" }),
    );
    await counter.user.click(screen.getByRole("button", { name: "Allow Substance" }));
    const send = await screen.findByRole("button", { name: /Send [\d,]+ words and review/ });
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

    await counter.user.click(screen.getByRole("button", { name: "Review document" }));
    const send = await screen.findByRole("button", { name: /Send [\d,]+ words and review/ });
    expect(complete).not.toHaveBeenCalled();

    await counter.user.click(send);
    await waitFor(() => expect(complete).toHaveBeenCalled());
    expect(counter.count).toBeLessThanOrEqual(2);
  });
});
