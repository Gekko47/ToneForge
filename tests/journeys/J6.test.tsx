/** J6: resolve a Substance conflict with a typed value in three actions. */
import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ConsistencyReportSchema } from "../../src/analysis/consistency";
import { AnnouncementProvider } from "../../src/taskpane/shell/announcementContext";
import { __resetPersistedStore } from "../../src/taskpane/state/usePersistedState";
import ReviewWorkspace from "../../src/taskpane/workspace/pages/ReviewWorkspace";
import { createWorkspaceStore } from "../../src/taskpane/workspace/queueStore";
import { countUserEvents } from "../helpers/journey";

const LEFT = "The works took 14 weeks.";
const RIGHT = "The summary says the works took 12 weeks.";

const word = vi.hoisted(() => ({ text: "", writes: 0, modelRuns: 0 }));

vi.mock("../../src/word/documentReader", () => ({
  getStructuredSnapshot: async () => ({
    analysisText: word.text,
    fullText: word.text,
    contentHash: word.text,
    documentId: "doc-1",
    nodes: [],
  }),
}));
vi.mock("../../src/reformat/valueAlignmentApply", () => ({
  applyValueAlignment: async (proposal: {
    range: { start: number; end: number };
    replacementText: string;
  }) => {
    word.writes += 1;
    word.text =
      word.text.slice(0, proposal.range.start) +
      proposal.replacementText +
      word.text.slice(proposal.range.end);
    return { verified: true, refusal: null };
  },
}));
vi.mock("../../src/taskpane/settings/providerComposition", () => ({
  generalProviderFromState: () => {
    word.modelRuns += 1;
    return undefined;
  },
  decisionProviderFromState: () => undefined,
  generalModelFromState: () => "m",
  decisionModelFromState: () => undefined,
  generalProviderNameFromState: () => "openrouter",
  isGeneralRoleConfigured: () => true,
}));

const report = ConsistencyReportSchema.parse({
  revision: "r1",
  issues: [
    {
      checkId: "C2",
      fingerprint: "fp-1",
      title: "Duration differs",
      detail: "Two durations.",
      severity: "warning",
      confidence: 0.9,
      actionable: true,
      nodeIds: ["a", "b"],
      evidence: { left: LEFT, right: RIGHT, sectionLeft: "1", sectionRight: "5.2" },
      verification: { tier: "direct", confidence: "high", label: "found by direct comparison" },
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
    perCheck: { C2: 1 },
    limitations: [],
    modelAdjudicated: 0,
  },
  usedModel: false,
  startedAt: "2026-12-21T10:00:00.000Z",
  finishedAt: "2026-12-21T10:01:00.000Z",
});

describe("J6 — resolving a conflict between two values", () => {
  beforeEach(() => {
    window.localStorage.clear();
    __resetPersistedStore();
    word.text = `${LEFT} ${RIGHT}`;
    word.writes = 0;
  });

  it("opens, chooses and changes in three actions, then marks it fixed locally", async () => {
    const store = createWorkspaceStore();
    render(
      <AnnouncementProvider>
        <ReviewWorkspace
          store={store}
          consistencyResult={report}
          onConsistencyResult={vi.fn()}
          lens="substance"
          hasProfile={false}
          onOpenProfile={vi.fn()}
          onOpenSettings={vi.fn()}
        />
      </AnnouncementProvider>,
    );
    const counter = countUserEvents();
    await counter.user.click(await screen.findByRole("button", { name: /Duration differs/ }));
    const statement = await screen.findByRole("button", { name: /^14 weeks, .*is right$/ });
    const key = store.getSnapshot().items[0]!.key;

    await counter.user.click(statement);
    const change = await screen.findByRole("button", { name: /Change .*5\.2.* to 14/ });
    // The preview is on screen beside the button, before anything is written.
    expect(screen.getByRole("heading", { name: "Would become" })).toBeInTheDocument();
    expect(screen.getByText("The summary says the works took 14 weeks.")).toBeInTheDocument();
    expect(word.writes).toBe(0);
    await counter.user.click(change);

    await vi.waitFor(() => expect(store.getStatus(key)).toBe("fixed"));
    expect(counter.count).toBe(3);
    expect(word.writes).toBe(1);
    expect(word.text).toBe(`${LEFT} The summary says the works took 14 weeks.`);
  });
});
