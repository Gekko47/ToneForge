import { describe, expect, it } from "vitest";
import {
  ABBREVIATIONS_ADAPTER,
  ABBREVIATIONS_SCANNER,
  roundTripCheck,
  VARIANT_ADAPTERS,
  VARIANT_SCANNERS,
  collectVariantTally,
} from "../../../../src/rules/variants";
import { findAbbreviationVariantIssues } from "../../../../src/rules/variants/abbreviations";
import { VARIANT_RULES } from "../../../../src/analysis/deterministic/rules/variantRules";
import { ruleByCategory } from "../../../../src/analysis/deterministic/ruleRegistry";
import { DOCUMENT_ONLY_RULE_IDS } from "../../../../src/analysis/deterministic/documentOnlyPolicy";
import { DETERMINISTIC_REPORTED_ONLY_CATEGORIES } from "../../../../src/changes/deterministicChanges";
import { FINDING_LABELS } from "../../../../src/taskpane/findingLabels";
import { findAbbreviationIssues } from "../../../../src/rules/language";
import { createEmptyProfile, StyleProfileSchema } from "../../../../src/core/domain/StyleProfile";
import { makeNode, makeRuleContext } from "./fixtures";

interface NodeSpec {
  readonly text: string;
  readonly includedInGovernance?: boolean;
}

interface RunOptions {
  readonly abbreviations?: { readonly internalConsistency?: boolean };
  readonly language?: Record<string, unknown>;
}

function profileFor(options: RunOptions) {
  const base = createEmptyProfile("Abbreviation variants");
  return StyleProfileSchema.parse({
    ...base,
    ...(options.language === undefined
      ? {}
      : { language: { ...base.language, ...options.language } }),
    ...(options.abbreviations === undefined
      ? {}
      : { variants: { abbreviations: options.abbreviations } }),
  });
}

function buildRuleContext(specs: readonly NodeSpec[] | string, options: RunOptions = {}) {
  const list: readonly NodeSpec[] = typeof specs === "string" ? [{ text: specs }] : specs;
  let offset = 0;
  const nodes = list.map((spec, index) => {
    const node = makeNode(spec.text, offset, {
      nodeId: `abbr-${index}`,
      ...(spec.includedInGovernance === undefined
        ? {}
        : { includedInGovernance: spec.includedInGovernance }),
    });
    offset += spec.text.length + 1;
    return node;
  });
  const fullText = list.map((spec) => spec.text).join("\n");
  return makeRuleContext({ nodes, fullText, profile: profileFor(options) });
}

function run(specs: readonly NodeSpec[] | string, options: RunOptions = {}) {
  return findAbbreviationVariantIssues(buildRuleContext(specs, options), [ABBREVIATIONS_SCANNER]);
}

