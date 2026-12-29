import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createEmptyProfile, StyleProfileSchema } from "../../../../src/core/domain/StyleProfile";
import { createRecord } from "../../../../src/core/domain/ProfileRecord";
import { sampleFinding } from "../../../fixtures/sampleDocs";
import { LAZY_PAGE, PAGE_BODY, findPlace, openDestination } from "../../../helpers/places";
import { TASKPANE_DESTINATIONS, placeLabel } from "../../../../src/taskpane/routes";
import {
  consumeTaskpaneTarget,
  setTaskpaneTarget,
} from "../../../../src/shared/office/taskpaneNavigation";

const mocks = vi.hoisted(() => ({
  loadState: vi.fn(),
  reload: vi.fn(),
  createDocumentObserver: vi.fn((_options: unknown) => ({
    startObserver: vi.fn(),
    stopObserver: vi.fn(),
    onDocumentChanged: vi.fn(),
    setReviewSuspended: vi.fn(),
  })),
  startParagraphEvents: vi.fn(async () => undefined),
  prepareReformatHost: vi.fn(async () => null),
  isTrackedEditingEnabled: vi.fn(() => true),
}));

/**
 * Live subscribers captured by the mocked `subscribeToState`, plus a driver that
 * fires them the way a real `saveState` would.
 *
 * The active profile is now derived from `usePersistedState()`, so adoption only
 * happens when a store write notifies subscribers. These tests flip `loadState`
 * to simulate the persisted record appearing; `notifyStore()` publishes that
 * write to the mounted component, which is the mechanism the production
 * `saveProfileRecord` → `saveState` → `subscribeToState` chain exercises.
 */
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

// The ignore writers are listed because the Dashboard calls them directly.
// A partial mock would leave them undefined and fail on first use, which reads
// as a component bug rather than the fixture gap it is.
/*
 * `subscribeToState` must return a real unsubscribe function. React calls the
 * returned value on unmount, so a stub returning undefined makes every
 * teardown throw and fails the test for a reason unrelated to what it asserts.
 * The listener is never invoked here: these tests drive `loadState` directly.
 *
 * Defined inside each factory, not as a top-level const, because `vi.mock` is
 * hoisted above module initialisation and would capture it uninitialised.
 */
vi.mock("../../../../src/core/state/persistence", () => ({
  loadState: () => mocks.loadState(),
  loadProfileRecord: (id: string) => mocks.loadState().profileRecords[id] ?? null,
  loadSemanticSampleEvidence: () => null,
  saveState: vi.fn(),
  ignoreFinding: vi.fn(),
  restoreFinding: vi.fn(),
  subscribeToState: () => () => undefined,
}));

vi.mock("../../../../src/core/state", () => ({
  loadState: () => mocks.loadState(),
  saveState: vi.fn(),
  subscribeToState: (listener: () => void) => storeHarness.subscribe(listener),
}));

vi.mock("../../../../src/word/documentObserver", () => ({
  createDocumentObserver: (options: unknown) => {
    mocks.createDocumentObserver(options);
    return {
      startObserver: vi.fn(),
      stopObserver: vi.fn(),
      onDocumentChanged: vi.fn(),
      setReviewSuspended: vi.fn(),
    };
  },
}));

vi.mock("../../../../src/word/wordParagraphEvents", () => ({
  createWordParagraphEventAdapter: () => ({
    start: mocks.startParagraphEvents,
    stop: vi.fn(),
  }),
}));

vi.mock("../../../../src/reformat", () => ({
  prepareReformatHost: mocks.prepareReformatHost,
  sessionCapabilities: mocks.prepareReformatHost,
  applyReviewedPlan: vi.fn(),
  isTrackedEditingEnabled: mocks.isTrackedEditingEnabled,
  // Auto-preview builds the plan itself now that the Preview button is gone.
  // Returning a settled empty result keeps this test about profile resolution
  // and the live region rather than about planning.
  reformatDocument: async () => ({
    plan: {
      schemaVersion: 2,
      changes: [],
      conflicts: [],
      docHash: "hash-1",
      stale: false,
    },
    report: { findings: [], coverage: null, semantic: { status: "skipped" } },
  }),
}));

