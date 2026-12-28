import { describe, expect, it } from "vitest";
import {
  CAPITALISATION_ADAPTER,
  CAPITALISATION_GROUP_CAP,
  CAPITALISATION_SCANNER,
  roundTripCheck,
  VARIANT_ADAPTERS,
  VARIANT_SCANNERS,
  collectVariantTally,
} from "../../../../src/rules/variants";
import { classifyHeading } from "../../../../src/rules/variants/capitalisationHeadings";
import { findCapitalisationVariantIssues } from "../../../../src/rules/variants/capitalisation";
import { VARIANT_RULES } from "../../../../src/analysis/deterministic/rules/variantRules";
import { ruleByCategory } from "../../../../src/analysis/deterministic/ruleRegistry";
import { DOCUMENT_ONLY_RULE_IDS } from "../../../../src/analysis/deterministic/documentOnlyPolicy";
import { DETERMINISTIC_REPORTED_ONLY_CATEGORIES } from "../../../../src/changes/deterministicChanges";
import { FINDING_LABELS } from "../../../../src/taskpane/findingLabels";
import { createEmptyProfile, StyleProfileSchema } from "../../../../src/core/domain/StyleProfile";
import type { DocumentNode } from "../../../../src/core/domain/DocumentSnapshot";
import { expectWithinBudget, measureMedian, perfGuardsSkipped } from "../../../helpers/perfBudget";
import { buildSyntheticDocument } from "../../../helpers/syntheticDocument";
import { makeNode, makeRuleContext } from "./fixtures";

interface NodeSpec {
  readonly text: string;
  readonly type?: DocumentNode["type"];
  readonly styleName?: string;
  readonly includedInGovernance?: boolean;
}

interface RunOptions {
  readonly capitalisation?: { readonly internalConsistency?: boolean };
  readonly language?: Record<string, unknown>;
}

function profileFor(options: RunOptions) {
  const base = createEmptyProfile("Capitalisation variants");
  return StyleProfileSchema.parse({
    ...base,
    ...(options.language === undefined
      ? {}
      : { language: { ...base.language, ...options.language } }),
    ...(options.capitalisation === undefined
      ? {}
      : { variants: { capitalisation: options.capitalisation } }),
  });
}

function run(specs: readonly NodeSpec[] | string, options: RunOptions = {}) {
  const list: readonly NodeSpec[] = typeof specs === "string" ? [{ text: specs }] : specs;
  let offset = 0;
  const nodes = list.map((spec, index) => {
    const node = makeNode(spec.text, offset, {
      nodeId: `cap-${index}`,
      type: spec.type ?? "paragraph",
      ...(spec.includedInGovernance === undefined
        ? {}
        : { includedInGovernance: spec.includedInGovernance }),
    });
    offset += spec.text.length + 1;
    return node;
  });
  const fullText = list.map((spec) => spec.text).join("\n");
  const paragraphs = list.flatMap((spec, index) =>
    spec.styleName === undefined ? [] : [{ nodeId: `cap-${index}`, styleName: spec.styleName }],
  );
  const ruleContext = makeRuleContext({
    nodes,
    fullText,
    profile: profileFor(options),
    ...(paragraphs.length === 0 ? {} : { paragraphs }),
  });
  return findCapitalisationVariantIssues(ruleContext, [CAPITALISATION_SCANNER]);
}

describe("defined-term capitalisation", () => {
  it("reports case drift after each definition form and ignores the canonical form", () => {
    const findings = run(
      'The Master Agreement (the "Agreement") is binding.\n' +
        "The parties sign the agreement today.\n" +
        'The "Schedule" means the attached plan.\n' +
        "Read the schedule before signing.\n" +
        'The Widget ("Widget") ships.\n' +
        "Each widget is tested.",
    );
    expect(findings).toHaveLength(3);
    expect(findings.map((finding) => finding.actual)).toEqual(["agreement", "schedule", "widget"]);
    expect(
      findings.every((finding) => finding.category === "language.variant.capitalisation"),
    ).toBe(true);
    expect(
      findings.every(
        (finding) =>
          finding.ruleId === "language/variantCapitalisation" &&
          finding.deterministic?.classification === "internal_inconsistency" &&
          finding.deterministic?.correctionAvailable === false &&
          String(finding.deterministic?.groupKey).startsWith("capitalisation:defined:"),
      ),
    ).toBe(true);
    expect(findings[0]?.expected).toBe("Agreement");
    expect(findings[0]?.deterministic?.correctionReason?.length ?? 0).toBeGreaterThan(0);
  });

  it("reports nothing when the term is cased consistently after its definition", () => {
    expect(
      run(
        'The Master Agreement (the "Agreement") is binding.\n' +
          "The Agreement binds the parties. Each Agreement is signed.",
      ),
    ).toEqual([]);
  });

  it("does not flag a sentence-initial occurrence or a heading", () => {
    expect(
      run([
        { text: 'The Master Agreement (the "Agreement") is signed.' },
        { text: "agreement binds the parties." },
        { text: "The agreement rules", type: "heading", styleName: "Heading 1" },
      ]),
    ).toEqual([]);
  });

  it("ignores a protected node and respects the settings toggle", () => {
    const text =
      'The Master Agreement (the "Agreement") is binding.\n' +
      "The parties sign the agreement today.";
    expect(
      run([{ text }, { text: "the agreement is listed", includedInGovernance: false }]),
    ).toHaveLength(1);
    expect(run(text, { capitalisation: { internalConsistency: false } })).toEqual([]);
  });
});

