import { describe, expect, it } from "vitest";
import {
  roundTripCheck,
  UNIT_VARIANTS_ADAPTER,
  VARIANT_ADAPTERS,
  VARIANT_KEY_ENTRIES,
  VARIANT_SCANNERS,
  collectVariantTally,
} from "../../../../src/rules/variants";
import { findUnitVariantIssues } from "../../../../src/rules/variants/unitVariants";
import { VARIANT_RULES } from "../../../../src/analysis/deterministic/rules/variantRules";
import { ruleByCategory } from "../../../../src/analysis/deterministic/ruleRegistry";
import { DOCUMENT_ONLY_RULE_IDS } from "../../../../src/analysis/deterministic/documentOnlyPolicy";
import { DETERMINISTIC_REPORTED_ONLY_CATEGORIES } from "../../../../src/changes/deterministicChanges";
import { FINDING_LABELS } from "../../../../src/taskpane/findingLabels";
import { createEmptyProfile, StyleProfileSchema } from "../../../../src/core/domain/StyleProfile";
import { expectWithinBudget, measureMedian, perfGuardsSkipped } from "../../../helpers/perfBudget";
import { buildSyntheticDocument } from "../../../helpers/syntheticDocument";
import { makeNode, makeRuleContext } from "./fixtures";

function profileWithUnits(units: { internalConsistency?: boolean; systemMix?: boolean }) {
  const base = createEmptyProfile("Unit variants");
  return StyleProfileSchema.parse({ ...base, variants: { units } });
}

function run(text: string, units: { internalConsistency?: boolean; systemMix?: boolean } = {}) {
  const profile = profileWithUnits(units);
  const ruleContext = makeRuleContext({ nodes: [makeNode(text, 0)], profile });
  return findUnitVariantIssues(ruleContext, [UNIT_VARIANTS_ADAPTER.scanner]);
}

describe("unit family lexicon", () => {
  it("reuses every shared variantKey unit surface rather than duplicating it", () => {
    const shared = VARIANT_KEY_ENTRIES.filter((entry) => entry.family === "units");
    expect(shared.length).toBeGreaterThan(0);
    shared.forEach((entry) => {
      entry.surfaces.forEach((surface) => {
        const emits: { groupKey: string; formId: string }[] = [];
        UNIT_VARIANTS_ADAPTER.scanner.scan(`2 ${surface}`, (groupKey, formId) => {
          emits.push({ groupKey, formId });
        });
        expect(emits.some((hit) => hit.groupKey === `units:${entry.key.split(":")[1]}`)).toBe(true);
      });
    });
  });

  it("ignores compound and non-unit text instead of guessing", () => {
    ["5 m/s", "10 kg\u00b7m", "5 kg\u00b2", "3 items", "2 March"].forEach((text) => {
      const emits: string[] = [];
      UNIT_VARIANTS_ADAPTER.scanner.scan(text, (groupKey) => emits.push(groupKey));
      expect(emits, text).toEqual([]);
    });
  });
});

describe("unit context guards", () => {
  it("does not read currency amounts with a trailing m as metre measurements", () => {
    expect(run("The walls are 5 m, 6 m and 7 m; the costs are £5m and £2m.")).toEqual([]);
    expect(run("The walls are 5 m, 6 m and 7 m; the costs are GBP 5m and USD 2m.")).toEqual([]);
  });

  it("leaves an ambiguous unspaced bare m out of spacing findings", () => {
    expect(run("The walls are 5 m, 6 m and the job took 6m float.")).toEqual([]);
  });

  it("still reports an unspaced bare m when length context is explicit", () => {
    const findings = run("The wall is 5 m high, the beam is 5 m long and the gap is 6m wide.");
    expect(findings).toHaveLength(1);
    expect(findings[0]?.actual).toBe("6m");
    expect(findings[0]?.expected).toBe("6 m");
    expect(findings[0]?.deterministic?.groupKey).toBe("units:metre:spacing");
  });
});

