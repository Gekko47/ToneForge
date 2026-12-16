import { describe, expect, it } from "vitest";
import { ChangeSchema, type Change } from "../../../src/core/domain/Change";
import type { ChangePlan } from "../../../src/core/domain/ChangePlan";
import {
  FindingSchema,
  type Finding,
  type Range,
  type Severity,
} from "../../../src/core/domain/Finding";
import {
  createChangePlanFromFindings,
  planChanges,
  type PlanOptions,
} from "../../../src/changes/planner";

const FINDING_ID = "11111111-1111-4111-8111-111111111111";

function finding(params: {
  category: string;
  start: number;
  end: number;
  unit?: Range["unit"];
  kind?: Finding["kind"];
  message?: string;
  severity?: Severity;
  evidence?: string;
  actual?: string;
  expected?: string;
  transformation?: Finding["transformation"];
  confidence?: number;
  suggestedChangeId?: string;
  id?: string;
  deterministic?: Finding["deterministic"];
}): Finding {
  return {
    id: params.id ?? FINDING_ID,
    kind: params.kind ?? "deterministic",
    category: params.category,
    range: {
      start: params.start,
      end: params.end,
      unit: params.unit ?? "character",
    },
    message: params.message ?? `Finding for ${params.category}`,
    severity: params.severity ?? "warning",
    evidence: params.evidence ?? "",
    confidence: params.confidence ?? 1,
    nodeIds: [],
    source: "deterministic",
    risk: "none",
    reversible: true,
    status: "new",
    ...(params.actual === undefined ? {} : { actual: params.actual }),
    ...(params.expected === undefined ? {} : { expected: params.expected }),
    ...(params.transformation === undefined ? {} : { transformation: params.transformation }),
    ...(params.suggestedChangeId === undefined
      ? {}
      : { suggestedChangeId: params.suggestedChangeId }),
    ...(params.deterministic === undefined ? {} : { deterministic: params.deterministic }),
  };
}

function planFor(
  findings: Finding[],
  options: Partial<Omit<PlanOptions, "findings">> = {},
): ChangePlan {
  return planChanges({
    findings,
    docHash: "hash-before",
    baseDocId: "doc-1",
    ...options,
  });
}

function soleChange(plan: ChangePlan): Change {
  expect(plan.changes).toHaveLength(1);
  const change = plan.changes[0];
  expect(change).toBeDefined();
  return change as NonNullable<typeof change>;
}

