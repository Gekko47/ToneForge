/**
 * The revision box on Review selection (findings UX §5.9): the author may edit
 * the suggestion, edited wording is checked again, and nothing offers Apply
 * while tracked editing is off.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createEmptyProfile } from "../../../../src/core/domain/StyleProfile";
import { createRecord } from "../../../../src/core/domain/ProfileRecord";
import { hashText } from "../../../../src/shared/utils/text";
import SemanticReview from "../../../../src/taskpane/pages/SemanticReview";
import { AnnouncementProvider } from "../../../../src/taskpane/shell/announcementContext";
import type { AnnouncementController } from "../../../../src/taskpane/settings/useAnnouncement";

const mocks = vi.hoisted(() => ({
  readSelectionScope: vi.fn(),
  reviewSemanticSelection: vi.fn(),
  applyApprovedSemanticRevision: vi.fn(),
  saveSemanticReviewOutcome: vi.fn(),
  announced: vi.fn(),
  /*
   * The watcher is mocked so these tests can decide, deliberately, whether the
   * host reports cursor movement. What it does with each answer is covered in
   * `selectionWatcher.test.ts`; what the *page* does is covered here, and the two
   * cannot be answered in the same test without a real Word host.
   */
  watchDocumentSelection: vi.fn(),
  stopWatchingDocumentSelection: vi.fn(),
  state: {} as Record<string, unknown>,
  trackedOn: true,
}));

vi.mock("../../../../src/word/selectionWatcher", () => ({
  watchDocumentSelection: mocks.watchDocumentSelection,
  stopWatchingDocumentSelection: mocks.stopWatchingDocumentSelection,
}));

vi.mock("../../../../src/word/selectionScope", () => ({
  readSelectionScope: mocks.readSelectionScope,
}));

vi.mock("../../../../src/analysis/semantic/semanticReviewEngine", () => ({
  reviewSemanticSelection: mocks.reviewSemanticSelection,
}));

vi.mock("../../../../src/reformat", () => ({
  isTrackedEditingEnabled: () => mocks.trackedOn,
}));

vi.mock("../../../../src/reformat/semanticApply", () => ({
  applyApprovedSemanticRevision: mocks.applyApprovedSemanticRevision,
}));

vi.mock("../../../../src/core/state/persistence", () => ({
  loadState: () => mocks.state as never,
  loadSemanticProfileRecord: (id: string) =>
    (mocks.state["semanticProfileRecords"] as Record<string, unknown>)[id] ?? null,
  loadProfileRecord: () => null,
  saveSemanticReviewOutcome: mocks.saveSemanticReviewOutcome,
}));

vi.mock("../../../../src/taskpane/settings/providerComposition", () => ({
  isRemoteProviderConfigured: () => true,
  isGeneralRoleConfigured: () => true,
  generalRegistryFromState: () => ({ name: "test-registry" }),
  createRegistryFromSettings: () => ({ name: "test" }),
}));

vi.mock("../../../../src/taskpane/settings/useAnnouncement", async (importOriginal) => {
  const actual = (await importOriginal()) as {
    useAnnouncement: (delayMs?: number) => AnnouncementController;
  };
  return {
    useAnnouncement: (delayMs?: number) => {
      const controller = actual.useAnnouncement(delayMs);
      return {
        ...controller,
        announce: (message: string, owner?: object) => {
          mocks.announced(message);
          controller.announce(message, owner);
        },
      };
    },
  };
});

const SELECTION = "The pour completed on 3 March 2026 and the cube cured for 28 days.";
const REVISED = "The pour finished on 3 March 2026 and the cube cured for 28 days.";

function anchor() {
  return {
    documentId: "doc-1",
    nodeIds: ["p-1"],
    startOffset: 0,
    endOffset: SELECTION.length,
    selectedText: SELECTION,
    selectionHash: hashText(SELECTION),
    capturedAt: "2026-10-01T09:00:00.000Z",
  };
}

function reviewResult() {
  return {
    // Real uuids: `SemanticReviewSessionSchema` requires them, and the page
    // builds its session from this result.
    reviewSessionId: "6b1d4e2a-9c33-4f8b-8a71-2d5e6f7a8b90",
    profileId: PROFILE_ID,
    profileRevision: 1,
    assessment: {
      overallAlignment: "moderate" as const,
      summary: "Two sentences carry more clauses than the profile's target.",
      observations: [
        {
          dimension: "sentenceArchitecture" as const,
          alignment: "minor_deviation" as const,
          explanation: "The second sentence runs long.",
        },
      ],
    },
    proposedRevision: REVISED,
    preservation: {
      pass: true,
      requiresAcknowledgement: false,
      originalFacts: [],
      proposedFacts: [],
      missing: [],
      added: [],
      changed: [],
      warnings: [],
      summary: "",
    },
    meaningPreservation: {
      qualificationPreserved: true,
      attributionPreserved: true,
      causationPreserved: true,
      responsibilityPreserved: true,
      certaintyPreserved: true,
    },
    actionable: true,
    providerMetadata: { provider: "test", model: "test", latencyMs: 1, attempt: 1 },
    selectionAnchor: anchor(),
  };
}

