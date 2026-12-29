import React from "react";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type * as CapabilityProbeModule from "../../../src/word/capabilityProbe";
import type * as PersistenceModule from "../../../src/core/state/persistence";
import type * as QueueStoreModule from "../../../src/taskpane/workspace/queueStore";
import { createEmptyProfile, StyleProfileSchema } from "../../../src/core/domain/StyleProfile";
import { createRecord } from "../../../src/core/domain/ProfileRecord";
import { LAZY_PAGE, findPlace, openDestination } from "../../helpers/places";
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
  acquireAnalysisContext: (options: unknown) => mocks.acquire(options),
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
    setReviewSuspended: vi.fn(),
  }),
}));

vi.mock("../../../src/reformat", () => ({
  prepareReformatHost: vi.fn(async () => null),
  sessionCapabilities: vi.fn(async () => null),
  applyReviewedPlan: vi.fn(),
  isTrackedEditingEnabled: vi.fn(() => false),
  reformatDocument: vi.fn(async () => ({
    plan: { schemaVersion: 2, changes: [], conflicts: [], docHash: "hash-1", stale: false },
    report: { findings: [], coverage: null, semantic: { status: "skipped" } },
  })),
}));

vi.mock("../../../src/taskpane/profile/ProfilePage", () => ({
  default: ({ tab }: { tab: "style" | "tone" | "protection" }): React.ReactNode => {
    const page = { style: "profile", tone: "semantic-style", protection: "governance-policy" }[tab];
    return <div data-page={page}>Profile setup editor</div>;
  },
}));

import PaneRouter from "../../../src/taskpane/shell/PaneRouter";
import { __resetPersistedStore } from "../../../src/taskpane/state/usePersistedState";
import { consumeTaskpaneTarget } from "../../../src/shared/office/taskpaneNavigation";

