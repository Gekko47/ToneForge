import { describe, expect, it } from "vitest";
import {
  ITEM_STATUS_LABELS,
  ITEM_STATUSES,
  STANDARD_DECISIONS,
  isResolvedStatus,
} from "../../../src/taskpane/workspace/statuses";

describe("workspace status vocabulary", () => {
  it("uses the one standard decision order in every lens", () => {
    expect(STANDARD_DECISIONS).toEqual([
      "Fix",
      "Go to",
      "Acknowledge and skip",
      "Not an issue",
      "Next",
    ]);
  });

  it("labels every status in plain words", () => {
    expect(ITEM_STATUSES.map((status) => ITEM_STATUS_LABELS[status])).toEqual([
      "Open",
      "Fixed",
      "Acknowledged",
      "Not an issue",
      "Deferred",
      "Needs re-check",
    ]);
  });

  it("counts only fixed, acknowledged and not-an-issue as resolved", () => {
    expect(ITEM_STATUSES.filter((status) => isResolvedStatus(status))).toEqual([
      "fixed",
      "acknowledged",
      "notAnIssue",
    ]);
  });
});
