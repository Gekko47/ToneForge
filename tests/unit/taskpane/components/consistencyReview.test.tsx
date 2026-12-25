import { describe, expect, it, vi } from "vitest";
import { act, render, screen, waitFor } from "@testing-library/react";
import ConsistencyReviewProgress from "../../../../src/taskpane/components/ConsistencyReviewProgress";
import { AnnouncementProvider } from "../../../../src/taskpane/shell/announcementContext";

/**
 * These tests assert what the review surface is forbidden to do, mostly:
 *
 * - the results must show coverage and both compared statements, and must label
 *   a low-confidence finding as advisory.
 *
 * The run panel and its inline consent are covered in
 * `tests/unit/workspace/RunPanel.test.tsx`; the Substance page wiring is covered
 * in `tests/unit/workspace/ReviewWorkspace.test.tsx` and `tests/journeys/J2.test.tsx`.
 */

describe("consistency progress", () => {
  it("shows the current phase and announces it through the shell region", async () => {
    render(
      <AnnouncementProvider>
        <ConsistencyReviewProgress
          progress={{
            phase: "adjudicating",
            fraction: 0.7,
            message: "Reviewing candidate 3 of 9…",
          }}
          onCancel={() => undefined}
        />
      </AnnouncementProvider>,
    );
    expect(screen.getByText(/candidate 3 of 9/)).toBeInTheDocument();
    await waitFor(
      () =>
        expect(document.querySelector('[data-shell-announcement="true"]')).toHaveTextContent(
          /candidate 3 of 9/,
        ),
      { timeout: 3000 },
    );
  });

  it("marks a cancelled run as partial rather than finished without an alert region", () => {
    render(
      <ConsistencyReviewProgress
        progress={{ phase: "adjudicating", fraction: 0.7, message: "Reviewing…" }}
        cancelled
        onCancel={() => undefined}
      />,
    );
    const notice = screen.getByText(/Review cancelled.*partial/i);
    expect(notice).toBeInTheDocument();
    expect(notice.closest('[role="alert"]')).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("cancels a pending progress announcement when the progress surface unmounts", () => {
    vi.useFakeTimers();
    try {
      function Host({ show }: { show: boolean }) {
        return (
          <AnnouncementProvider>
            {show ? (
              <ConsistencyReviewProgress
                progress={{ phase: "comparing", fraction: 0.2, message: "Comparing claims…" }}
                onCancel={() => undefined}
              />
            ) : null}
          </AnnouncementProvider>
        );
      }

      const view = render(<Host show />);
      act(() => {
        vi.advanceTimersByTime(100);
      });
      view.rerender(<Host show={false} />);
      act(() => {
        vi.advanceTimersByTime(400);
      });

      expect(document.querySelector('[data-shell-announcement="true"]')).toHaveTextContent("");
    } finally {
      vi.useRealTimers();
    }
  });
});
