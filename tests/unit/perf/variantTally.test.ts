import { describe, expect, it } from "vitest";
import { VARIANT_RULES } from "../../../src/analysis/deterministic/rules/variantRules";
import type { VariantFamilyAdapter } from "../../../src/rules/variants/adapter";
import { summariseGroups } from "../../../src/rules/variants/groupSummary";
import { collectVariantTally } from "../../../src/rules/variants/tally";
import type { VariantScanner } from "../../../src/rules/variants/types";
import { expectWithinBudget, measureMedian, perfGuardsSkipped } from "../../helpers/perfBudget";
import { buildSyntheticDocument } from "../../helpers/syntheticDocument";
import { literalScanner, makeRuleContext } from "../rules/variants/fixtures";

/**
 * Batch 18 budgets on the synthetic 50,000-word fixture: the shared tally with
 * three representative scanners ≤ 300 ms median, summaries ≤ 50 ms on top, both
 * with the shared ×2 tolerance. Engineering ceilings, not release claims.
 */
function tokenScanner(
  family: "spelling" | "typography" | "units",
  groupKey: string,
  forms: readonly (readonly [string, string])[],
): VariantScanner {
  return literalScanner(family, groupKey, forms);
}

const SPELLING = tokenScanner("spelling", "spelling:core", [
  ["organization", "organization"],
  ["organization", "organisation"],
  ["analyze", "analyze"],
  ["analyze", "analyse"],
  ["email", "email"],
  ["email", "e-mail"],
]);
const UNITS = tokenScanner("units", "units:kilometre", [
  ["km", "km"],
  ["kilometre", "kilometre"],
  ["kilometre", "kilometer"],
  ["kilometre", "kilometres"],
  ["kilometre", "kilometers"],
]);
const TYPOGRAPHY = tokenScanner("typography", "typography:forms", [
  ["ellipsis", "..."],
  ["ellipsis", "\u2026"],
  ["dash", "--"],
  ["dash", "\u2014"],
]);
const SCANNERS = [SPELLING, UNITS, TYPOGRAPHY] as const;

function summarisableAdapter(scanner: VariantScanner): VariantFamilyAdapter {
  return {
    family: scanner.family,
    scanner,
    exactRender: true,
    profileExpectation: () => ({ mode: "silent" }),
    render: (_occurrence, targetFormId) => ({ text: targetFormId, exact: true }),
  };
}

describe("variant tally performance on 50,000 words", () => {
  const synthetic = buildSyntheticDocument({ words: 50_000, seed: 1 });
  const ruleContext = makeRuleContext({
    nodes: synthetic.nodes,
    fullText: synthetic.analysisText,
  });
  const adapters = SCANNERS.map(summarisableAdapter);

  it("tallies three representative scanners within 300 ms", async () => {
    if (perfGuardsSkipped()) {
      console.warn("[variant-tally-perf] skipped (TF_PERF=skip): no measurement was recorded");
      return;
    }
    const tally = collectVariantTally(ruleContext, SCANNERS);
    expect(tally.occurrences.length).toBeGreaterThan(0);
    expect(tally.unsupportedCount).toBe(0);

    const medianMs = await measureMedian(() => {
      // A fresh array identity forces the scan path rather than the cache.
      collectVariantTally(ruleContext, [...SCANNERS]);
    });
    console.warn(
      `[variant-tally-perf] tally median of 5 on 50,000 words: ${medianMs.toFixed(1)} ms`,
    );
    expectWithinBudget(medianMs, 300, 2, "variant tally");
  }, 60_000);

  it("summarises groups within 50 ms on top of the tally", async () => {
    if (perfGuardsSkipped()) {
      console.warn("[variant-summary-perf] skipped (TF_PERF=skip): no measurement was recorded");
      return;
    }
    const tally = collectVariantTally(ruleContext, SCANNERS);
    const summaries = summariseGroups(tally, adapters, ruleContext.policy);
    expect(summaries.length).toBeGreaterThan(0);

    const medianMs = await measureMedian(() => {
      summariseGroups(tally, adapters, ruleContext.policy);
    });
    console.warn(
      `[variant-summary-perf] summaries median of 5 on 50,000 words: ${medianMs.toFixed(1)} ms`,
    );
    expectWithinBudget(medianMs, 50, 2, "variant summaries");
  }, 60_000);

  it("runs all style variant rules together within 150 ms", async () => {
    if (perfGuardsSkipped()) {
      console.warn("[variant-rules-perf] skipped (TF_PERF=skip): no measurement was recorded");
      return;
    }
    const rules = VARIANT_RULES.filter((rule) => rule.analyze !== undefined);
    rules.forEach((rule) => {
      rule.analyze?.(ruleContext);
    });
    const medianMs = await measureMedian(() => {
      rules.forEach((rule) => {
        rule.analyze?.(ruleContext);
      });
    });
    console.warn(
      `[variant-rules-perf] all variant rules median of 5 on 50,000 words: ${medianMs.toFixed(1)} ms`,
    );
    expectWithinBudget(medianMs, 150, 2, "all variant rules");
  }, 60_000);
});
