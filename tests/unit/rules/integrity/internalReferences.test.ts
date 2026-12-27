import { describe, expect, it } from "vitest";
import {
  INTERNAL_REFERENCE_CATEGORY,
  INTERNAL_REFERENCE_CORRECTION_REASON,
  INTERNAL_REFERENCE_RULE_ID,
  scanInternalReferences,
} from "../../../../src/rules/integrity/internalReferences";
import { DeterministicFindingSchema } from "../../../../src/analysis/deterministic/contracts";
import { summarize } from "../../../../src/analysis/deterministic/deterministicReviewEngine";
import {
  DOCUMENT_ONLY_RULE_IDS,
  documentOnlyClassification,
} from "../../../../src/analysis/deterministic/documentOnlyPolicy";
import {
  RULE_SCOPES,
  registrySummary,
  ruleById,
  validateRuleMetadata,
} from "../../../../src/analysis/deterministic/ruleRegistry";
import { DETERMINISTIC_REPORTED_ONLY_CATEGORIES } from "../../../../src/changes/deterministicChanges";
import { FINDING_LABELS } from "../../../../src/taskpane/findingLabels";
import type { DocumentNode } from "../../../../src/core/domain/DocumentSnapshot";
import { makeNode } from "../variants/fixtures";

interface NodeSpec {
  readonly text: string;
  readonly type?: DocumentNode["type"];
  readonly omitSourceRange?: boolean;
  readonly includedInGovernance?: boolean;
}

function scan(specs: readonly NodeSpec[]) {
  let cursor = 0;
  const nodes = specs.map((spec) => {
    const start = cursor;
    cursor += spec.text.length + 2;
    return makeNode(spec.text, start, {
      type: spec.type ?? "paragraph",
      ...(spec.omitSourceRange === undefined ? {} : { omitSourceRange: spec.omitSourceRange }),
      ...(spec.includedInGovernance === undefined
        ? {}
        : { includedInGovernance: spec.includedInGovernance }),
    });
  });
  return scanInternalReferences(nodes);
}

const heading = (text: string): NodeSpec => ({ type: "heading", text });
const caption = (text: string): NodeSpec => ({ type: "caption", text });
const paragraph = (text: string): NodeSpec => ({ type: "paragraph", text });

describe("internal reference integrity — targets and references", () => {
  it("resolves typed heading targets and every closed reference word", () => {
    const result = scan([
      heading("1. Scope"),
      heading("1.2 Detail"),
      heading("A. Letter heading"),
      heading("(a) Item heading"),
      heading("Appendix B"),
      heading("Schedule 3"),
      paragraph("See Section 1, Section 1.2, Clause A, paragraph (a), Appendix B and Schedule 3."),
    ]);

    expect(result.findings).toEqual([]);
    expect(result.coverage).toMatchObject({ typedTargets: 6, references: 6 });
  });

  it("resolves typed caption labels for figures, tables, charts and plates", () => {
    const result = scan([
      caption("Figure 1: Overview"),
      caption("Table 2. Results"),
      caption("Chart 3 Overview"),
      caption("Plate 4"),
      paragraph("See Figure 1, Table 2 and Chart 3."),
    ]);

    expect(result.findings).toEqual([]);
    expect(result.coverage).toMatchObject({ typedTargets: 4, references: 3 });
  });

  it("expands reference ranges and honours the and connector", () => {
    const contiguous = scan([
      heading("4. Four"),
      heading("5. Five"),
      heading("6. Six"),
      paragraph("See Sections 4 to 6."),
    ]);
    expect(contiguous.findings).toEqual([]);

    const dash = scan([
      heading("4. Four"),
      heading("5. Five"),
      heading("6. Six"),
      paragraph("See Sections 4\u20136."),
    ]);
    expect(dash.findings).toEqual([]);

    const and = scan([heading("4. Four"), heading("5. Five"), paragraph("See Sections 4 and 5.")]);
    expect(and.findings).toEqual([]);

    const dotted = scan([
      heading("1.2 One"),
      heading("1.3 Two"),
      heading("1.4 Three"),
      paragraph("See Sections 1.2 to 1.4."),
    ]);
    expect(dotted.findings).toEqual([]);

    const missing = scan([heading("4. Four"), paragraph("See Sections 4 to 6.")]);
    expect(missing.findings.map((finding) => finding.message)).toEqual([
      "Section 5 is mentioned but no heading numbered 5 was found",
      "Section 6 is mentioned but no heading numbered 6 was found",
    ]);
  });
});

