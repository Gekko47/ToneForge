import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import ReviewLog, { buildReviewLog } from "../../../src/taskpane/workspace/components/ReviewLog";
import type { ItemStatus } from "../../../src/taskpane/workspace/statuses";
import { sampleReviewItem, sampleReviewItems } from "../../fixtures/reviewItems";

describe("ReviewLog", () => {
  it("starts with counts, then lists headline, location, status and note", () => {
    const items = sampleReviewItems();
    const statuses: Record<string, ItemStatus> = {
      "style-1": "open",
      "tone-1": "acknowledged",
      "substance-1": "fixed",
    };
    const log = buildReviewLog({
      items,
      statuses,
      notes: { "tone-1": "  This is intentional.  " },
    });

    expect(log).toBe(
      [
        "1 open · 2 resolved",
        "",
        "1. 14 uses of -ise against 1 -ize",
        "Location: Section 2, paragraph 3",
        "Status: Open",
        "",
        "2. Summary states this more firmly than section 5.2",
        "Location: Section 5.2",
        "Status: Acknowledged",
        "Note: This is intentional.",
        "",
        "3. Completion date differs",
        "Location: Section 4, paragraph 1",
        "Status: Fixed",
      ].join("\n"),
    );
  });

  it("says when an item has no location and omits an empty note", () => {
    const item = sampleReviewItem({ key: "no-place", passages: [] });
    const log = buildReviewLog({
      items: [item],
      statuses: { "no-place": "open" },
      notes: { "no-place": "   " },
    });
    expect(log).toContain("Location: No location");
    expect(log).not.toContain("Note:");
  });

  it("treats unknown status keys as open", () => {
    const item = sampleReviewItem({ key: "unknown" });
    expect(buildReviewLog({ items: [item], statuses: {} }).startsWith("1 open · 0 resolved")).toBe(
      true,
    );
  });

  it("renders the same plain text in the log region", () => {
    const items = sampleReviewItems();
    const statuses: Record<string, ItemStatus> = { "tone-1": "deferred" };
    render(<ReviewLog items={items} statuses={statuses} />);

    const region = screen.getByRole("region", { name: "Review log" });
    expect(region.querySelector("pre")?.textContent).toBe(buildReviewLog({ items, statuses }));
    expect(region.textContent).toContain("Status: Deferred");
  });
});
