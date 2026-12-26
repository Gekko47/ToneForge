/**
 * Working through the list: several decisions in a row, a document that moves
 * under the open finding, and the ways out of a sheet. One decision per test
 * run does not reach any of these.
 */

import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type * as CapabilityProbeModule from "../../../src/word/capabilityProbe";
import type * as SemanticServiceModule from "../../../src/taskpane/workspace/services/semanticService";
import type { AnalysisCapabilities } from "../../../src/analysis/analysisContext";
import type { GovernanceProfile } from "../../../src/core/domain/GovernanceProfile";
import { createRecord, publishDraft } from "../../../src/core/domain/ProfileRecord";
import {
  createEmptyProfile,
  StyleProfileSchema,
  type StyleProfile,
} from "../../../src/core/domain/StyleProfile";
import { saveProfileRecord, setActiveProfile } from "../../../src/core/state/persistence";
import { ConsistencyReportSchema } from "../../../src/analysis/consistency";
import { computeHomeCards, workspaceCard } from "../../../src/taskpane/pages/homeState";
import { AnnouncementProvider } from "../../../src/taskpane/shell/announcementContext";
import { createWorkspaceStore } from "../../../src/taskpane/workspace/queueStore";
import ReviewWorkspace, {
  type WorkspaceLens,
} from "../../../src/taskpane/workspace/pages/ReviewWorkspace";
import { sampleReviewItem } from "../../fixtures/reviewItems";
import { createProfileReviewContext } from "../../fixtures/profileReviewDocument";
import { NO_PROFILE_WORD_CAPABILITIES } from "../../fixtures/noProfileDocument";

const mocks = vi.hoisted(() => ({
  text: "",
  acquire: vi.fn(),
  applyReviewedPlan: vi.fn(),
  goToFinding: vi.fn(),
  applyValue: vi.fn(),
  propose: vi.fn(),
}));

vi.mock("../../../src/word/analysisAcquisition", () => ({
  acquireAnalysisContext: (options: unknown) => mocks.acquire(options),
}));
vi.mock("../../../src/word/capabilityProbe", async (importOriginal) => {
  const actual = await importOriginal<typeof CapabilityProbeModule>();
  return { ...actual, probeWordCapabilities: async () => NO_PROFILE_WORD_CAPABILITIES };
});
vi.mock("../../../src/word/documentReader", () => ({
  getStructuredSnapshot: async () => ({
    contentHash: `hash-${mocks.text.length}`,
    documentId: "doc-flow",
    capturedAt: "2026-01-01T00:00:00.000Z",
    fullText: mocks.text,
    nodes: [
      {
        nodeId: "node-0",
        type: "paragraph",
        text: mocks.text,
        sourceRange: { nodeId: "node-0", startOffset: 0, endOffset: mocks.text.length },
      },
    ],
  }),
}));
vi.mock("../../../src/reformat/orchestrator", () => ({
  applyReviewedPlan: (request: unknown) => mocks.applyReviewedPlan(request),
}));
vi.mock("../../../src/reformat", () => ({ isTrackedEditingEnabled: () => true }));
vi.mock("../../../src/taskpane/findingNavigation", () => ({ goToFinding: mocks.goToFinding }));
vi.mock("../../../src/taskpane/workspace/services/valueAlignmentService", () => ({
  proposeValueAlignment: () => mocks.propose(),
  applyProposedValue: mocks.applyValue,
}));
vi.mock("../../../src/taskpane/workspace/services/semanticService", async (importOriginal) => {
  const actual = await importOriginal<typeof SemanticServiceModule>();
  return {
    ...actual,
    readReplacementTarget: async () => ({
      status: "ok",
      target: { original: "Delivery takes 14 weeks." },
    }),
  };
});

const DOUBLED = "The work  is complete. The plan  is ready. The cost  is low.";

const statement = (n: number) => ({
  checkId: "C1",
  fingerprint: `fp${n}`,
  title: `Duration differs ${n}`,
  detail: "The two durations differ.",
  severity: "warning",
  confidence: 0.9,
  actionable: true,
  nodeIds: [`claim-l${n}`, `claim-r${n}`],
  evidence: {
    left: "Delivery takes 12 weeks.",
    right: "Delivery takes 14 weeks.",
    sectionLeft: "Section 2",
    sectionRight: "Section 5",
  },
  ranges: { left: { start: 0, end: 24 }, right: { start: 26, end: 50 } },
});