describe("planChanges", () => {
  it("creates an empty validated plan without findings", () => {
    const plan = planFor([]);

    expect(plan.changes).toEqual([]);
    expect(plan.findings).toEqual([]);
    expect(plan.conflicts).toEqual([]);
    expect(plan.stale).toBe(false);
    expect(plan.docHash).toBe("hash-before");
    expect(plan.baseDocId).toBe("doc-1");
    expect(plan.id).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
    );
    expect(plan.validation).toMatchObject({
      protectionChecked: false,
      identityChecked: false,
    });
  });

  it("reports only the validation checks the planner actually ran", () => {
    const plan = planFor([
      finding({
        category: "typography.whitespace",
        start: 0,
        end: 2,
        message: "Use a single space instead of multiple consecutive spaces",
      }),
    ]);

    expect(plan.validation).toEqual({
      protectionChecked: false,
      identityChecked: false,
      rangeChecked: true,
      preconditionsChecked: true,
      approvalsChecked: true,
    });
  });

  it("marks preconditions unchecked when a planned change fails the pure precondition rule", () => {
    const plan = planFor([
      finding({
        category: "semantic.rewrite",
        start: 0,
        end: 1,
        unit: "paragraph",
        kind: "semantic",
        message: "Replace “old” with “new”",
        evidence: "old",
        expected: "new",
      }),
    ]);

    expect(plan.changes).toHaveLength(1);
    expect(plan.validation?.preconditionsChecked).toBe(false);
  });

  it("plans no change for ignored, deferred, or non-actionable semantic findings", () => {
    const base = finding({
      category: "semantic.rewrite",
      start: 5,
      end: 9,
      kind: "semantic",
      message: "Replace “old” with “new”",
      evidence: "old",
      expected: "new",
    });
    const overrides: Partial<Finding>[] = [
      { status: "ignored" },
      { status: "deferred" },
      { actionable: false },
    ];
    overrides.forEach((override) => {
      const plan = planFor([FindingSchema.parse({ ...base, ...override })]);
      expect(plan.changes).toEqual([]);
      expect(plan.findings).toHaveLength(1);
    });
  });

  it.each([
    ["typography.emDash", "Use em dash (—) instead of double hyphen (--)", "—"],
    ["typography.emDash", "Use double hyphen (--) instead of em dash (—)", "--"],
    ["typography.enDashSpacing", "En dash should be tight (no surrounding spaces): use –", "–"],
    ["typography.enDashSpacing", "En dash should be spaced (surrounded by spaces): use –", " – "],
    [
      "typography.doubleQuotes",
      'Use curly double quotes (“ ”) instead of straight double quote (")',
      "”",
    ],
    [
      "typography.doubleQuotes",
      'Use straight double quote (") instead of curly double quotes (“ ”)',
      '"',
    ],
    [
      "typography.singleQuotes",
      "Use curly single quotes (‘ ’) instead of straight single quote (')",
      "’",
    ],
    [
      "typography.singleQuotes",
      "Use straight single quote (') instead of curly single quotes (‘ ’)",
      "'",
    ],
    ["typography.apostrophes", "Use curly apostrophe (’) instead of straight apostrophe (')", "’"],
    ["typography.apostrophes", "Use straight apostrophe (') instead of curly apostrophe (’)", "'"],
    ["typography.decimalSeparator", "Use dot (.) as the decimal separator", "."],
    ["typography.decimalSeparator", "Use comma (,) as the decimal separator", ","],
    ["typography.thousandsSeparator", "Remove the thousands separator", ""],
    ["typography.thousandsSeparator", "Use a comma (,) as the thousands separator", ","],
    ["typography.thousandsSeparator", "Use a space ( ) as the thousands separator", " "],
    ["typography.ellipsis", "Use ellipsis character (…) instead of three dots (...)", "…"],
    ["typography.ellipsis", "Use three dots (...) instead of ellipsis character (…)", "..."],
    [
      "typography.ellipsis",
      "Use spaced dots (. . .) instead of ellipsis (…) or three dots (...)",
      ". . .",
    ],
    ["typography.whitespace", "Use a single space instead of multiple consecutive spaces", " "],
    ["typography.whitespace", "Remove trailing spaces", ""],
    ["typography.whitespace", "Use spaces instead of tabs", " "],
    ["typography.whitespace", "Use a regular space instead of a non-breaking space", " "],
  ])("maps %s to the message-specific replacement", (category, message, replacement) => {
    const plan = planFor([finding({ category, start: 2, end: 5, message })]);
    const change = soleChange(plan);

    expect(change.range).toEqual({ start: 2, end: 5 });
    if (replacement.length === 0) {
      expect(change.type).toBe("deleteRange");
      expect(change.payload).toEqual({});
    } else {
      expect(change.type).toBe("replaceText");
      expect(change.payload).toEqual({ text: replacement });
    }
    expect(change.rationale).toBe(message);
  });

  it("maps an empty-range typography insertion", () => {
    const plan = planFor([
      finding({
        category: "typography.emDash",
        start: 4,
        end: 4,
        message: "Use em dash (—) instead of double hyphen (--)",
      }),
    ]);

    expect(soleChange(plan)).toMatchObject({
      type: "insertText",
      range: { start: 4, end: 4 },
      payload: { text: "—" },
    });
  });

  it("maps preferred terminology to a replacement and preserves linkage", () => {
    const plan = planFor([
      finding({
        category: "language.terminology.preferred",
        start: 0,
        end: 11,
        message: "Use “cloud native” instead of “cloud-native”",
        evidence: "cloud-native",
        suggestedChangeId: "terminology-42",
      }),
    ]);

    expect(soleChange(plan)).toMatchObject({
      type: "replaceText",
      payload: { text: "cloud native" },
      suggestedChangeId: "terminology-42",
    });
  });

  it("maps capitalization findings to the cased character", () => {
    /*
     * A `language.capitalisation` finding writes the cased character into
     * `expected` rather than leaving the planner to derive it from an excerpt.
     *
     * `language.capitalisation.sentenceCase` used to be asserted here and was
     * deleted under R1/E9: sentence-initial capitalisation is Word's grammar
     * rule, and the copy false-positived on abbreviations. A proper-noun finding
     * exercises the same planner case and survives.
     */
    const properNoun = planFor([
      finding({
        category: "language.capitalisation.properNoun",
        start: 4,
        end: 5,
        message: "“Parliament” is a proper noun and takes a capital letter",
        evidence: "p",
        expected: "P",
        deterministic: {
          profilePath: "language.capitalisation.properNouns",
          correctionAvailable: true,
        },
      }),
    ]);
    expect(soleChange(properNoun).payload).toEqual({ text: "P" });
  });

  it("maps banned terms to non-reversible deletions", () => {
    const plan = planFor([
      finding({
        category: "language.terminology.banned",
        start: 3,
        end: 9,
        message: "Remove banned term “term”",
        severity: "error",
      }),
    ]);

    expect(soleChange(plan)).toMatchObject({
      type: "deleteRange",
      reversible: false,
      payload: {},
    });
  });

  /*
   * Spec §7, style-first. Every style-identity deviation is corrected by applying
   * the Word style the profile names, not by writing the font, size or indent the
   * style would have produced. One mutation, one place for the user to look, and
   * no new direct formatting to accumulate.
   */
  it.each([
    ["formatting.bodyStyle", "Normal"],
    ["formatting.headingStyle", "Heading 2"],
    ["formatting.styleStandard", "Report Title"],
    ["formatting.listStyle", "List Paragraph"],
  ])("applies the profile's Word style for %s", (category, styleName) => {
    const plan = planFor([
      finding({ category, start: 1, end: 2, unit: "paragraph", expected: styleName }),
    ]);

    expect(soleChange(plan)).toMatchObject({
      type: "applyStyle",
      range: { start: 1, end: 2 },
      payload: { styleName },
    });
  });

  it("applies the profile's body style for a paragraph with no applied style", () => {
    const plan = planFor([
      finding({
        category: "formatting.emptyStyle",
        start: 1,
        end: 2,
        unit: "paragraph",
        expected: "Body Text",
      }),
    ]);

    expect(soleChange(plan)).toMatchObject({
      type: "applyStyle",
      payload: { styleName: "Body Text" },
    });
  });

  /*
   * The three findings below used to plan corrections, and each correction was
   * one the rule itself had already declined to offer: a custom style replaced
   * by `Normal` discards the author's own document structure, an empty heading
   * restyled to `Normal` produces a blank body paragraph rather than removing
   * anything, and a character-format reset strips the bold the rule deliberately
   * left alone. `correctionAvailable: false` is the rule's decision, and the
   * planner honours it whatever category the finding arrives under.
   */
  it.each([
    ["formatting.unknownStyle", "a custom style replaced by a built-in"],
    ["formatting.emptyHeading", "an empty heading restyled instead of removed"],
    ["formatting.directFormatting", "a character reset that would strip the author's emphasis"],
  ])("plans no change for %s, because %s is not a safe correction", (category) => {
    const plan = planFor([
      finding({
        category,
        start: 1,
        end: 2,
        unit: "paragraph",
        expected: "Normal",
        deterministic: {
          profilePath: "formatting.bodyStyle",
          correctionAvailable: false,
          correctionReason: "Reviewed by hand.",
        },
      }),
    ]);

    expect(plan.changes).toEqual([]);
    // The finding still reaches the report, so the user sees what was flagged.
    expect(plan.findings).toHaveLength(1);
  });

  /*
   * The old behaviour, recorded as a regression rather than deleted.
   *
   * The planner derived the style to apply by re-parsing the finding's own
   * message: `/follows\s+[”"']?Heading\s+(\d+)/` captured the level the heading
   * *followed* and added one. For a Heading 3 after a Heading 1 that answers
   * "Heading 2" - a level the message never proposed. It was dead only because
   * both analyzer findings set `expected`; a second answer to the same question
   * is live the moment a third caller appears. See ADR-0116.
   */
  it("plans no style change for a skipped heading level", () => {
    const plan = planFor([
      finding({
        category: "structure.headingHierarchy",
        start: 2,
        end: 3,
        unit: "paragraph",
        message:
          'Heading level skipped: "Heading 3" follows "Heading 1" without an intermediate level',
        deterministic: {
          profilePath: "structure.allowSkippedHeadingLevels",
          correctionAvailable: false,
          correctionReason: "A heading level is part of the document outline.",
        },
      }),
    ]);

    expect(plan.changes).toEqual([]);
  });

  it("plans no style change even when a hierarchy finding carries an expected value", () => {
    // Belt and braces: the finding *does* carry `expected` in production, and the
    // old planner would have applied it. Report-only means report-only whether or
    // not a value is present.
    const plan = planFor([
      finding({
        category: "structure.headingHierarchy",
        start: 2,
        end: 3,
        unit: "paragraph",
        expected: "Heading 2",
        message:
          'Heading level skipped: "Heading 3" follows "Heading 1" without an intermediate level',
      }),
    ]);

    expect(plan.changes).toEqual([]);
  });

  it("plans only an explicit valid list-level target", () => {
    const integrity = planFor([
      finding({
        category: "formatting.listLevel",
        start: 4,
        end: 5,
        unit: "paragraph",
        message: 'Paragraph has list level 2 but style "List Paragraph" is not a list style',
        deterministic: {
          profilePath: "structure.listLevelIntegrity",
          correctionAvailable: false,
          correctionReason: "The correct level cannot be inferred safely.",
        },
      }),
    ]);
    const profileDriven = planFor([
      finding({
        category: "formatting.listLevel",
        start: 4,
        end: 5,
        unit: "paragraph",
        message: "List paragraph is at level 2 but the profile expects level 0",
        deterministic: { profilePath: "formatting.lists.level", expected: 0 },
      }),
    ]);

    expect(integrity.changes).toEqual([]);
    expect(soleChange(profileDriven)).toMatchObject({
      type: "setListLevel",
      payload: { level: 0 },
    });
  });

  it("does not invent a list level when a finding has no expected target", () => {
    const plan = planFor([
      finding({ category: "formatting.listLevel", start: 4, end: 5, unit: "paragraph" }),
    ]);

    expect(plan.changes).toEqual([]);
  });

  it("rejects a list-level target outside Word's supported range", () => {
    const plan = planFor([
      finding({
        category: "formatting.listLevel",
        start: 4,
        end: 5,
        unit: "paragraph",
        deterministic: { profilePath: "formatting.lists.level", expected: 9 },
      }),
    ]);

    expect(plan.changes).toEqual([]);
  });

  it("retains semantic findings for future review without inventing a change", () => {
    const semantic = finding({
      category: "semantic.tone",
      start: 0,
      end: 12,
      kind: "semantic",
      message: "Consider a warmer opening for this paragraph.",
      confidence: 0.72,
      suggestedChangeId: "semantic-review-7",
    });
    const plan = planFor([semantic]);

    expect(plan.changes).toEqual([]);
    expect(plan.findings).toEqual([semantic]);
  });

  it("converts an explicit semantic replacement when its evidence identifies the range", () => {
    const plan = planFor([
      finding({
        category: "semantic.rewrite",
        start: 5,
        end: 10,
        kind: "semantic",
        message: "Replace “oldie” with “newer”",
        evidence: "oldie",
        suggestedChangeId: "semantic-change-9",
      }),
    ]);

    expect(soleChange(plan)).toMatchObject({
      type: "replaceText",
      payload: { text: "newer" },
      suggestedChangeId: "semantic-change-9",
    });
  });

  it("allows evidence-free semantic insertions but not evidence-free replacements", () => {
    const insertion = planFor([
      finding({
        category: "semantic.insert",
        start: 3,
        end: 3,
        kind: "semantic",
        message: "Change the transition to “Meanwhile”",
      }),
    ]);
    const replacement = planFor([
      finding({
        category: "semantic.rewrite",
        start: 3,
        end: 8,
        kind: "semantic",
        message: "Replace the phrase with “new phrase”",
      }),
    ]);

    expect(soleChange(insertion)).toMatchObject({
      type: "insertText",
      payload: { text: "Meanwhile" },
    });
    expect(replacement.changes).toEqual([]);
    expect(replacement.findings).toHaveLength(1);
  });

  it("fails closed on invalid and inverted findings", () => {
    const invalidId = { ...finding({ category: "unknown", start: 0, end: 1 }), id: "bad" };
    const inverted = finding({ category: "unknown", start: 5, end: 2 });

    expect(() => planFor([invalidId as unknown as Finding])).toThrow(/Invalid finding at index 0/);
    expect(() => planFor([inverted as unknown as Finding])).toThrow(/Invalid finding at index 0/);
    expect(FindingSchema.safeParse(inverted).success).toBe(false);
  });

  it("rejects invalid plan identity fields through the domain schema", () => {
    expect(() => planChanges({ findings: [], docHash: "", baseDocId: "doc-1" })).toThrow();
    expect(() => planChanges({ findings: [], docHash: "hash", baseDocId: "" })).toThrow();
  });

  it("handles a large mixed finding list deterministically", () => {
    const findings = Array.from({ length: 250 }, (_, index) =>
      finding({
        category: index % 2 === 0 ? "typography.whitespace" : "language.terminology.preferred",
        start: index * 2,
        end: index * 2 + 1,
        message:
          index % 2 === 0
            ? "Use a single space instead of multiple consecutive spaces"
            : `Use “preferred ${index}” instead of “source ${index}”`,
        id: `11111111-1111-4111-8111-${index.toString().padStart(12, "0")}`,
      }),
    );

    const plan = planFor(findings);

    expect(plan.changes).toHaveLength(findings.length);
    expect(plan.findings).toEqual(findings);
    expect(plan.conflicts).toEqual([]);
    expect(plan.changes.every((change) => ChangeSchema.safeParse(change).success)).toBe(true);
  });

  it("exposes the factory-style alias", () => {
    expect(createChangePlanFromFindings).toBe(planChanges);

    const options: PlanOptions = { findings: [], docHash: "hash", baseDocId: "doc" };
    expect(createChangePlanFromFindings(options).baseDocId).toBe("doc");
  });
});
