import React from "react";
import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type * as CapabilityProbeModule from "../../../src/word/capabilityProbe";
import type * as PersistenceModule from "../../../src/core/state/persistence";
import type * as QueueStoreModule from "../../../src/taskpane/workspace/queueStore";
import { createEmptyProfile, StyleProfileSchema } from "../../../src/core/domain/StyleProfile";
import { createRecord } from "../../../src/core/domain/ProfileRecord";
import { findHome } from "../../helpers/homePage";
import {
  createNoProfileDocumentContext,
  NO_PROFILE_WORD_CAPABILITIES,
} from "../../fixtures/noProfileDocument";

const mocks = vi.hoisted(() => ({
  acquire: vi.fn(),
  probe: vi.fn(),
  getStructuredSnapshot: vi.fn(),
  createStoreCalls: 0,
  state: null as Record<string, unknown> | null,
}));

const storeHarness = vi.hoisted(() => {
  const listeners = new Set<() => void>();
  return {
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    notify(): void {
      for (const listener of [...listeners]) listener();
    },
    clear(): void {
      listeners.clear();
    },
  };
});

vi.mock("../../../src/word/analysisAcquisition", () => ({
  acquireAnalysisContext: () => mocks.acquire(),
}));

vi.mock("../../../src/word/capabilityProbe", async (importOriginal) => {
  const actual = await importOriginal<typeof CapabilityProbeModule>();
  return { ...actual, probeWordCapabilities: () => mocks.probe() };
});

vi.mock("../../../src/word/documentReader", () => ({
  getStructuredSnapshot: () => mocks.getStructuredSnapshot(),
}));

vi.mock("../../../src/taskpane/workspace/queueStore", async (importOriginal) => {
  const actual = await importOriginal<typeof QueueStoreModule>();
  return {
    ...actual,
    createWorkspaceStore: () => {
      mocks.createStoreCalls += 1;
      return actual.createWorkspaceStore();
    },
  };
});

vi.mock("../../../src/core/state/persistence", async (importOriginal) => {
  const actual = await importOriginal<typeof PersistenceModule>();
  return {
    ...actual,
    loadState: () => mocks.state ?? actual.loadState(),
    saveState: vi.fn(),
    ignoreFinding: vi.fn(),
    restoreFinding: vi.fn(),
    subscribeToState: () => () => undefined,
  };
});

vi.mock("../../../src/core/state", () => ({
  loadState: () => mocks.state,
  saveState: vi.fn(),
  subscribeToState: (listener: () => void) => storeHarness.subscribe(listener),
}));

vi.mock("../../../src/word/documentObserver", () => ({
  createDocumentObserver: () => ({
    startObserver: vi.fn(),
    stopObserver: vi.fn(),
    onDocumentChanged: vi.fn(),
  }),
}));

vi.mock("../../../src/reformat", () => ({
  prepareReformatHost: vi.fn(async () => null),
  applyReviewedPlan: vi.fn(),
  isTrackedEditingEnabled: vi.fn(() => false),
  reformatDocument: vi.fn(async () => ({
    plan: { schemaVersion: 2, changes: [], conflicts: [], docHash: "hash-1", stale: false },
    report: { findings: [], coverage: null, semantic: { status: "skipped" } },
  })),
}));

vi.mock("../../../src/taskpane/pages/DeterministicStyle", () => ({
  default: function DeterministicStyleStub(): React.ReactNode {
    return <div>Profile setup editor</div>;
  },
}));

import PaneRouter from "../../../src/taskpane/shell/PaneRouter";
import { __resetPersistedStore } from "../../../src/taskpane/state/usePersistedState";
import { consumeTaskpaneTarget } from "../../../src/shared/office/taskpaneNavigation";

const LAZY_PAGE = { timeout: 5000 } as const;

