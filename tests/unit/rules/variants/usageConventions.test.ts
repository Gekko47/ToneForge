import { describe, expect, it } from "vitest";
import {
  USAGE_GROUP,
  USAGE_SCANNER,
  findUsageConventionIssues,
} from "../../../../src/rules/variants/usageConventions";
import { collectVariantTally } from "../../../../src/rules/variants/tally";
import { makeNode, makeRuleContext } from "./fixtures";
import {
  createEmptyProfile,
  StyleProfileSchema,
  type StyleProfile,
} from "../../../../src/core/domain/StyleProfile";
import {
  resolveVariants,
  type StyleProfileVariants,
} from "../../../../src/core/domain/StyleProfileVariants";
import {
  DOCUMENT_ONLY_RULE_IDS,
  documentOnlyClassification,
} from "../../../../src/analysis/deterministic/documentOnlyPolicy";
import { ruleByCategory, ruleById } from "../../../../src/analysis/deterministic/ruleRegistry";
import { DETERMINISTIC_REPORTED_ONLY_CATEGORIES } from "../../../../src/changes/deterministicChanges";
import { FINDING_LABELS } from "../../../../src/taskpane/findingLabels";
import type { DocumentNode } from "../../../../src/core/domain/DocumentSnapshot";

interface Entry {
  readonly text: string;
  readonly type?: DocumentNode["type"];
  readonly includedInGovernance?: boolean;
}

function profileWith(variants?: StyleProfileVariants): StyleProfile {
  const base = createEmptyProfile("Usage conventions");
  return StyleProfileSchema.parse({
    ...base,
    ...(variants === undefined ? {} : { variants }),
  });
}

function contextFor(entries: readonly Entry[], variants?: StyleProfileVariants) {
  const nodes: DocumentNode[] = [];
  const parts: string[] = [];
  let cursor = 0;
  entries.forEach((entry, index) => {
    if (index > 0) cursor += 1;
    const start = cursor;
    cursor += entry.text.length;
    parts.push(entry.text);
    nodes.push(
      makeNode(entry.text, start, {
        nodeId: `usage-${index}`,
        type: entry.type ?? "paragraph",
        includedInGovernance: entry.includedInGovernance ?? true,
      }),
    );
  });
  return makeRuleContext({ nodes, fullText: parts.join("\n"), profile: profileWith(variants) });
}

function run(entries: readonly Entry[], variants?: StyleProfileVariants) {
  return findUsageConventionIssues(contextFor(entries, variants));
}

