import React, { useState } from "react";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type * as CapabilityProbeModule from "../../../src/word/capabilityProbe";
import type * as ConsistencyModule from "../../../src/analysis/consistency";
import type { AnalysisCapabilities } from "../../../src/analysis/analysisContext";
import type { ConsistencyReport } from "../../../src/analysis/consistency/contracts/report";
import type { DocumentStructure } from "../../../src/analysis/structure";
import { ConsistencyReportSchema } from "../../../src/analysis/consistency";
import { documentOnlyPolicy } from "../../../src/analysis/deterministic/documentOnlyPolicy";
import type { GovernanceProfile } from "../../../src/core/domain/GovernanceProfile";
import { createRecord, publishDraft } from "../../../src/core/domain/ProfileRecord";
import {
  createEmptyProfile,
  StyleProfileSchema,
  type StyleProfile,
} from "../../../src/core/domain/StyleProfile";
import {
  loadState,
  saveProfileRecord,
  saveState,
  setActiveProfile,
} from "../../../src/core/state/persistence";
import { AnnouncementProvider } from "../../../src/taskpane/shell/announcementContext";
import { __resetPersistedStore } from "../../../src/taskpane/state/usePersistedState";
import {
  createWorkspaceStore,
  type WorkspaceStore,
} from "../../../src/taskpane/workspace/queueStore";
import type { ReviewItem } from "../../../src/taskpane/workspace/reviewItem";
import { createProfileReviewContext } from "../../fixtures/profileReviewDocument";
import { sampleReviewItem } from "../../fixtures/reviewItems";
import {
  createNoProfileDocumentContext,
  NO_PROFILE_CAPABILITIES,
  NO_PROFILE_WORD_CAPABILITIES,
} from "../../fixtures/noProfileDocument";

const mocks = vi.hoisted(() => ({
  acquire: vi.fn(),
  probe: vi.fn(),
  getStructuredSnapshot: vi.fn(),
  runConsistencyReview: vi.fn(),
  providerConfigured: true,
  providerName: "openrouter",
  modelName: "gpt-test",
}));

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

vi.mock("../../../src/taskpane/settings/providerComposition", () => ({
  generalProviderFromState: () => undefined,
  decisionProviderFromState: () => undefined,
  generalModelFromState: () => mocks.modelName,
  decisionModelFromState: () => undefined,
  generalProviderNameFromState: () => mocks.providerName,
  isGeneralRoleConfigured: () => mocks.providerConfigured,
}));

vi.mock("../../../src/analysis/consistency", async (importOriginal) => {
  const actual = await importOriginal<typeof ConsistencyModule>();
  return {
    ...actual,
    runConsistencyReview: (...args: unknown[]) => mocks.runConsistencyReview(...args),
  };
});

import ReviewWorkspace, {
  type ReviewWorkspaceProps,
} from "../../../src/taskpane/workspace/pages/ReviewWorkspace";

const SNAPSHOT = {
  contentHash: "hash-workspace",
  documentId: "doc-fixture",
  capturedAt: "2026-01-01T00:00:00.000Z",
  nodes: [
    { nodeId: "node-0", type: "heading", text: "Intro" },
    { nodeId: "node-1", type: "paragraph", text: "The change completes in March." },
  ],
};

function issueReport(): ConsistencyReport {
  return ConsistencyReportSchema.parse({
    revision: "r1",
    issues: [
      {
        checkId: "C1",
        fingerprint: "fp-1",
        title: "Completion date differs",
        detail: "One section says March and another says April.",
        severity: "warning",
        confidence: 0.82,
        actionable: true,
        nodeIds: ["node-a", "node-b"],
        evidence: {
          left: "The change completes in March.",
          right: "The change completes in April.",
          sectionLeft: "Section 1.2",
          sectionRight: "Section 4.1",
        },
        reason: "Engine spotted a date disagreement.",
      },
    ],
    coverage: {
      complete: true,
      statementsConsidered: 2,
      statementsTotal: 2,
      comparisonsMade: 1,
      blockOverflowSkipped: 0,
      adjudicationsUsed: 0,
      adjudicationsAvailable: 0,
      perCheck: { C1: 1 },
      limitations: [],
      modelAdjudicated: 0,
    },
    usedModel: false,
    startedAt: "2026-12-21T10:00:00.000Z",
    finishedAt: "2026-12-21T10:01:00.000Z",
  });
}

