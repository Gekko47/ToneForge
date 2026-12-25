import { describe, expect, it } from "vitest";
import { assertNoDeadEnds, deadEndsIn } from "../../helpers/noDeadEnds";
import type { ReviewItem } from "../../../src/taskpane/workspace/reviewItem";
import { sampleReviewItem, sampleReviewItems } from "../../fixtures/reviewItems";
import { makeResolution } from "../../fixtures/reviewItems";

describe("no-dead-ends harness", () => {
  it("passes every fixture item", () => {
    const items = sampleReviewItems();
    expect(deadEndsIn(items)).toEqual([]);
    expect(() => assertNoDeadEnds(items, "fixtures")).not.toThrow();
  });

  it("names the item when it offers no resolution", () => {
    const items = [sampleReviewItem({ key: "empty-item", resolutions: [] })];
    expect(deadEndsIn(items)[0]?.key).toBe("empty-item");
    expect(() => assertNoDeadEnds(items, "presenter")).toThrow(/empty-item/);
  });

  it("rejects a disabled resolution without a reason", () => {
    const broken = sampleReviewItem({
      key: "silent-disabled",
      resolutions: [makeResolution("go", "edit", { enabled: false })],
    });
    expect(() => assertNoDeadEnds([broken])).toThrow(/state why/i);
  });

  it("rejects an item whose every resolution is disabled", () => {
    const explained = makeResolution("go", "edit", {
      enabled: false,
      disabledReason: "Word cannot move the caret to this passage.",
    });
    const items = [sampleReviewItem({ key: "all-disabled", resolutions: [explained] })];
    expect(deadEndsIn(items)[0]?.problems).toContain(
      "no enabled resolution: every option is disabled",
    );
    expect(() => assertNoDeadEnds(items)).toThrow(/no enabled resolution/);
  });

  it("rejects standard decisions rendered out of order", () => {
    const outOfOrder = sampleReviewItem({
      key: "bad-order",
      resolutions: [
        makeResolution("go", "edit", { placement: "passage" }),
        makeResolution("fix", "apply"),
        makeResolution("ack", "acknowledge", { placement: "quiet" }),
      ],
    });
    expect(() => assertNoDeadEnds([outOfOrder])).toThrow(/standard decisions out of order/);
  });

  it("rejects an apply resolution without a preview before semantic checks", () => {
    const raw = {
      ...sampleReviewItem({ key: "no-preview" }),
      resolutions: [
        {
          id: "fix",
          kind: "apply",
          label: "Fix",
          description: "Apply the linked change.",
          enabled: true,
        },
      ],
    } as unknown as ReviewItem;
    const report = deadEndsIn([raw])[0];
    expect(report?.key).toBe("no-preview");
    expect(report?.problems.join(" ")).toMatch(/preview/i);
  });

  it("tolerates a missing key when reporting a malformed item", () => {
    const malformed = { headline: "No key" } as unknown as ReviewItem;
    const report = deadEndsIn([malformed])[0];
    expect(report?.key).toBe("(missing key)");
  });
});
