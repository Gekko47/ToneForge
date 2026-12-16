import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createEmptyProfile, StyleProfileSchema } from "../../../../src/core/domain/StyleProfile";
import { createRecord } from "../../../../src/core/domain/ProfileRecord";
import { sampleFinding } from "../../../fixtures/sampleDocs";
import { findHome } from "../../../helpers/homePage";

/**
 * `settings.autoScan` was persisted and defaulted but read nowhere.
 *
 * The observer started unconditionally, so a user who turned auto-scan off got
 * exactly the same behaviour as one who left it on. The setting was a stored
 * intention with no effect — the same class of defect as the ignore list being
 * written and then discarded, and the reason these tests drive the real Dashboard
 * rather than asserting on a helper that only exists to be asserted on.
 */

const mocks = vi.hoisted(() => ({
  loadState: vi.fn(),
  createDocumentObserver: vi.fn(),
  emitStatus: null as ((status: unknown) => void) | null,
  prepareReformatHost: vi.fn(),
  isTrackedEditingEnabled: vi.fn(),
  reformatDocument: vi.fn(),
  applyReviewedPlan: vi.fn(),
  saveReviewDecision: vi.fn(),
}));

const FULL_CAPABILITIES = {
  supportsInsertText: true,
  supportsReplaceText: true,
  supportsInsertParagraph: true,
  supportsInsertBreak: true,
  supportsStyles: true,
  supportsParagraphFormat: true,
  supportsCharacterFormat: true,
  supportsResetCharacterFormatting: true,
  supportsListLevel: true,
  supportsRevisions: true,
  supportsSelection: true,
  supportsRangedReplacement: true,
  supportsParagraphResolution: true,
  supportsHighlight: true,
  supportsContextMenuApi: true,
  supportsRibbonUpdate: true,
  supportsTables: true,
  supportsHeadersFooters: true,
  supportsSections: true,
  supportsTrackedChangeInspection: true,
  supportsInsertOoxml: true,
  hostName: "Word" as const,
  hostVersion: "16.0",
};

/**
 * Re-establish every mock's behaviour.
 *
 * `vitest.config.ts` sets `mockReset: true`, which clears implementations as
 * well as calls. A `vi.fn(impl)` therefore returns `undefined` by the time a
 * test body runs, so the observer would be `undefined` and `observerRef` would
 * hold nothing — the component under test would be broken by the fixture, and
 * the failure would read as a wiring bug.
 */
function installMockBehaviour(): void {
  mocks.createDocumentObserver.mockImplementation(
    (options?: { onStatus?: (s: unknown) => void }) => {
      // Keep the status callback so a test can drive a scan result, which is the
      // only way to exercise the preview decision without a real Word host.
      mocks.emitStatus = options?.onStatus ?? null;
      return {
        startObserver: vi.fn(),
        stopObserver: vi.fn(),
        onDocumentChanged: vi.fn(),
      };
    },
  );
  mocks.prepareReformatHost.mockResolvedValue(null);
  mocks.isTrackedEditingEnabled.mockReturnValue(false);
  mocks.reformatDocument.mockResolvedValue({
    plan: null,
    report: { findings: [], coverage: null },
  });
  mocks.applyReviewedPlan.mockResolvedValue({
    applied: true,
    verified: true,
    results: [],
    tracking: {},
    stale: false,
    outcome: {},
  });
  mocks.saveReviewDecision.mockReturnValue(undefined);
}

vi.mock("../../../../src/core/state/persistence", () => ({
  loadState: () => mocks.loadState(),
  saveState: vi.fn(),
  ignoreFinding: vi.fn(),
  restoreFinding: vi.fn(),
  subscribeToState: () => () => undefined,
}));

vi.mock("../../../../src/core/state", () => ({
  loadState: () => mocks.loadState(),
  saveState: vi.fn(),
  subscribeToState: () => () => undefined,
}));

/*
 * Delegates to the spy and returns whatever it produced.
 *
 * Returning a fresh literal here instead would make `mockImplementation` in a
 * test invisible, and the test would then assert against a spy the component
 * never kept a handle to.
 */
vi.mock("../../../../src/word/documentObserver", () => ({
  createDocumentObserver: (options: unknown) => mocks.createDocumentObserver(options),
}));

