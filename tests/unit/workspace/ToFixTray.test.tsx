import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import ToFixTray from "../../../src/taskpane/workspace/components/ToFixTray";
import type { ItemStatus } from "../../../src/taskpane/workspace/statuses";
import { sampleReviewItems } from "../../fixtures/reviewItems";

function statuses(entries: Record<string, ItemStatus>): Record<string, ItemStatus> {
  return entries;
}

describe("ToFixTray", () => {
  it("shows an empty queue and copies its counts", async () => {
    const onCopyLog = vi.fn();
    render(<ToFixTray items={[]} statuses={{}} onResolution={vi.fn()} onCopyLog={onCopyLog} />);

    expect(screen.getByRole("region", { name: "To fix" })).toBeInTheDocument();
    expect(screen.getByText("0 open · 0 resolved")).toBeInTheDocument();
    expect(screen.getByText("Nothing to fix.")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Copy log" }));
    expect(onCopyLog).toHaveBeenCalledWith("0 open · 0 resolved");
  });

  it("shows counts and deletes no cards while none is open", () => {
    const items = sampleReviewItems();
    render(
      <ToFixTray
        items={items}
        statuses={statuses({ "style-1": "fixed", "tone-1": "acknowledged" })}
        onResolution={vi.fn()}
        onCopyLog={vi.fn()}
      />,
    );

    expect(screen.getByText("1 open · 2 resolved")).toBeInTheDocument();
    items.forEach((item) => {
      expect(screen.getByRole("article", { name: item.headline })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: item.headline })).toHaveAttribute(
        "aria-expanded",
        "false",
      );
    });
  });

  it("keeps exactly one card expanded at a time", async () => {
    const items = sampleReviewItems();
    const first = items[0];
    const second = items[1];
    if (first === undefined || second === undefined) throw new Error("fixture items missing");
    render(<ToFixTray items={items} statuses={{}} onResolution={vi.fn()} onCopyLog={vi.fn()} />);

    const firstToggle = screen.getByRole("button", { name: first.headline });
    const secondToggle = screen.getByRole("button", { name: second.headline });

    await userEvent.click(firstToggle);
    expect(firstToggle).toHaveAttribute("aria-expanded", "true");
    expect(secondToggle).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByText(first.summary)).toBeInTheDocument();
    expect(screen.queryByText(second.summary)).toBeNull();

    await userEvent.click(secondToggle);
    expect(firstToggle).toHaveAttribute("aria-expanded", "false");
    expect(secondToggle).toHaveAttribute("aria-expanded", "true");
    expect(screen.queryByText(first.summary)).toBeNull();
    expect(screen.getByText(second.summary)).toBeInTheDocument();

    await userEvent.click(secondToggle);
    expect(secondToggle).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByText(second.summary)).toBeNull();
  });

  it("passes resolution choices for the expanded item to the callback", async () => {
    const items = sampleReviewItems();
    const first = items[0];
    if (first === undefined) throw new Error("fixture item missing");
    const onResolution = vi.fn();
    render(
      <ToFixTray items={items} statuses={{}} onResolution={onResolution} onCopyLog={vi.fn()} />,
    );

    await userEvent.click(screen.getByRole("button", { name: first.headline }));
    await userEvent.click(screen.getByRole("button", { name: "Go to" }));
    expect(onResolution).toHaveBeenCalledWith(first, first.resolutions[1]);
  });

  it("copies a plain-text log with counts and each item's details", async () => {
    const items = sampleReviewItems();
    const onCopyLog = vi.fn();
    render(
      <ToFixTray
        items={items}
        statuses={statuses({ "tone-1": "acknowledged" })}
        notes={{ "tone-1": "This is intentional." }}
        onResolution={vi.fn()}
        onCopyLog={onCopyLog}
      />,
    );

    await userEvent.click(screen.getByRole("button", { name: "Copy log" }));
    const log = onCopyLog.mock.calls[0]?.[0] as string;
    expect(log.startsWith("2 open · 1 resolved")).toBe(true);
    expect(log).toContain("1. 14 uses of -ise against 1 -ize");
    expect(log).toContain("Location: Section 2, paragraph 3");
    expect(log).toContain("Status: Acknowledged");
    expect(log).toContain("Note: This is intentional.");
  });
});
