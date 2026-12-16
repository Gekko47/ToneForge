import { describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import SemanticReviewScope from "../../../../../src/taskpane/components/semantic/SemanticReviewScope";
import type { SemanticGate } from "../../../../../src/taskpane/semantic/gates";
import { renderWithFluent } from "../../../../helpers/fluentV9";

const BLOCKER = "There is no semantic style to review against yet.";
const ALLOWED: SemanticGate = { allowed: true, blocker: null, remedy: null };

function renderScope(
  reviewGate: SemanticGate,
  readGate: SemanticGate = ALLOWED,
  tracking = false,
): ReturnType<typeof renderWithFluent> {
  return renderWithFluent(
    <SemanticReviewScope
      scope={null}
      tracking={tracking}
      emptyReason={null}
      unavailableReason={null}
      reviewing={false}
      reviewGate={reviewGate}
      readGate={readGate}
      onReadSelection={vi.fn()}
      onReview={vi.fn()}
      onOpenSettings={vi.fn()}
      onOpenSemanticStyle={vi.fn()}
    />,
  );
}

describe("SemanticReviewScope", () => {
  it("puts the review blocker above the buttons and describes the disabled Review button with it", () => {
    renderScope({
      allowed: false,
      blocker: BLOCKER,
      remedy: { destination: "semantic-style", label: "Open Semantic Style" },
    });

    const blocker = screen.getByText(BLOCKER);
    const read = screen.getByRole("button", { name: /use current selection/i });
    const review = screen.getByRole("button", { name: /review selection/i });
    expect(review).toBeDisabled();
    expect(blocker.compareDocumentPosition(read) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(blocker.compareDocumentPosition(review) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    const describedBy = review.getAttribute("aria-describedby");
    expect(describedBy).not.toBeNull();
    expect(document.getElementById(describedBy ?? "")).toBe(blocker);
  });

  it("states tracking only when the subscription actually succeeded", () => {
    const { rerender } = renderScope(ALLOWED, ALLOWED, false);
    expect(screen.getByTestId("tf-semantic-tracking")).toHaveTextContent(
      /does not report cursor movement/i,
    );

    rerender(
      <SemanticReviewScope
        scope={null}
        tracking
        emptyReason={null}
        unavailableReason={null}
        reviewing={false}
        reviewGate={ALLOWED}
        readGate={ALLOWED}
        onReadSelection={vi.fn()}
        onReview={vi.fn()}
        onOpenSettings={vi.fn()}
        onOpenSemanticStyle={vi.fn()}
      />,
    );
    expect(screen.getByTestId("tf-semantic-tracking")).toHaveTextContent(/follows the cursor/i);
  });
});
