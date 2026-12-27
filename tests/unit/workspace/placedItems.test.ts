import { describe, expect, it, vi } from "vitest";
import type { ReviewPassage } from "../../../src/taskpane/workspace/reviewItem";
import { buildPlacedItems } from "../../../src/taskpane/workspace/presenters/placedItems";

interface At {
  readonly excerpt: string;
  readonly mark: [number, number];
}
const SPOKEN = "We can't say, and nobody won't.";
const places: At[] = [
  { excerpt: SPOKEN, mark: [25, 30] },
  { excerpt: "It didn't rain.", mark: [3, 9] },
  { excerpt: SPOKEN, mark: [3, 8] },
];
const passageOf = ({ excerpt, mark }: At): ReviewPassage => ({
  role: "this",
  label: "Findings",
  excerpt,
  locator: { label: "Findings", nodeId: excerpt },
  marks: [mark],
});

function build(goTo = vi.fn()) {
  const finding = { key: "k", headline: "h", summary: "s", whyItMatters: "w", places };
  return buildPlacedItems(
    [finding],
    () => ({
      engine: "tone",
      itemClass: "neighbour",
      priority: "medium",
      confidence: "moderate",
      recheck: { mode: "live" },
    }),
    passageOf,
    { goTo, skip: vi.fn(), accept: vi.fn() },
  );
}

describe("a finding with several words in one paragraph", () => {
  it("quotes the paragraph once, with each word marked in order", () => {
    const [item] = build().items;
    expect(item?.passages.map(({ excerpt, marks }) => [excerpt, marks])).toEqual([
      [
        SPOKEN,
        [
          [3, 8],
          [25, 30],
        ],
      ],
      ["It didn't rain.", [[3, 9]]],
    ]);
  });

  it("goes to the passage beside the button", () => {
    const goTo = vi.fn();
    const { items, onResolution } = build(goTo);
    const [item] = items;
    const second = item?.resolutions.filter(({ placement }) => placement === "passage")[1];
    if (item === undefined || second === undefined) throw new Error("no second passage");
    onResolution(item, second);
    expect(goTo).toHaveBeenCalledWith(expect.anything(), places[1]);
  });
});