describe("internal reference integrity — exemptions and inert coverage", () => {
  it("exempts external-document references within three tokens", () => {
    const result = scan([
      heading("1. Scope"),
      paragraph("See section 9 of the Act."),
      paragraph("See section 9 of Schedule 5."),
      paragraph("See section 9 of Smith."),
      paragraph("See section 9 in the Code."),
      paragraph("See section 9 in the Appendix."),
    ]);

    expect(result.findings).toEqual([]);
    expect(result.coverage.exemptExternalReferences).toBe(5);
  });

  it("exempts a document named in lower case, and nothing else", () => {
    const result = scan([
      heading("1. Scope"),
      paragraph("See section 5 in the act."),
      paragraph("See section 5 for the wall."),
    ]);

    expect(result.findings).toHaveLength(1);
    expect(result.findings[0]?.message).toBe(
      "Section 5 is mentioned but no heading numbered 5 was found",
    );
    expect(result.coverage.exemptExternalReferences).toBe(1);
  });

  it("exempts quoted references and nodes outside governance", () => {
    const result = scan([
      heading("1. Scope"),
      paragraph('The draft says "see section 5" here, but see section 5 there.'),
      { text: "See section 9.", includedInGovernance: false },
    ]);

    expect(result.findings).toHaveLength(1);
    expect(result.coverage.exemptQuotedOccurrences).toBe(1);
    expect(result.coverage.exemptProtectedNodes).toBe(1);
  });

  it("stays inert with a coverage note when no typed numbering exists", () => {
    const result = scan([heading("Introduction"), paragraph("See section 5.3.")]);

    expect(result.findings).toEqual([]);
    expect(result.coverage.notes).toContain(
      "no typed section numbers found; reference checks skipped",
    );
    expect(result.coverage.typedTargets).toBe(0);
    expect(result.coverage.references).toBe(1);
    expect(result.coverage.unsupported.autoNumberedTargetNodes).toBe(1);
  });
});

describe("internal reference integrity — findings", () => {
  it("reports duplicate heading and caption labels as internal inconsistencies", () => {
    const headings = scan([heading("1. Scope"), heading("1. Review")]);
    expect(headings.findings).toHaveLength(1);
    expect(headings.findings[0]).toMatchObject({
      category: INTERNAL_REFERENCE_CATEGORY,
      ruleId: INTERNAL_REFERENCE_RULE_ID,
      message: "Heading number 1 is duplicated.",
      severity: "warning",
      deterministic: {
        profilePath: INTERNAL_REFERENCE_CATEGORY,
        classification: "internal_inconsistency",
        correctionAvailable: false,
        correctionReason: INTERNAL_REFERENCE_CORRECTION_REASON,
      },
    });
    expect(headings.findings[0]?.explanation).toBeUndefined();
    expect(headings.findings[0]?.expected).toBeUndefined();

    const figures = scan([caption("Figure 1: One"), caption("Figure 1: Again")]);
    expect(figures.findings.map((finding) => finding.message)).toEqual(["Figure 1 is duplicated."]);
    expect(figures.findings[0]?.deterministic?.classification).toBe("internal_inconsistency");
  });

  it("reports gaps in typed sequences as possible inconsistencies", () => {
    const headings = scan([heading("1. One"), heading("3. Three")]);
    expect(headings.findings).toHaveLength(1);
    expect(headings.findings[0]).toMatchObject({
      message: "Heading numbering skips 2 after 1.",
      deterministic: { classification: "possible_inconsistency" },
    });

    const captions = scan([caption("Figure 1: One"), caption("Figure 3: Three")]);
    expect(captions.findings.map((finding) => finding.message)).toEqual([
      "Figure numbering skips 2 after 1.",
    ]);

    const dotted = scan([heading("1.1 One"), heading("1.3 Three")]);
    expect(dotted.findings.map((finding) => finding.message)).toEqual([
      "Heading numbering skips 1.2 after 1.1.",
    ]);
  });

  it("reports missing targets as possible inconsistencies with a unique hint only", () => {
    const result = scan([heading("5.2 Detail"), paragraph("See Section 5.3.")]);
    expect(result.findings).toHaveLength(1);
    const finding = result.findings[0];
    expect(finding).toMatchObject({
      category: INTERNAL_REFERENCE_CATEGORY,
      ruleId: INTERNAL_REFERENCE_RULE_ID,
      message: "Section 5.3 is mentioned but no heading numbered 5.3 was found",
      explanation: "Did you mean 5.2?",
      deterministic: {
        classification: "possible_inconsistency",
        correctionAvailable: false,
        correctionReason: INTERNAL_REFERENCE_CORRECTION_REASON,
      },
    });
    expect(finding?.expected).toBeUndefined();
  });

  it("omits the hint when more than one candidate or no trailing digit exists", () => {
    const ambiguous = scan([
      heading("5.2 Detail"),
      heading("5.4 Other"),
      paragraph("See Section 5.3."),
    ]);
    const missing = ambiguous.findings.find((finding) =>
      finding.message.startsWith("Section 5.3 is mentioned"),
    );
    expect(missing).toBeDefined();
    expect(missing?.explanation).toBeUndefined();
    expect(
      ambiguous.findings.some((finding) => finding.message.startsWith("Heading numbering skips")),
    ).toBe(true);

    const letters = scan([heading("A. First"), paragraph("See Clause B.")]);
    const letterMissing = letters.findings.find((finding) => finding.message.includes("Clause B"));
    expect(letterMissing?.message).toBe(
      "Clause B is mentioned but no heading numbered B was found",
    );
    expect(letterMissing?.explanation).toBeUndefined();
  });

  it("counts unsupported and excluded content without guessing guids", () => {
    const result = scan([
      { text: "No source range.", omitSourceRange: true },
      { type: "field", text: "Section 5" },
      { type: "header", text: "Section 5" },
      { type: "table", text: "Section 5" },
      { type: "footnote", text: "Section 5" },
      { type: "textBox", text: "Section 5" },
      heading("Introduction"),
      { text: "Protected", includedInGovernance: false },
    ]);

    expect(result.findings).toEqual([]);
    expect(result.coverage).toMatchObject({
      supportedNodes: 1,
      exemptProtectedNodes: 1,
      typedTargets: 0,
      references: 0,
      unsupported: {
        missingSourceRangeNodes: 1,
        autoNumberedTargetNodes: 1,
        fieldNodes: 1,
      },
    });
    expect(result.coverage.excluded.map((entry) => entry.nodeType)).toEqual([
      "field",
      "footnote",
      "header",
      "table",
      "textBox",
    ]);
    expect(result.coverage.excluded.find((entry) => entry.nodeType === "field")?.reason).toMatch(
      /field-code content/,
    );
  });
});