vi.mock("../../../../src/reformat", () => ({
  prepareReformatHost: mocks.prepareReformatHost,
  applyReviewedPlan: mocks.applyReviewedPlan,
  isTrackedEditingEnabled: mocks.isTrackedEditingEnabled,
  reformatDocument: mocks.reformatDocument,
}));

vi.mock("../../../../src/core/state/reviewSession", () => ({
  ensureReviewSession: vi.fn(() => ({ invalidatedBy: [] })),
  loadReviewSession: vi.fn(() => null),
  saveReviewDecision: mocks.saveReviewDecision,
}));

vi.mock("../../../../src/taskpane/components/ProfileEditor", () => ({
  default: function ProfileEditorStub({ onRecordSaved }: { onRecordSaved?: () => void }) {
    return (
      <button type="button" onClick={onRecordSaved}>
        Save profile
      </button>
    );
  },
}));

import PaneRouter from "../../../../src/taskpane/shell/PaneRouter";
import { __resetPersistedStore } from "../../../../src/taskpane/state/usePersistedState";

function stateWithProfile(autoScan: boolean) {
  const profile = StyleProfileSchema.parse(createEmptyProfile("Learned style profile"));
  const record = createRecord(profile.id, profile.name, profile.createdAt, profile);
  return {
    version: 11,
    profileRecords: { [record.id]: record },
    activeProfileId: record.id,
    semanticProfileRecords: {},
    activeSemanticProfileId: null,
    ignoredFindings: [],
    governanceProfiles: {},
    governanceHistory: {},
    activeGovernanceProfileId: null,
    settings: {
      llmProvider: "mock" as const,
      openAiCredentialMode: "broker" as const,
      semanticOptIn: false,
      autoScan,
    },
    providerConnections: [],
  };
}

describe("settings.autoScan", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    installMockBehaviour();
    window.localStorage.clear();
    /*
     * `usePersistedState` caches its snapshot at module scope, and that cache is
     * what the Dashboard reads `autoScan` from. Without this reset the second
     * test sees the first test's `autoScan: true` and the gate looks broken when
     * it is working — module state is not a mock, so `clearAllMocks` does not
     * reach it.
     */
    __resetPersistedStore();
  });

  it("starts the observer when auto-scan is on", () => {
    mocks.loadState.mockReturnValue(stateWithProfile(true));

    render(<PaneRouter initialPage="review" />);

    const observers = mocks.createDocumentObserver.mock.results.map((r) => r.value);
    expect(observers.some((o) => o?.startObserver.mock.calls.length > 0)).toBe(true);
  });

  it("creates the observer but does not start it when auto-scan is off", () => {
    // The stored intention the user set in Settings, honoured.
    mocks.loadState.mockReturnValue(stateWithProfile(false));

    render(<PaneRouter initialPage="review" />);

    const observers = mocks.createDocumentObserver.mock.results.map((r) => r.value);
    expect(observers.length).toBeGreaterThan(0);
    expect(observers.every((o) => o?.startObserver.mock.calls.length === 0)).toBe(true);
  });

  it("still offers Re-scan now when auto-scan is off", () => {
    // If the manual control vanished with auto-scan, turning the setting off
    // would remove the only way to get a findings list at all.
    mocks.loadState.mockReturnValue(stateWithProfile(false));

    render(<PaneRouter initialPage="review" />);

    expect(screen.getByRole("button", { name: "Re-scan now" })).toBeEnabled();
  });
});