function baseState(withProfile: boolean): Record<string, unknown> {
  const profile = StyleProfileSchema.parse(createEmptyProfile("Workspace profile"));
  const record = createRecord(profile.id, profile.name, profile.createdAt, profile);
  return {
    version: 15,
    profileRecords: withProfile ? { [record.id]: record } : {},
    activeProfileId: withProfile ? record.id : null,
    semanticProfileRecords: {},
    activeSemanticProfileId: null,
    ignoredFindings: [],
    reviewedFindings: [],
    governanceProfiles: {},
    governanceHistory: {},
    activeGovernanceProfileId: null,
    providerConnections: [],
    settings: {
      llmProvider: "mock",
      openAiCredentialMode: "broker",
      semanticOptIn: false,
      consistencyReviewConsent: false,
      autoScan: true,
    },
  };
}

async function openDestination(label: string): Promise<void> {
  await userEvent.click(screen.getByRole("button", { name: "Open navigation" }));
  const navigation = screen.getByRole("navigation", { name: "Task pane navigation" });
  await userEvent.click(within(navigation).getByRole("button", { name: label }));
}

describe("PaneRouter workspace route", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    storeHarness.clear();
    __resetPersistedStore();
    consumeTaskpaneTarget();
    window.localStorage.clear();
    mocks.createStoreCalls = 0;
    mocks.state = baseState(false);
    mocks.acquire.mockReset();
    mocks.probe.mockReset();
    mocks.getStructuredSnapshot.mockReset();
    mocks.probe.mockResolvedValue(NO_PROFILE_WORD_CAPABILITIES);
    mocks.acquire.mockResolvedValue(createNoProfileDocumentContext());
    mocks.getStructuredSnapshot.mockResolvedValue({
      contentHash: "hash-1",
      documentId: "doc-1",
      capturedAt: "2026-12-21T10:00:00.000Z",
      fullText: "The inspection is due on 05/03/2026.",
      nodes: [{ type: "paragraph", text: "The inspection is due on 05/03/2026." }],
    });
  });

  it("opens the workspace from the Home primary action and renders Style results", async () => {
    render(<PaneRouter />);
    await findHome();

    await userEvent.click(screen.getByRole("button", { name: "Review document" }));

    expect(
      await screen.findByRole("heading", { level: 1, name: "Review document" }, LAZY_PAGE),
    ).toBeInTheDocument();
    expect(await screen.findByText(/This date is ambiguous/)).toBeInTheDocument();
    expect(document.querySelector('[data-page="workspace"]')).not.toBeNull();
    expect(mocks.createStoreCalls).toBe(1);
  });

  it("keeps one store and the lifted report across navigation and a shell switch", async () => {
    const user = userEvent.setup();
    render(<PaneRouter />);
    await findHome();

    await openDestination("Review document");
    expect(await screen.findByText(/This date is ambiguous/)).toBeInTheDocument();
    const firstCard = screen.getByRole("article", { name: /This date is ambiguous/ });
    const headline = within(firstCard).getByRole("button", { name: /This date is ambiguous/ });
    await user.click(headline);
    await user.click(within(firstCard).getByRole("button", { name: "Acknowledge and skip" }));
    expect(within(firstCard).getAllByText("Acknowledged").length).toBeGreaterThan(0);

    await openDestination("Home");
    await findHome();
    await openDestination("Review document");
    expect(await screen.findByText(/This date is ambiguous/)).toBeInTheDocument();
    expect(screen.getAllByText("Acknowledged").length).toBeGreaterThan(0);

    mocks.state = baseState(true);
    act(() => storeHarness.notify());
    await findHome();
    await openDestination("Review document");
    expect(
      await screen.findByRole("heading", { level: 1, name: "Review document" }, LAZY_PAGE),
    ).toBeInTheDocument();
    expect(await screen.findByText(/This date is ambiguous/)).toBeInTheDocument();
    expect(screen.getAllByText("Acknowledged").length).toBeGreaterThan(0);
    expect(mocks.createStoreCalls).toBe(1);
  });
});
