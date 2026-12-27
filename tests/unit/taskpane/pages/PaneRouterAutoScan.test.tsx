import { act, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createEmptyProfile, StyleProfileSchema } from "../../../../src/core/domain/StyleProfile";
import { createRecord } from "../../../../src/core/domain/ProfileRecord";

import { installPaneHost, removePaneHost } from "../../../helpers/paneHost";

const mocks = vi.hoisted(() => ({
  loadState: vi.fn(),
  createDocumentObserver: vi.fn(),
  emitStatus: null as ((status: unknown) => void) | null,
  prepareReformatHost: vi.fn(),
  isTrackedEditingEnabled: vi.fn(),
  reformatDocument: vi.fn(),
}));

function installMockBehaviour(): void {
  mocks.createDocumentObserver.mockImplementation(
    (options?: { onStatus?: (s: unknown) => void }) => {
      mocks.emitStatus = options?.onStatus ?? null;
      return {
        startObserver: vi.fn(),
        stopObserver: vi.fn(),
        onDocumentChanged: vi.fn(),
        setReviewSuspended: vi.fn(),
      };
    },
  );
  mocks.prepareReformatHost.mockResolvedValue(null);
  mocks.isTrackedEditingEnabled.mockReturnValue(false);
  mocks.reformatDocument.mockResolvedValue({
    plan: null,
    report: { findings: [], coverage: null },
  });
}

vi.mock("../../../../src/core/state/persistence", () => ({
  loadState: () => mocks.loadState(),
  saveState: vi.fn(),
  ignoreFinding: vi.fn(),
  restoreFinding: vi.fn(),
  subscribeToState: () => () => undefined,
}));

vi.mock("../../../../src/core/state", () => ({
  loadState: () => mocks.loadState(),
  saveState: vi.fn(),
  subscribeToState: () => () => undefined,
}));

vi.mock("../../../../src/word/documentObserver", () => ({
  createDocumentObserver: (options: unknown) => mocks.createDocumentObserver(options),
}));

vi.mock("../../../../src/reformat", () => ({
  prepareReformatHost: mocks.prepareReformatHost,
  applyReviewedPlan: vi.fn(),
  isTrackedEditingEnabled: mocks.isTrackedEditingEnabled,
  reformatDocument: mocks.reformatDocument,
}));

vi.mock("../../../../src/core/state/reviewSession", () => ({
  ensureReviewSession: vi.fn(() => ({ invalidatedBy: [] })),
  loadReviewSession: vi.fn(() => null),
  saveReviewDecision: vi.fn(),
}));

import PaneRouter from "../../../../src/taskpane/shell/PaneRouter";
import { __resetPersistedStore } from "../../../../src/taskpane/state/usePersistedState";

function stateWithProfile(autoScan: boolean) {
  const profile = StyleProfileSchema.parse(createEmptyProfile("Learned style profile"));
  const record = createRecord(profile.id, profile.name, profile.createdAt, profile);
  return {
    version: 11,
    profileRecords: { [record.id]: record },
    activeProfileId: record.id,
    semanticProfileRecords: {},
    activeSemanticProfileId: null,
    ignoredFindings: [],
    governanceProfiles: {},
    governanceHistory: {},
    activeGovernanceProfileId: null,
    settings: {
      llmProvider: "mock" as const,
      openAiCredentialMode: "broker" as const,
      semanticOptIn: false,
      autoScan,
    },
    providerConnections: [],
  };
}

describe("settings.autoScan", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    installMockBehaviour();
    window.localStorage.clear();
    __resetPersistedStore();
  });

  it("starts the observer when auto-scan is on", () => {
    mocks.loadState.mockReturnValue(stateWithProfile(true));
    render(<PaneRouter initialPage="workspace" />);

    const observers = mocks.createDocumentObserver.mock.results.map((r) => r.value);
    expect(observers.some((o) => o?.startObserver.mock.calls.length > 0)).toBe(true);
  });

  it("creates the observer but does not start it when auto-scan is off", () => {
    mocks.loadState.mockReturnValue(stateWithProfile(false));
    render(<PaneRouter initialPage="workspace" />);

    const observers = mocks.createDocumentObserver.mock.results.map((r) => r.value);
    expect(observers.length).toBeGreaterThan(0);
    expect(observers.every((o) => o?.startObserver.mock.calls.length === 0)).toBe(true);
  });

  it.each([true, false])("watches for edits with no profile, when auto-scan is %s", (autoScan) => {
    mocks.loadState.mockReturnValue({
      ...stateWithProfile(autoScan),
      profileRecords: {},
      activeProfileId: null,
    });
    render(<PaneRouter initialPage="workspace" />);

    const observers = mocks.createDocumentObserver.mock.results.map((r) => r.value);
    expect(observers.some((o) => o?.startObserver.mock.calls.length > 0)).toBe(autoScan);
    // It only reports the change; the page runs the one review.
    expect(
      observers.every((o) => typeof o?.setReviewSuspended.mock.calls[0]?.[0] === "function"),
    ).toBe(true);
  });

  it("stops reading the document while the pane is closed, and starts again after", async () => {
    const host = installPaneHost();
    mocks.loadState.mockReturnValue(stateWithProfile(true));
    render(<PaneRouter initialPage="workspace" />);
    const running = (): number =>
      mocks.createDocumentObserver.mock.results.filter(
        ({ value }) => value.startObserver.mock.calls.length > value.stopObserver.mock.calls.length,
      ).length;
    await waitFor(() => expect(running()).toBe(1));

    await act(async () => host.close());
    expect(running()).toBe(0);
    await act(async () => host.open());
    expect(running()).toBe(1);
    removePaneHost();
  });

  it("accepts a status update from the observer", async () => {
    mocks.loadState.mockReturnValue(stateWithProfile(true));
    render(<PaneRouter initialPage="workspace" />);
    const emit = mocks.emitStatus;
    expect(emit).not.toBeNull();

    await act(async () => {
      emit?.({
        phase: "fresh",
        lastScan: "2026-01-01T00:00:00.000Z",
        dirtyCount: 0,
        stale: false,
        hostUnavailable: false,
        findings: [],
        coverage: { complete: true },
        reviewSessionIdentity: {
          documentId: "doc-1",
          documentVersion: "v1",
          contentHash: "content-1",
          structuralHash: "structure-1",
          profileId: "44444444-4444-4444-8444-444444444444",
          profileRevision: 1,
          governancePolicyRevision: 1,
          coverageFingerprint: "coverage-1",
        },
        currentRunId: "r1",
        lastAcceptedRunId: "r1",
        documentVersion: "v1",
        supersededRuns: 0,
        error: null,
      });
    });

    const observers = mocks.createDocumentObserver.mock.results.map((r) => r.value);
    expect(observers.length).toBeGreaterThan(0);
  });
});

describe("the review route", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    installMockBehaviour();
    window.localStorage.clear();
    __resetPersistedStore();
    mocks.loadState.mockReturnValue(stateWithProfile(true));
  });

  it("shows the shared workspace instead of the retired style page", async () => {
    render(<PaneRouter initialPage="review" />);

    expect(
      await screen.findByRole("heading", { level: 1, name: "Full review" }),
    ).toBeInTheDocument();
    await waitFor(() => expect(document.querySelector('[data-page="workspace"]')).not.toBeNull());
    expect(document.querySelector('[data-page="review"]')).toBeNull();
  });
});
