// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ConsistencyIssue } from "../../../src/analysis/consistency/contracts/report";
import AboutFinding from "../../../src/taskpane/workspace/components/AboutFinding";
import { evidenceFor, withRelated } from "../../../src/taskpane/workspace/relatedEvidence";
import { sampleReviewItem } from "../../fixtures/reviewItems";

afterEach(cleanup);

const tone = { ...sampleReviewItem(), key: "t1", engine: "tone" as const, itemClass: "T6" };
const substance = {
  ...sampleReviewItem(),
  key: "s1",
  engine: "substance" as const,
  itemClass: "C10",
  headline: "Two statements differ",
};

describe("related findings on cards", () => {
  it("tags a finding from its coverage category, and not without one", () => {
    const tagged = { coverageCategories: ["X6"] } as ConsistencyIssue;
    expect(evidenceFor([substance], () => tagged)[0]?.tags).toEqual(["C10", "X6", "qualified"]);
    expect(evidenceFor([substance], () => undefined)[0]?.tags).toEqual(["C10"]);
  });

  it("names the other finding on both and opens it", () => {
    const items = withRelated(
      [tone, substance],
      [{ from: { engine: "tone", itemId: "t1" }, to: { engine: "substance", itemId: "s1" } }],
    );
    const onOpenRelated = vi.fn();
    render(
      <AboutFinding
        item={items[0]!}
        note={undefined}
        onSelect={vi.fn()}
        onOpenRelated={onOpenRelated}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /About this finding/ }));
    fireEvent.click(screen.getByRole("button", { name: /Also flagged by Substance/ }));
    expect(onOpenRelated).toHaveBeenCalledWith("s1");
    expect(items[1]?.related[0]?.label).toBe("Also flagged by Tone");
  });
});

describe("Substance passages", () => {
  it("name the paragraph they sit in, not the claim", () => {
    const passage = {
      ...substance.passages[0]!,
      excerpt: "ten days",
      locator: { label: "A", nodeId: "claim-12", startOffset: 40 },
    };
    const [evidence] = evidenceFor(
      [{ ...substance, passages: [passage] }],
      () => undefined,
      (offset, quote) => (offset === 40 && quote === "ten days" ? "p1" : undefined),
    );
    expect(evidence?.passages).toEqual([{ nodeId: "p1", excerpt: "ten days" }]);
  });
});
