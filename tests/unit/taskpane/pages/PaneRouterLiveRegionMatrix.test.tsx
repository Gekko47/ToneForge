import React, { Suspense } from "react";
import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createEmptyProfile, StyleProfileSchema } from "../../../../src/core/domain/StyleProfile";
import { createRecord } from "../../../../src/core/domain/ProfileRecord";
import {
  createGovernanceProfile,
  GovernanceProfileSchema,
} from "../../../../src/core/domain/GovernanceProfile";
import { TASKPANE_DESTINATIONS } from "../../../../src/taskpane/routes";
import { AnnouncementProvider } from "../../../../src/taskpane/shell/announcementContext";
import { LoadingState } from "../../../../src/taskpane/components/common/LoadingState";
import { consumeTaskpaneTarget } from "../../../../src/shared/office/taskpaneNavigation";

/**
 * Whole-pane live-region route matrix (ADR-0062).
 *
 * The shell's `AnnouncementProvider` owns the pane's only polite live region.
 * Every route, whether a deterministic profile exists or not, must render that
 * region exactly once — including while a lazy route is suspended behind a
 * `LoadingState` fallback. Counting both explicit `aria-live="polite"` and an
 * implicit-polite `role="status"` catches either form of duplicate.
 */

const mocks = vi.hoisted(() => ({
  state: null as Record<string, unknown> | null,
}));

vi.mock("../../../../src/core/state/persistence", () => ({
  loadState: () => mocks.state,
  loadSemanticProfileRecord: () => null,
  loadProfileRecord: (id: string) => {
    const records = mocks.state?.["profileRecords"] as Record<string, unknown> | undefined;
    return records?.[id] ?? null;
  },
  saveState: vi.fn(),
  ignoreFinding: vi.fn(),
  restoreFinding: vi.fn(),
  subscribeToState: () => () => undefined,
}));

vi.mock("../../../../src/core/state", () => ({
  loadState: () => mocks.state,
  saveState: vi.fn(),
  subscribeToState: () => () => undefined,
}));

vi.mock("../../../../src/word/documentObserver", () => ({
  createDocumentObserver: () => ({
    startObserver: vi.fn(),
    stopObserver: vi.fn(),
    onDocumentChanged: vi.fn(),
    setReviewSuspended: vi.fn(),
  }),
}));

vi.mock("../../../../src/word/wordParagraphEvents", () => ({
  createWordParagraphEventAdapter: () => ({
    start: vi.fn(async () => undefined),
    stop: vi.fn(),
  }),
}));

vi.mock("../../../../src/reformat", () => ({
  prepareReformatHost: vi.fn(async () => null),
  applyReviewedPlan: vi.fn(),
  isTrackedEditingEnabled: vi.fn(() => false),
  reformatDocument: vi.fn(async () => ({
    plan: {
      schemaVersion: 2,
      changes: [],
      conflicts: [],
      docHash: "hash-1",
      stale: false,
    },
    report: { findings: [], coverage: null, semantic: { status: "skipped" } },
  })),
}));

vi.mock("../../../../src/taskpane/pages/DeterministicStyle", () => ({
  default: function DeterministicStyleStub(): React.ReactNode {
    return <div>Profile setup editor</div>;
  },
}));

import PaneRouter from "../../../../src/taskpane/shell/PaneRouter";
import { __resetPersistedStore } from "../../../../src/taskpane/state/usePersistedState";

const LAZY_PAGE = { timeout: 5000 } as const;

function baseState(withProfile: boolean): Record<string, unknown> {
  const profile = StyleProfileSchema.parse(createEmptyProfile("Matrix profile"));
  const record = createRecord(profile.id, profile.name, profile.createdAt, profile);
  const governance = GovernanceProfileSchema.parse({
    ...createGovernanceProfile(profile),
    id: record.id,
  });
  return {
    version: 15,
    profileRecords: withProfile ? { [record.id]: record } : {},
    activeProfileId: withProfile ? record.id : null,
    semanticProfileRecords: {},
    activeSemanticProfileId: null,
    ignoredFindings: [],
    reviewedFindings: [],
    governanceProfiles: withProfile ? { [record.id]: governance } : {},
    governanceHistory: withProfile ? { [record.id]: [governance] } : {},
    activeGovernanceProfileId: withProfile ? record.id : null,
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

function politeLiveRegions(): Element[] {
  return Array.from(document.querySelectorAll('[aria-live="polite"], [role="status"]'));
}

function Pending(): React.ReactNode {
  throw new Promise<void>(() => undefined);
}

describe("whole-pane live-region route matrix", () => {
  beforeEach(() => {
    window.localStorage.clear();
    consumeTaskpaneTarget();
    __resetPersistedStore();
  });

  describe.each([
    { profile: "with a profile", withProfile: true },
    { profile: "without a profile", withProfile: false },
  ])("$profile", ({ withProfile }) => {
    it.each(TASKPANE_DESTINATIONS.map(({ key, label }) => ({ key, label })))(
      "keeps exactly one polite live region on $label",
      async ({ key, label }) => {
        mocks.state = baseState(withProfile);
        render(<PaneRouter initialPage={key} />);

        expect(politeLiveRegions()).toHaveLength(1);
        expect(politeLiveRegions()[0]).toHaveAttribute("data-shell-announcement", "true");

        expect(
          await screen.findByRole("heading", { level: 1, name: label }, LAZY_PAGE),
        ).toBeInTheDocument();
        expect(politeLiveRegions()).toHaveLength(1);
      },
    );
  });

  it("mounts the governance policy editor with one polite live region and no Fluent Toaster regions", async () => {
    mocks.state = baseState(true);
    render(<PaneRouter initialPage="governance-policy" />);

    expect(
      await screen.findByRole("heading", { name: "Governance policy" }, LAZY_PAGE),
    ).toBeInTheDocument();

    // The Fluent Toaster renders its own assertive and polite AriaLive regions
    // unless the helper supplies `announce`. Only the shell region may exist.
    const allLive = Array.from(document.querySelectorAll("[aria-live]"));
    expect(allLive).toHaveLength(1);
    expect(allLive[0]).toHaveAttribute("aria-live", "polite");
    expect(allLive[0]).toHaveAttribute("data-shell-announcement", "true");
    expect(document.querySelectorAll('[aria-live="assertive"]')).toHaveLength(0);
    expect(politeLiveRegions()).toHaveLength(1);
  });

  it("keeps one polite live region while a Suspense fallback is showing", () => {
    render(
      <AnnouncementProvider>
        <Suspense fallback={<LoadingState label="Loading…" />}>
          <Pending />
        </Suspense>
      </AnnouncementProvider>,
    );

    expect(screen.getByText("Loading…")).toBeInTheDocument();
    expect(politeLiveRegions()).toHaveLength(1);
    expect(politeLiveRegions()[0]).toHaveAttribute("data-shell-announcement", "true");
  });
});
