import { describe, expect, it } from "vitest";
import {
  collectVariantTally,
  roundTripCheck,
  SERIAL_COMMA_GROUP,
  VARIANT_SCANNERS,
  TYPOGRAPHY_ADAPTER,
} from "../../../../src/rules/variants";
import { findSerialCommaVariantIssues } from "../../../../src/rules/variants/typographyVariants";
import { VARIANT_RULES } from "../../../../src/analysis/deterministic/rules/variantRules";
import { ruleByCategory } from "../../../../src/analysis/deterministic/ruleRegistry";
import { DOCUMENT_ONLY_RULE_IDS } from "../../../../src/analysis/deterministic/documentOnlyPolicy";
import {
  DETERMINISTIC_CORRECTABLE_CATEGORIES,
  DETERMINISTIC_REPORTED_ONLY_CATEGORIES,
  planDeterministicChange,
} from "../../../../src/changes/deterministicChanges";
import type { DeterministicFinding } from "../../../../src/analysis/deterministic/contracts";
import { FINDING_LABELS } from "../../../../src/taskpane/findingLabels";
import { createEmptyProfile, StyleProfileSchema } from "../../../../src/core/domain/StyleProfile";
import {
  resolveVariants,
  type StyleProfileVariants,
} from "../../../../src/core/domain/StyleProfileVariants";
import { makeNode, makeRuleContext } from "./fixtures";

function profileWith(variants?: StyleProfileVariants) {
  const base = createEmptyProfile("Serial comma variants");
  return StyleProfileSchema.parse({ ...base, ...(variants === undefined ? {} : { variants }) });
}

function run(text: string, variants?: StyleProfileVariants) {
  const ruleContext = makeRuleContext({
    nodes: [makeNode(text, 0)],
    profile: profileWith(variants),
  });
  return findSerialCommaVariantIssues(ruleContext, [TYPOGRAPHY_ADAPTER.scanner]);
}

function serialComma(comma: "serial" | "nonSerial" | "unspecified") {
  return { punctuation: { serialComma: comma } } satisfies StyleProfileVariants;
}

function formsIn(text: string) {
  const ruleContext = makeRuleContext({ nodes: [makeNode(text, 0)], profile: profileWith() });
  const tally = collectVariantTally(ruleContext, [TYPOGRAPHY_ADAPTER.scanner]);
  const group = tally.groups.find((candidate) => candidate.groupKey === SERIAL_COMMA_GROUP);
  return group?.forms.map((form) => [form.formId, form.count]) ?? [];
}

describe("serial comma scanner", () => {
  it("detects simple serial and non-serial three-item series", () => {
    expect(formsIn("We bought apples, pears, and bananas.")).toEqual([["serial", 1]]);
    expect(formsIn("We bought apples, pears and bananas.")).toEqual([["nonSerial", 1]]);
    expect(formsIn("Choose red, green or blue.")).toEqual([["nonSerial", 1]]);
    expect(formsIn("Choose red, green, or blue.")).toEqual([["serial", 1]]);
  });

  it("rejects clauses, long items, internal commas and conjunctions mid-series", () => {
    expect(formsIn("We came, we saw and we conquered.")).toEqual([]);
    expect(formsIn("The very long first item, second item and third item.")).toEqual([]);
    expect(formsIn("The plan, which is long, and the budget.")).toEqual([]);
    expect(formsIn("We need apples, pears and oranges or grapes.")).toEqual([]);
    expect(formsIn("A series of a, b.")).toEqual([]);
  });

  it("finds a series after leading clause words without taking the clause", () => {
    const ruleContext = makeRuleContext({
      nodes: [makeNode("He bought apples, pears and bananas.", 0)],
      profile: profileWith(),
    });
    const tally = collectVariantTally(ruleContext, [TYPOGRAPHY_ADAPTER.scanner]);
    const group = tally.groups.find((candidate) => candidate.groupKey === SERIAL_COMMA_GROUP);
    expect(group?.forms.map((form) => form.formId)).toEqual(["nonSerial"]);
    expect(group?.occurrences[0]?.text).toBe("apples, pears and bananas");
  });

  it("exempts quoted, code-like and URL series", () => {
    const ruleContext = makeRuleContext({
      nodes: [
        makeNode(
          'He said "red, green and blue" and `one, two and three` and https://example.com/a,b,c.',
          0,
        ),
      ],
      profile: profileWith(),
    });
    const tally = collectVariantTally(ruleContext, [TYPOGRAPHY_ADAPTER.scanner]);
    const group = tally.groups.find((candidate) => candidate.groupKey === SERIAL_COMMA_GROUP);
    expect(group?.occurrences ?? []).toEqual([]);
    expect(tally.exemptCount).toBeGreaterThan(0);
  });
});