describe("unit presentation mixing", () => {
  it("reports a minority spelled-out measurement when the symbol dominates", () => {
    const findings = run("The route is 5 km, 6 km and 7 kilometres.");
    expect(findings).toHaveLength(1);
    const finding = findings[0]!;
    expect(finding.category).toBe("language.variant.units");
    expect(finding.ruleId).toBe("language/variantUnits");
    expect(finding.deterministic).toMatchObject({
      profilePath: "variants.units.internalConsistency",
      classification: "internal_inconsistency",
      groupKey: "units:kilometre",
      correctionAvailable: false,
      expected: "7 km",
    });
    expect(finding.deterministic?.correctionReason?.length ?? 0).toBeGreaterThan(0);
  });

  it("treats a non-breaking space as spaced and flags a tight minority", () => {
    const spaced = run("The route is 5 km and 6\u00a0km.");
    expect(spaced).toEqual([]);

    const mixed = run("The route is 5 km, 6\u00a0km and 7km.");
    expect(mixed).toHaveLength(1);
    expect(mixed[0]?.actual).toBe("7km");
    expect(mixed[0]?.expected).toBe("7 km");
    expect(mixed[0]?.deterministic?.groupKey).toBe("units:kilometre:spacing");
  });

  it("flags a minority symbol case", () => {
    const findings = run("The route is 5 km, 6 km and 7 KM.");
    expect(findings).toHaveLength(1);
    expect(findings[0]?.actual).toBe("7 KM");
    expect(findings[0]?.expected).toBe("7 km");
    expect(findings[0]?.deterministic?.groupKey).toBe("units:kilometre:case");
  });

  it("flags a minority spelled-out variant owned by this family", () => {
    const findings = run("The route is 5 kilometres, 6 kilometres and 7 kilometers.");
    expect(findings).toHaveLength(1);
    expect(findings[0]?.actual).toBe("kilometers");
    expect(findings[0]?.expected).toBe("kilometres");
    expect(findings[0]?.deterministic?.groupKey).toBe("units:kilometre:spelling");
  });

  it("handles a range by reading the unit after the second number", () => {
    const findings = run("It takes 10\u201320 km, 30 km and 40 kilometres.");
    expect(findings).toHaveLength(1);
    expect(findings[0]?.actual).toBe("40 kilometres");
    expect(findings[0]?.deterministic?.groupKey).toBe("units:kilometre");
  });

  it("emits no internal finding on a tie or when the setting is off", () => {
    expect(run("It is 5 km and 6 kilometres.")).toEqual([]);
    expect(run("It is 5 km, 6 km and 7 kilometres.", { internalConsistency: false })).toEqual([]);
  });
});

describe("unit-system mixing", () => {
  it("is silent unless variants.units.systemMix is true", () => {
    expect(run("It is 5 km and 3 miles.")).toEqual([]);
  });

  it("reports metric and imperial mixing as possible_inconsistency only", () => {
    const findings = run("It is 5 km, 6 km and 3 miles.", { systemMix: true });
    expect(findings).toHaveLength(1);
    expect(findings[0]?.actual).toBe("3 miles");
    expect(findings[0]?.deterministic).toMatchObject({
      profilePath: "variants.units.systemMix",
      classification: "possible_inconsistency",
    });
    expect(findings[0]?.deterministic?.correctionReason).toMatch(/changes the figure/i);
    expect(
      findings.every(
        (finding) => finding.deterministic?.classification === "possible_inconsistency",
      ),
    ).toBe(true);
  });

  it("reports both sides of an even metric/imperial split as possible", () => {
    const findings = run("It is 5 km and 3 miles.", { systemMix: true });
    expect(findings).toHaveLength(2);
    expect(
      findings.every((f) => f.deterministic?.classification === "possible_inconsistency"),
    ).toBe(true);
  });
});