describe("abbreviation definitions", () => {
  it("reports one abbreviation expanded two different ways with both definition sites in evidence", () => {
    const findings = run([
      { text: "A Content Management System (CMS) stores pages." },
      { text: "A Case Management System (CMS) tracks cases." },
    ]);
    expect(findings).toHaveLength(1);
    expect(findings[0]).toMatchObject({
      category: "language.variant.abbreviation",
      ruleId: "language/variantAbbreviations",
      actual: "Case Management System (CMS)",
      evidence:
        'Definition sites: "Content Management System (CMS)"; "Case Management System (CMS)".',
    });
    expect(findings[0]?.deterministic?.classification).toBe("internal_inconsistency");
    expect(findings[0]?.deterministic?.groupKey).toBe("abbreviation:expansion:CMS");
    expect(findings[0]?.deterministic?.correctionAvailable).toBe(false);
    expect(findings[0]?.deterministic?.correctionReason?.length ?? 0).toBeGreaterThan(0);
  });

  it("recognises ABBR (Full Name) definitions and reports conflicting expansions", () => {
    const findings = run([
      { text: "CMS (Content Management System) stores pages." },
      { text: "CMS (Case Management System) tracks cases." },
    ]);
    expect(findings).toHaveLength(1);
    expect(findings[0]?.deterministic?.groupKey).toBe("abbreviation:expansion:CMS");
    expect(findings[0]?.deterministic?.classification).toBe("internal_inconsistency");
    expect(findings[0]?.evidence).toContain("CMS (Content Management System)");
    expect(findings[0]?.evidence).toContain("CMS (Case Management System)");
  });

  it("reports one expansion abbreviated two ways, including lower-case expansions", () => {
    const findings = run([
      { text: "We use quality assurance (QA) today." },
      { text: "We use quality assurance (QAS) today." },
    ]);
    expect(findings).toHaveLength(1);
    expect(findings[0]).toMatchObject({
      actual: "quality assurance (QAS)",
      evidence: 'Definition sites: "quality assurance (QA)"; "quality assurance (QAS)".',
    });
    expect(findings[0]?.deterministic?.groupKey).toBe("abbreviation:short:quality assurance");
    expect(findings[0]?.deterministic?.classification).toBe("internal_inconsistency");
  });

  it("does not report when forward and reverse definitions normalise to the same expansion", () => {
    expect(
      run([
        { text: "The NHS (National Health Service) issues guidance." },
        { text: "The National Health Service (NHS) is public." },
      ]),
    ).toEqual([]);
  });
});

describe("brackets that define nothing", () => {
  it.each([
    "The catch was above the target (MSY). The stock fell below the limit (MSY).",
    "RSH (emphasis added) was cited. RSH (original wording) was quoted.",
    "See the first study (BR-104). See the second report (BR-104).",
  ])("reads no short form in: %s", (text) => {
    expect(run(text)).toEqual([]);
  });

  it("still sees one name written two ways", () => {
    expect(
      run([
        { text: "The Institute of Harbour Research (IHR) reported." },
        { text: "The Institute for Harbour Research (IHR) agreed." },
      ]),
    ).toHaveLength(1);
  });
});

describe("later defined-term drift", () => {
  it("reports a hyphen the definition does not have, and passes over plurals and possessives", () => {
    const findings = run([
      { text: "The Policy Holder (PH) signs the form." },
      { text: "Policy Holders must read the guide." },
      { text: "The Data Protection Officer (DPO) reports." },
      { text: "The Data-Protection Officer signs." },
      { text: "The Quality Reviewer (QR) approves." },
      { text: "The Quality Reviewer's decision is final." },
    ]);
    expect(findings).toHaveLength(1);
    expect(findings.map((finding) => finding.actual)).toEqual(["Data-Protection Officer"]);
    expect(
      findings.every(
        (finding) =>
          finding.deterministic?.classification === "possible_inconsistency" &&
          finding.deterministic?.correctionAvailable === false &&
          finding.category === "language.variant.abbreviation",
      ),
    ).toBe(true);
    expect(findings.map((finding) => finding.deterministic?.groupKey)).toEqual([
      "abbreviation:drift:data protection officer",
    ]);
    expect(findings[0]?.message).toContain("hyphenation");
  });

  it("does not report exact uses, case-only variants or unrelated phrases", () => {
    expect(
      run([
        { text: "The Policy Holder (PH) signs the form." },
        { text: "Policy Holder rules apply." },
        { text: "policy holder rules apply." },
        { text: "Policy Rules apply." },
      ]),
    ).toEqual([]);
  });

  it("respects the variant toggle and leaves protected nodes alone", () => {
    const specs: readonly NodeSpec[] = [
      { text: "The Policy Holder (PH) signs." },
      { text: "Policy Holders must read." },
    ];
    expect(run(specs, { abbreviations: { internalConsistency: false } })).toEqual([]);
    expect(
      run(
        [
          { text: "The Policy Holder (PH) signs." },
          { text: "Policy Holders must read.", includedInGovernance: false },
        ],
        {},
      ),
    ).toEqual([]);
  });
});