describe("serial comma classification and report-only status", () => {
  const mixedText =
    "We need red, green and blue. We want red, green and blue. They chose red, green and blue. We like red, green, and blue. We prefer red, green, and blue.";

  it("treats an absent serialComma field as unspecified", () => {
    expect(resolveVariants({ variants: {} }).punctuation.serialComma).toBe("unspecified");
    expect(profileWith().variants).toBeUndefined();
    const findings = run(mixedText, undefined);
    expect(findings.length).toBeGreaterThan(0);
    expect(
      findings.every(
        (finding) => finding.deterministic?.classification === "possible_inconsistency",
      ),
    ).toBe(true);
  });

  it("reports possible inconsistencies only when both forms occur at least twice", () => {
    const findings = run(mixedText, serialComma("unspecified"));
    expect(findings).toHaveLength(2);
    expect(
      findings.every(
        (finding) => finding.deterministic?.classification === "possible_inconsistency",
      ),
    ).toBe(true);
    expect(
      run("We need red, green and blue. We like red, green, and blue.", serialComma("unspecified")),
    ).toEqual([]);
  });

  it("reports policy violations against an explicit serial or non-serial preference", () => {
    const serial = run(mixedText, serialComma("serial"));
    expect(serial).toHaveLength(3);
    expect(
      serial.every((finding) => finding.deterministic?.classification === "policy_violation"),
    ).toBe(true);
    expect(serial[0]?.actual).toBe("red, green and blue");

    const nonSerial = run(mixedText, serialComma("nonSerial"));
    expect(nonSerial).toHaveLength(2);
    expect(
      nonSerial.every((finding) => finding.deterministic?.classification === "policy_violation"),
    ).toBe(true);
    expect(nonSerial[0]?.actual).toBe("red, green, and blue");
  });

  it("has no planner entry, correction or automatic render", () => {
    const findings = run(mixedText, serialComma("serial"));
    expect(
      DETERMINISTIC_REPORTED_ONLY_CATEGORIES.has("language.variant.punctuation.serialComma"),
    ).toBe(true);
    expect(
      DETERMINISTIC_CORRECTABLE_CATEGORIES.has("language.variant.punctuation.serialComma"),
    ).toBe(false);
    findings.forEach((finding) => {
      expect(finding.deterministic?.correctionAvailable).toBe(false);
      expect(finding.expected).toBeUndefined();
      expect(planDeterministicChange(finding as unknown as DeterministicFinding)).toEqual([]);
    });

    const ruleContext = makeRuleContext({
      nodes: [makeNode("red, green and blue", 0)],
      profile: profileWith(),
    });
    const tally = collectVariantTally(ruleContext, [TYPOGRAPHY_ADAPTER.scanner]);
    const group = tally.groups.find((candidate) => candidate.groupKey === SERIAL_COMMA_GROUP);
    const occurrence = group?.occurrences[0];
    expect(occurrence).toBeDefined();
    if (occurrence === undefined) return;
    expect(
      roundTripCheck(TYPOGRAPHY_ADAPTER, [
        {
          text: "red, green and blue",
          occurrence,
          targetFormId: "serial",
          expectManual: true,
        },
      ]),
    ).toEqual([]);
  });
});

describe("serial comma variant rule registration", () => {
  it("registers the rule, profile path and labels", () => {
    const rule = VARIANT_RULES.find((candidate) => candidate.id === "language/variantSerialComma");
    expect(rule).toBeDefined();
    expect(rule).toMatchObject({
      group: "language",
      scope: "text",
      category: "language.variant.punctuation.serialComma",
      requiresProfile: false,
      classification: "possible_inconsistency",
      correctable: false,
      profilePaths: ["variants.punctuation.serialComma"],
    });
    expect(ruleByCategory("language.variant.punctuation.serialComma")?.id).toBe(
      "language/variantSerialComma",
    );
    expect(VARIANT_SCANNERS).toContain(TYPOGRAPHY_ADAPTER.scanner);
    expect(DOCUMENT_ONLY_RULE_IDS).toContain("language/variantSerialComma");
    expect(
      FINDING_LABELS["language/variantSerialComma"]?.categories?.[
        "language.variant.punctuation.serialComma"
      ],
    ).toBeDefined();
  });
});
