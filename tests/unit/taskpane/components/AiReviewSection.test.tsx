import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import AiReviewSection from "../../../../src/taskpane/components/AiReviewSection";
import type { ConsistencyReport } from "../../../../src/analysis/consistency";

function report(overrides: Partial<ConsistencyReport> = {}): ConsistencyReport {
  return {
    revision: "r1",
    issues: [],
    usedModel: true,
    startedAt: "2026-09-26T00:00:00.000Z",
    finishedAt: "2026-09-26T00:00:01.000Z",
    coverage: {
      complete: true,
      statementsConsidered: 2,
      statementsTotal: 2,
      comparisonsMade: 1,
      blockOverflowSkipped: 0,
      adjudicationsUsed: 0,
      adjudicationsAvailable: 60,
      perCheck: { C1: 0, C2: 0, C3: 0, C4: 0, C5: 0, C6: 0, C7: 0, C8: 0, C9: 0, C10: 0 },
      limitations: [],
      modelAdjudicated: 0,
      quarantinedClaims: 0,
      deterministicResolved: 0,
      decisionAdjudicated: 0,
      unresolved: 0,
      gated: 0,
      reviewBandSuppressed: 0,
      budgetExceeded: 0,
      decisionParseFailed: false,
    },
    ...overrides,
  };
}

function renderSection(overrides: Partial<React.ComponentProps<typeof AiReviewSection>> = {}) {
  const props: React.ComponentProps<typeof AiReviewSection> = {
    runPanel: <div data-testid="run-panel-slot">Run panel</div>,
    result: null,
    message: null,
    notice: null,
    onDismiss: vi.fn(),
    ...overrides,
  };
  return render(<AiReviewSection {...props} />);
}

describe("AiReviewSection", () => {
  it("renders the page purpose and the injected run panel", () => {
    renderSection();

    expect(screen.getByRole("region", { name: "Consistency Review" })).toBeInTheDocument();
    expect(
      screen.getByText("Finds figures, dates, or terms that disagree across the document."),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Whole-document review, not selection; separate consent, on request."),
    ).toBeInTheDocument();
    expect(screen.getByTestId("run-panel-slot")).toBeInTheDocument();
    expect(screen.queryByRole("checkbox")).toBeNull();
    expect(document.body.textContent).not.toMatch(/unredacted/i);
  });

  it("shows a run error as an alert and a settled notice as plain text", () => {
    renderSection({
      message: "No AI provider is configured.",
      notice: "Consistency run cancelled.",
    });

    expect(screen.getByRole("alert")).toHaveTextContent("No AI provider is configured.");
    const notice = screen.getByTestId("ai-review-notice");
    expect(notice).toHaveTextContent("Consistency run cancelled.");
    expect(notice.closest('[role="alert"]')).toBeNull();
  });

  it("renders the finished report through the one results view", () => {
    renderSection({ result: report() });

    expect(screen.getByText(/Reviewed the whole document/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Dismiss/ })).toBeInTheDocument();
  });
});