describe("recurring single-token terms", () => {
  it('reports a noun written both ways after "the"', () => {
    const findings = run(
      "Check the widget now. Review the widget again. Choose the Widget today. Select the Widget tomorrow. Use the Widget today.",
    );
    expect(findings).toHaveLength(2);
    expect(findings.every((finding) => finding.actual === "widget")).toBe(true);
    expect(
      findings.every(
        (finding) =>
          finding.deterministic?.classification === "possible_inconsistency" &&
          finding.deterministic?.groupKey === "capitalisation:recurring:widget" &&
          finding.deterministic?.correctionAvailable === false,
      ),
    ).toBe(true);
    expect(findings[0]?.expected).toBeUndefined();
  });

  it.each([
    "Check the widget now. Review the widget again. Choose Widget today. Buy Widget tomorrow.",
    "It is in the building. The Building Safety Act and the Building Regulations 2010 apply. See the building.",
    "See the phase described. In the Phase 2 report and the Phase 3 report the phase is named.",
    "The court sat. He asked the court. He asked the Court of Appeal. He told the Court of Appeal.",
    "She paid the costs. THE COSTS OF THE CLAIM. She asked for the costs again.",
  ])("does not read a longer name, a number or a line of capitals as a slip: %s", (text) => {
    expect(run(text)).toEqual([]);
  });

  it("stays silent when one casing only opens sentences", () => {
    expect(
      run(
        "Widget is used here. Widget is used there. Check the widget now. Review the widget again.",
      ),
    ).toEqual([]);
  });

  it("lets the profile proper-noun list own the policy finding", () => {
    const text =
      "Check the widget now. Review the widget again. Choose Widget today. Select Widget tomorrow.";
    expect(run(text, { language: { capitalisation: { properNouns: ["Widget"] } } })).toEqual([]);
  });
});

describe("acronym casing", () => {
  it("reports a mixed Title or lower acronym form as internal inconsistency", () => {
    const findings = run(
      "The NHS issued guidance. The Nhs later wrote. Another NHS note followed. A nhs draft exists.",
    );
    expect(findings).toHaveLength(2);
    expect(findings.map((finding) => finding.actual).sort()).toEqual(["Nhs", "nhs"]);
    expect(
      findings.every(
        (finding) =>
          finding.deterministic?.classification === "internal_inconsistency" &&
          finding.deterministic?.groupKey === "capitalisation:acronym:nhs",
      ),
    ).toBe(true);
  });

  it("does not take a word set in capitals for an acronym", () => {
    expect(
      run("This is the final report. The final figures are here. See the FINAL column."),
    ).toEqual([]);
    expect(run("Part II applies. The point is at ii above and in Part II again.")).toEqual([]);
  });

  it("compares a defined noun only where the text means that one", () => {
    expect(
      run('The works (the "Project") are late. Any project may run late. A project needs care.'),
    ).toEqual([]);
    expect(run('The works (the "Project") are late. He left the project.')).toHaveLength(1);
  });

  it("reports nothing when the acronym is uniform", () => {
    expect(run("The NHS issued guidance. Another NHS note followed.")).toEqual([]);
  });
});

describe("heading capitalisation per level", () => {
  const TITLE = "Review of the Annual Report";
  const SENTENCE = "Review of the annual report";

  it("classifies title and sentence headings against the closed minor-word list", () => {
    expect(classifyHeading(TITLE)).toBe("title");
    expect(classifyHeading(SENTENCE)).toBe("sentence");
    expect(classifyHeading("Review of the REPORT")).toBeNull();
    expect(classifyHeading("Report")).toBeNull();
  });

  it("reports a mixed convention at one level and leaves separate levels alone", () => {
    const findings = run([
      { text: TITLE, type: "heading", styleName: "Heading 1" },
      {
        text: SENTENCE.replace("annual report", "annual plan"),
        type: "heading",
        styleName: "Heading 1",
      },
    ]);
    expect(findings).toHaveLength(1);
    expect(findings[0]?.evidence).toBe("Review of the annual plan");
    expect(findings[0]?.deterministic?.classification).toBe("internal_inconsistency");
    expect(findings[0]?.deterministic?.groupKey).toBe("capitalisation:heading:level1");

    expect(
      run([
        { text: TITLE, type: "heading", styleName: "Heading 1" },
        { text: SENTENCE, type: "heading", styleName: "Heading 2" },
      ]),
    ).toEqual([]);
  });

  it("leaves heading case to the profile when headingCase is set", () => {
    expect(
      run(
        [
          { text: TITLE, type: "heading", styleName: "Heading 1" },
          { text: SENTENCE, type: "heading", styleName: "Heading 1" },
        ],
        { language: { capitalisation: { headingCase: "title" } } },
      ),
    ).toEqual([]);
  });
});

