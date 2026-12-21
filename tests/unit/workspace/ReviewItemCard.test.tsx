import React from "react";
import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import ReviewItemCard from "../../../src/taskpane/workspace/components/ReviewItemCard";
import { AnnouncementProvider } from "../../../src/taskpane/shell/announcementContext";
import type { ReviewItem } from "../../../src/taskpane/workspace/reviewItem";
import { ITEM_STATUS_LABELS, ITEM_STATUSES } from "../../../src/taskpane/workspace/statuses";
import { makeResolution, sampleReviewItem } from "../../fixtures/reviewItems";

function detailedItem(overrides: Partial<ReviewItem> = {}): ReviewItem {
  return sampleReviewItem({
    details: {
      title: "Technical details",
      text: "Reported by the wording check.",
      rows: [
        { label: "Rule", value: "T5" },
        { label: "Confidence", value: "Checked locally" },
      ],
    },
    ...overrides,
  });
}

describe("ReviewItemCard", () => {
  it.each(ITEM_STATUSES)("shows the %s status in words", (status) => {
    const item = sampleReviewItem();
    render(
      <ReviewItemCard
        item={item}
        status={status}
        expanded={false}
        onToggle={vi.fn()}
        onResolution={vi.fn()}
      />,
    );
    expect(screen.getByText(ITEM_STATUS_LABELS[status])).toBeInTheDocument();
  });

  it("keeps the body collapsed until expanded", async () => {
    const item = sampleReviewItem();
    const onToggle = vi.fn();
    render(
      <ReviewItemCard
        item={item}
        status="open"
        note="Intentional."
        expanded={false}
        onToggle={onToggle}
        onResolution={vi.fn()}
        related={<button type="button">Also flagged</button>}
      />,
    );

    expect(screen.getByRole("article", { name: item.headline })).toBeInTheDocument();
    const toggle = screen.getByRole("button", { name: item.headline });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByText("Tone")).toBeInTheDocument();
    expect(screen.getByText(/High priority/).querySelector("svg")).not.toBeNull();
    expect(screen.getByText(/Moderate confidence/).querySelector("svg")).not.toBeNull();
    expect(screen.queryByText(item.summary)).toBeNull();
    expect(screen.queryByText(/Why it matters/)).toBeNull();
    expect(screen.queryByRole("button", { name: "Fix" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Also flagged" })).toBeNull();

    await userEvent.click(toggle);
    expect(onToggle).toHaveBeenCalledWith(item.key);
  });

  it("shows passages, why it matters, resolutions, related chips and details when expanded", async () => {
    const item = detailedItem();
    const onResolution = vi.fn();
    render(
      <ReviewItemCard
        item={item}
        status="needsRecheck"
        note="Changed in section 5.2."
        expanded
        onToggle={vi.fn()}
        onResolution={onResolution}
        related={<button type="button">Also flagged</button>}
      />,
    );

    expect(screen.getByText(item.summary)).toBeInTheDocument();
    expect(screen.getByText(/Why it matters:/)).toBeInTheDocument();
    expect(screen.getByText("Note: Changed in section 5.2.")).toBeInTheDocument();
    expect(screen.getByText("This passage")).toBeInTheDocument();
    expect(screen.getByText("Compared with")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Also flagged" })).toBeInTheDocument();
    expect(screen.getByText("Needs re-check")).toBeInTheDocument();

    const resolutions = screen.getByRole("group", { name: "Resolutions" });
    const buttons = Array.from(resolutions.querySelectorAll("button")).map(
      (button) => button.textContent,
    );
    expect(buttons).toEqual(["Fix", "Go to", "Acknowledge and skip", "Not an issue", "Next"]);

    const related = screen.getByRole("button", { name: "Also flagged" });
    const details = screen.getByRole("button", { name: "Technical details" });
    expect(details).toHaveAttribute("aria-expanded", "false");
    expect(details.tabIndex).toBe(0);
    expect(
      related.compareDocumentPosition(details) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(screen.queryByText("Reported by the wording check.")).toBeNull();

    await userEvent.click(details);
    expect(details).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText("Reported by the wording check.")).toBeInTheDocument();
    expect(screen.getByText("Rule")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Fix" }));
    expect(onResolution).toHaveBeenCalledTimes(1);
    expect(onResolution).toHaveBeenCalledWith(item, item.resolutions[0]);
  });

  it("shows a disabled resolution's reason instead of offering a dead end", () => {
    const disabled = makeResolution("go", "edit", {
      enabled: false,
      disabledReason: "Word cannot move the caret to this passage.",
    });
    const item = sampleReviewItem({ resolutions: [makeResolution("fix", "apply"), disabled] });
    render(
      <ReviewItemCard
        item={item}
        status="open"
        expanded
        onToggle={vi.fn()}
        onResolution={vi.fn()}
      />,
    );

    expect(screen.getByText("Word cannot move the caret to this passage.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Go to" })).toBeDisabled();
  });

  it("follows reading order with the keyboard", async () => {
    const user = userEvent.setup();
    const item = sampleReviewItem();
    const { container } = render(
      <ReviewItemCard
        item={item}
        status="open"
        expanded
        onToggle={vi.fn()}
        onResolution={vi.fn()}
        related={<button type="button">Also flagged</button>}
      />,
    );

    const expected = [
      item.headline,
      "Fix",
      "Go to",
      "Acknowledge and skip",
      "Not an issue",
      "Next",
      "Also flagged",
    ];
    for (const label of expected) {
      await user.tab();
      expect(document.activeElement).toHaveTextContent(label);
    }
    const focusable = Array.from(
      container.querySelectorAll<HTMLElement>("button, summary, [tabindex]"),
    ).filter((element) => element.tabIndex >= 0);
    expect(focusable.map((element) => element.textContent).slice(0, expected.length)).toEqual(
      expected,
    );
  });

  it("announces expansion through the pane's live region", async () => {
    const item = sampleReviewItem();
    function Harness(): React.ReactNode {
      const [expanded, setExpanded] = React.useState(false);
      return (
        <ReviewItemCard
          item={item}
          status="open"
          expanded={expanded}
          onToggle={() => setExpanded((value) => !value)}
          onResolution={vi.fn()}
        />
      );
    }

    render(
      <AnnouncementProvider>
        <Harness />
      </AnnouncementProvider>,
    );
    await userEvent.click(screen.getByRole("button", { name: item.headline }));
    await waitFor(
      () =>
        expect(document.querySelector('[data-shell-announcement="true"]')).toHaveTextContent(
          `${item.headline} expanded`,
        ),
      { timeout: 3000 },
    );
  });

  it("keeps banned vocabulary out of the card", () => {
    const item = detailedItem();
    const { container } = render(
      <ReviewItemCard
        item={item}
        status="open"
        expanded
        onToggle={vi.fn()}
        onResolution={vi.fn()}
      />,
    );
    expect(container.textContent).not.toMatch(
      /unredacted|deterministic|semantic|baseline|dimension|adjudication|fingerprint|cluster/i,
    );
  });
});