function baseState(withProfile: boolean): Record<string, unknown> {
  const profile = StyleProfileSchema.parse(createEmptyProfile("Workspace profile"));
  const record = createRecord(profile.id, profile.name, profile.createdAt, profile);
  return {
    version: 15,
    profileRecords: withProfile ? { [record.id]: record } : {},
    activeProfileId: withProfile ? record.id : null,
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

async function skipFirstFinding(user: ReturnType<typeof userEvent.setup>): Promise<void> {
  const rows = await screen.findAllByRole("button", { name: /could be read day first/ });
  await user.click(rows[0]!);
  await user.click(screen.getByRole("button", { name: "Acknowledge and skip" }));
  await user.click(screen.getByRole("button", { name: /^(Style|Back)$/ }));
}

/** Switch the list to the skipped view and return the status chip of one row. */
async function showSkipped(user: ReturnType<typeof userEvent.setup>): Promise<HTMLElement> {
  await user.click(await screen.findByRole("button", { name: /^Showing: / }));
  await user.click(await screen.findByRole("menuitemradio", { name: "Skipped" }));
  return screen.findByText("Skipped", { selector: "li *" });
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
    mocks.acquire.mockImplementation(
      (options: Parameters<typeof createNoProfileDocumentContext>[0]) =>
        Promise.resolve(createNoProfileDocumentContext(options)),
    );
    mocks.getStructuredSnapshot.mockResolvedValue({
      contentHash: "hash-1",
      documentId: "doc-1",
      capturedAt: "2026-12-21T10:00:00.000Z",
      fullText: "The inspection is due on 05/03/2026.",
      nodes: [{ type: "paragraph", text: "The inspection is due on 05/03/2026." }],
    });
  });

  it("opens on Full review and shows Style results without a press", async () => {
    render(<PaneRouter />);
    await findPlace("Full review");

    expect(await screen.findByText(/could be read day first/)).toBeInTheDocument();
    expect(document.querySelector('[data-page="workspace"]')).not.toBeNull();
    expect(mocks.createStoreCalls).toBe(1);
  });

  it("keeps one store and the lifted report across navigation and a shell switch", async () => {
    const user = userEvent.setup();
    render(<PaneRouter />);
    await findPlace("Full review");
    expect(await screen.findByText(/could be read day first/)).toBeInTheDocument();
    await skipFirstFinding(user);
    expect(await showSkipped(user)).toBeInTheDocument();

    await openDestination("semantic-review");
    await findPlace("Selection");
    // The skipped finding has left the open list, and is still on record.
    await openDestination("workspace");
    expect(await showSkipped(user)).toBeInTheDocument();

    mocks.state = baseState(true);
    // The profile arrives while the review is open, and the pane stays there.
    act(() => storeHarness.notify());
    expect(
      await screen.findByRole("heading", { level: 1, name: "Full review" }, LAZY_PAGE),
    ).toBeInTheDocument();
    expect(await showSkipped(user)).toBeInTheDocument();
    expect(mocks.createStoreCalls).toBe(1);
  });

  it.each(["workspace", "review", "tone", "consistency"] as const)(
    "reads the document once when the pane opens on %s with auto-scan on, and the header agrees",
    async (page) => {
      render(<PaneRouter initialPage={page} />);

      const tab = await screen.findByRole("tab", { name: /^All \d+$/ }, LAZY_PAGE);
      // Fluent repeats a tab's text to reserve its bold width, so take the first number.
      const open = /\d+/.exec(tab.textContent!)![0];
      expect(await screen.findByText(`${open} finding${open === "1" ? "" : "s"}`)).toBeVisible();
      expect(screen.queryByText("No findings")).toBeNull();
      expect(mocks.acquire).toHaveBeenCalledTimes(1);
      expect(screen.getAllByRole("status")).toHaveLength(1);
    },
  );

  it("opens Style and Substance on the shared workspace lens with no profile", async () => {
    const user = userEvent.setup();
    render(<PaneRouter />);
    await findPlace("Full review");

    await openDestination("review");
    expect(
      await screen.findByRole("heading", { level: 1, name: "Full review" }, LAZY_PAGE),
    ).toBeInTheDocument();
    expect(await screen.findByText(/could be read day first/)).toBeInTheDocument();
    expect(document.querySelectorAll('[data-page="workspace"]').length).toBe(1);
    expect(document.querySelector('[data-page="review"]')).toBeNull();
    expect(document.querySelector('[data-page="consistency"]')).toBeNull();
    expect(screen.getAllByRole("tablist")).toHaveLength(1);
    expect(screen.queryByRole("heading", { name: "Style checks" })).toBeNull();
    expect(screen.getByText(/changes are switched off/)).toBeInTheDocument();
    expect(mocks.createStoreCalls).toBe(1);

    await skipFirstFinding(user);

    await openDestination("consistency");
    expect(
      await screen.findByRole("heading", { level: 1, name: "Full review" }, LAZY_PAGE),
    ).toBeInTheDocument();
    expect(await screen.findByRole("region", { name: "AI run panel" })).toBeInTheDocument();
    expect(document.querySelector('[data-page="workspace"]')).not.toBeNull();
    expect(document.querySelector('[data-page="consistency"]')).toBeNull();
    expect(screen.queryByRole("button", { name: /could be read day first/ })).toBeNull();
    expect(mocks.createStoreCalls).toBe(1);

    await openDestination("review");
    expect(await showSkipped(user)).toBeInTheDocument();
    expect(mocks.createStoreCalls).toBe(1);
  });

  it("opens Style and Substance on the shared workspace lens with a profile", async () => {
    mocks.state = baseState(true);
    render(<PaneRouter />);
    await findPlace("Full review");

    await openDestination("review");
    expect(
      await screen.findByRole("heading", { level: 1, name: "Full review" }, LAZY_PAGE),
    ).toBeInTheDocument();
    expect(await screen.findByText(/could be read day first/)).toBeInTheDocument();
    expect(document.querySelector('[data-page="workspace"]')).not.toBeNull();
    expect(document.querySelector('[data-page="review"]')).toBeNull();
    expect(document.querySelector('[data-page="consistency"]')).toBeNull();
    expect(screen.queryByText(/Showing checks within this document only/)).toBeNull();
    expect(mocks.createStoreCalls).toBe(1);

    await openDestination("consistency");
    expect(
      await screen.findByRole("heading", { level: 1, name: "Full review" }, LAZY_PAGE),
    ).toBeInTheDocument();
    expect(await screen.findByRole("region", { name: "AI run panel" })).toBeInTheDocument();
    expect(document.querySelector('[data-page="workspace"]')).not.toBeNull();
    expect(document.querySelector('[data-page="consistency"]')).toBeNull();
    expect(screen.queryByRole("button", { name: /could be read day first/ })).toBeNull();
    expect(screen.queryByText(/Showing checks within this document only/)).toBeNull();
    expect(mocks.createStoreCalls).toBe(1);
  });

  it("imports no legacy review page and leaves one Style workspace owner", () => {
    const router = readFileSync(
      resolve(process.cwd(), "src/taskpane/shell/PaneRouter.tsx"),
      "utf8",
    );
    expect(router).not.toMatch(
      /pages\/(?:DeterministicReview|ConsistencyReview|DocumentOnlyStyle)/,
    );
    expect(existsSync(resolve(process.cwd(), "src/taskpane/pages/DeterministicReview.tsx"))).toBe(
      false,
    );
    expect(existsSync(resolve(process.cwd(), "src/taskpane/pages/ConsistencyReview.tsx"))).toBe(
      false,
    );
    expect(
      existsSync(resolve(process.cwd(), "src/taskpane/workspace/pages/DocumentOnlyStyle.tsx")),
    ).toBe(false);
  });
});