function installConsent(consent: boolean): void {
  const current = loadState();
  saveState({
    ...current,
    settings: { ...current.settings, consistencyReviewConsent: consent, aiConsentRecord: {} },
  });
}

function structureWith(nodeId: string, text: string): DocumentStructure {
  return {
    sections: [],
    blocks: [
      {
        nodeId,
        kind: "paragraph",
        text,
        textHash: `hash-${text}`,
        documentStart: 0,
        documentEnd: text.length,
        analysisWindowOverlap: null,
        eligibility: { eligible: true, reasons: [] },
        maskedRanges: [],
      },
    ],
    unmappableNodeIds: [],
  } as unknown as DocumentStructure;
}

interface HarnessProps {
  overrides?: Partial<ReviewWorkspaceProps>;
}

function Harness({ overrides = {} }: HarnessProps): React.ReactNode {
  const [store] = useState<WorkspaceStore>(() => overrides.store ?? createWorkspaceStore());
  const [report, setReport] = useState<ConsistencyReport | null>(
    overrides.consistencyResult ?? null,
  );
  const props: ReviewWorkspaceProps = {
    store,
    consistencyResult: report,
    onConsistencyResult: (next) => {
      setReport(next);
      overrides.onConsistencyResult?.(next);
    },
    lens: "all",
    hasProfile: false,
    onBack: vi.fn(),
    onOpenProfile: vi.fn(),
    onOpenSettings: vi.fn(),
    ...overrides,
  };
  return (
    <AnnouncementProvider>
      <ReviewWorkspace {...props} />
    </AnnouncementProvider>
  );
}

function renderWorkspace(overrides: Partial<ReviewWorkspaceProps> = {}) {
  return render(<Harness overrides={overrides} />);
}

const SEND_LABEL = /Send \d+ words and review/;

const MIXED_QUOTE_TEXT = 'He said "yes" and "more" and \u201cno\u201d.';

interface AcquiredOptions {
  profile: StyleProfile;
  policy: GovernanceProfile;
  capabilities: AnalysisCapabilities;
}

function mixedQuoteContext() {
  const resolved = documentOnlyPolicy();
  return createProfileReviewContext({
    profile: resolved.profile,
    policy: resolved.governance,
    capabilities: NO_PROFILE_CAPABILITIES,
    text: MIXED_QUOTE_TEXT,
  });
}

function seedQuoteProfile(): string {
  const base = createEmptyProfile("Workspace quotes");
  const profile = StyleProfileSchema.parse({
    ...base,
    typography: { ...base.typography, doubleQuotes: "curly" },
  });
  const record = createRecord(profile.id, profile.name, "2026-01-01T00:00:00.000Z", profile);
  const published = publishDraft(record, "2026-01-02T00:00:00.000Z").record;
  saveProfileRecord(published);
  setActiveProfile(published.id);
  return published.id;
}

