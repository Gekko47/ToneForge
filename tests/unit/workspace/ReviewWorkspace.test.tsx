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

vi.mock("../../../src/word/contentHash", () => ({
  currentContentHash: async () => (await mocks.getStructuredSnapshot()).contentHash,
}));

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

async function press(name: string | RegExp): Promise<void> {
  await userEvent.setup().click(await screen.findByRole("button", { name }));
}

/** The first Style row, once the local scan has answered. */
async function dateRow(): Promise<HTMLElement> {
  return (await screen.findAllByRole("button", { name: DATE_ROW }))[0]!;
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

const SEND_LABEL = /Send [\d,]+ words? and review/;
const DATE_ROW = /could be read day first/;
const CONFLICT_ROW = /Completion date differs/;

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

  it("lists Style results on arrival, with coverage one tap away", async () => {
    renderWorkspace();

    expect(await dateRow()).toBeInTheDocument();
    expect(screen.getByText(/Showing checks within this document only/)).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Style coverage" })).toBeNull();
    await press("What was checked ›");
    expect(screen.getByRole("region", { name: "Style coverage" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2, name: "What was checked" })).toHaveFocus();
  });

  it("gathers Substance consent in the panel and adds Substance rows after Send", async () => {
    const store = createWorkspaceStore();
    renderWorkspace({ store });
    await dateRow();

    await press("Add Tone and Substance ›");
    await press("Allow Substance");
    expect(loadState().settings.consistencyReviewConsent).toBe(true);
    await press(SEND_LABEL);

    await press(CONFLICT_ROW);
    expect(mocks.runConsistencyReview).toHaveBeenCalledTimes(1);
    expect(store.getSnapshot().itemsByEngine.substance).toHaveLength(1);
    expect(screen.getByText("Which is right?")).toBeInTheDocument();

    await press(/Section 1\.2, is right/);
    expect(await screen.findByRole("button", { name: "Change my choice" })).toBeInTheDocument();
  });

  it("keeps Style rows when the Substance run is cancelled", async () => {
    installConsent(true);
    mocks.runConsistencyReview.mockImplementation(
      (_request: unknown, options?: { signal?: AbortSignal }) =>
        new Promise((_resolve, reject) => {
          options?.signal?.addEventListener("abort", () => reject(new Error("aborted")), {
            once: true,
          });
        }),
    );
    renderWorkspace();
    await dateRow();

    await press(SEND_LABEL);
    await press("Cancel review");

    await waitFor(() => expect(screen.getByText("Stopped")).toBeInTheDocument());
    expect(await dateRow()).toBeInTheDocument();
  });

  it("copies the review log from the status menu, per lens", async () => {
    installConsent(true);
    const user = userEvent.setup();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
    const { rerender } = render(<Harness overrides={{ lens: "style" }} />);
    await dateRow();

    await user.click(screen.getByRole("button", { name: "Showing: Open" }));
    await user.click(await screen.findByRole("menuitem", { name: "Copy review log" }));
    expect(writeText).toHaveBeenCalledWith(expect.stringContaining("could be read day first"));
    // The Style tab offers no AI run panel.
    expect(screen.queryByRole("button", { name: SEND_LABEL })).toBeNull();

    rerender(<Harness overrides={{ lens: "substance" }} />);
    await press(SEND_LABEL);
    expect(await screen.findByRole("button", { name: CONFLICT_ROW })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: DATE_ROW })).toBeNull();
  });

  it("switches tab without scanning again or cancelling a run", async () => {
    installConsent(true);
    let signal: AbortSignal | undefined;
    mocks.runConsistencyReview.mockImplementation(
      (_request: unknown, options?: { signal?: AbortSignal }) => {
        signal = options?.signal;
        return new Promise(() => undefined);
      },
    );
    const { rerender } = render(<Harness overrides={{ lens: "all" }} />);
    await dateRow();
    await press(SEND_LABEL);
    await waitFor(() => expect(signal).toBeDefined());

    for (const lens of ["style", "tone", "substance", "all"] as const) {
      rerender(<Harness overrides={{ lens }} />);
    }

    expect(signal?.aborted).toBe(false);
    expect(mocks.acquire).toHaveBeenCalledTimes(1);
  });

  it("skips, advances to the next finding, and undoes the skip", async () => {
    const store = createWorkspaceStore();
    renderWorkspace({ store });
    await userEvent.setup().click(await dateRow());
    const open = store.getSnapshot().items.length;
    const title = screen.getByRole("heading", { level: 2 }).textContent;
    expect(screen.getByRole("heading", { level: 2 })).toHaveFocus();
    expect(screen.getByText(`1 of ${open}`)).toBeInTheDocument();

    await press("Acknowledge and skip");

    expect(screen.getByText("Skipped.")).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2 })).toHaveFocus();
    expect(screen.getByText(`1 of ${open - 1}`)).toBeInTheDocument();
    await press("Undo");
    expect(
      Object.values(store.getSnapshot().statuses).filter((status) => status === "acknowledged"),
    ).toHaveLength(0);
    // The Undo button goes with the line, so focus returns to what was undone.
    expect(screen.getByRole("heading", { level: 2 })).toHaveTextContent(title ?? "-");
    expect(screen.getByRole("heading", { level: 2 })).toHaveFocus();
  });

  it("returns focus to the row on Back and on Escape", async () => {
    const user = userEvent.setup();
    renderWorkspace();
    const row = await dateRow();

    await user.click(row);
    await user.keyboard("{Escape}");
    await waitFor(() => expect(document.activeElement).toBe(row));
    await user.click(row);
    await user.click(screen.getByRole("button", { name: "Style" }));
    await waitFor(() => expect(document.activeElement).toBe(row));
  });

  it("warns through diffBlocks and re-checks locally", async () => {
    const store = createWorkspaceStore();
    const readStructure = vi
      .fn()
      .mockResolvedValueOnce(structureWith("block-1", "before"))
      .mockResolvedValue(structureWith("block-1", "after"));
    renderWorkspace({ store, readStructure });

    await dateRow();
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
    await press("Re-check");
    // Three scans: on arrival, on focus as the text had moved, and on Re-check.
    expect(mocks.acquire).toHaveBeenCalledTimes(3);
    expect(store.getStatus("substance-1")).toBe("needsRecheck");
    expect(screen.queryByText("1 item may have changed")).toBeNull();
  });

  it("shows an error with Try again when the document cannot be read", async () => {
    mocks.acquire.mockRejectedValueOnce(new Error("The document could not be read in this host."));
    renderWorkspace();

    expect(await screen.findByRole("alert")).toHaveTextContent(/could not be read in this host/);
    await press("Try again");
    expect(await dateRow()).toBeInTheDocument();
    expect(mocks.acquire).toHaveBeenCalledTimes(2);
  });

  it("shows a disabled Send reason while the local size read is pending", async () => {
    installConsent(true);
    mocks.getStructuredSnapshot.mockReturnValue(new Promise(() => undefined));
    renderWorkspace({ lens: "substance" });

    expect(await screen.findByRole("button", { name: "Send and review" })).toBeDisabled();
    expect(screen.getByText("Measuring the document…")).toBeInTheDocument();
  });

  it("publishes the same open count the tabs show", async () => {
    const onSummary = vi.fn();
    const store = createWorkspaceStore();
    renderWorkspace({ store, onSummary });
    await dateRow();

    const open = store.getSnapshot().items.length;
    await waitFor(() =>
      expect(onSummary).toHaveBeenLastCalledWith(expect.objectContaining({ open })),
    );
    expect(screen.getByRole("tab", { name: `All ${open}` })).toBeInTheDocument();
  });

  it("does not offer to update a profile where the view cannot", async () => {
    mocks.acquire.mockResolvedValue(mixedQuoteContext());
    renderWorkspace({ hasProfile: false });

    await press("Document style ›");
    const summary = screen.getByRole("region", { name: "Document style summary" });
    within(summary)
      .queryAllByRole("button", { name: "Update your profile to match the document" })
      .forEach((button) => expect(button).toBeDisabled());
    await press("Back");
    await press(/Double quotation marks/);
    await userEvent.setup().click(screen.getByRole("button", { name: /About this finding/ }));
    expect(screen.queryByText("Update your profile?")).toBeNull();
  });

  it("adopts a profile once from a profile-aware group", async () => {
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

    await press(/Double quotation marks/);
    await press("Update your profile to match the document");
    await userEvent.setup().click(await screen.findByText("Update profile"));

    await waitFor(() => expect(onUpdateProfile).toHaveBeenCalledTimes(1));
    expect(onUpdateProfile).toHaveBeenCalledWith({
      path: ["typography", "doubleQuotes"],
      value: "straight",
    });
  });
});
