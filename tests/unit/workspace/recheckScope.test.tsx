/** A re-check asked from a finding sends text for that finding's engine only. */

import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type * as CapabilityProbeModule from "../../../src/word/capabilityProbe";
import type * as RunAreaModule from "../../../src/taskpane/workspace/useRunArea";
import { ConsistencyReportSchema } from "../../../src/analysis/consistency";
import { AnnouncementProvider } from "../../../src/taskpane/shell/announcementContext";
import { createWorkspaceStore } from "../../../src/taskpane/workspace/queueStore";
import ReviewWorkspace from "../../../src/taskpane/workspace/pages/ReviewWorkspace";
import { createProfileReviewContext } from "../../fixtures/profileReviewDocument";
import { NO_PROFILE_WORD_CAPABILITIES } from "../../fixtures/noProfileDocument";
import { toneReportFixture } from "../analysis/tone/reportFixture";

const mocks = vi.hoisted(() => ({ text: "", sendTone: vi.fn() }));

/* The real run area, with its Tone result out of date and its sender watched. */
vi.mock("../../../src/taskpane/workspace/useRunArea", async (importOriginal) => {
  const actual = await importOriginal<typeof RunAreaModule>();
  return {
    ...actual,
    useRunArea: (options: Parameters<typeof actual.useRunArea>[0]) => {
      const area = actual.useRunArea(options);
      return { ...area, tone: { ...area.tone, stale: true, recheck: mocks.sendTone } };
    },
  };
});
vi.mock("../../../src/word/analysisAcquisition", () => ({
  acquireAnalysisContext: async (options: object) =>
    createProfileReviewContext({ ...(options as ContextOptions), text: mocks.text }),
}));
vi.mock("../../../src/word/capabilityProbe", async (importOriginal) => {
  const actual = await importOriginal<typeof CapabilityProbeModule>();
  return { ...actual, probeWordCapabilities: async () => NO_PROFILE_WORD_CAPABILITIES };
});
vi.mock("../../../src/word/documentReader", () => ({
  getStructuredSnapshot: async () => ({
    contentHash: `hash-${mocks.text.length}`,
    documentId: "doc-scope",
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
vi.mock("../../../src/reformat", () => ({ isTrackedEditingEnabled: () => true }));

type ContextOptions = Parameters<typeof createProfileReviewContext>[0];

const REPORT = ConsistencyReportSchema.parse({
  revision: "r",
  issues: [
    {
      checkId: "C1",
      fingerprint: "fp1",
      title: "Duration differs",
      detail: "The two durations differ.",
      severity: "warning",
      confidence: 0.9,
      actionable: true,
      nodeIds: ["claim-l", "claim-r"],
      evidence: {
        left: "Delivery takes 12 weeks.",
        right: "Delivery takes 14 weeks.",
        sectionLeft: "Section 2",
        sectionRight: "Section 5",
      },
      ranges: { left: { start: 0, end: 24 }, right: { start: 26, end: 50 } },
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

const settle = () => act(() => new Promise<void>((resolve) => setTimeout(resolve, 80)));

describe("re-checking from a finding", () => {
  it("does not send text for Tone from a Substance finding", async () => {
    const user = userEvent.setup();
    const store = createWorkspaceStore();
    const toneResult = { report: (await toneReportFixture()).report, fullText: "", blocks: [] };
    const page = (contentSignal: number) => (
      <AnnouncementProvider>
        <ReviewWorkspace
          store={store}
          consistencyResult={REPORT}
          onConsistencyResult={vi.fn()}
          toneResult={toneResult}
          onToneResult={vi.fn()}
          contentSignal={contentSignal}
          lens="substance"
          hasProfile={false}
          onOpenProfile={vi.fn()}
          onOpenSettings={vi.fn()}
        />
      </AnnouncementProvider>
    );
    mocks.text = "Delivery takes 12 weeks. Delivery takes 14 weeks.";
    const view = render(page(0));
    await settle();
    await user.click(screen.getByRole("button", { name: /Duration differs/ }));
    mocks.text = "Delivery takes 12 weeks. Delivery takes 99 weeks now.";
    view.rerender(page(1));
    await settle();

    await user.click(screen.getByRole("button", { name: "Re-check" }));
    await settle();
    expect(mocks.sendTone).not.toHaveBeenCalled();

    // The same out-of-date result is sent when the whole list is re-checked.
    await user.click(screen.getByRole("button", { name: "Substance" }));
    await user.click(screen.getByRole("button", { name: "Re-check" }));
    expect(mocks.sendTone).toHaveBeenCalledTimes(1);
  });
});