describe("ReviewWorkspace", () => {
  beforeEach(() => {
    window.localStorage.clear();
    __resetPersistedStore();
    mocks.acquire.mockReset();
    mocks.probe.mockReset();
    mocks.getStructuredSnapshot.mockReset();
    mocks.runConsistencyReview.mockReset();
    mocks.providerConfigured = true;
    mocks.probe.mockResolvedValue(NO_PROFILE_WORD_CAPABILITIES);
    mocks.acquire.mockResolvedValue(createNoProfileDocumentContext());
    mocks.getStructuredSnapshot.mockResolvedValue(SNAPSHOT);
    mocks.runConsistencyReview.mockResolvedValue(issueReport());
    installConsent(false);
  });

  it("shows Style results immediately in the one-card tray with coverage", async () => {
    renderWorkspace();

    expect(await screen.findByText(/This date is ambiguous/)).toBeInTheDocument();
    expect(screen.getByText(/Showing consistency checks only/)).toBeInTheDocument();
    expect(screen.getByText(/Stays on this computer/)).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Style coverage" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Copy log" })).toBeInTheDocument();
  });

  it("gathers Substance consent inline and adds Substance items when ready", async () => {
    const user = userEvent.setup();
    const { store } = { store: createWorkspaceStore() };
    renderWorkspace({ store });

    await screen.findByText(/This date is ambiguous/);
    expect(screen.getByRole("switch", { name: "Allow Substance" })).toBeInTheDocument();
    await user.click(screen.getByRole("switch", { name: "Allow Substance" }));
    expect(loadState().settings.consistencyReviewConsent).toBe(true);
    await user.click(await screen.findByRole("button", { name: SEND_LABEL }));

    expect(await screen.findByText("Completion date differs")).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Substance coverage" })).toBeInTheDocument();
    expect(mocks.runConsistencyReview).toHaveBeenCalledTimes(1);
    expect(store.getSnapshot().itemsByEngine.substance.length).toBe(1);

    const headline = screen.getByRole("button", { name: "Completion date differs" });
    await user.click(headline);
    await user.click(screen.getByRole("button", { name: "Statement A" }));
    expect(screen.getByText(/Statement A is correct; fix Statement B/)).toBeInTheDocument();
  });

  it("keeps Style items when the Substance run is cancelled", async () => {
    installConsent(true);
    let rejectRun: (cause: Error) => void = () => undefined;
    mocks.runConsistencyReview.mockImplementation(
      (_request: unknown, options?: { signal?: AbortSignal }) =>
        new Promise((_resolve, reject) => {
          rejectRun = reject;
          options?.signal?.addEventListener("abort", () => reject(new Error("aborted")), {
            once: true,
          });
        }),
    );
    const user = userEvent.setup();
    renderWorkspace();

    await screen.findByText(/This date is ambiguous/);
    await user.click(await screen.findByRole("button", { name: SEND_LABEL }));
    await user.click(await screen.findByRole("button", { name: "Cancel review" }));
    rejectRun(new Error("aborted"));

    await waitFor(() => expect(screen.getByText(/cancelled/i)).toBeInTheDocument());
    expect(screen.getByText(/This date is ambiguous/)).toBeInTheDocument();
  });

  it("copies a summary and a log, and shows per-lens items only for the chosen lens", async () => {
    installConsent(true);
    const user = userEvent.setup();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
    const { rerender } = render(<Harness overrides={{ lens: "style" }} />);

    await screen.findByText(/This date is ambiguous/);
    await user.click(screen.getByRole("button", { name: "Copy log" }));
    expect(writeText).toHaveBeenCalledWith(expect.stringContaining("This date is ambiguous"));

    await user.click(await screen.findByRole("button", { name: SEND_LABEL }));
    await waitFor(() => expect(mocks.runConsistencyReview).toHaveBeenCalledTimes(1));
    expect(screen.queryByText("Completion date differs")).not.toBeInTheDocument();

    rerender(<Harness overrides={{ lens: "substance" }} />);
    expect(await screen.findByText("Completion date differs")).toBeInTheDocument();
    expect(screen.queryByText(/This date is ambiguous/)).not.toBeInTheDocument();
  });

  it("warns through diffBlocks and re-checks locally", async () => {
    const user = userEvent.setup();
    const store = createWorkspaceStore();
    const readStructure = vi
      .fn()
      .mockResolvedValueOnce(structureWith("block-1", "before"))
      .mockResolvedValue(structureWith("block-1", "after"));
    renderWorkspace({ store, readStructure });

    await screen.findByText(/This date is ambiguous/);
    const item: ReviewItem = sampleReviewItem({
      key: "substance-1",
      engine: "substance",
      passages: [
        {
          role: "this",
          label: "Section 1",
          excerpt: "before",
          locator: { nodeId: "block-1", label: "Section 1" },
        },
      ],
    });
    act(() => {
      store.setItems("substance", [item]);
    });
    act(() => {
      window.dispatchEvent(new Event("focus"));
    });

    expect(await screen.findByText("1 item may have changed")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Re-check" }));
    expect(mocks.acquire).toHaveBeenCalledTimes(2);
    expect(store.getStatus("substance-1")).toBe("needsRecheck");
    expect(screen.queryByText("1 item may have changed")).toBeNull();
  });

  it("shows an error with Try again when the document cannot be read", async () => {
    mocks.acquire.mockRejectedValueOnce(new Error("The document could not be read in this host."));
    const user = userEvent.setup();
    renderWorkspace();

    expect(await screen.findByText(/could not be read in this host/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText(/This date is ambiguous/)).toBeInTheDocument();
    expect(mocks.acquire).toHaveBeenCalledTimes(2);
  });

  it("shows a disabled Send reason while the local size read is pending", async () => {
    installConsent(true);
    mocks.getStructuredSnapshot.mockReturnValue(new Promise(() => undefined));
    renderWorkspace();

    await screen.findByText(/This date is ambiguous/);
    const send = screen.getByRole("button", { name: "Send and review" });
    expect(send).toBeDisabled();
    expect(screen.getByText("Measuring the document…")).toBeInTheDocument();
  });

  it("keeps the card shell free of dead ends and shows status in words", async () => {
    const user = userEvent.setup();
    renderWorkspace();
    await screen.findByText(/This date is ambiguous/);

    const card = screen.getByRole("article", { name: /This date is ambiguous/ });
    await user.click(within(card).getByRole("button", { name: /This date is ambiguous/ }));
    expect(within(card).getByRole("button", { name: "Acknowledge and skip" })).toBeEnabled();
  });

  it("disables update-profile on a no-profile group card with the view reason", async () => {
    const user = userEvent.setup();
    mocks.acquire.mockResolvedValue(mixedQuoteContext());
    renderWorkspace({ hasProfile: false });

    const summary = await screen.findByRole("region", { name: "Document style summary" });
    const summaryUpdates = within(summary).getAllByRole("button", {
      name: "Update your profile to match the document",
    });
    expect(summaryUpdates.length).toBeGreaterThan(0);
    summaryUpdates.forEach((button) => expect(button).toBeDisabled());
    const card = await screen.findByRole("article", { name: /Double quotation marks/ });
    await user.click(within(card).getByRole("button", { name: /Double quotation marks/ }));
    const update = within(card).getByRole("button", {
      name: "Update your profile to match the document",
    });
    expect(update).toBeDisabled();
    expect(
      within(card).getByText("Updating your profile is not available in this view."),
    ).toBeInTheDocument();
    await user.click(update);
    expect(screen.queryByText("Update your profile?")).toBeNull();
    expect(screen.queryByText("Profile updated to match the document.")).toBeNull();
  });

  it("calls the profile adoption handler once from a profile-aware group card", async () => {
    const user = userEvent.setup();
    const onUpdateProfile = vi.fn();
    seedQuoteProfile();
    mocks.acquire.mockImplementation((options: AcquiredOptions) =>
      Promise.resolve(
        createProfileReviewContext({
          profile: options.profile,
          policy: options.policy,
          capabilities: options.capabilities,
          text: MIXED_QUOTE_TEXT,
        }),
      ),
    );
    renderWorkspace({ hasProfile: true, onUpdateProfile });

    const card = await screen.findByRole("article", { name: /Double quotation marks/ });
    await user.click(within(card).getByRole("button", { name: /Double quotation marks/ }));
    const update = within(card).getByRole("button", {
      name: "Update your profile to match the document",
    });
    expect(update).toBeEnabled();
    await user.click(update);
    await user.click(within(card).getByRole("button", { name: "Apply" }));
    await user.click(await screen.findByText("Update profile"));

    await waitFor(() => expect(onUpdateProfile).toHaveBeenCalledTimes(1));
    expect(onUpdateProfile).toHaveBeenCalledWith({
      path: ["typography", "doubleQuotes"],
      value: "straight",
    });
  });
});
