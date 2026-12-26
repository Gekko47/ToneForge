/** Questions, reasons and assumptions on screen (SB-14 to SB-17, ADR-0189). */
import React, { useState } from "react";
import { render, renderHook, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type * as CapabilityProbeModule from "../../../src/word/capabilityProbe";
import { ConsistencyReportSchema } from "../../../src/analysis/consistency";
import type { ConsistencyReport } from "../../../src/analysis/consistency/contracts/report";
import type { ArgumentReport } from "../../../src/analysis/consistency/contracts/argument";
import { AnnouncementProvider } from "../../../src/taskpane/shell/announcementContext";
import { argumentNotes } from "../../../src/taskpane/workspace/coverageNotes";
import { createWorkspaceStore } from "../../../src/taskpane/workspace/queueStore";
import { deriveRunPanelState } from "../../../src/taskpane/workspace/runPanelModel";
import { useRunArea } from "../../../src/taskpane/workspace/useRunArea";
import { TEN_QUESTIONS } from "../../fixtures/plantedArgument";
import { argumentOf } from "../../helpers/judgedArgument";
import {
  createNoProfileDocumentContext,
  NO_PROFILE_WORD_CAPABILITIES,
} from "../../fixtures/noProfileDocument";

const mocks = vi.hoisted(() => ({ goToFinding: vi.fn(), goToNote: vi.fn(), text: "" }));

vi.mock("../../../src/word/analysisAcquisition", () => ({
  acquireAnalysisContext: async () => createNoProfileDocumentContext(),
}));
vi.mock("../../../src/word/capabilityProbe", async (importOriginal) => ({
  ...(await importOriginal<typeof CapabilityProbeModule>()),
  probeWordCapabilities: async () => NO_PROFILE_WORD_CAPABILITIES,
}));
vi.mock("../../../src/word/documentReader", () => ({
  getStructuredSnapshot: async () => ({
    contentHash: "hash-argument",
    documentId: "doc-argument",
    capturedAt: "2026-01-01T00:00:00.000Z",
    fullText: mocks.text,
    nodes: [{ nodeId: "node-0", type: "paragraph", text: mocks.text }],
  }),
}));
vi.mock("../../../src/taskpane/findingNavigation", () => ({
  goToFinding: mocks.goToFinding,
  goToNote: mocks.goToNote,
}));
vi.mock("../../../src/reformat", () => ({ isTrackedEditingEnabled: () => true }));

import ReviewWorkspace from "../../../src/taskpane/workspace/pages/ReviewWorkspace";

const LINES = [
  ...TEN_QUESTIONS.lines,
  "# 6. Assumptions",
  "I am instructed to assume that the survey plan is accurate.",
];

function reportWith(argument: ArgumentReport): ConsistencyReport {
  return ConsistencyReportSchema.parse({
    revision: "r1",
    issues: [],
    argument,
    coverage: {
      complete: true,
      statementsConsidered: 20,
      statementsTotal: 20,
      comparisonsMade: 0,
      blockOverflowSkipped: 0,
      adjudicationsUsed: 0,
      adjudicationsAvailable: 0,
      perCheck: {},
      limitations: [],
      modelAdjudicated: 0,
    },
    usedModel: true,
    startedAt: "2026-12-26T10:00:00.000Z",
    finishedAt: "2026-12-26T10:01:00.000Z",
  });
}

const found = async (): Promise<ConsistencyReport> =>
  reportWith(
    (
      await argumentOf(LINES, [
        ...TEN_QUESTIONS.pairs,
        ["basis", "roof departs", "built to the drawings"],
      ])
    ).report,
  );

function Pane({ report }: { report: ConsistencyReport | null }): React.ReactNode {
  const [store] = useState(createWorkspaceStore);
  return (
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
    </AnnouncementProvider>
  );
}

const UNANSWERED = /No answer found to this question/;
const rowOf = (words: RegExp): HTMLElement => screen.getByText(words).closest("li") as HTMLElement;

describe("questions and answers", () => {
  beforeEach(() => {
    mocks.text = LINES.join("\n");
    mocks.goToFinding.mockResolvedValue({ refused: false });
    mocks.goToNote.mockResolvedValue({ refused: false });
  });

  it("lists every question, says which have no answer, and opens each passage", async () => {
    const user = userEvent.setup();
    render(<Pane report={await found()} />);
    expect(await screen.findAllByRole("button", { name: UNANSWERED })).toHaveLength(2);

    await user.click(screen.getByRole("button", { name: /^Questions and answers \(10\)/ }));
    expect(screen.getAllByText("Answered")).toHaveLength(8);
    expect(screen.getAllByText("No answer found")).toHaveLength(2);

    const row = rowOf(/What caused the ceiling to fall/);
    const [question, answer] = within(row).getAllByRole("button", { name: /^Go to/ });
    await user.click(question as HTMLElement);
    await user.click(answer as HTMLElement);
    expect(mocks.goToFinding.mock.calls.map(([finding]) => finding.actual)).toEqual([
      expect.stringContaining("What caused the ceiling"),
      expect.stringContaining("plaster was soaked"),
    ]);
  });

  it("lets the author correct the list, and the finding follows", async () => {
    const user = userEvent.setup();
    render(<Pane report={await found()} />);
    await user.click(await screen.findByRole("button", { name: /^Questions and answers/ }));

    const late = rowOf(/insurer should have been told/);
    await user.click(within(late).getByRole("button", { name: /^It is answered/ }));
    expect(within(late).getByText("Answered, marked by you")).toBeInTheDocument();

    const fallen = rowOf(/What caused the ceiling to fall/);
    await user.click(within(fallen).getByRole("button", { name: /^Not answered/ }));
    expect(within(fallen).getByText("No answer found, marked by you")).toBeInTheDocument();
    expect(within(fallen).queryByText(/plaster was soaked/)).toBeNull();

    await user.click(
      within(rowOf(/repairs of 2019/)).getByRole("button", { name: /^Not a question/ }),
    );
    expect(screen.queryByText(/repairs of 2019/)).toBeNull();

    await user.click(screen.getByRole("button", { name: "Back" }));
    expect(screen.queryByRole("button", { name: UNANSWERED })).toBeNull();
    expect(screen.getByRole("button", { name: /^Questions and answers \(9\)/ })).toBeVisible();
  });

  it("says so when Word cannot select the passage", async () => {
    mocks.goToFinding.mockResolvedValue({ refused: true });
    const user = userEvent.setup();
    render(<Pane report={await found()} />);
    await user.click(await screen.findByRole("button", { name: /^Questions and answers/ }));
    await user.click(screen.getByRole("button", { name: "Go to question 1" }));
    expect(await screen.findByText(/Word could not select this passage/)).toBeInTheDocument();
  });

  it("lists each assumption with who made it", async () => {
    const user = userEvent.setup();
    render(<Pane report={await found()} />);
    await user.click(await screen.findByRole("button", { name: /^Assumptions \(1\)/ }));
    expect(screen.getByText("You were instructed. Not found in use.")).toBeInTheDocument();
  });

  it("takes everything away when the report goes, as it does when permission is withdrawn", async () => {
    const { rerender } = render(<Pane report={await found()} />);
    await screen.findAllByRole("button", { name: UNANSWERED });
    rerender(<Pane report={null} />);
    await waitFor(() => expect(screen.queryByRole("button", { name: UNANSWERED })).toBeNull());
    expect(screen.queryByRole("button", { name: /^Questions and answers/ })).toBeNull();
  });

  it("offers a new Send only once the quoted words have changed", async () => {
    const report = await found();
    const store = createWorkspaceStore();
    const { useSubstanceItems } = await import("../../../src/taskpane/workspace/useSubstanceItems");
    renderHook(() => useSubstanceItems(report, store, vi.fn()));
    const item = () =>
      store.getSnapshot().items.find(({ itemClass }) => itemClass === "argument.unanswered");
    const labels = () => item()?.resolutions.map(({ label }) => label);
    store.setStatus(item()?.key ?? "", "needsRecheck");
    await waitFor(() => expect(store.getStatus(item()?.key ?? "")).toBe("open"));
    expect(labels()).not.toContain("Re-check with AI");

    mocks.text = "Nothing is left.";
    store.setStatus(item()?.key ?? "", "needsRecheck");
    await waitFor(() => expect(labels()).toContain("Re-check with AI"));
  });
});

describe("What was checked", () => {
  const empty: ArgumentReport = {
    findings: [],
    questions: [],
    assumptions: [],
    opinions: 1,
    notes: { sent: 0, compared: 0 },
  };

  it("counts what was followed, and says when no question was found", async () => {
    expect(argumentNotes(undefined)).toEqual([]);
    expect(argumentNotes(empty)).toEqual([
      "Questions: none were found in your instructions.",
      "Reasons were looked for behind 1 opinion, and 0 assumptions were followed.",
    ]);
    expect(argumentNotes((await found()).argument)[0]).toBe("Questions: 8 of 10 have an answer.");
    expect(argumentNotes({ ...empty, notes: { sent: 3, compared: 2 } })[2]).toBe(
      "Explanatory notes: 2 of 3 were compared with their sentence.",
    );
  });
});

describe("notes in a Send (EN-6)", () => {
  const panel = {
    consentGranted: true,
    providerConfigured: true,
    running: false,
    providerName: "p",
    modelName: "m",
    wordCount: 10,
  };

  it("says that notes are included, and only then", () => {
    expect(deriveRunPanelState(panel).exclusions).toMatch(/notes and comments are left out/);
    expect(deriveRunPanelState({ ...panel, notes: 2 }).exclusions).toBe(
      "Body text and 2 explanatory notes: headers, footers, other notes and comments are left out.",
    );
  });

  it("offers no note while the switch is off, whatever the last scan read", () => {
    const explanations = [{ kind: "footnote" as const, index: 0, text: "N", sentence: "S" }];
    const lines = (on: boolean): string[] => {
      const style = {
        report: { notes: { explanations } },
        governance: () => ({ scope: { checkNotesAgainstText: on } }),
      } as unknown as Parameters<typeof useRunArea>[0]["style"];
      const { result } = renderHook(() =>
        useRunArea({
          lens: "all",
          report: null,
          onReport: vi.fn(),
          toneResult: null,
          onToneResult: vi.fn(),
          aiRun: null,
          onRun: vi.fn(),
          onOpenSettings: vi.fn(),
          style,
        }),
      );
      return [result.current.substance.runPanel.exclusions];
    };
    expect(lines(false)[0]).toMatch(/^Body text only/);
    expect(lines(true)[0]).toMatch(/1 explanatory note:/);
  });
});
