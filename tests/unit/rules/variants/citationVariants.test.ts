import { describe, expect, it } from "vitest";
import {
  CITATION_ADAPTER,
  CITATION_EXCLUDED_REASON,
  CITATION_GROUP,
  CITATION_SCANNER,
  collectVariantTally,
  roundTripCheck,
  VARIANT_ADAPTERS,
  VARIANT_SCANNERS,
} from "../../../../src/rules/variants";
import { findCitationVariantIssues } from "../../../../src/rules/variants/citationVariants";
import { VARIANT_RULES } from "../../../../src/analysis/deterministic/rules/variantRules";
import { ruleByCategory } from "../../../../src/analysis/deterministic/ruleRegistry";
import { DOCUMENT_ONLY_RULE_IDS } from "../../../../src/analysis/deterministic/documentOnlyPolicy";
import { DETERMINISTIC_REPORTED_ONLY_CATEGORIES } from "../../../../src/changes/deterministicChanges";
import { FINDING_LABELS } from "../../../../src/taskpane/findingLabels";
import { createEmptyProfile, StyleProfileSchema } from "../../../../src/core/domain/StyleProfile";
import {
  resolveVariants,
  type StyleProfileVariants,
} from "../../../../src/core/domain/StyleProfileVariants";
import { makeNode, makeRuleContext } from "./fixtures";

function profileWith(variants?: StyleProfileVariants) {
  const base = createEmptyProfile("Citation variants");
  return StyleProfileSchema.parse({
    ...base,
    ...(variants === undefined ? {} : { variants }),
  });
}

function run(text: string, variants?: StyleProfileVariants) {
  const ruleContext = makeRuleContext({
    nodes: [makeNode(text, 0)],
    profile: profileWith(variants),
  });
  return findCitationVariantIssues(ruleContext, [CITATION_SCANNER]);
}

function occurrenceIn(text: string, groupKey: string, formId: string) {
  const ruleContext = makeRuleContext({ nodes: [makeNode(text, 0)] });
  const tally = collectVariantTally(ruleContext, [CITATION_SCANNER]);
  const group = tally.groups.find((candidate) => candidate.groupKey === groupKey);
  const occurrence = group?.occurrences.find((candidate) => candidate.formId === formId);
  if (occurrence === undefined) throw new Error(`missing ${groupKey}/${formId} in "${text}"`);
  return occurrence;
}

