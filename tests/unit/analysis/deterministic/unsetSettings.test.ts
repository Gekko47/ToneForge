/** A setting nobody chose is never enforced. Each is proved against text that breaks its default. */
import { describe, expect, it } from "vitest";
import { createLearnedBase } from "../../../../src/analysis/deterministic/learnConventions";
import { classificationOf } from "../../../../src/analysis/deterministic/contracts";
import { runDeterministicReview } from "../../../../src/analysis/deterministic/deterministicReviewEngine";
import { createEmptyProfile, type StyleProfile } from "../../../../src/core/domain/StyleProfile";
import {
  markSettings,
  UNSETTABLE_SETTINGS,
  type UnsettableSetting,
} from "../../../../src/core/domain/unsetSettings";
import { makeNode, makeRuleContext } from "../../rules/variants/fixtures";

const BREAKS: Partial<Record<UnsettableSetting, string>> = {
  "typography.emDash": "It stopped -- then it started.",
  "typography.doubleQuotes": 'He said "stop" to them.',
  "typography.singleQuotes": "He said 'stop' to them.",
  "typography.apostrophes": "It was the engineer's view.",
  "typography.ellipsis": "It was late... and then it was not.",
  "typography.decimalSeparator": "The rate was 5,25 in that year.",
  "typography.thousandsSeparator": "There were 12,345 drawings.",
  "language.numbers.percentageSpacing": "About 5 % was lost.",
  "language.dates.formats": "It was sent on 3 February 2023.",
  "language.currency.representation": "It cost 500 GBP in all.",
  "language.currency.symbolSpacing": "It cost £ 500 in all.",
  "language.units.valueSpacing": "It weighed 10kg in all.",
  "language.units.capitalisation": "It weighed 10 KG in all.",
};

async function policyFindings(text: string, profile: StyleProfile): Promise<string[]> {
  const { context, policy } = makeRuleContext({ nodes: [makeNode(text, 0)], profile });
  const report = await runDeterministicReview({ context, resolvedPolicy: policy });
  return report.findings
    .filter((finding) => classificationOf(finding) === "policy_violation")
    .map(({ category }) => category);
}

/** Unit rules run only for units the profile names. */
function house(): StyleProfile {
  const profile = createEmptyProfile("House");
  const units = { ...profile.language.units, symbols: { kilogram: "kg" } };
  return { ...profile, language: { ...profile.language, units } };
}

describe("settings that are not set (UX-P5)", () => {
  it.each(Object.entries(BREAKS))(
    "%s is enforced when chosen, and quiet when not",
    async (setting, text) => {
      const chosen = house();
      expect((await policyFindings(text, chosen)).length).toBeGreaterThan(0);
      const all = markSettings(chosen, UNSETTABLE_SETTINGS, false);
      expect(await policyFindings(text, all)).toEqual([]);
      expect(
        (await policyFindings(text, markSettings(all, [setting], true))).length,
      ).toBeGreaterThan(0);
    },
  );

  it("starts a learned profile with nothing chosen", async () => {
    const text = Object.values(BREAKS).join(" ");
    expect(await policyFindings(text, createLearnedBase("Mine"))).toEqual([]);
  });

  it("still reports a document that mixes forms", async () => {
    const text =
      "It was the engineer's view, the client's view and the builder’s view, not the buyer's.";
    const { context, policy } = makeRuleContext({
      nodes: [makeNode(text, 0)],
      profile: createLearnedBase("Mine"),
    });
    const report = await runDeterministicReview({ context, resolvedPolicy: policy });
    expect(report.findings.map(classificationOf)).toContain("internal_inconsistency");
  });
});