/** A real uuid: `ProfileRecordSchema` requires one, and the page reads the id back. */
const PROFILE_ID = "3f1c8f2e-6f2a-4a3f-9a5e-2f0a1b2c3d4e";

function semanticState(semanticOptIn = true): Record<string, unknown> {
  const profile = createEmptyProfile("Learned semantic style", 1, "semantic");
  return {
    version: 14,
    settings: {
      llmProvider: "mock",
      openAiCredentialMode: "broker",
      autoScan: false,
      consistencyReviewConsent: false,
      semanticOptIn,
    },
    providerConnections: [],
    activeSemanticProfileId: PROFILE_ID,
    semanticProfileRecords: {
      [PROFILE_ID]: createRecord(
        PROFILE_ID,
        "Learned semantic style",
        "2026-10-01T09:00:00.000Z",
        profile,
        "semantic",
      ),
    },
  };
}

mocks.state = semanticState();

function pageElement(overrides: Record<string, unknown> = {}) {
  return (
    <SemanticReview
      onBack={() => undefined}
      onOpenSettings={() => undefined}
      onOpenSemanticStyle={() => undefined}
      session={null}
      onSession={() => undefined}
      {...overrides}
    />
  );
}

function renderPage(overrides: Record<string, unknown> = {}) {
  return render(<AnnouncementProvider>{pageElement(overrides)}</AnnouncementProvider>);
}

describe("the revision box", () => {
  beforeEach(() => {
    mocks.state = semanticState();
    mocks.trackedOn = true;
    mocks.readSelectionScope.mockReset();
    mocks.reviewSemanticSelection.mockReset();
    mocks.applyApprovedSemanticRevision.mockReset();
    mocks.saveSemanticReviewOutcome.mockReset();
    mocks.watchDocumentSelection.mockReset();
    mocks.stopWatchingDocumentSelection.mockReset();
    mocks.announced.mockReset();
    // Subscribed, by default. Every pre-P16 test in this file would otherwise be
    // asserting against a host with no selection event, which is the degraded
    // path and is asserted separately below.
    mocks.watchDocumentSelection.mockResolvedValue(true);
    mocks.readSelectionScope.mockResolvedValue({
      status: "ok",
      scope: {
        anchor: anchor(),
        source: "selection" as const,
        documentIdVerified: true,
        paragraphCount: 1,
        coversWholeParagraph: true,
        wordCount: 14,
        verification: "paragraph-identified",
      },
    });
    mocks.reviewSemanticSelection.mockResolvedValue(reviewResult());
  });

  async function reviewSelection(): Promise<void> {
    renderPage();
    await userEvent.click(screen.getByRole("button", { name: /use current selection/i }));
    await userEvent.click(screen.getByRole("button", { name: /review selection/i }));
    await screen.findByText("Suggested revision");
  }

  async function editRevision(text: string): Promise<void> {
    await userEvent.click(screen.getByRole("tab", { name: "Final" }));
    const box = screen.getByRole("textbox", { name: "Revision wording" });
    await userEvent.clear(box);
    await userEvent.type(box, text);
  }

  it("applies the author's edit of the suggestion, as theirs", async () => {
    await reviewSelection();
    const wording = "The pour ended on 3 March 2026 and the cube cured for 28 days.";
    await editRevision(wording);

    await userEvent.click(screen.getByRole("button", { name: "Apply revision" }));

    expect(mocks.applyApprovedSemanticRevision).toHaveBeenCalledWith({
      governance: undefined,
      revision: expect.objectContaining({ revised: wording, source: "user" }),
    });
  });

  it("checks edited wording again and blocks a changed fact", async () => {
    await reviewSelection();
    await editRevision("The pour ended on 4 March 2026 and the cube cured for 28 days.");

    expect(screen.getByRole("button", { name: "Apply revision" })).toBeDisabled();
    expect(screen.getByText(/cannot be applied/i)).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Restore suggested text" }));
    expect(screen.getByRole("button", { name: "Apply revision" })).toBeEnabled();
  });

  it("offers to turn tracked editing on instead of Apply while it is off", async () => {
    mocks.trackedOn = false;
    await reviewSelection();

    expect(screen.getByRole("button", { name: "Turn on tracked editing" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Apply revision" })).toBeNull();
    expect(screen.getByRole("button", { name: "Keep original" })).toBeEnabled();
  });
});
