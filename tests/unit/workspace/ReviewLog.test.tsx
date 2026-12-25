import { describe, expect, it } from "vitest";
import { buildReviewLog } from "../../../src/taskpane/workspace/reviewLog";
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
        "Location: Section 5.2, paragraph 1 and Section 5.1, paragraph 2",
        "Status: Skipped",
        "Note: This is intentional.",
        "",
        "3. Completion date differs",
        "Location: Section 4, paragraph 1 and Section 6, paragraph 2",
        "Status: Fixed",
      ].join("\n"),
    );
  });

  it("says an item with no passage concerns the whole document, and omits an empty note", () => {
    const item = sampleReviewItem({ key: "no-place", passages: [] });
    const log = buildReviewLog({
      items: [item],
      statuses: { "no-place": "open" },
      notes: { "no-place": "   " },
    });
    expect(log).toContain("Location: Whole document");
    expect(log).not.toContain("Note:");
  });

  it("treats unknown status keys as open", () => {
    const item = sampleReviewItem({ key: "unknown" });
    expect(buildReviewLog({ items: [item], statuses: {} }).startsWith("1 open · 0 resolved")).toBe(
      true,
    );
  });
});
