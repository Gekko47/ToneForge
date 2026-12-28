import { describe, expect, it } from "vitest";
import { runDeterministicReview } from "../../../src/analysis/deterministic/deterministicReviewEngine";
import { createEmptyProfile, StyleProfileSchema } from "../../../src/core/domain/StyleProfile";
import { buildStyleItems } from "../../../src/taskpane/workspace/presenters/styleItems";
import { makeNode, makeRuleContext } from "../rules/variants/fixtures";

async function headlines(texts: readonly string[], change: object = {}): Promise<string[]> {
  const base = createEmptyProfile("One owner");
  const profile = StyleProfileSchema.parse({
    ...base,
    typography: { ...base.typography, doubleQuotes: "curly", apostrophes: "curly" },
    language: {
      ...base.language,
      units: { ...base.language?.units, valueSpacing: "space" },
      ...change,
    },
  });
  const nodes = texts.map((text, index) => makeNode(text, index));
  const report = await runDeterministicReview({
    context: makeRuleContext({ nodes, profile }).context,
  });
  return buildStyleItems(report).items.map(({ headline }) => headline);
}

describe("one difference is listed once (EN-1)", () => {
  it("lets a group that can make the profile's change speak for each mark", async () => {
    const found = await headlines(['It said "yes" and "no".']);
    expect(found.filter((each) => /quot/i.test(each))).toEqual([
      "Double quotation marks: Straight (4), your profile uses Curly",
    ]);
  });

  it("lets the house rule speak where the group has no change to offer", async () => {
    const found = await headlines(["The duct is 25mm wide and 30 mm deep."]);
    expect(found).toHaveLength(1);
    expect(found[0]).not.toMatch(/^Unit spacing:/);
  });

  it("keeps a group that the house rules do not settle", async () => {
    expect(await headlines(["Costs, e.g. plant, e.g. labour and eg fuel."])).toEqual([
      "Dots in e.g.: e.g. (2), eg (1)",
    ]);
    expect(await headlines(["The EOT was late. EOT 2 and EOT3 were not."])).toContain(
      "EOT with its number: EOT 2 (1), EOT3 (1)",
    );
    expect(await headlines(["See IR06 and IR 07."])).toEqual([]);
  });
});
