import { describe, expect, it } from "vitest";
import {
  SPELLING_ADAPTER,
  SPELLING_SCANNER,
  VARIANT_ADAPTERS,
  VARIANT_SCANNERS,
  buildResolution,
  collectVariantTally,
  roundTripCheck,
  summariseGroups,
} from "../../../../../src/rules/variants";
import { findSpellingVariantIssues } from "../../../../../src/rules/variants/spelling/findSpellingVariants";
import { VARIANT_RULES } from "../../../../../src/analysis/deterministic/rules/variantRules";
import { ruleByCategory } from "../../../../../src/analysis/deterministic/ruleRegistry";
import { DOCUMENT_ONLY_RULE_IDS } from "../../../../../src/analysis/deterministic/documentOnlyPolicy";
import { DETERMINISTIC_REPORTED_ONLY_CATEGORIES } from "../../../../../src/changes/deterministicChanges";
import { FINDING_LABELS } from "../../../../../src/taskpane/findingLabels";
import {
  createEmptyProfile,
  StyleProfileSchema,
} from "../../../../../src/core/domain/StyleProfile";
import { applyProfilePatch } from "../../../../../src/core/domain/StyleProfileVariants";
import { makeNode, makeRuleContext } from "../fixtures";
import {
  expectWithinBudget,
  measureMedian,
  perfGuardsSkipped,
} from "../../../../helpers/perfBudget";
import { buildSyntheticDocument } from "../../../../helpers/syntheticDocument";
import { buildRuleContext, profileFor } from "./fixtures";

