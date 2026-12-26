/**
 * Word reports a table's cell boundaries as tabs in the body text. They are not
 * characters anyone typed, so nothing may be reported on them or across them.
 */

import { describe, expect, it } from "vitest";
import { runDeterministicReview } from "../../../../src/analysis/deterministic/deterministicReviewEngine";
import { makeNode, makeRuleContext } from "../../rules/variants/fixtures";

/** Review `fullText`, with one paragraph node for each passage, in order. */
async function review(fullText: string, passages: readonly string[]) {
  let cursor = 0;
  const nodes = passages.map((passage) => {
    const start = fullText.indexOf(passage, cursor);
    cursor = start + passage.length;
    return makeNode(passage, start);
  });
  const { context } = makeRuleContext({ nodes, fullText });
  const report = await runDeterministicReview({ context });
  return report.findings
    .filter((finding) => finding.category.startsWith("typography."))
    .map((finding) => [finding.category, finding.range.start, finding.range.end]);
}

describe("table cell boundaries", () => {
  it("does not report the tabs Word puts between cells", async () => {
    const text = "Item\tColor\r\nRed color\tWe organize it\r\nThe end.";

    const findings = await review(text, [
      "Item",
      "Color",
      "Red color",
      "We organize it",
      "The end.",
    ]);

    expect(findings).toEqual([]);
  });

  it("still reports a tab typed inside a paragraph", async () => {
    const text = "Item\tColor\r\nRed\tcolor\tBlue";

    const findings = await review(text, ["Item", "Color", "Red\tcolor", "Blue"]);

    expect(findings).toEqual([["typography.whitespace", 15, 16]]);
  });

  it("keeps spacing matches inside their cell", async () => {
    // Trailing spaces in the first cell, a double space at the start of the next.
    const text = "Item  \t  Color\r\nand /\tor";

    const findings = await review(text, ["Item  ", "  Color", "and /", "or"]);

    findings.forEach(([, start, end]) => {
      expect(text.slice(start as number, end as number)).not.toContain("\t");
    });
    expect(findings).toContainEqual(["typography.whitespace", 4, 6]);
  });
});