describe("unit variant adapter round trip", () => {
  function occurrenceIn(text: string, groupKey: string, formId: string) {
    const ruleContext = makeRuleContext({ nodes: [makeNode(text, 0)] });
    const tally = collectVariantTally(ruleContext, [UNIT_VARIANTS_ADAPTER.scanner]);
    const group = tally.groups.find((candidate) => candidate.groupKey === groupKey);
    const occurrence = group?.occurrences.find((candidate) => candidate.formId === formId);
    if (occurrence === undefined) throw new Error(`missing ${groupKey}/${formId} in "${text}"`);
    return occurrence;
  }

  it("renders exact targets and reports manual targets", () => {
    const named = occurrenceIn("1 km", "units:kilometre", "symbol");
    const spaced = occurrenceIn("5km", "units:kilometre:spacing", "unspaced");
    const cased = occurrenceIn("7 KM", "units:kilometre:case", "upper");
    const spelled = occurrenceIn("5 kilometers", "units:kilometre:spelling", "kilometer");
    const problems = roundTripCheck(UNIT_VARIANTS_ADAPTER, [
      { text: "1 km", occurrence: named, targetFormId: "named" },
      { text: "5km", occurrence: spaced, targetFormId: "spaced" },
      { text: "7 KM", occurrence: cased, targetFormId: "lower" },
      { text: "5 kilometers", occurrence: spelled, targetFormId: "kilometre" },
      {
        text: "5 km",
        occurrence: occurrenceIn("5 km", "units:kilometre", "symbol"),
        targetFormId: "named",
        expectManual: true,
      },
      {
        text: "5 km",
        occurrence: occurrenceIn("5 km", "units:system", "metric"),
        targetFormId: "imperial",
        expectManual: true,
      },
    ]);
    expect(problems).toEqual([]);
  });
});

describe("unit variant rule registration", () => {
  it("registers the rule, adapter, profile paths and labels", () => {
    const rule = VARIANT_RULES.find((candidate) => candidate.id === "language/variantUnits");
    expect(rule).toBeDefined();
    expect(rule).toMatchObject({
      group: "language",
      scope: "text",
      category: "language.variant.units",
      requiresProfile: false,
      classification: "internal_inconsistency",
      correctable: false,
      profilePaths: ["variants.units.internalConsistency", "variants.units.systemMix"],
    });
    expect(ruleByCategory("language.variant.units")?.id).toBe("language/variantUnits");
    expect(VARIANT_ADAPTERS.some((adapter) => adapter.family === "units")).toBe(true);
    expect(DOCUMENT_ONLY_RULE_IDS).toContain("language/variantUnits");
    expect(DETERMINISTIC_REPORTED_ONLY_CATEGORIES.has("language.variant.units")).toBe(true);
    expect(
      FINDING_LABELS["language/variantUnits"]?.categories?.["language.variant.units"],
    ).toBeDefined();
  });
});

describe("unit variant rule performance", () => {
  it("stays within the per-rule budget on the 50,000-word fixture", async () => {
    if (perfGuardsSkipped()) {
      console.warn("[unit-variant-perf] skipped (TF_PERF=skip): no measurement was recorded");
      return;
    }
    const synthetic = buildSyntheticDocument({ words: 50_000, seed: 1 });
    const ruleContext = makeRuleContext({
      nodes: synthetic.nodes,
      fullText: synthetic.analysisText,
      profile: profileWithUnits({ systemMix: true }),
    });
    const first = findUnitVariantIssues(ruleContext, VARIANT_SCANNERS);
    expect(Array.isArray(first)).toBe(true);
    const medianMs = await measureMedian(() => {
      findUnitVariantIssues(
        makeRuleContext({
          nodes: synthetic.nodes,
          fullText: synthetic.analysisText,
          profile: profileWithUnits({ systemMix: true }),
        }),
        [UNIT_VARIANTS_ADAPTER.scanner],
      );
    });
    console.warn(
      `[unit-variant-perf] units rule median of 5 on 50,000 words: ${medianMs.toFixed(1)} ms`,
    );
    expectWithinBudget(medianMs, 150, 2, "unit variant rule");
  }, 60_000);
});