vi.mock("../../../../src/taskpane/profile/ProfilePage", () => ({
  default: ({ tab }: { tab: "style" | "tone" | "protection" }): React.ReactNode => {
    const page = { style: "profile", tone: "semantic-style", protection: "governance-policy" }[tab];
    return <div data-page={page}>Profile setup editor</div>;
  },
}));

import { __resetPersistedStore } from "../../../../src/taskpane/state/usePersistedState";

import PaneRouter from "../../../../src/taskpane/shell/PaneRouter";

function emptyState() {
  return {
    version: 7,
    profileRecords: {} as Record<string, unknown>,
    activeProfileId: null,
    ignoredFindings: [],
    reviewedFindings: [],
    governanceProfiles: {},
    governanceHistory: {},
    activeGovernanceProfileId: null,
    settings: {
      llmProvider: "mock" as const,
      openAiCredentialMode: "broker" as const,
      semanticOptIn: false,
    },
  };
}

describe("Dashboard profile resolution", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    storeHarness.clear();
    // The store's snapshot cache is module-level, so a record published by one
    // test would otherwise be seen by the next test's first render.
    __resetPersistedStore();
    window.localStorage.clear();
    consumeTaskpaneTarget();
    // A reload would silently satisfy the old behaviour, so make it observable.
    Object.defineProperty(window, "location", {
      configurable: true,
      value: { ...window.location, reload: mocks.reload },
    });
  });

  it("adopts a profile created in setup without reloading the task pane", async () => {
    const profile = StyleProfileSchema.parse(createEmptyProfile("Learned style profile"));
    mocks.loadState.mockReturnValue(emptyState());

    render(<PaneRouter />);
    await openDestination("profile");
    await screen.findByText("Profile setup editor", {}, LAZY_PAGE);

    const record = createRecord(profile.id, profile.name, profile.createdAt, profile);
    mocks.loadState.mockReturnValue({
      ...emptyState(),
      profileRecords: { [record.id]: record },
      activeProfileId: record.id,
    });
    // The profile is persisted by the editor; publish that write so the
    // store-derived `activeProfile` picks the record up.
    act(() => storeHarness.notify());

    await waitFor(() => expect(mocks.prepareReformatHost).toHaveBeenCalled());
    expect(mocks.reload).not.toHaveBeenCalled();
    // Office-dependent wiring is established by the dashboard, not by a reload.
    expect(mocks.createDocumentObserver).toHaveBeenCalled();
    // The author stays where they saved.
    expect(screen.getByText("Profile setup editor")).toBeInTheDocument();
  });

  it("does not replay a consumed arrival instruction when switching to the profiled shell", async () => {
    mocks.loadState.mockReturnValue(emptyState());
    setTaskpaneTarget("debugging");
    render(<PaneRouter />);

    await findPlace("Settings");
    const regionBefore = document.querySelector('[data-shell-announcement="true"]');
    expect(regionBefore).not.toBeNull();
    await openDestination("workspace");
    await findPlace("Full review");

    const profile = StyleProfileSchema.parse(createEmptyProfile("Transition profile"));
    const record = createRecord(profile.id, profile.name, profile.createdAt, profile);
    mocks.loadState.mockReturnValue({
      ...emptyState(),
      profileRecords: { [record.id]: record },
      activeProfileId: record.id,
    });
    act(() => storeHarness.notify());

    await findPlace("Full review");
    expect(screen.queryByRole("heading", { name: "Settings" })).not.toBeInTheDocument();
    expect(consumeTaskpaneTarget()).toBeNull();
    const regions = document.querySelectorAll('[data-shell-announcement="true"]');
    expect(regions).toHaveLength(1);
    expect(regions[0]).toBe(regionBefore);
  });

  it.each(TASKPANE_DESTINATIONS)("opens $key with a profile", async ({ key }) => {
    const profile = StyleProfileSchema.parse(createEmptyProfile("Route parity profile"));
    const record = createRecord(profile.id, profile.name, profile.createdAt, profile);
    mocks.loadState.mockReturnValue({
      ...emptyState(),
      profileRecords: { [record.id]: record },
      activeProfileId: record.id,
    });

    render(<PaneRouter />);
    await openDestination(key);

    await waitFor(() => expect(document.querySelector(PAGE_BODY[key])).not.toBeNull(), LAZY_PAGE);
    await findPlace(placeLabel(key));
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
  });

  it("names the profile in use on Full review, and opens it from there", async () => {
    const profile = StyleProfileSchema.parse(createEmptyProfile("Report style"));
    const record = createRecord(profile.id, profile.name, profile.createdAt, profile);
    mocks.loadState.mockReturnValue({
      ...emptyState(),
      profileRecords: { [record.id]: record },
      activeProfileId: record.id,
    });

    render(<PaneRouter />);
    await userEvent.click(
      await screen.findByRole("button", { name: "Report style, open profile" }),
    );

    expect(await screen.findByText("Profile setup editor", {}, LAZY_PAGE)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Back to Full review" })).toBeInTheDocument();
  });

  /**
   * One live region, and it is the only one.
   *
   * The observer, the apply path, and the host banner each used to render their
   * own `role="status"` element, so two of them could speak in the same tick and
   * a screen reader read them in DOM order rather than in the order they
   * happened. The priority that decides which one wins now lives in
   * `deriveAnnouncement`; this asserts the structural half Ã¢â‚¬â€ that the surfaces
   * are visible text and the region is singular.
   */
  it("announces a settled scan through a single live region", async () => {
    // The observer only exists once a profile does, so this needs a real record
    // rather than the empty state the surrounding cases use.
    const profile = StyleProfileSchema.parse(createEmptyProfile("Announced"));
    const record = createRecord(profile.id, profile.name, profile.createdAt, profile);
    mocks.loadState.mockReturnValue({
      ...emptyState(),
      profileRecords: { [record.id]: record },
      activeProfileId: record.id,
    });

    // The live region is on the review page, not Home, so this test navigates there.
    render(<PaneRouter initialPage="review" />);
    await waitFor(() => expect(mocks.createDocumentObserver).toHaveBeenCalled());

    const options = mocks.createDocumentObserver.mock.calls[0]?.[0] as {
      onStatus: (status: unknown) => void;
    };
    act(() => {
      options.onStatus({
        phase: "fresh",
        findings: [sampleFinding()],
        coverage: null,
        reviewSessionIdentity: {
          documentId: "doc-1",
          documentVersion: "v1",
          contentHash: "content-1",
          structuralHash: "structure-1",
          profileId: profile.id,
          profileRevision: profile.revision,
          governancePolicyRevision: 1,
          coverageFingerprint: "coverage-1",
        },
        stale: false,
        hostUnavailable: false,
        lastScan: new Date().toISOString(),
        error: null,
      });
    });

    // Re-queried each time: the announcement settles on a timer, so a snapshot
    // taken before the delay would read the region as empty and pass vacuously.
    // The observer's own `role="status"` used to be one of these.
    await waitFor(
      () =>
        expect(
          screen
            .getAllByRole("status")
            .some((node) => /scan complete/i.test(node.textContent ?? "")),
        ).toBe(true),
      { timeout: 3000 },
    );
    const politeRegions = document.querySelectorAll('[aria-live="polite"], [role="status"]');
    expect(politeRegions).toHaveLength(1);
    expect(politeRegions[0]).toHaveAttribute("data-shell-announcement", "true");
  });
});
