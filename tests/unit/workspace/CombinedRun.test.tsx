// @vitest-environment jsdom
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type * as ConsistencyModule from "../../../src/analysis/consistency";
import { ConsistencyReportSchema } from "../../../src/analysis/consistency";
import type { LlmRequest } from "../../../src/ai/providers/LlmProvider";
import { loadState, saveState } from "../../../src/core/state/persistence";
import { AnnouncementProvider } from "../../../src/taskpane/shell/announcementContext";
import { __resetPersistedStore } from "../../../src/taskpane/state/usePersistedState";
import WorkspaceRoute from "../../../src/taskpane/workspace/WorkspaceRoute";
import { WorkspaceStoreProvider } from "../../../src/taskpane/workspace/WorkspaceStoreProvider";
import {
  createNoProfileDocumentContext,
  NO_PROFILE_WORD_CAPABILITIES,
} from "../../fixtures/noProfileDocument";
import { installPaneHost, removePaneHost } from "../../helpers/paneHost";
import { toneProvider, toneSnapshot } from "./toneLensHarness";

const mocks = vi.hoisted(() => ({
  runConsistencyReview: vi.fn(),
  provider: undefined as unknown,
  connected: true,
}));

vi.mock("../../../src/word/analysisAcquisition", () => ({
  acquireAnalysisContext: async () => createNoProfileDocumentContext(),
}));
vi.mock("../../../src/word/capabilityProbe", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  probeWordCapabilities: async () => NO_PROFILE_WORD_CAPABILITIES,
}));
vi.mock("../../../src/word/documentReader", () => ({
  getStructuredSnapshot: async () => toneSnapshot(),
}));
vi.mock("../../../src/taskpane/settings/providerComposition", () => ({
  generalProviderFromState: () => mocks.provider,
  decisionProviderFromState: () => undefined,
  generalModelFromState: () => "gpt-test",
  decisionModelFromState: () => undefined,
  generalProviderNameFromState: () => "openrouter",
  isGeneralRoleConfigured: () => mocks.connected,
}));
vi.mock("../../../src/analysis/consistency", async (importOriginal) => ({
  ...(await importOriginal<typeof ConsistencyModule>()),
  runConsistencyReview: (...args: unknown[]) => mocks.runConsistencyReview(...args),
}));

const SEND = /Send [\d,]+ words and review/;

function report() {
  return ConsistencyReportSchema.parse({
    revision: "hash-tone",
    issues: [],
    coverage: {
      complete: true,
      statementsConsidered: 2,
      statementsTotal: 2,
      comparisonsMade: 1,
      blockOverflowSkipped: 0,
      adjudicationsUsed: 0,
      adjudicationsAvailable: 0,
      perCheck: {},
      limitations: [],
      modelAdjudicated: 0,
    },
    usedModel: false,
    startedAt: "2026-12-21T10:00:00.000Z",
    finishedAt: "2026-12-21T10:01:00.000Z",
  });
}

function consent(tone: boolean, substance: boolean): void {
  const current = loadState();
  saveState({
    ...current,
    settings: {
      ...current.settings,
      toneReviewConsent: tone,
      consistencyReviewConsent: substance,
      aiConsentRecord: {},
    },
  });
}

let provider: ReturnType<typeof toneProvider>;
const calls = (): LlmRequest[] => provider.requests;

function open(): void {
  render(
    <AnnouncementProvider>
      <WorkspaceStoreProvider>
        <WorkspaceRoute
          page="workspace"
          hasProfile={false}
          onNavigate={() => undefined}
          onOpenSettings={() => undefined}
        />
      </WorkspaceStoreProvider>
    </AnnouncementProvider>,
  );
}

async function send(): Promise<void> {
  await userEvent.setup().click(await screen.findByRole("button", { name: SEND }));
}

async function press(name: string): Promise<void> {
  await userEvent.setup().click(await screen.findByRole("button", { name }));
}

describe("one Send over the AI engines", () => {
  beforeEach(() => {
    window.localStorage.clear();
    __resetPersistedStore();
    provider = toneProvider();
    mocks.provider = provider;
    mocks.connected = true;
    mocks.runConsistencyReview.mockReset().mockResolvedValue(report());
  });
  afterEach(cleanup);

  it.each([
    [true, true],
    [true, false],
    [false, true],
  ])("calls only the engines allowed (tone %s, substance %s)", async (tone, substance) => {
    consent(tone, substance);
    open();

    await send();

    expect(await screen.findByRole("button", { name: "Review again" })).toBeInTheDocument();
    expect(mocks.runConsistencyReview).toHaveBeenCalledTimes(substance ? 1 : 0);
    expect(calls().length > 0).toBe(tone);
  });

  it("is one line, with nothing to send, until an engine is allowed", async () => {
    consent(false, false);
    open();

    await press("Add Tone and Substance ›");
    expect(screen.getByRole("button", { name: "Allow Tone" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Allow Substance" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: SEND })).toBeNull();
    expect(calls()).toHaveLength(0);
  });

  it("asks for a provider when there is none", async () => {
    consent(true, true);
    mocks.connected = false;
    open();

    await press("Add Tone and Substance ›");
    expect(screen.getByRole("button", { name: "Connect an AI provider" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: SEND })).toBeNull();
  });

  it("leaves an unticked engine out", async () => {
    consent(true, true);
    open();
    await press("Options");
    await userEvent.setup().click(screen.getByRole("checkbox", { name: "Tone: how it sounds" }));

    await send();

    await waitFor(() => expect(mocks.runConsistencyReview).toHaveBeenCalledTimes(1));
    expect(calls()).toHaveLength(0);
  });

  it("keeps the other engines' results when one fails, and retries only that one", async () => {
    consent(true, true);
    mocks.runConsistencyReview.mockRejectedValueOnce(new Error("provider unavailable"));
    open();

    await send();

    expect(
      await screen.findByText("Substance did not finish: provider unavailable"),
    ).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole("tab", { name: /Tone [1-9]/ })).toBeVisible());
    const toneCalls = calls().length;
    await userEvent.setup().click(screen.getByRole("button", { name: "Try Substance again" }));
    await waitFor(() => expect(mocks.runConsistencyReview).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.queryByText(/did not finish/)).toBeNull());
    expect(calls()).toHaveLength(toneCalls);
  });

  it("lets the session grant be ended", async () => {
    consent(false, true);
    open();
    await send();

    await press("Review again");
    await press("Stop AI re-checks");

    expect(screen.queryByRole("button", { name: "Stop AI re-checks" })).toBeNull();
    expect(screen.queryByText(/quality score|overall score|passed|failed review/i)).toBeNull();
  });

  it("ends the session grant when the pane is closed", async () => {
    const host = installPaneHost();
    consent(false, true);
    open();
    await send();
    await press("Review again");
    expect(screen.getByRole("button", { name: "Stop AI re-checks" })).toBeInTheDocument();

    act(() => host.close());

    expect(screen.queryByRole("button", { name: "Stop AI re-checks" })).toBeNull();
    removePaneHost();
  });
});