const REPORT = ConsistencyReportSchema.parse({
  revision: "r",
  issues: [statement(1)],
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

interface Acquired {
  profile: StyleProfile;
  policy: GovernanceProfile;
  capabilities: AnalysisCapabilities;
}

function seedProfile(): void {
  const profile = StyleProfileSchema.parse(createEmptyProfile("Flow profile"));
  const record = createRecord(profile.id, profile.name, "2026-01-01T00:00:00.000Z", profile);
  const published = publishDraft(record, "2026-01-02T00:00:00.000Z").record;
  saveProfileRecord(published);
  setActiveProfile(published.id);
}

function page(
  store: ReturnType<typeof createWorkspaceStore>,
  lens: WorkspaceLens,
  contentSignal = 0,
) {
  return (
    <AnnouncementProvider>
      <ReviewWorkspace
        store={store}
        consistencyResult={lens === "style" ? null : REPORT}
        onConsistencyResult={vi.fn()}
        contentSignal={contentSignal}
        lens={lens}
        hasProfile
        onOpenProfile={vi.fn()}
        onOpenSettings={vi.fn()}
      />
    </AnnouncementProvider>
  );
}

const settle = () => act(() => new Promise<void>((resolve) => setTimeout(resolve, 80)));
const sheetKey = () => document.querySelector("[data-sheet]")?.getAttribute("data-sheet");
const firstRow = () => document.querySelector<HTMLElement>("[data-row] button")!;

beforeEach(() => {
  window.localStorage.clear();
  seedProfile();
  mocks.text = DOUBLED;
  mocks.goToFinding.mockReset().mockResolvedValue({ moved: true, refused: false });
  mocks.propose.mockReset();
  mocks.propose.mockResolvedValue({
    ok: true,
    quote: "Delivery takes 14 weeks.",
    originalText: "14 weeks",
    replacementText: "12 weeks",
    dependantsNote: "Check dependent totals.",
  });
  mocks.applyValue.mockReset();
  mocks.applyValue.mockResolvedValue({ applied: true, refusal: null });
  mocks.acquire.mockReset();
  mocks.acquire.mockImplementation(async (options: Acquired) =>
    createProfileReviewContext({ ...options, text: mocks.text }),
  );
  mocks.applyReviewedPlan.mockReset();
  mocks.applyReviewedPlan.mockImplementation(async () => {
    mocks.text = mocks.text.replace("  ", " ");
    return { applied: true, verified: true, results: [{ applied: true }] };
  });
});

describe("fixing one Style finding after another", () => {
  async function open(store = createWorkspaceStore()) {
    const user = userEvent.setup();
    render(page(store, "style"));
    await waitFor(() => expect(store.getSnapshot().items.length).toBe(3));
    return { user, store };
  }

  it("names the change and tells like rows apart", async () => {
    await open();
    // Words around each place arrive once the document structure has been read.
    await settle();
    expect(screen.getAllByRole("button", { name: "Remove extra space" })).toHaveLength(3);
    const rows = [...document.querySelectorAll("[data-row]")].map((row) => row.textContent);
    expect(new Set(rows).size).toBe(3);
  });

  it("holds the next fix until the last one is checked, and keeps the sheet", async () => {
    const { user, store } = await open();
    let release = (): void => undefined;
    const gate = new Promise<void>((resolve) => (release = resolve));
    mocks.acquire.mockImplementation(async (options: Acquired) => {
      await gate;
      return createProfileReviewContext({ ...options, text: mocks.text });
    });

    await user.click(firstRow());
    await user.click(screen.getByRole("button", { name: "Remove extra space" }));
    await settle();
    expect(screen.getByRole("button", { name: "Remove extra space" })).toBeDisabled();
    expect(screen.getByText(/Checking the document after the last change/)).toBeInTheDocument();

    await act(async () => release());
    await settle();
    expect(store.getSnapshot().items.map((item) => item.key)).toContain(sheetKey());
    await user.click(screen.getByRole("button", { name: "Remove extra space" }));
    await settle();
    expect(mocks.applyReviewedPlan).toHaveBeenCalledTimes(2);
    expect(store.counts()).toEqual({ open: 1, resolved: 2 });
  });

  it("scans again after a refused change", async () => {
    mocks.applyReviewedPlan.mockResolvedValue({ applied: false, verified: false, results: [] });
    const { user } = await open();
    const scans = mocks.acquire.mock.calls.length;
    await user.click(firstRow());
    await user.click(screen.getByRole("button", { name: "Remove extra space" }));
    await settle();
    expect(mocks.acquire.mock.calls.length).toBeGreaterThan(scans);
  });

  it("returns focus to the link a list sheet was opened from", async () => {
    const { user } = await open();
    await user.click(screen.getByRole("button", { name: /What was checked/ }));
    await user.click(screen.getByRole("button", { name: "Back" }));
    expect(document.activeElement?.textContent).toMatch(/What was checked/);
  });

  it("closes a finding that the new lens does not show", async () => {
    const store = createWorkspaceStore();
    const user = userEvent.setup();
    const view = render(page(store, "style"));
    await waitFor(() => expect(store.getSnapshot().items.length).toBe(3));
    await user.click(firstRow());
    view.rerender(page(store, "substance"));
    await settle();
    expect(sheetKey()).toBeUndefined();
  });
});

describe("a Substance finding", () => {
  async function chooseLeft() {
    const user = userEvent.setup();
    const store = createWorkspaceStore();
    mocks.text = "Delivery takes 12 weeks. Delivery takes 14 weeks.";
    const view = render(page(store, "substance"));
    await settle();
    await user.click(screen.getByRole("button", { name: /Duration differs 1/ }));
    return { user, store, view };
  }

  it("recommends neither statement", async () => {
    await chooseLeft();
    const [left, right] = [/^12 weeks/, /^14 weeks/].map((name) =>
      screen.getByRole("button", { name }),
    );
    expect(left!.className).toBe(right!.className);
  });

  it("shows the statement that was changed", async () => {
    const { user } = await chooseLeft();
    await user.click(screen.getByRole("button", { name: /^12 weeks/ }));
    await settle();
    await user.click(screen.getByRole("button", { name: /^Change Section 5/ }));
    await settle();
    await user.click(screen.getByRole("button", { name: "View" }));
    expect(mocks.goToFinding.mock.calls.at(-1)?.[0].range).toMatchObject({ start: 26 });
  });

  it("says when the quoted text has changed", async () => {
    const { store, view } = await chooseLeft();
    mocks.text = "Delivery takes 12 weeks. Delivery takes 99 weeks now.";
    view.rerender(page(store, "substance", 1));
    await settle();
    expect(screen.getByText("This text has changed.")).toBeInTheDocument();
  });

  it("leaves the edit prompt after Re-check and shows the result", async () => {
    mocks.propose.mockResolvedValue({ ok: false, reason: "Edit it in Word." });
    const { user } = await chooseLeft();
    await user.click(screen.getByRole("button", { name: /^12 weeks/ }));
    await settle();
    await user.click(screen.getByRole("button", { name: "Fix it myself" }));
    await user.click(screen.getByRole("button", { name: "Re-check" }));
    await settle();
    expect(screen.queryByText(/Edit the passage in Word, then re-check/)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Fix it myself" })).toBeInTheDocument();
    const sheet = document.querySelector("[data-sheet]");
    expect(sheet?.textContent).toMatch(/still disagree|re-check this item/);
  });

  it("scans Style again after a change made from a model finding", async () => {
    const { user } = await chooseLeft();
    const scans = mocks.acquire.mock.calls.length;
    mocks.applyValue.mockImplementation(async () => {
      mocks.text = "Delivery takes 12 weeks. Delivery takes 12 weeks.!";
      return { applied: true, refusal: null };
    });
    await user.click(screen.getByRole("button", { name: /^12 weeks/ }));
    await settle();
    await user.click(screen.getByRole("button", { name: /^Change Section 5/ }));
    await settle();
    expect(mocks.acquire.mock.calls.length).toBeGreaterThan(scans);
  });

  it("does not carry a refusal to another finding", async () => {
    mocks.applyValue.mockResolvedValue({ applied: false, refusal: "The text moved." });
    const { user } = await chooseLeft();
    await user.click(screen.getByRole("button", { name: /^12 weeks/ }));
    await settle();
    await user.click(screen.getByRole("button", { name: /^Change Section 5/ }));
    await settle();
    expect(screen.getByText("The text moved.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Substance" }));
    expect(screen.queryByText("The text moved.")).not.toBeInTheDocument();
  });

  it("asks before Cancel throws typed wording away", async () => {
    const { user } = await chooseLeft();
    await user.click(screen.getByRole("button", { name: /^12 weeks/ }));
    await settle();
    await user.click(screen.getByRole("button", { name: "Write a replacement" }));
    await user.type(await screen.findByLabelText("Replacement wording"), " Mine.");
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.getByText("Discard your wording?")).toBeInTheDocument();
  });
});

describe("what survives the next review", () => {
  const anchored = (key: string, offset: number) =>
    sampleReviewItem({ key, engine: "style", anchor: { identity: "same", offset } });

  it("keeps a skip on its own occurrence when both move", () => {
    const store = createWorkspaceStore();
    store.setItems("style", [anchored("k@100", 100), anchored("k@110", 110)]);
    store.setStatus("k@100", "acknowledged");
    store.setItems("style", [anchored("k@110", 110), anchored("k@120", 120)]);
    expect(store.getStatus("k@110")).toBe("acknowledged");
    expect(store.getStatus("k@120")).toBe("open");
  });

  it("still counts an applied replacement when the next review drops it", () => {
    const store = createWorkspaceStore();
    store.setItems("tone", [sampleReviewItem({ key: "t", engine: "tone" })]);
    store.setStatus("t", "fixed");
    store.setItems("tone", []);
    expect(store.counts()).toEqual({ open: 0, resolved: 1 });
  });

  it("tells Home there is nothing open", () => {
    const card = computeHomeCards({
      setup: {} as never,
      deterministic: null,
      semantic: null,
      consistency: REPORT,
      activeDeterministicProfile: null,
      activeSemanticProfile: null,
    } as never).consistency;
    const summary = {
      open: 0,
      openByLens: { style: 0, tone: 0, substance: 0 },
      scanning: false,
      running: false,
      stale: false,
      error: "none" as const,
      finishedAt: "2026-12-21T10:01:00.000Z",
      sheetOpen: false,
    };
    expect(workspaceCard(card, summary, "substance", "Substance").metadata).toBe(
      "No open findings",
    );
  });
});