describe("capitalisation group cap", () => {
  function lettersFor(index: number): string {
    const alphabet = "abcdefghijklmnopqrstuvwxyz";
    const first = Math.floor(index / (26 * 26));
    const second = Math.floor(index / 26) % 26;
    const third = index % 26;
    return `A${alphabet.charAt(first)}${alphabet.charAt(second)}${alphabet.charAt(third)}`;
  }

  it("caps output at 200 groups ordered by occurrence count", () => {
    const total = CAPITALISATION_GROUP_CAP + 3;
    const text = Array.from({ length: total }, (_unused, index) => {
      const term = lettersFor(index);
      return `Item ${term} ("${term}") applies. Review the ${term.toLowerCase()} now.`;
    }).join("\n");
    const findings = run(text);
    expect(findings).toHaveLength(CAPITALISATION_GROUP_CAP);
    expect(
      findings.every(
        (finding) => finding.deterministic?.classification === "internal_inconsistency",
      ),
    ).toBe(true);
  });
});

describe("capitalisation adapter and registration", () => {
  it("writes a term in another case and leaves small words to the author", () => {
    const ruleContext = makeRuleContext({
      nodes: [makeNode('The Widget ("Widget") is used. The widget works.', 0)],
    });
    const tally = collectVariantTally(ruleContext, [CAPITALISATION_SCANNER]);
    const group = tally.groups.find((candidate) => candidate.family === "capitalisation");
    const occurrence = group?.occurrences.at(-1);
    expect(occurrence).toBeDefined();
    if (occurrence === undefined) return;
    const problems = roundTripCheck(CAPITALISATION_ADAPTER, [
      {
        text: 'The Widget ("Widget") is used. The widget works.',
        occurrence,
        targetFormId: "title",
      },
    ]);
    expect(problems).toEqual([]);
    const small = { ...occurrence, text: "extension of time" };
    expect(CAPITALISATION_ADAPTER.render(small, "title")).toHaveProperty("manual");
  });

  it("registers the rule, adapter, profile paths and labels", () => {
    const rule = VARIANT_RULES.find(
      (candidate) => candidate.id === "language/variantCapitalisation",
    );
    expect(rule).toMatchObject({
      group: "language",
      scope: "text",
      category: "language.variant.capitalisation",
      requiresProfile: false,
      classification: "internal_inconsistency",
      correctable: false,
      profilePaths: [
        "variants.capitalisation.internalConsistency",
        "language.capitalisation.properNouns",
        "language.capitalisation.prohibitedCapitalised",
        "language.capitalisation.headingCase",
      ],
    });
    expect(ruleByCategory("language.variant.capitalisation")?.id).toBe(
      "language/variantCapitalisation",
    );
    expect(VARIANT_ADAPTERS.some((adapter) => adapter.family === "capitalisation")).toBe(true);
    expect(VARIANT_SCANNERS).toContain(CAPITALISATION_SCANNER);
    expect(DOCUMENT_ONLY_RULE_IDS).toContain("language/variantCapitalisation");
    expect(DETERMINISTIC_REPORTED_ONLY_CATEGORIES.has("language.variant.capitalisation")).toBe(
      true,
    );
    expect(
      FINDING_LABELS["language/variantCapitalisation"]?.categories?.[
        "language.variant.capitalisation"
      ],
    ).toBeDefined();
  });
});

describe("capitalisation variant rule performance", () => {
  it("stays within the per-rule budget on the 50,000-word fixture", async () => {
    if (perfGuardsSkipped()) {
      console.warn("[capitalisation-variant-perf] skipped (TF_PERF=skip): no measurement recorded");
      return;
    }
    const synthetic = buildSyntheticDocument({ words: 50_000, seed: 1 });
    const first = findCapitalisationVariantIssues(
      makeRuleContext({
        nodes: synthetic.nodes,
        fullText: synthetic.analysisText,
        profile: profileFor({}),
      }),
      VARIANT_SCANNERS,
    );
    expect(Array.isArray(first)).toBe(true);
    const medianMs = await measureMedian(() => {
      findCapitalisationVariantIssues(
        makeRuleContext({
          nodes: synthetic.nodes,
          fullText: synthetic.analysisText,
          profile: profileFor({}),
        }),
        [CAPITALISATION_SCANNER],
      );
    });
    console.warn(
      `[capitalisation-variant-perf] capitalisation rule median of 5 on 50,000 words: ${medianMs.toFixed(1)} ms`,
    );
    expectWithinBudget(medianMs, 50, 2, "capitalisation variant rule");
  }, 60_000);
});
