import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createRecord } from "../../../../src/core/domain/ProfileRecord";
import { createEmptyProfile } from "../../../../src/core/domain/StyleProfile";
import DebuggingPanel from "../../../../src/taskpane/components/DebuggingPanel";
import { AnnouncementProvider } from "../../../../src/taskpane/shell/announcementContext";

/*
 * The diagnostics themselves moved to `troubleshooting/checks.ts` and are
 * tested there. What is left here is the rendering: does the panel read the
 * current state, and does it show the remedy target rather than only prose.
 */
const mocks = vi.hoisted(() => ({
  loadState: vi.fn(),
  isTrackedEditingEnabled: vi.fn(() => true),
  prepareReformatHost: vi.fn(),
  probeOfficeRuntime: vi.fn(() => ({}) as Record<string, unknown>),
  isDecisionRoleConfigured: vi.fn(() => true),
}));

vi.mock("../../../../src/core/state/persistence", () => ({
  loadState: mocks.loadState,
}));

vi.mock("../../../../src/reformat", () => ({
  isTrackedEditingEnabled: mocks.isTrackedEditingEnabled,
  prepareReformatHost: mocks.prepareReformatHost,
}));

vi.mock("../../../../src/shared/office/diagnostics", () => ({
  probeOfficeRuntime: mocks.probeOfficeRuntime,
  formatDiagnostics: () => "diagnostics",
}));

vi.mock("../../../../src/taskpane/settings/providerComposition", () => ({
  isGeneralRoleConfigured: () => true,
  isDecisionRoleConfigured: mocks.isDecisionRoleConfigured,
}));

const PROFILE_ID = "3f1c8f2e-6f2a-4a3f-9a5e-2f0a1b2c3d4e";
const NOW = "2026-01-01T00:00:00.000Z";

/** A state with nothing standing in the way, so only the asked-for note shows. */
function healthyState(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    settings: { autoScan: true, semanticOptIn: true, decisionFallbackPolicy: "unresolved" },
    activeProfileId: PROFILE_ID,
    profileRecords: {
      [PROFILE_ID]: createRecord(
        PROFILE_ID,
        "Voice",
        NOW,
        createEmptyProfile("Voice", 1, "semantic"),
      ),
    },
    providerConnections: {},
    llmRoleBindings: {},
    ...overrides,
  };
}

beforeEach(() => {
  mocks.loadState.mockReturnValue(healthyState());
  mocks.isTrackedEditingEnabled.mockReturnValue(true);
  mocks.isDecisionRoleConfigured.mockReturnValue(true);
});