describe("the whole-document action row", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    installMockBehaviour();
    window.localStorage.clear();
    __resetPersistedStore();
    mocks.loadState.mockReturnValue(stateWithProfile(true));
  });

  it("offers no whole-document Apply outside the section that lists what it writes", () => {
    /*
     * The row used to carry an "Apply all changes" button that applied the whole
     * plan, sitting beside a Pending Changes section whose own Apply did the same
     * thing. Two controls, two different meanings of "all", and the one outside
     * the list applied changes the user had not been shown.
     */
    render(<PaneRouter initialPage="review" />);

    expect(screen.queryByRole("button", { name: /apply all/i })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Re-scan now" })).toBeEnabled();
  });

  it("accepts a status update from the observer", async () => {
    /*
     * The observer reports a status; the Dashboard must accept it without
     * error. This is the path that delivers findings to the UI.
     */
    render(<PaneRouter initialPage="review" />);
    const emit = mocks.emitStatus;
    expect(emit).not.toBeNull();

    await act(async () => {
      emit?.({
        phase: "fresh",
        lastScan: "2026-01-01T00:00:00.000Z",
        dirtyCount: 0,
        stale: false,
        hostUnavailable: false,
        findings: [],
        coverage: { complete: true },
        reviewSessionIdentity: {
          documentId: "doc-1",
          documentVersion: "v1",
          contentHash: "content-1",
          structuralHash: "structure-1",
          profileId: "44444444-4444-4444-8444-444444444444",
          profileRevision: 1,
          governancePolicyRevision: 1,
          coverageFingerprint: "coverage-1",
        },
        currentRunId: "r1",
        lastAcceptedRunId: "r1",
        documentVersion: "v1",
        supersededRuns: 0,
        error: null,
      });
    });

    // The observer was created and remains functional.
    const observers = mocks.createDocumentObserver.mock.results.map((r) => r.value);
    expect(observers.length).toBeGreaterThan(0);
  });

  it("shows no findings before a scan completes", () => {
    /*
     * The findings list starts empty before any scan result arrives. The
     * FindingTypeList is empty and the page shows the no-findings state.
     */
    render(<PaneRouter initialPage="review" />);

    expect(screen.getByText(/no open findings/i)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Accept/ })).not.toBeInTheDocument();
  });

  it("drives a scan when Re-scan now is pressed", async () => {
    const user = userEvent.setup();
    /*
     * "Some observer was driven", not "the newest one was".
     *
     * The observer effect re-runs while the capability probe resolves, so
     * several observers exist and the one in the ref is whichever the last run
     * left there. Pinning to a specific instance would assert React's effect
     * ordering rather than the behaviour: what matters is that pressing the
     * button makes the pane ask its observer for a scan.
     */
    render(<PaneRouter initialPage="review" />);
    const before = mocks.createDocumentObserver.mock.results.length;
    await user.click(screen.getByRole("button", { name: "Re-scan now" }));

    const observers = mocks.createDocumentObserver.mock.results
      .slice(0, before)
      .map((result) => result.value);
    expect(observers.length).toBeGreaterThan(0);
    expect(observers.some((observer) => observer?.onDocumentChanged.mock.calls.length > 0)).toBe(
      true,
    );
  });

  it("shows the finding in the type list after a scan", async () => {
    /*
     * The finding appears as a type row in the FindingTypeList. The overlay
     * behavior (Skip, Accept, etc.) is tested in findingDetailOverlay.test.tsx.
     * ponytail: don't test the same thing twice.
     */
    const finding = sampleFinding();
    render(<PaneRouter initialPage="review" />);
    const emit = mocks.emitStatus;
    expect(emit).not.toBeNull();

    act(() => {
      emit?.({
        phase: "fresh",
        lastScan: "2026-01-01T00:00:00.000Z",
        dirtyCount: 1,
        stale: false,
        hostUnavailable: false,
        findings: [finding],
        coverage: { complete: true },
        deterministicCoverage: { complete: true },
        reviewSessionIdentity: {
          documentId: "doc-1",
          documentVersion: "v1",
          contentHash: "content-1",
          structuralHash: "structure-1",
          profileId: "44444444-4444-4444-8444-444444444444",
          profileRevision: 1,
          governancePolicyRevision: 1,
          coverageFingerprint: "coverage-1",
        },
        currentRunId: "r1",
        lastAcceptedRunId: "r1",
        documentVersion: "v1",
        supersededRuns: 0,
        error: null,
      });
    });

    /*
     * The finding appears as a type row with the rule name as the heading.
     *
     * The fixture carries no `ruleId`, so the row is keyed on the category and
     * named from it: "Em dash", the words the profile editor uses. This used to
     * read "EmDash" — the category leaf with its first letter capitalised, which
     * is a key rather than a sentence (ADR-0155).
     */
    const typeRow = await screen.findByRole("button", { name: /em dash/i });
    expect(typeRow).toBeInTheDocument();
  });
  it("applies one Accept through the overlay with one shell announcement and one live region", async () => {
    const finding = sampleFinding();
    const previewFinding = sampleFinding({
      id: "44444444-4444-4444-8444-444444444444",
    });
    const previewResult = {
      plan: {
        id: "55555555-5555-4555-8555-555555555555",
        docHash: "v1",
        baseDocId: "doc-1",
        createdAt: "2026-01-01T00:00:00.000Z",
        changes: [
          {
            id: "66666666-6666-4666-8666-666666666666",
            type: "replaceText",
            range: { start: 0, end: 12, unit: "character" },
            payload: { text: "replacement text" },
            findingId: previewFinding.id,
            precondition: { kind: "text", expectedText: "original text" },
            approvalRequired: false,
            approvalState: "notRequired",
          },
        ],
        conflicts: [],
      },
      report: { findings: [previewFinding], coverage: null },
      sharedCoverage: null,
    };
    let resolvePreview: ((value: unknown) => void) | null = null;
    const previewPromise = new Promise<unknown>((resolve) => {
      resolvePreview = resolve;
    });
    mocks.prepareReformatHost.mockResolvedValue(FULL_CAPABILITIES);
    mocks.reformatDocument.mockReturnValue(previewPromise);
    render(<PaneRouter initialPage="review" />);
    act(() => {
      mocks.emitStatus?.({
        phase: "fresh",
        lastScan: "2026-01-01T00:00:00.000Z",
        dirtyCount: 1,
        stale: false,
        hostUnavailable: false,
        findings: [finding],
        coverage: { complete: true },
        deterministicCoverage: { complete: true },
        reviewSessionIdentity: {
          documentId: "doc-1",
          documentVersion: "v1",
          contentHash: "content-1",
          structuralHash: "structure-1",
          profileId: "44444444-4444-4444-8444-444444444444",
          profileRevision: 1,
          governancePolicyRevision: 1,
          coverageFingerprint: "coverage-1",
        },
        currentRunId: "r1",
        lastAcceptedRunId: "r1",
        documentVersion: "v1",
        supersededRuns: 0,
        error: null,
      });
    });

    fireEvent.click(await screen.findByRole("button", { name: /em dash/i }, { timeout: 15000 }));
    await waitFor(() => expect(mocks.reformatDocument).toHaveBeenCalled(), { timeout: 15000 });
    await act(async () => {
      resolvePreview?.(previewResult);
      await previewPromise;
      await Promise.resolve();
    });
    fireEvent.click(await screen.findByRole("button", { name: "Accept" }, { timeout: 15000 }));

    await waitFor(
      () =>
        expect(document.querySelector('[data-shell-announcement="true"]')).toHaveTextContent(
          "Change applied.",
        ),
      { timeout: 15000 },
    );
    expect(document.querySelectorAll('[data-shell-announcement="true"]')).toHaveLength(1);
    expect(document.querySelectorAll('[role="status"]')).toHaveLength(1);
    expect(document.querySelector('[data-shell-announcement="true"]')).toHaveTextContent(
      "Change applied.",
    );
  });

  it("records Skip in the overlay with one shell announcement and one live region", async () => {
    const finding = sampleFinding();
    render(<PaneRouter initialPage="review" />);
    act(() => {
      mocks.emitStatus?.({
        phase: "fresh",
        lastScan: "2026-01-01T00:00:00.000Z",
        dirtyCount: 1,
        stale: false,
        hostUnavailable: false,
        findings: [finding],
        coverage: { complete: true },
        deterministicCoverage: { complete: true },
        reviewSessionIdentity: {
          documentId: "doc-1",
          documentVersion: "v1",
          contentHash: "content-1",
          structuralHash: "structure-1",
          profileId: "44444444-4444-4444-8444-444444444444",
          profileRevision: 1,
          governancePolicyRevision: 1,
          coverageFingerprint: "coverage-1",
        },
        currentRunId: "r1",
        lastAcceptedRunId: "r1",
        documentVersion: "v1",
        supersededRuns: 0,
        error: null,
      });
    });

    fireEvent.click(await screen.findByRole("button", { name: /em dash/i }, { timeout: 15000 }));
    fireEvent.click(await screen.findByRole("button", { name: "Skip" }, { timeout: 15000 }));

    await waitFor(
      () =>
        expect(document.querySelector('[data-shell-announcement="true"]')).toHaveTextContent(
          "Skipped. This occurrence stays in the document unchanged.",
        ),
      { timeout: 15000 },
    );
    expect(document.querySelectorAll('[data-shell-announcement="true"]')).toHaveLength(1);
    expect(document.querySelectorAll('[role="status"]')).toHaveLength(1);
    expect(mocks.saveReviewDecision).toHaveBeenCalledTimes(1);
  });
});

