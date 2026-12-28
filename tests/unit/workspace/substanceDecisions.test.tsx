/**
 * Findings UX §10 on the Substance lens: a skip can be undone (A3), and Esc
 * does not throw away wording the author has typed.
 */

import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type * as CapabilityProbeModule from "../../../src/word/capabilityProbe";
import type * as SemanticServiceModule from "../../../src/taskpane/workspace/services/semanticService";
import { ConsistencyReportSchema } from "../../../src/analysis/consistency";
import type { ConsistencyReport } from "../../../src/analysis/consistency/contracts/report";
import { AnnouncementProvider } from "../../../src/taskpane/shell/announcementContext";
import { createWorkspaceStore } from "../../../src/taskpane/workspace/queueStore";
import type { ProfileAdoptionPatch } from "../../../src/taskpane/workspace/presenters/styleGroupOptions";
import ReviewWorkspace from "../../../src/taskpane/workspace/pages/ReviewWorkspace";
import {
  createNoProfileDocumentContext,
  NO_PROFILE_WORD_CAPABILITIES,
} from "../../fixtures/noProfileDocument";

vi.mock("../../../src/word/analysisAcquisition", () => ({
  acquireAnalysisContext: async () => createNoProfileDocumentContext(),
}));

vi.mock("../../../src/word/capabilityProbe", async (importOriginal) => {
  const actual = await importOriginal<typeof CapabilityProbeModule>();
  return { ...actual, probeWordCapabilities: async () => NO_PROFILE_WORD_CAPABILITIES };
});

vi.mock("../../../src/word/documentReader", () => ({
  getStructuredSnapshot: async () => ({
    contentHash: "hash-decisions",
    documentId: "doc-decisions",
    capturedAt: "2026-01-01T00:00:00.000Z",
    fullText: "The change completes in March.",
    nodes: [{ nodeId: "node-0", type: "paragraph", text: "The change completes in March." }],
  }),
}));

// There is no Word selection to read here.
vi.mock("../../../src/taskpane/workspace/services/semanticService", async (importOriginal) => {
  const actual = await importOriginal<typeof SemanticServiceModule>();
  return {
    ...actual,
    readReplacementTarget: async () => ({
      status: "ok",
      target: { original: "The change completes in April." },
    }),
  };
});

vi.mock("../../../src/reformat", () => ({ isTrackedEditingEnabled: () => true }));

function issueReport(names?: readonly [string, string]): ConsistencyReport {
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
        ...(names === undefined ? {} : { names }),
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

async function openConflict(
  names?: readonly [string, string],
  onUpdateProfile?: (patch: ProfileAdoptionPatch) => void,
) {
  const user = userEvent.setup();
  render(
    <AnnouncementProvider>
      <ReviewWorkspace
        store={createWorkspaceStore()}
        consistencyResult={issueReport(names)}
        onConsistencyResult={vi.fn()}
        lens="substance"
        hasProfile={false}
        onOpenSettings={vi.fn()}
        {...(onUpdateProfile === undefined ? {} : { onUpdateProfile })}
      />
    </AnnouncementProvider>,
  );
  await user.click(await screen.findByRole("button", { name: /Completion date differs/ }));
  return user;
}

describe("Substance decisions", () => {
  it("restores a skipped item from the Skipped view", async () => {
    const user = await openConflict();
    await user.click(screen.getByRole("button", { name: "Acknowledge and skip" }));
    const back = screen.queryByRole("button", { name: /^(Substance|Back)$/ });
    if (back !== null) await user.click(back);

    await user.click(screen.getByRole("button", { name: /^Showing: / }));
    await user.click(await screen.findByRole("menuitemradio", { name: "Skipped" }));
    await user.click(await screen.findByRole("button", { name: "Reopen" }));

    await user.click(screen.getByRole("button", { name: /^Showing: / }));
    await user.click(await screen.findByRole("menuitemradio", { name: "Open" }));
    expect(screen.getByRole("button", { name: /Completion date differs/ })).toBeInTheDocument();
  });

  it("asks before Esc discards typed wording", async () => {
    const user = await openConflict();
    await user.click(screen.getByRole("button", { name: /Section 1\.2, is right/ }));
    await user.click(await screen.findByRole("button", { name: "Write a replacement" }));
    await user.type(screen.getByRole("textbox", { name: "Replacement wording" }), " Soon.");

    await user.keyboard("{Escape}");

    expect(screen.getByText("Discard your wording?")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Keep editing" }));
    const box = screen.getByRole<HTMLTextAreaElement>("textbox", { name: "Replacement wording" });
    expect(box.value).toContain("Soon.");
  });

  it("waits for the author's own edit with Re-check and Back", async () => {
    const user = await openConflict();
    await user.click(screen.getByRole("button", { name: /Section 1\.2, is right/ }));
    await user.click(await screen.findByRole("button", { name: "Fix it myself" }));

    expect(screen.getByRole("button", { name: "Re-check" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Write a replacement" })).toBeNull();
    await user.click(screen.getByRole("button", { name: "Back" }));
    expect(screen.getByRole("button", { name: "Write a replacement" })).toBeInTheDocument();
  });

  it("keeps the chosen name in the profile, after asking (ST-3)", async () => {
    const update = vi.fn();
    const user = await openConflict(["Quay Wall", "Harbour Wall"], update);
    await user.click(screen.getByRole("button", { name: /Section 4\.1, is right/ }));
    await user.click(await screen.findByRole("button", { name: "Always use “Harbour Wall”" }));
    expect(update).not.toHaveBeenCalled();
    await user.click(await screen.findByRole("button", { name: "Update profile" }));

    await waitFor(() => expect(update).toHaveBeenCalledTimes(1));
    expect(update.mock.calls[0]?.[0]).toMatchObject({
      path: ["language", "terminology"],
      value: { source: "Quay Wall", replacement: "Harbour Wall" },
      add: true,
    });
  });

  it("says what is needed to keep a name when there is no profile", async () => {
    const user = await openConflict(["Quay Wall", "Harbour Wall"]);
    await user.click(screen.getByRole("button", { name: /Section 4\.1, is right/ }));
    expect(await screen.findByRole("button", { name: "Always use “Harbour Wall”" })).toBeDisabled();
    expect(screen.getByText("Add a profile to keep one name.")).toBeInTheDocument();
  });
});