describe("configured usage conventions", () => {
  it.each([
    ["I gave a talk, Harbour Update: What’s the Next Tide?, in 2019.", 0],
    ["She wrote Why a Harbour Isn’t a Port in 2019.", 0],
    ["What’s the cause? It isn’t clear.", 2],
    ["In 2019 I’m told Harbour Works paid.", 1],
  ])("leaves the title of another work alone: %s", (text, count) => {
    const found = run([{ text }], { usage: { contractions: "avoid" } });
    expect(found).toHaveLength(count);
  });

  it("is inert when every toggle is unspecified or explicitly allowed", () => {
    expect(resolveVariants({ variants: {} }).usage).toEqual({
      contractions: "unspecified",
      firstPerson: "unspecified",
      fragmentsInLists: "unspecified",
      passive: "unspecified",
    });
    expect(resolveVariants({ variants: { usage: {} } }).usage).toEqual({
      contractions: "unspecified",
      firstPerson: "unspecified",
      fragmentsInLists: "unspecified",
      passive: "unspecified",
    });
    const entries: readonly Entry[] = [
      { text: "Don't say I left — we don't know.", type: "paragraph" },
      { text: "Background", type: "listItem" },
      { text: "The report was written.", type: "paragraph" },
    ];
    expect(run(entries)).toEqual([]);
    expect(
      run(entries, {
        usage: {
          contractions: "allow",
          firstPerson: "allow",
          fragmentsInLists: "allow",
          passive: "unspecified",
        },
      }),
    ).toEqual([]);
  });

  it("flags avoided contractions with policy classification", () => {
    const variants = { usage: { contractions: "avoid" as const } };
    const findings = run(
      [
        {
          text: "Don't stop; we can’t finish. It is not impossible.",
          type: "paragraph",
        },
      ],
      variants,
    );
    expect(findings.map((finding) => finding.actual)).toEqual(["Don't", "can’t"]);
    findings.forEach((finding) => {
      expect(finding).toMatchObject({
        category: "language.variant.usage",
        ruleId: "language/usageConventions",
        deterministic: {
          profilePath: "variants.usage.contractions",
          groupKey: USAGE_GROUP.contractions,
          classification: "policy_violation",
          correctionAvailable: false,
        },
      });
    });
    expect(findings[0]?.message).toContain("avoids contractions");
    expect(run([{ text: "Don't stop.", type: "paragraph" }], { usage: {} })).toEqual([]);
  });

  it("flags avoided first-person pronouns without false US matches", () => {
    const variants = { usage: { firstPerson: "avoid" as const } };
    const findings = run(
      [{ text: "The US team said we can, and I agreed with our plan.", type: "paragraph" }],
      variants,
    );
    expect(findings.map((finding) => finding.actual)).toEqual(["we", "I", "our"]);
    findings.forEach((finding) => {
      expect(finding.deterministic).toMatchObject({
        profilePath: "variants.usage.firstPerson",
        groupKey: USAGE_GROUP.firstPerson,
        classification: "policy_violation",
      });
    });
    expect(run([{ text: "We agree.", type: "paragraph" }], variants).map((f) => f.actual)).toEqual([
      "We",
    ]);
    expect(run([{ text: "We agree.", type: "paragraph" }], { usage: {} })).toEqual([]);
  });

  it("flags avoided fragments in list items and headings with a conservative heuristic", () => {
    const variants = { usage: { fragmentsInLists: "avoid" as const } };
    const findings = run(
      [
        { text: "Project overview", type: "heading" },
        { text: "Background", type: "listItem" },
        { text: "Install the package", type: "listItem" },
        { text: "Reviewed results", type: "heading" },
        {
          text: "A deliberately long item that exceeds twelve words so the conservative length limit saves it from a false report about verbs",
          type: "listItem",
        },
        { text: "Background", type: "paragraph" },
      ],
      variants,
    );
    expect(findings.map((finding) => finding.actual)).toEqual(["Project overview", "Background"]);
    expect(findings[0]?.message).toContain("heading has no finite verb");
    expect(findings[1]?.message).toContain("list item has no finite verb");
    findings.forEach((finding) => {
      expect(finding.deterministic).toMatchObject({
        profilePath: "variants.usage.fragmentsInLists",
        groupKey: USAGE_GROUP.fragmentsInLists,
        classification: "possible_inconsistency",
        correctionAvailable: false,
      });
    });
    expect(run([{ text: "Project overview", type: "heading" }], { usage: {} })).toEqual([]);
  });

  it("flags only closed irregular be + participle passives as possible inconsistencies", () => {
    const variants = { usage: { passive: "avoid" as const } };
    const findings = run(
      [
        {
          text: "The report was written by the team. It is carefully written. The plan is important. A review was completed.",
          type: "paragraph",
        },
      ],
      variants,
    );
    expect(findings.map((finding) => finding.actual)).toEqual([
      "was written",
      "is carefully written",
    ]);
    findings.forEach((finding) => {
      expect(finding.deterministic).toMatchObject({
        profilePath: "variants.usage.passive",
        groupKey: USAGE_GROUP.passive,
        classification: "possible_inconsistency",
        correctionAvailable: false,
      });
      expect(finding.message).toContain("heuristic");
    });
    expect(run([{ text: "The report was written.", type: "paragraph" }], { usage: {} })).toEqual(
      [],
    );
  });

  it("exempts quoted and protected spans through the shared tally", () => {
    const variants = {
      usage: {
        contractions: "avoid" as const,
        firstPerson: "avoid" as const,
        passive: "avoid" as const,
      },
    };
    const findings = run(
      [
        {
          text: "The guide says \"don't and we were written\" but we don't agree.",
          type: "paragraph",
        },
        { text: "We don't agree.", type: "paragraph", includedInGovernance: false },
      ],
      variants,
    );
    expect(findings.map((finding) => finding.actual)).toEqual(["we", "don't"]);
    const tally = collectVariantTally(contextFor([{ text: '"don\'t" and we' }], variants), [
      USAGE_SCANNER,
    ]);
    expect(tally.exemptCount).toBeGreaterThan(0);
    expect(tally.occurrences.some((occurrence) => occurrence.exempt === "quoted")).toBe(true);
  });

  it("registers the rule, adapter-free scanner, labels and profile-free metadata", () => {
    const rule = ruleById("language/usageConventions");
    expect(rule).toMatchObject({
      group: "language",
      scope: "text",
      category: "language.variant.usage",
      emits: ["language.variant.usage"],
      filterCategories: ["language.variant.usage"],
      profilePaths: [
        "variants.usage.contractions",
        "variants.usage.firstPerson",
        "variants.usage.fragmentsInLists",
        "variants.usage.passive",
      ],
      requiresProfile: false,
      classification: "possible_inconsistency",
      correctable: false,
    });
    expect(rule?.analyze).toBeDefined();
    expect(USAGE_SCANNER.family).toBe("usage");
    expect(ruleByCategory("language.variant.usage")?.id).toBe("language/usageConventions");
    expect(DOCUMENT_ONLY_RULE_IDS).toContain("language/usageConventions");
    expect(documentOnlyClassification("language/usageConventions")).toBe("possible_inconsistency");
    expect(DETERMINISTIC_REPORTED_ONLY_CATEGORIES.has("language.variant.usage")).toBe(true);
    expect(
      FINDING_LABELS["language/usageConventions"]?.categories?.["language.variant.usage"],
    ).toBeDefined();
  });
});