describe("citation presentation consistency", () => {
  it("reports minority author-date forms", () => {
    const mixed = run("See (Smith, 2020), (Jones, 2020), and (Brown 2021).");
    expect(mixed).toHaveLength(1);
    expect(mixed[0]).toMatchObject({
      category: "language.variant.citation",
      actual: "(Brown 2021)",
      deterministic: {
        groupKey: CITATION_GROUP.authorDate,
        profilePath: "variants.citation.internalConsistency",
        classification: "internal_inconsistency",
        correctionAvailable: false,
      },
    });
    expect(run("(Smith, 2020), (Jones, 2020), and (Brown, 2021).")).toEqual([]);
    const narrative = run("Smith (2020), Jones (2021), and (Brown, 2019).");
    expect(narrative).toHaveLength(1);
    expect(narrative[0]?.actual).toBe("(Brown, 2019)");
  });

  it("reports minority numeric markers", () => {
    const mixed = run("See [1], [2], and (3).");
    expect(mixed).toHaveLength(1);
    expect(mixed[0]).toMatchObject({
      actual: "(3)",
      deterministic: { groupKey: CITATION_GROUP.numeric },
    });
    expect(run("See [1], [2], and [3].")).toEqual([]);
    const superscript = run("See [1], [2], and note³.");
    expect(superscript).toHaveLength(1);
    expect(superscript[0]?.actual).toBe("³");
  });

  it("reports et al. punctuation mixing", () => {
    const mixed = run("Smith et al. (2020), Jones et al. (2021), and Brown et al (2022).");
    expect(mixed).toHaveLength(1);
    expect(mixed[0]).toMatchObject({
      actual: "et al",
      deterministic: { groupKey: CITATION_GROUP.etAl },
    });
    expect(run("Smith et al. (2020) and Jones et al. (2021).")).toEqual([]);
  });

  it("compares figure, table and section label forms separately", () => {
    const figure = run("Figure 1: one, Figure 2: two, and Fig. 3: three.");
    expect(figure).toHaveLength(1);
    expect(figure[0]).toMatchObject({
      actual: "Fig.",
      deterministic: { groupKey: CITATION_GROUP.figureLabel },
    });
    const table = run("Table 1, Table 2, and Tbl. 3.");
    expect(table).toHaveLength(1);
    expect(table[0]).toMatchObject({
      actual: "Tbl.",
      deterministic: { groupKey: CITATION_GROUP.tableLabel },
    });
    const section = run("Section 1, Section 2, and s. 3.");
    expect(section).toHaveLength(1);
    expect(section[0]).toMatchObject({
      actual: "s.",
      deterministic: { groupKey: CITATION_GROUP.sectionLabel },
    });
    const sign = run("§ 1, § 2, and Section 3.");
    expect(sign).toHaveLength(1);
    expect(sign[0]?.actual).toBe("Section");
    expect(run("Figure 1: one, Table 1: two, Figure 2: three, Table 2: four.")).toEqual([]);
  });

  it("reports DOI prefix and URL scheme presentation mixing", () => {
    const doi = run(
      "See https://doi.org/10.1000/a and doi:10.1000/b and https://doi.org/10.1000/c.",
    );
    expect(doi).toHaveLength(1);
    expect(doi[0]).toMatchObject({
      actual: "doi:10.1000/b",
      deterministic: { groupKey: CITATION_GROUP.doi },
    });
    expect(run("https://doi.org/10.1000/a and https://doi.org/10.1000/b.")).toEqual([]);

    const scheme = run("https://example.com http://example.com https://example.org");
    expect(scheme).toHaveLength(1);
    expect(scheme[0]).toMatchObject({
      actual: "http://example.com",
      deterministic: { groupKey: CITATION_GROUP.urlScheme },
    });
    expect(run("https://example.com and https://example.org")).toEqual([]);
  });

  it("applies policy only when a citation style is configured", () => {
    const authorDate = run("See (Smith, 2020) and [1].", {
      citation: { style: "author-date" },
    });
    expect(authorDate).toHaveLength(1);
    expect(authorDate[0]).toMatchObject({
      actual: "[1]",
      deterministic: {
        profilePath: "variants.citation.style",
        classification: "policy_violation",
      },
    });
    expect(authorDate[0]?.message).toContain("author-date style");

    const numeric = run("See (Smith, 2020) and [1].", { citation: { style: "numeric" } });
    expect(numeric).toHaveLength(1);
    expect(numeric[0]?.actual).toBe("(Smith, 2020)");

    const footnote = run("See (Smith, 2020) and [1].", { citation: { style: "footnote" } });
    expect(footnote.map((finding) => finding.actual).sort()).toEqual(["(Smith, 2020)", "[1]"]);
    expect(
      footnote.every((finding) => finding.deterministic?.classification === "policy_violation"),
    ).toBe(true);

    const mixedAllowed = run("(Smith, 2020), (Jones, 2020), (Brown 2021), and [1].", {
      citation: { style: "author-date" },
    });
    expect(
      mixedAllowed.some(
        (finding) => finding.deterministic?.classification === "internal_inconsistency",
      ),
    ).toBe(true);
    expect(
      mixedAllowed.some(
        (finding) =>
          finding.deterministic?.classification === "policy_violation" && finding.actual === "[1]",
      ),
    ).toBe(true);
  });

  it("keeps internal consistency off when the toggle is disabled", () => {
    expect(
      run("(Smith, 2020), (Jones 2020), and [1].", { citation: { internalConsistency: false } }),
    ).toEqual([]);
    const policy = run("See (Smith, 2020) and [1].", {
      citation: { style: "author-date", internalConsistency: false },
    });
    expect(policy).toHaveLength(1);
    expect(policy[0]?.actual).toBe("[1]");
  });

  it("exempts quoted citations from mixing", () => {
    const quotedOnly =
      'The guide says "(Smith 2020)" while (Jones, 2021) and (Brown, 2022) appear.';
    expect(run(quotedOnly)).toEqual([]);
    const ruleContext = makeRuleContext({
      nodes: [makeNode(quotedOnly, 0)],
      profile: profileWith(),
    });
    const tally = collectVariantTally(ruleContext, [CITATION_SCANNER]);
    expect(tally.exemptCount).toBeGreaterThan(0);
  });

  it("resolves absent citation fields to defaults", () => {
    expect(resolveVariants({ variants: {} }).citation).toEqual({
      style: "none",
      internalConsistency: true,
    });
    expect(resolveVariants({ variants: { citation: {} } }).citation).toEqual({
      style: "none",
      internalConsistency: true,
    });
  });

  it("renders token forms exactly and round-trips them", () => {
    const problems = roundTripCheck(CITATION_ADAPTER, [
      {
        text: "Smith et al. (2020)",
        occurrence: occurrenceIn("Smith et al. (2020)", CITATION_GROUP.etAl, "dotted"),
        targetFormId: "undotted",
      },
      {
        text: "Figure 1: one",
        occurrence: occurrenceIn("Figure 1: one", CITATION_GROUP.figureLabel, "figure"),
        targetFormId: "fig-dot",
      },
      {
        text: "Table 1: one",
        occurrence: occurrenceIn("Table 1: one", CITATION_GROUP.tableLabel, "table"),
        targetFormId: "tbl-dot",
      },
      {
        text: "Section 1: one",
        occurrence: occurrenceIn("Section 1: one", CITATION_GROUP.sectionLabel, "section"),
        targetFormId: "section-sign",
      },
      {
        text: "https://doi.org/10.1000/a",
        occurrence: occurrenceIn("https://doi.org/10.1000/a", CITATION_GROUP.doi, "doi-url"),
        targetFormId: "doi-prefix",
      },
      {
        text: "https://example.com",
        occurrence: occurrenceIn("https://example.com", CITATION_GROUP.urlScheme, "https"),
        targetFormId: "http",
      },
    ]);
    expect(problems).toEqual([]);
    expect(CITATION_ADAPTER.exactRender).toBe(false);
    expect(
      CITATION_ADAPTER.render(
        occurrenceIn("(Smith, 2020)", CITATION_GROUP.authorDate, "paren-comma"),
        "narrative",
      ),
    ).toEqual({
      manual: "Citation style changes need author-aware editing; edit the citation in Word.",
    });
  });

  it("declares profile expectations and patches for citation style", () => {
    const ruleContext = makeRuleContext({
      nodes: [makeNode("x", 0)],
      profile: profileWith({ citation: { style: "author-date" } }),
    });
    expect(
      CITATION_ADAPTER.profileExpectation(ruleContext.policy, CITATION_GROUP.authorDate),
    ).toEqual({
      mode: "one_of",
      formIds: ["paren-comma", "paren-space", "narrative", "year-first"],
    });
    expect(CITATION_ADAPTER.profileExpectation(ruleContext.policy, CITATION_GROUP.etAl)).toEqual({
      mode: "silent",
    });
    expect(CITATION_ADAPTER.profilePatch?.("paren-comma", CITATION_GROUP.authorDate)).toEqual({
      path: ["variants", "citation", "style"],
      value: "author-date",
    });
    expect(CITATION_ADAPTER.profilePatch?.("square", CITATION_GROUP.numeric)).toEqual({
      path: ["variants", "citation", "style"],
      value: "numeric",
    });
    expect(CITATION_ADAPTER.profilePatch?.("dotted", CITATION_GROUP.etAl)).toBeNull();
  });

  it("registers the citation rule, adapter and report-only metadata", () => {
    const rule = VARIANT_RULES.find((candidate) => candidate.id === "language/variantCitations");
    expect(rule).toMatchObject({
      group: "language",
      scope: "text",
      category: "language.variant.citation",
      emits: ["language.variant.citation"],
      filterCategories: ["language.variant.citation"],
      profilePaths: ["variants.citation.internalConsistency", "variants.citation.style"],
      requiresProfile: false,
      classification: "internal_inconsistency",
      correctable: false,
    });
    expect(ruleByCategory("language.variant.citation")?.id).toBe("language/variantCitations");
    expect(VARIANT_ADAPTERS).toContain(CITATION_ADAPTER);
    expect(VARIANT_SCANNERS).toContain(CITATION_SCANNER);
    expect(DOCUMENT_ONLY_RULE_IDS).toContain("language/variantCitations");
    expect(DETERMINISTIC_REPORTED_ONLY_CATEGORIES.has("language.variant.citation")).toBe(true);
    expect(
      FINDING_LABELS["language/variantCitations"]?.categories?.["language.variant.citation"],
    ).toBeDefined();
    expect(CITATION_EXCLUDED_REASON).toBe(
      "no bibliography or reference-list scope in the snapshot",
    );
  });
});
