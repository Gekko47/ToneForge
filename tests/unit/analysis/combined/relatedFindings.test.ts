import { describe, expect, it } from "vitest";
import {
  relatedFindings,
  type RelatedEvidence,
} from "../../../../src/analysis/combined/relatedFindings";
import type { DocumentStructure } from "../../../../src/analysis/structure/types";
import { expectWithinBudget, measureMedian } from "../../../helpers/perfBudget";

const SENTENCE = "The delay was caused by the contractor.";
const structureOf = (...texts: string[]): DocumentStructure =>
  ({
    blocks: texts.map((text, index) => ({ nodeId: `n${index}`, text })),
  }) as unknown as DocumentStructure;
const structure = structureOf(`Some context. ${SENTENCE}`, "Another paragraph.");

function item(
  engine: RelatedEvidence["engine"],
  itemId: string,
  tags: string[],
  excerpt = SENTENCE,
  nodeId?: string,
): RelatedEvidence {
  return { engine, itemId, tags, passages: [{ excerpt, nodeId }] };
}

describe("relatedFindings", () => {
  it.each([
    ["style", "spelling", "substance", "C1"],
    ["style", "units", "substance", "C6"],
    ["tone", "T6", "substance", "qualified"],
    ["tone", "T15", "style", "terminology"],
    ["tone", "T16", "substance", "X6"],
  ] as const)("links %s %s with %s %s on one sentence", (from, fromTag, to, toTag) => {
    const links = relatedFindings(
      [item(from, "a", [fromTag]), item(to, "b", [toTag], "contractor", "n0")],
      structure,
    );
    expect(links).toEqual([
      { from: { engine: from, itemId: "a" }, to: { engine: to, itemId: "b" } },
    ]);
  });

  it("links nothing for unrelated kinds, one engine, or different sentences", () => {
    const none = [
      [item("style", "a", ["spelling"]), item("substance", "b", ["C2"])],
      [item("substance", "a", ["C1"]), item("substance", "b", ["X6"])],
      [item("style", "a", ["spelling"]), item("substance", "b", ["C1"], "Another paragraph.")],
      [item("tone", "a", ["T6"]), item("substance", "b", ["C2"])],
    ];
    none.forEach((pair) => expect(relatedFindings(pair, structure)).toEqual([]));
  });

  it("handles 5,000 items across engines quickly", async () => {
    const texts = Array.from({ length: 2500 }, (_, index) => `Sentence number ${index}.`);
    const big = structureOf(...texts);
    const evidence = texts.flatMap((text, index) => [
      item("style", `s${index}`, ["spelling"], text),
      item("substance", `c${index}`, ["C1"], text),
    ]);

    expect(relatedFindings(evidence, big)).toHaveLength(2500);
    const median = await measureMedian(() => {
      relatedFindings(evidence, big);
    });
    if (process.env.npm_lifecycle_event !== "test:coverage") {
      expectWithinBudget(median, 50, 2, "related findings");
    }
  });
});