describe("DebuggingPanel", () => {
  it("shows the situation the user is actually in", () => {
    mocks.isTrackedEditingEnabled.mockReturnValue(false);
    render(<DebuggingPanel />);

    expect(screen.getByText(/will not change the document/i)).toBeInTheDocument();
    expect(screen.queryByText(/findings stop updating/i)).not.toBeInTheDocument();
  });

  it("says plainly when nothing is standing in the way", () => {
    render(<DebuggingPanel />);
    expect(screen.getByText(/nothing is currently standing in the way/i)).toBeInTheDocument();
  });

  it("names the control to change, not just the problem", () => {
    // The remedy text explains; the target tells you where to act. Without the
    // target the note is advice rather than a step.
    mocks.isTrackedEditingEnabled.mockReturnValue(false);
    render(<DebuggingPanel />);

    expect(screen.getByText(/Let ToneForge change the document/i)).toBeInTheDocument();
  });

  it("reports an Accept blocked by the review gate", () => {
    render(
      <DebuggingPanel acceptBlocker="Coverage is incomplete. Re-scan the document before applying changes." />,
    );

    expect(screen.getByText(/Accept is unavailable/i)).toBeInTheDocument();
    expect(
      screen.getByText(/Coverage is incomplete\. Re-scan the document before applying changes\./),
    ).toBeInTheDocument();
  });

  it("does not report the Accept blocker when the gate allows Accept", () => {
    render(<DebuggingPanel acceptBlocker={null} />);
    expect(screen.queryByText(/Accept is unavailable/i)).not.toBeInTheDocument();
  });

  it("routes announcements through one shell region even after both probes have run", async () => {
    // Probing and then diagnosing leaves both output blocks on screen. Two
    // polite regions reading in DOM order rather than run order is the defect
    // ADR-0062 fixed on the Dashboard, recurring on a second surface.
    mocks.prepareReformatHost.mockResolvedValue({ supportsRevisions: true });
    const { container } = render(
      <AnnouncementProvider>
        <DebuggingPanel />
      </AnnouncementProvider>,
    );

    await userEvent.click(screen.getByRole("button", { name: /check what word supports/i }));
    await waitFor(() =>
      expect(container.querySelectorAll('[aria-live="polite"], [role="status"]')).toHaveLength(1),
    );
    await userEvent.click(screen.getByRole("button", { name: /check office/i }));
    await waitFor(() => expect(container.querySelectorAll("pre")).toHaveLength(1));
    expect(screen.getByRole("list", { name: "What this version of Word supports" })).toBeVisible();

    expect(container.querySelectorAll('[aria-live="polite"], [role="status"]')).toHaveLength(1);
  });

  it("copies the diagnostics and confirms through the shell region", async () => {
    const writeText = vi.fn(async () => undefined);
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });
    mocks.prepareReformatHost.mockResolvedValue({ supportsRevisions: true });
    const { container } = render(
      <AnnouncementProvider>
        <DebuggingPanel />
      </AnnouncementProvider>,
    );

    await userEvent.click(screen.getByRole("button", { name: /check what word supports/i }));
    expect(await screen.findByText("Revisions: yes")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: /copy results/i }));
    await waitFor(() => expect(writeText).toHaveBeenCalledTimes(1));
    await waitFor(
      () =>
        expect(document.querySelector('[data-shell-announcement="true"]')).toHaveTextContent(
          /results copied/i,
        ),
      { timeout: 3000 },
    );
    expect(container.querySelectorAll('[aria-live="polite"], [role="status"]')).toHaveLength(1);
  });

  it("announces the diagnostic that ran last, not the first one to leave output", async () => {
    /*
     * Both output blocks persist, so deciding the announcement from "is there
     * a probe result" named the probe even after the runtime diagnosis had run.
     * The region then reported an action the user had just superseded.
     */
    mocks.prepareReformatHost.mockResolvedValue({ supportsRevisions: true });
    render(
      <AnnouncementProvider>
        <DebuggingPanel />
      </AnnouncementProvider>,
    );
    const status = document.querySelector('[data-shell-announcement="true"]');

    await userEvent.click(screen.getByRole("button", { name: /check what word supports/i }));
    await waitFor(() => expect(status).toHaveTextContent(/word was checked/i), {
      timeout: 3000,
    });

    await userEvent.click(screen.getByRole("button", { name: /check office/i }));
    await waitFor(() => expect(status).toHaveTextContent(/office was checked/i), {
      timeout: 3000,
    });
  });

  it("reports a withdrawn raw-text consent while the provider and profile are ready", () => {
    // Both prerequisites hold, so the only explanation on offer elsewhere is
    // one the user has already resolved.
    mocks.loadState.mockReturnValue(
      healthyState({
        settings: { autoScan: true, semanticOptIn: false, decisionFallbackPolicy: "unresolved" },
      }),
    );
    render(<DebuggingPanel />);

    expect(screen.getByText(/not allowed to send your text/i)).toBeInTheDocument();
    expect(screen.getByText(/Allow Selection/i)).toBeInTheDocument();
  });

  it("reports unresolved comparisons when no decision model is bound", () => {
    mocks.isDecisionRoleConfigured.mockReturnValue(false);
    mocks.loadState.mockReturnValue(
      healthyState({
        settings: { autoScan: true, semanticOptIn: true, decisionFallbackPolicy: "unresolved" },
        llmRoleBindings: {},
      }),
    );

    render(
      <DebuggingPanel
        consistency={{
          usedModel: true,
          complete: true,
          limitations: [],
          unresolved: 3,
          decisionParseFailed: false,
        }}
      />,
    );

    expect(screen.getByText(/left some conflicts unclear/i)).toBeInTheDocument();
  });

  it("reports a parse failure when the decision model returns unreadable output", () => {
    render(
      <DebuggingPanel
        consistency={{
          usedModel: true,
          complete: true,
          limitations: [],
          unresolved: 5,
          decisionParseFailed: true,
        }}
      />,
    );

    expect(screen.getByText(/answers could not be read/i)).toBeInTheDocument();
  });

  it("says nothing about the decision role when the run left nothing unresolved", () => {
    render(
      <DebuggingPanel
        consistency={{
          usedModel: true,
          complete: true,
          limitations: [],
          unresolved: 0,
          decisionParseFailed: false,
        }}
      />,
    );

    expect(screen.queryByText(/left some conflicts unclear/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/answers could not be read/i)).not.toBeInTheDocument();
  });
});