describe("overlay outcome announcements", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    installMockBehaviour();
    window.localStorage.clear();
    __resetPersistedStore();
    mocks.loadState.mockReturnValue(stateWithProfile(true));
  });

  const FINDING = sampleFinding();
  const PREVIEW_FINDING = sampleFinding({ id: "44444444-4444-4444-8444-444444444444" });

  function emitScan(): void {
    act(() => {
      mocks.emitStatus?.({
        phase: "fresh",
        lastScan: "2026-01-01T00:00:00.000Z",
        dirtyCount: 1,
        stale: false,
        hostUnavailable: false,
        findings: [FINDING],
        coverage: { complete: true },
        deterministicCoverage: { complete: true },
        reviewSessionIdentity: {
          documentId: "doc-1",
          documentVersion: "v1",
          contentHash: "content-1",
          structuralHash: "structure-1",
          profileId: "44444444-4444-4444-8444-444444444444",
          profileRevision: 1,
          governancePolicyRevision: 1,
          coverageFingerprint: "coverage-1",
        },
        currentRunId: "r1",
        lastAcceptedRunId: "r1",
        documentVersion: "v1",
        supersededRuns: 0,
        error: null,
      });
    });
  }

  function change(overrides: Record<string, unknown> = {}): Record<string, unknown> {
    return {
      id: "66666666-6666-4666-8666-666666666666",
      type: "replaceText",
      range: { start: 0, end: 12, unit: "character" },
      payload: { text: "replacement text" },
      findingId: PREVIEW_FINDING.id,
      precondition: { kind: "text", expectedText: "original text" },
      approvalRequired: false,
      approvalState: "notRequired",
      ...overrides,
    };
  }

  function previewResult(changes: readonly Record<string, unknown>[]): unknown {
    return {
      plan: {
        id: "55555555-5555-4555-8555-555555555555",
        docHash: "v1",
        baseDocId: "doc-1",
        createdAt: "2026-01-01T00:00:00.000Z",
        changes,
        conflicts: [],
      },
      report: { findings: [PREVIEW_FINDING], coverage: null },
      sharedCoverage: null,
    };
  }

  async function openWithPreview(result: unknown): Promise<void> {
    let resolvePreview: ((value: unknown) => void) | null = null;
    const previewPromise = new Promise<unknown>((resolve) => {
      resolvePreview = resolve;
    });
    mocks.prepareReformatHost.mockResolvedValue(FULL_CAPABILITIES);
    mocks.reformatDocument.mockReturnValue(previewPromise);
    render(<PaneRouter initialPage="review" />);
    emitScan();
    fireEvent.click(await screen.findByRole("button", { name: /em dash/i }, { timeout: 15000 }));
    await waitFor(() => expect(mocks.reformatDocument).toHaveBeenCalled(), { timeout: 15000 });
    await act(async () => {
      resolvePreview?.(result);
      await previewPromise;
      await Promise.resolve();
    });
  }

  async function expectOutcomeAnnounced(expected: string): Promise<void> {
    const visible = await waitFor(
      () => {
        const note = document.querySelector(".tf-finding-overlay-note");
        expect(note?.textContent).toBe(expected);
        return note;
      },
      { timeout: 15000 },
    );
    await waitFor(
      () => {
        const region = document.querySelector('[data-shell-announcement="true"]');
        expect(region).toHaveTextContent(expected);
        expect(region?.textContent).toBe(visible?.textContent);
      },
      { timeout: 15000 },
    );
    expect(visible?.closest('[aria-live], [role="status"]')).toBeNull();
    expect(document.querySelectorAll('[data-shell-announcement="true"]')).toHaveLength(1);
    expect(document.querySelectorAll('[aria-live="polite"], [role="status"]')).toHaveLength(1);
  }

  it("announces a no-plan refusal once", async () => {
    render(<PaneRouter initialPage="review" />);
    emitScan();
    fireEvent.click(await screen.findByRole("button", { name: /em dash/i }, { timeout: 15000 }));
    fireEvent.click(await screen.findByRole("button", { name: "Accept" }, { timeout: 15000 }));

    await expectOutcomeAnnounced(
      "No change has been previewed for this document yet. Scan, or press Re-scan now.",
    );
  });

  it("announces a no-correction refusal once", async () => {
    await openWithPreview(previewResult([]));
    fireEvent.click(await screen.findByRole("button", { name: "Accept" }, { timeout: 15000 }));

    await expectOutcomeAnnounced(
      "The preview proposes no correction for this finding, so there is nothing to apply.",
    );
  });

  it("announces a change refusal with its reason", async () => {
    await openWithPreview(previewResult([change({ precondition: undefined })]));
    fireEvent.click(await screen.findByRole("button", { name: "Accept" }, { timeout: 15000 }));

    await expectOutcomeAnnounced(
      "Cannot apply: the change has no exact precondition, so ToneForge cannot prove the text it replaced.",
    );
  });

  it("announces a verification error once", async () => {
    mocks.applyReviewedPlan.mockResolvedValue({
      applied: false,
      verified: false,
      verificationError: "Verification failed after the write.",
      results: [],
      tracking: {},
      stale: false,
      outcome: {},
    });
    await openWithPreview(previewResult([change()]));
    fireEvent.click(await screen.findByRole("button", { name: "Accept" }, { timeout: 15000 }));

    await expectOutcomeAnnounced("Verification failed after the write.");
  });

  it("announces a thrown apply error once", async () => {
    mocks.applyReviewedPlan.mockRejectedValue(new Error("Apply threw unexpectedly."));
    await openWithPreview(previewResult([change()]));
    fireEvent.click(await screen.findByRole("button", { name: "Accept" }, { timeout: 15000 }));

    await expectOutcomeAnnounced("Apply threw unexpectedly.");
  });

  it("announces an Accept-all refusal once", async () => {
    render(<PaneRouter initialPage="review" />);
    emitScan();
    fireEvent.click(await screen.findByRole("button", { name: /em dash/i }, { timeout: 15000 }));
    fireEvent.click(
      await screen.findByRole("button", { name: "Accept all of this type" }, { timeout: 15000 }),
    );

    await expectOutcomeAnnounced(
      "No change has been previewed for this document yet. Scan, or press Re-scan now.",
    );
  });

  it("announces a skip-save failure once and keeps the overlay on the current finding", async () => {
    mocks.saveReviewDecision.mockImplementation(() => {
      throw new Error("Session storage refused.");
    });
    render(<PaneRouter initialPage="review" />);
    emitScan();
    fireEvent.click(await screen.findByRole("button", { name: /em dash/i }, { timeout: 15000 }));
    fireEvent.click(await screen.findByRole("button", { name: "Skip" }, { timeout: 15000 }));

    await expectOutcomeAnnounced("That decision could not be recorded: Session storage refused.");
    const overlay = document.querySelector(".tf-finding-overlay");
    expect(overlay).not.toBeNull();
    expect(overlay).toHaveTextContent("Go to text");
    expect(overlay?.querySelector(".tf-finding-overlay-note")).toHaveTextContent(
      "That decision could not be recorded: Session storage refused.",
    );
  });
});

describe("the review page's breadcrumb", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    installMockBehaviour();
    window.localStorage.clear();
    __resetPersistedStore();
    mocks.loadState.mockReturnValue(stateWithProfile(true));
  });

  it("returns to Home from the review page that renders inline", async () => {
    /*
     * Deterministic Review is the one destination that renders inside the
     * dashboard rather than through a page component, so it was the one page
     * with no breadcrumb at all. Its parent comes from the same map every other
     * page uses (ADR-0137), so the label is the page the press lands on.
     */
    render(<PaneRouter initialPage="review" />);

    await userEvent.click(screen.getByRole("button", { name: "Back to Home" }));

    await findHome();
  });
});
