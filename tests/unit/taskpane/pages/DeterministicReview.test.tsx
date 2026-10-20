import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import DeterministicReview, {
  type DeterministicReviewProps,
} from "../../../../src/taskpane/pages/DeterministicReview";
import { summarizeOpenFindings } from "../../../../src/taskpane/findingsSummary";

/*
 * The page used to be six guarded blocks inside `PaneShellWithProfile`, so the
 * only way to reach any of them was to mount the whole pane with a store, an
 * observer and a probe behind it. These tests render the page with props and
 * nothing else, which is the point of lifting it out (ADR-0157).
 */
function props(overrides: Partial<DeterministicReviewProps> = {}): DeterministicReviewProps {
  return {
    onBack: vi.fn(),
    findings: [],
    findingsOpen: true,
    onToggleFindings: vi.fn(),
    onOpenGroup: vi.fn(),
    summary: summarizeOpenFindings([], () => false),
    expiredDecisions: 0,
    overlayGroup: null,
    overlayPosition: 0,
    acceptBlocker: null,
    reviewNote: null,
    onCloseOverlay: vi.fn(),
    onPreviousFinding: vi.fn(),
    onNextFinding: vi.fn(),
    onAcceptFinding: vi.fn(),
    onAcceptAllOfType: vi.fn(),
    onSkipFinding: vi.fn(),
    onIgnoreFinding: vi.fn(),
    status: { phase: "ready", stale: false, hostUnavailable: false },
    hostReadiness: { verdict: "ready", message: "" },
    previewNote: null,
    onRescanStale: vi.fn(),
    onOpenGeneralSettings: vi.fn(),
    ignoredEntries: [],
    onRestoreIgnored: vi.fn(),
    coverage: null,
    deterministicCoverage: null,
    openFindings: 0,
    coverageIncomplete: false,
    coverageOpen: false,
    onToggleCoverage: vi.fn(),
    onRescanCoverage: vi.fn(),
    uncheckedScopes: [],
    onRescanNow: vi.fn(),
    scanning: false,
    ...overrides,
  };
}

describe("DeterministicReview", () => {
  it("keeps the findings above the whole-document action", () => {
    render(<DeterministicReview {...props()} />);

    const findings = screen.getByRole("button", { name: /^Findings/ });
    const rescan = screen.getByRole("button", { name: "Re-scan now" });
    expect(
      findings.compareDocumentPosition(rescan) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("counts the list it renders, and reads its summary sentence from the summary it was given", () => {
    /*
     * Two props, two jobs: the header counts `findings`, and the sentence under
     * it is `describeOpenFindings(summary)`. They agree in the pane because the
     * router derives both from one list — and this test makes that dependency
     * visible rather than assumed, because a caller that summarised a different
     * list would otherwise show two counts and no way to tell which was wrong.
     */
    render(
      <DeterministicReview
        {...props({
          summary: {
            ...summarizeOpenFindings([], () => false),
            total: 3,
            byGroup: { language: 3, formatting: 0, structure: 0 },
          },
        })}
      />,
    );
    expect(screen.getByRole("button", { name: /^Findings/ }).textContent).toContain("0");
    expect(screen.getByText(/3 language/)).toBeTruthy();
  });

  it("names the review decisions that expired, and says nothing when none did", () => {
    const { rerender } = render(<DeterministicReview {...props({ expiredDecisions: 2 })} />);
    expect(screen.getByText(/2 review decisions expired/)).toBeTruthy();

    rerender(<DeterministicReview {...props({ expiredDecisions: 0 })} />);
    expect(screen.queryByText(/review decisions? expired/)).toBeNull();
  });

  it("repeats the unchecked scopes outside the collapsible banner", () => {
    render(<DeterministicReview {...props({ uncheckedScopes: ["Tables", "Lists"] })} />);
    expect(screen.getByText(/Not checked: Tables, Lists\./)).toBeTruthy();
  });

  it("offers the settings route only when the host is blocked", async () => {
    const user = userEvent.setup();
    const onOpenGeneralSettings = vi.fn();
    const { rerender } = render(
      <DeterministicReview
        {...props({
          hostReadiness: { verdict: "blocked", message: "Tracked editing is off." },
          onOpenGeneralSettings,
        })}
      />,
    );

    expect(screen.getByText(/Tracked editing is off\./)).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Open General Settings" }));
    expect(onOpenGeneralSettings).toHaveBeenCalledTimes(1);

    // A pending verdict is information, not a refusal, so it carries no remedy.
    rerender(
      <DeterministicReview
        {...props({ hostReadiness: { verdict: "pending", message: "Checking this host." } })}
      />,
    );
    expect(screen.queryByRole("button", { name: "Open General Settings" })).toBeNull();
    expect(screen.queryByText(/Checking this host\./)).toBeTruthy();
  });

  it("says it is rescanning while it is, and refuses a second press", async () => {
    const user = userEvent.setup();
    const onRescanNow = vi.fn();
    const { rerender } = render(
      <DeterministicReview {...props({ onRescanNow })} scanning={false} />,
    );
    await user.click(screen.getByRole("button", { name: "Re-scan now" }));
    expect(onRescanNow).toHaveBeenCalledTimes(1);

    rerender(<DeterministicReview {...props({ onRescanNow })} scanning={true} />);
    const busy = screen.getByRole("button", { name: "Re-scanning…" });
    expect(busy).toBeDisabled();
  });

  it("shows a ready host as no verdict at all", () => {
    render(<DeterministicReview {...props()} />);
    expect(screen.queryByText(/tf-readiness/)).toBeNull();
    expect(document.querySelector(".tf-readiness")).toBeNull();
  });
});