describe("internal reference integrity — registry audit and grouping", () => {
  it("registers a profile-free report-only rule with truthful zero reads", () => {
    const rule = ruleById(INTERNAL_REFERENCE_RULE_ID);
    expect(rule).toBeDefined();
    expect(rule).toMatchObject({
      id: INTERNAL_REFERENCE_RULE_ID,
      group: "integrity",
      category: INTERNAL_REFERENCE_CATEGORY,
      emits: [INTERNAL_REFERENCE_CATEGORY],
      filterCategories: [],
      profilePaths: [],
      requiresProfile: false,
      classification: "possible_inconsistency",
      correctable: false,
    });
    expect(validateRuleMetadata(rule!)).toEqual([]);
    expect(rule?.analyze).toBeTypeOf("function");
    expect(
      registrySummary().find((entry) => entry.id === INTERNAL_REFERENCE_RULE_ID),
    ).toMatchObject({
      requiresProfile: false,
      reads: 0,
      implemented: true,
      correctable: false,
      group: "integrity",
    });
    expect(RULE_SCOPES).toContain(rule?.scope ?? "");
    expect(DOCUMENT_ONLY_RULE_IDS).toContain(INTERNAL_REFERENCE_RULE_ID);
    expect(documentOnlyClassification(INTERNAL_REFERENCE_RULE_ID)).toBe("possible_inconsistency");
    expect(DETERMINISTIC_REPORTED_ONLY_CATEGORIES.has(INTERNAL_REFERENCE_CATEGORY)).toBe(true);
    expect(FINDING_LABELS[INTERNAL_REFERENCE_RULE_ID]).toMatchObject({
      name: "Internal references",
      parent: "Document structure",
      categories: { [INTERNAL_REFERENCE_CATEGORY]: "Internal reference" },
    });
  });

  it("rejects a synthetic profile-requiring rule that declares no profile paths", () => {
    expect(validateRuleMetadata({ id: "synthetic/missing", profilePaths: [] })).not.toEqual([]);
    expect(
      validateRuleMetadata({ id: "synthetic/true", profilePaths: [], requiresProfile: true }),
    ).not.toEqual([]);
    expect(
      validateRuleMetadata({ id: "synthetic/free", profilePaths: [], requiresProfile: false }),
    ).toEqual([]);
  });

  it("buckets integrity.reference findings into the structure group", () => {
    const findings = scan([heading("1. Scope"), paragraph("See Section 5.")]).findings;
    expect(findings).toHaveLength(1);
    const parsed = findings.map((finding) => DeterministicFindingSchema.parse(finding));
    const summary = summarize(parsed);

    expect(summary.byCategoryGroup).toEqual({ language: 0, formatting: 0, structure: 1 });
    expect(Object.keys(summary.byCategoryGroup)).toEqual(["language", "formatting", "structure"]);
  });
});