describe("abbreviation consistency alongside language/abbreviations", () => {
  it("does not duplicate first-use or preferred-expansion findings and keeps ranges disjoint", () => {
    const ruleContext = buildRuleContext(
      [
        {
          text:
            "The NHS issued guidance. The National Health Service (NHS) later adopted rules. " +
            "The National-Health Service must comply.",
        },
      ],
      {
        language: {
          abbreviations: {
            approved: { NHS: "National Health Service" },
            preferredExpanded: { "National Health Service": "NHS" },
            requireFirstUseExpansion: true,
          },
        },
      },
    );
    const variantFindings = findAbbreviationVariantIssues(ruleContext, [ABBREVIATIONS_SCANNER]);
    const languageFindings = findAbbreviationIssues({
      text: ruleContext.context.text,
      rules: ruleContext.policy.language,
    });
    expect(variantFindings.length).toBeGreaterThan(0);
    expect(languageFindings.length).toBeGreaterThan(0);
    expect(
      languageFindings.some((finding) => finding.category === "language.abbreviation.firstUse"),
    ).toBe(true);
    expect(variantFindings.map((finding) => finding.actual)).toEqual(["National-Health Service"]);
    expect(
      variantFindings.every(
        (finding) =>
          finding.ruleId === "language/variantAbbreviations" &&
          finding.deterministic?.classification === "possible_inconsistency",
      ),
    ).toBe(true);
    expect(
      variantFindings.some((variant) =>
        languageFindings.some(
          (language) =>
            variant.range.start < language.range.end && language.range.start < variant.range.end,
        ),
      ),
    ).toBe(false);
  });
});

describe("abbreviation adapter and registration", () => {
  it("renders manual abbreviation edits and exposes the adapter scanner", () => {
    const text = "The Policy Holder (PH) signs. Policy Holders must read.";
    const ruleContext = makeRuleContext({ nodes: [makeNode(text, 0)] });
    const tally = collectVariantTally(ruleContext, [ABBREVIATIONS_SCANNER]);
    const group = tally.groups.find(
      (candidate) =>
        candidate.family === "abbreviations" &&
        candidate.groupKey === "abbreviation:drift:policy holder",
    );
    const occurrence = group?.occurrences.at(-1);
    expect(occurrence).toBeDefined();
    if (occurrence === undefined) return;
    const problems = roundTripCheck(ABBREVIATIONS_ADAPTER, [
      { text, occurrence, targetFormId: "hyphenation", expectManual: true },
    ]);
    expect(problems).toEqual([]);
    expect(ABBREVIATIONS_ADAPTER.groupLabel?.("abbreviation:expansion:CMS")).toBe(
      "Abbreviation expansions",
    );
    expect(ABBREVIATIONS_ADAPTER.formLabel?.("hyphenation")).toBe("Hyphenation form");
  });

  it("registers the rule, adapter, profile paths and labels", () => {
    const rule = VARIANT_RULES.find(
      (candidate) => candidate.id === "language/variantAbbreviations",
    );
    expect(rule).toMatchObject({
      group: "language",
      scope: "text",
      category: "language.variant.abbreviation",
      requiresProfile: false,
      classification: "internal_inconsistency",
      correctable: false,
      profilePaths: ["variants.abbreviations.internalConsistency"],
    });
    expect(ruleByCategory("language.variant.abbreviation")?.id).toBe(
      "language/variantAbbreviations",
    );
    expect(VARIANT_ADAPTERS.some((adapter) => adapter.family === "abbreviations")).toBe(true);
    expect(VARIANT_SCANNERS).toContain(ABBREVIATIONS_SCANNER);
    expect(DOCUMENT_ONLY_RULE_IDS).toContain("language/variantAbbreviations");
    expect(DETERMINISTIC_REPORTED_ONLY_CATEGORIES.has("language.variant.abbreviation")).toBe(true);
    expect(
      FINDING_LABELS["language/variantAbbreviations"]?.categories?.[
        "language.variant.abbreviation"
      ],
    ).toBeDefined();
  });
});