describe("spelling adapter, profile adoption and registration", () => {
  it("renders exact counterparts and round-trips single and two-word compounds", () => {
    const singleText = "colour and colour and color.";
    const singleContext = makeRuleContext({ nodes: [makeNode(singleText, 0)] });
    const singleTally = collectVariantTally(singleContext, [SPELLING_SCANNER]);
    const singleGroup = singleTally.groups.find((group) => group.groupKey === "spelling:our:color");
    const occurrence = singleGroup?.occurrences.find((item) => item.formId === "b");
    expect(occurrence).toBeDefined();
    if (occurrence === undefined) return;
    expect(
      roundTripCheck(SPELLING_ADAPTER, [{ text: singleText, occurrence, targetFormId: "a" }]),
    ).toEqual([]);
    expect(SPELLING_ADAPTER.render(occurrence, "b")).toEqual({
      text: "color",
      exact: true,
    });
    expect(SPELLING_ADAPTER.render(occurrence, "c")).toEqual({
      manual: "That spelling form cannot be rendered from this occurrence.",
    });
    expect(SPELLING_ADAPTER.render({ ...occurrence, text: "unknown" }, "a")).toEqual({
      manual: "The spelling was not recognised in the closed lexicon.",
    });

    const phraseText = "website and website and web site.";
    const phraseContext = makeRuleContext({ nodes: [makeNode(phraseText, 0)] });
    const phraseTally = collectVariantTally(phraseContext, [SPELLING_SCANNER]);
    const phraseGroup = phraseTally.groups.find(
      (group) => group.groupKey === "spelling:compound:website",
    );
    const phraseOccurrence = phraseGroup?.occurrences.find((item) => item.formId === "b");
    expect(phraseOccurrence).toBeDefined();
    if (phraseOccurrence === undefined) return;
    expect(
      roundTripCheck(SPELLING_ADAPTER, [
        { text: phraseText, occurrence: phraseOccurrence, targetFormId: "a" },
      ]),
    ).toEqual([]);
  });

  it("exposes closed labels, configured exceptions and the preferred-family patch", () => {
    expect(SPELLING_ADAPTER.formLabel?.("a", "spelling:our:color")).toBe("British -our spelling");
    expect(SPELLING_ADAPTER.formLabel?.("b", "spelling:compound:email")).toBe(
      "Hyphenated or spaced spelling",
    );
    expect(SPELLING_ADAPTER.formLabel?.("a")).toBe("First spelling");
    expect(SPELLING_ADAPTER.formLabel?.("b")).toBe("Second spelling");
    expect(SPELLING_ADAPTER.groupLabel?.("spelling:our:color")).toBe(
      "Spelling (-our / -or): color",
    );
    expect(SPELLING_ADAPTER.groupLabel?.("spelling:our")).toBe("Spelling (-our / -or)");

    const ruleContext = buildRuleContext("colour and colour and color.", {
      spelling: { exceptions: ["Colour"] },
    });
    expect(SPELLING_ADAPTER.configuredExceptions?.(ruleContext.policy)).toEqual(["Colour"]);

    expect(SPELLING_ADAPTER.profilePatch?.("a", "spelling:our:color")).toEqual({
      path: ["variants", "spelling", "preferred", "our"],
      value: "a",
    });
    expect(SPELLING_ADAPTER.profilePatch?.("b", "spelling:ise:organ")).toEqual({
      path: ["variants", "spelling", "preferred", "ise"],
      value: "b",
    });
    expect(SPELLING_ADAPTER.profilePatch?.("b", "spelling:compound:email")).toEqual({
      path: ["variants", "spelling", "preferred", "compound"],
      value: "b",
    });
    expect(SPELLING_ADAPTER.profilePatch?.("a", "spelling:irregular:grey")).toBeNull();
    expect(SPELLING_ADAPTER.profilePatch?.("c", "spelling:our:color")).toBeNull();
    expect(SPELLING_ADAPTER.profilePatch?.("a")).toBeNull();
  });

  it("builds the update_profile resolution and writes a sparse preferred family", () => {
    const text = "colour and colour and color.";
    const ruleContext = makeRuleContext({ nodes: [makeNode(text, 0)] });
    const tally = collectVariantTally(ruleContext, [SPELLING_SCANNER]);
    const groups = summariseGroups(tally, [SPELLING_ADAPTER], ruleContext.policy);
    const group = groups.find((entry) => entry.groupKey === "spelling:our:color");
    expect(group?.dominant).toBe("a");
    expect(group?.resolutions.find((entry) => entry.id === "update_profile")).toMatchObject({
      available: true,
    });
    expect(group).toBeDefined();
    if (group === undefined) return;
    const resolution = buildResolution(group, "update_profile", tally.occurrences);
    expect(resolution.findings).toEqual([]);
    expect(resolution.profilePatch).toEqual({
      path: ["variants", "spelling", "preferred", "our"],
      value: "a",
    });
    const patched = applyProfilePatch(createEmptyProfile("Adoption"), resolution.profilePatch!);
    expect(patched.variants).toEqual({ spelling: { preferred: { our: "a" } } });
    expect(StyleProfileSchema.parse(patched).variants).toEqual({
      spelling: { preferred: { our: "a" } },
    });
  });

  it("registers the rule, adapter, profile paths and labels", () => {
    const rule = VARIANT_RULES.find((candidate) => candidate.id === "language/variantSpelling");
    expect(rule).toMatchObject({
      group: "language",
      scope: "text",
      category: "language.variant.spelling",
      emits: ["language.variant.spelling"],
      filterCategories: ["language.variant.spelling"],
      requiresProfile: false,
      classification: "internal_inconsistency",
      correctable: false,
      profilePaths: [
        "variants.spelling.internalConsistency",
        "variants.spelling.enforceLocale",
        "variants.spelling.exceptions",
        "variants.spelling.preferred",
        "language.locale",
      ],
    });
    expect(ruleByCategory("language.variant.spelling")?.id).toBe("language/variantSpelling");
    expect(VARIANT_ADAPTERS.some((adapter) => adapter.family === "spelling")).toBe(true);
    expect(VARIANT_SCANNERS).toContain(SPELLING_SCANNER);
    expect(DOCUMENT_ONLY_RULE_IDS).toContain("language/variantSpelling");
    expect(DETERMINISTIC_REPORTED_ONLY_CATEGORIES.has("language.variant.spelling")).toBe(true);
    expect(
      FINDING_LABELS["language/variantSpelling"]?.categories?.["language.variant.spelling"],
    ).toBeDefined();
  });
});

describe("spelling variant rule performance", () => {
  it("stays within the per-rule budget on the 50,000-word fixture", async () => {
    if (perfGuardsSkipped()) {
      console.warn("[spelling-variant-perf] skipped (TF_PERF=skip): no measurement recorded");
      return;
    }
    const synthetic = buildSyntheticDocument({ words: 50_000, seed: 1, variantRate: 0.02 });
    const profile = profileFor({});
    const first = findSpellingVariantIssues(
      makeRuleContext({ nodes: synthetic.nodes, fullText: synthetic.analysisText, profile }),
      VARIANT_SCANNERS,
    );
    expect(Array.isArray(first)).toBe(true);
    const medianMs = await measureMedian(() => {
      findSpellingVariantIssues(
        makeRuleContext({ nodes: synthetic.nodes, fullText: synthetic.analysisText, profile }),
        [SPELLING_SCANNER],
      );
    });
    console.warn(
      `[spelling-variant-perf] spelling rule median of 5 on 50,000 words: ${medianMs.toFixed(1)} ms`,
    );
    expectWithinBudget(medianMs, 100, 2, "spelling variant rule");
  }, 60_000);
});
