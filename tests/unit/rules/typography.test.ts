import { describe, expect, it } from "vitest";
import { TypographyRulesSchema } from "../../../src/core/domain/StyleProfile";
import type { TypographyRules } from "../../../src/core/domain/StyleProfile";
import { findTypographyIssues } from "../../../src/rules/typography";
import {
  ELLIPSIS,
  EM_DASH,
  EN_DASH,
  LEFT_DOUBLE_QUOTE,
  LEFT_SINGLE_QUOTE,
  RIGHT_DOUBLE_QUOTE,
  RIGHT_SINGLE_QUOTE,
} from "../../../src/shared/utils/text";

/**
 * Built through the schema, not written out field by field.
 *
 * A hand-written literal has to be amended every time a setting is added, and
 * the amend is mechanical — which is how a new typography field ends up absent
 * from its own test and therefore untested. Parsing an empty object makes the
 * schema's defaults the single source of truth for "the default profile", so a
 * new field is exercised here the moment it has one.
 */
const defaultRules: TypographyRules = TypographyRulesSchema.parse({});

describe("findTypographyIssues", () => {
  it("returns an empty array for empty input", () => {
    expect(findTypographyIssues({ text: "", rules: defaultRules })).toEqual([]);
  });

  it("flags double hyphen when em dash is preferred", () => {
    const findings = findTypographyIssues({
      text: "This is a test -- with emphasis",
      rules: defaultRules,
    });

    expect(findings).toHaveLength(1);
    expect(findings[0]?.category).toBe("typography.emDash");
    expect(findings[0]?.message).toContain("em dash");
    expect(findings[0]?.range).toEqual({
      start: 15,
      end: 17,
      unit: "character",
    });
    expect(findings[0]?.evidence).toBe("--");
    expect(findings[0]?.kind).toBe("deterministic");
    expect(findings[0]?.confidence).toBe(1);
  });

  it("flags em dash when double hyphen is preferred", () => {
    const findings = findTypographyIssues({
      text: "This is a test — with emphasis",
      rules: { ...defaultRules, emDash: "hyphen" },
    });

    expect(findings).toHaveLength(1);
    expect(findings[0]?.category).toBe("typography.emDash");
    expect(findings[0]?.message).toContain("double hyphen");
    expect(findings[0]?.range).toEqual({
      start: 15,
      end: 16,
      unit: "character",
    });
  });

  /*
   * Owner decision D3. The em dash has two representations and the schema no
   * longer offers a plain space; and there is no spacing setting for it at all.
   * The three tests below are the regression record for both halves of that.
   */
  it("no longer offers a plain space as an em dash representation", () => {
    // A space is a replacement that deletes the author's punctuation. Removing it
    // from the enum is what removes the hazard; the rule can no longer be asked
    // for it by any profile, legacy or new.
    expect(TypographyRulesSchema.safeParse({ emDash: "space" }).success).toBe(false);
    expect(TypographyRulesSchema.parse({}).emDash).toBe("em");
  });

  it("reports only the double hyphen when the em dash is preferred", () => {
    // Whichever representation the house did not pick is the one deviation, so a
    // document carrying both is reported once for the double hyphen only.
    const findings = findTypographyIssues({
      text: "First—dash -- second",
      rules: defaultRules,
    });

    expect(findings).toHaveLength(1);
    expect(findings[0]?.category).toBe("typography.emDash");
    expect(findings[0]?.range).toEqual({ start: 11, end: 13, unit: "character" });
    expect(findings[0]?.evidence).toBe("--");
  });

  it("says nothing about how an em dash is spaced", () => {
    // Both of these used to raise typography.emDashSpacing under the default
    // profile. They do not now, and neither spelling of the dash is a finding.
    ["word — word", "word—word", "—word", "word —"].forEach((text) => {
      expect(findTypographyIssues({ text, rules: defaultRules })).toEqual([]);
    });
  });

  it("reports the em dash wherever it sits when double hyphen is preferred", () => {
    const rules = { ...defaultRules, emDash: "hyphen" } satisfies TypographyRules;

    ["word—word", "word — word", "—word"].forEach((text) => {
      const findings = findTypographyIssues({ text, rules });

      expect(findings).toHaveLength(1);
      expect(findings[0]?.category).toBe("typography.emDash");
      expect(findings[0]?.range.start).toBe(text.indexOf(String.fromCharCode(0x2014)));
      expect(findings[0]?.range.end).toBe(text.indexOf(String.fromCharCode(0x2014)) + 1);
    });
  });

  it("emits no spacing category at all, because no such field exists", () => {
    const categories = new Set(
      findTypographyIssues({ text: "a — b -- c – d", rules: defaultRules }).map(
        (finding) => finding.category,
      ),
    );

    expect(categories.has("typography.emDashSpacing")).toBe(false);

    // Read off the parsed value rather than off the type: the point is that the
    // key is absent from the shape, which a typed access could not express.
    const parsed: Readonly<Record<string, unknown>> = TypographyRulesSchema.parse({});
    expect("emDashSpacing" in parsed).toBe(false);
  });

  it("flags spaced en dash when tight spacing is preferred", () => {
    const findings = findTypographyIssues({
      text: "1 – 5",
      rules: { ...defaultRules, enDashSpacing: "tight" },
    });

    expect(findings).toHaveLength(1);
    expect(findings[0]?.category).toBe("typography.enDashSpacing");
    // The range spans the dash *and both spaces* (C2, GA-5), so replacing it with
    // the bare dash actually removes them.
    expect(findings[0]?.range).toEqual({
      start: 1,
      end: 4,
      unit: "character",
    });
  });

  it("flags tight en dash when spaced spacing is preferred", () => {
    const findings = findTypographyIssues({
      text: "1–5",
      rules: defaultRules,
    });

    expect(findings).toHaveLength(1);
    expect(findings[0]?.category).toBe("typography.enDashSpacing");
    expect(findings[0]?.range).toEqual({
      start: 1,
      end: 2,
      unit: "character",
    });
  });

  it("flags straight double quotes when curly quotes are preferred", () => {
    const findings = findTypographyIssues({
      text: 'He said "hello"',
      rules: defaultRules,
    });

    expect(findings).toHaveLength(2);
    expect(findings.map((f) => f.category)).toEqual([
      "typography.doubleQuotes",
      "typography.doubleQuotes",
    ]);
    expect(findings[0]?.range).toEqual({ start: 8, end: 9, unit: "character" });
    expect(findings[1]?.range).toEqual({ start: 14, end: 15, unit: "character" });
  });

  it("flags curly double quotes when straight quotes are preferred", () => {
    const findings = findTypographyIssues({
      text: "He said “hello”",
      rules: { ...defaultRules, doubleQuotes: "straight" },
    });

    expect(findings).toHaveLength(2);
    expect(findings.map((f) => f.category)).toEqual([
      "typography.doubleQuotes",
      "typography.doubleQuotes",
    ]);
    expect(findings[0]?.message).toContain("straight double quote");
  });

  it("flags straight single quotes when curly quotes are preferred", () => {
    const findings = findTypographyIssues({
      text: "She said 'hello'",
      rules: defaultRules,
    });

    expect(findings).toHaveLength(2);
    expect(findings.map((f) => f.category)).toEqual([
      "typography.singleQuotes",
      "typography.singleQuotes",
    ]);
    expect(findings[0]?.range).toEqual({ start: 9, end: 10, unit: "character" });
  });

  it("flags curly single quotes when straight quotes are preferred", () => {
    const findings = findTypographyIssues({
      text: "She said ‘hello’",
      rules: { ...defaultRules, singleQuotes: "straight" },
    });

    expect(findings).toHaveLength(2);
    expect(findings.map((f) => f.category)).toEqual([
      "typography.singleQuotes",
      "typography.singleQuotes",
    ]);
  });

  it("flags straight apostrophes when curly apostrophes are preferred", () => {
    const findings = findTypographyIssues({
      text: "don't stop",
      rules: defaultRules,
    });

    expect(findings).toHaveLength(1);
    expect(findings[0]?.category).toBe("typography.apostrophes");
    expect(findings[0]?.range).toEqual({
      start: 3,
      end: 4,
      unit: "character",
    });
  });

  it("flags curly apostrophes when straight apostrophes are preferred", () => {
    const findings = findTypographyIssues({
      text: "don’t stop",
      rules: { ...defaultRules, apostrophes: "straight" },
    });

    expect(findings).toHaveLength(1);
    expect(findings[0]?.category).toBe("typography.apostrophes");
    expect(findings[0]?.range).toEqual({
      start: 3,
      end: 4,
      unit: "character",
    });
  });

  it("does not flag apostrophes as single quotes and vice versa", () => {
    const apostropheFindings = findTypographyIssues({
      text: "don't",
      rules: defaultRules,
    });
    expect(apostropheFindings).toHaveLength(1);
    expect(apostropheFindings[0]?.category).toBe("typography.apostrophes");

    const quoteFindings = findTypographyIssues({
      text: "say 'hello'",
      rules: defaultRules,
    });
    expect(quoteFindings).toHaveLength(2);
    expect(quoteFindings.every((f) => f.category === "typography.singleQuotes")).toBe(true);
  });

  it("flags three dots when ellipsis character is preferred", () => {
    const findings = findTypographyIssues({
      text: "wait...",
      rules: defaultRules,
    });

    expect(findings).toHaveLength(1);
    expect(findings[0]?.category).toBe("typography.ellipsis");
    expect(findings[0]?.range).toEqual({
      start: 4,
      end: 7,
      unit: "character",
    });
  });

  it("flags ellipsis character when three dots are preferred", () => {
    const findings = findTypographyIssues({
      text: "wait…",
      rules: { ...defaultRules, ellipsis: "three-dots" },
    });

    expect(findings).toHaveLength(1);
    expect(findings[0]?.category).toBe("typography.ellipsis");
    expect(findings[0]?.message).toContain("three dots");
  });

  it("flags both ellipsis and three dots when spaced dots are preferred", () => {
    const findings = findTypographyIssues({
      text: "wait… then...",
      rules: { ...defaultRules, ellipsis: "spaced-dots" },
    });

    expect(findings).toHaveLength(2);
    expect(findings.map((f) => f.range.start)).toEqual([4, 10]);
  });

  it("flags spaced dots when ellipsis character is preferred", () => {
    const findings = findTypographyIssues({
      text: "wait. . .",
      rules: defaultRules,
    });

    expect(findings).toHaveLength(1);
    expect(findings[0]?.category).toBe("typography.ellipsis");
    expect(findings[0]?.range).toEqual({ start: 4, end: 9, unit: "character" });
  });

  it("flags spaced dots when three dots are preferred", () => {
    const findings = findTypographyIssues({
      text: "wait. . .",
      rules: { ...defaultRules, ellipsis: "three-dots" },
    });

    expect(findings).toHaveLength(1);
    expect(findings[0]?.category).toBe("typography.ellipsis");
    expect(findings[0]?.message).toContain("three dots");
  });

  it("flags decimal and thousands separators against the profile", () => {
    /*
     * The fixture carries one violation of each rule, at different offsets.
     *
     * The previous version used `1,234.56` and expected *two* findings both at
     * offset 7 - the decimal rule and the thousands rule both claiming the same
     * comma. That assertion encoded the ND-1/ND-2 defect: the comma in `1,234`
     * is a group mark, not a decimal separator, so the decimal rule had no
     * business reporting it, and two findings over one character is a plan the
     * planner is entitled to refuse as conflicting.
     *
     * `1.234,56` under a dot-decimal, no-group profile inverts both: the dot at 7
     * is a group mark the profile disallows, and the comma at 11 is a genuine
     * decimal separator. Two findings, two distinct offsets.
     */
    const findings = findTypographyIssues({
      text: "Total 1.234,56",
      rules: { ...defaultRules, decimalSeparator: "dot", thousandsSeparator: "none" },
    });

    /*
     * Order-independent on purpose. The scanner runs the decimal check before the
     * thousands check, so the categories arrive as decimal then thousands even
     * though the offsets are ascending; asserting the sequence would pin an
     * implementation detail and fail on a harmless reorder. What matters is that
     * each rule fired once, at its own offset.
     */
    expect(findings).toHaveLength(2);
    expect(new Set(findings.map((finding) => finding.category))).toEqual(
      new Set(["typography.decimalSeparator", "typography.thousandsSeparator"]),
    );
    expect(findings.map((finding) => finding.range.start).sort((a, b) => a - b)).toEqual([7, 11]);
  });

  it("does not report a group mark as a decimal separator", () => {
    /*
     * ND-1, at the unit that owns the rule. `1,234` is grouped; under a
     * dot-decimal profile the comma is not a decimal separator and rewriting it
     * as one would alter a figure.
     */
    const findings = findTypographyIssues({
      text: "Total 1,234",
      rules: { ...defaultRules, decimalSeparator: "dot", thousandsSeparator: "comma" },
    });

    expect(findings.map((finding) => finding.category)).not.toContain(
      "typography.decimalSeparator",
    );
  });

  it("converts alternate locale separators to the configured punctuation", () => {
    const decimalFindings = findTypographyIssues({
      text: "Total 1234.56",
      rules: { ...defaultRules, decimalSeparator: "comma", thousandsSeparator: "comma" },
    });
    const thousandsFindings = findTypographyIssues({
      text: "Total 1 234",
      rules: { ...defaultRules, thousandsSeparator: "comma" },
    });

    expect(decimalFindings.map((finding) => finding.category)).toEqual([
      "typography.decimalSeparator",
    ]);
    expect(thousandsFindings.map((finding) => finding.category)).toEqual([
      "typography.thousandsSeparator",
    ]);
    expect(thousandsFindings[0]?.evidence).toBe(" ");
  });

  it("flags multiple consecutive spaces", () => {
    const findings = findTypographyIssues({
      text: "hello  world",
      rules: defaultRules,
    });

    expect(findings).toHaveLength(1);
    expect(findings[0]?.category).toBe("typography.whitespace");
    expect(findings[0]?.range).toEqual({
      start: 5,
      end: 7,
      unit: "character",
    });
  });

  it("flags trailing spaces", () => {
    const findings = findTypographyIssues({
      text: "hello \nworld",
      rules: defaultRules,
    });

    expect(findings).toHaveLength(1);
    expect(findings[0]?.category).toBe("typography.whitespace");
    expect(findings[0]?.range).toEqual({
      start: 5,
      end: 6,
      unit: "character",
    });
  });

  it("flags tabs", () => {
    const findings = findTypographyIssues({
      text: "hello\tworld",
      rules: defaultRules,
    });

    expect(findings).toHaveLength(1);
    expect(findings[0]?.category).toBe("typography.whitespace");
    expect(findings[0]?.range).toEqual({
      start: 5,
      end: 6,
      unit: "character",
    });
  });

  it("flags non-breaking spaces", () => {
    const findings = findTypographyIssues({
      text: "hello\u00a0world",
      rules: defaultRules,
    });

    expect(findings).toHaveLength(1);
    expect(findings[0]?.category).toBe("typography.whitespace");
    expect(findings[0]?.range).toEqual({
      start: 5,
      end: 6,
      unit: "character",
    });
  });

  /*
   * A spacing finding's range must cover the gap and nothing else.
   *
   * The rule below matched one character wider than the gap, so the planner
   * replaced text the finding was only pointing at: the word before the bracket
   * with the parenthetical case. This asserts the range, because "a finding was
   * reported" was true before and said nothing about what applying it would have
   * destroyed.
   */
  it("says nothing about a bracket that already has its space", () => {
    // The setting asks for a space, and this text has one. The previous rule
    // reported it anyway, which is the failure the function's own note warns
    // about: a rule that fires on correct text teaches the reader to ignore it.
    const findings = findTypographyIssues({
      text: "See the note (below) for detail.",
      rules: { ...defaultRules, spaceBeforeParenthesis: true },
    });

    expect(findings).toEqual([]);
  });

  it("never puts the word before a bracket inside the finding's range", () => {
    /*
     * The load-bearing assertion: whatever the rule reports, applying it must
     * not touch the word. The old match began at the non-space character, so
     * its range covered `note` and the correction replaced the word.
     */
    const findings = findTypographyIssues({
      text: "See the note(below) for detail.",
      rules: { ...defaultRules, spaceBeforeParenthesis: true },
    });

    expect(findings).toHaveLength(1);
    const [finding] = findings;
    // Zero-width, immediately before the bracket at index 12.
    expect(finding?.range).toEqual({ start: 12, end: 12, unit: "character" });
    expect("See the note(below) for detail.".slice(12, 12)).toBe("");
    expect("See the note(below) for detail."[12]).toBe("(");
  });

  it("reports multiple issue categories for mixed input", () => {
    const findings = findTypographyIssues({
      text: 'He said "don\'t..." -- really',
      rules: defaultRules,
    });

    const categories = findings.map((f) => f.category);
    expect(categories).toEqual(
      expect.arrayContaining([
        "typography.doubleQuotes",
        "typography.apostrophes",
        "typography.ellipsis",
        "typography.emDash",
      ]),
    );
  });
});

describe("every typography finding carries the correction it wants (C1)", () => {
  it("sets the em-dash replacement on both representations", () => {
    const toEm = findTypographyIssues({ text: "a -- b", rules: defaultRules });
    expect(toEm[0]?.expected).toBe(EM_DASH);

    const toHyphen = findTypographyIssues({
      text: "a — b",
      rules: { ...defaultRules, emDash: "hyphen" },
    });
    expect(toHyphen[0]?.expected).toBe("--");
  });

  it("sets the en-dash correction, spanning the spaces a tight fix removes (C2)", () => {
    const tight = findTypographyIssues({
      text: "1 – 5",
      rules: { ...defaultRules, enDashSpacing: "tight" },
    });
    expect(tight[0]?.expected).toBe(EN_DASH);

    const spaced = findTypographyIssues({ text: "1–5", rules: defaultRules });
    expect(spaced[0]?.expected).toBe(` ${EN_DASH} `);
  });

  it("chooses the opening and closing quote glyphs by parity (G3)", () => {
    const double = findTypographyIssues({ text: 'He said "hello"', rules: defaultRules });
    expect(double.map((finding) => finding.expected)).toEqual([
      LEFT_DOUBLE_QUOTE,
      RIGHT_DOUBLE_QUOTE,
    ]);

    const single = findTypographyIssues({ text: "She said 'hello'", rules: defaultRules });
    expect(single.map((finding) => finding.expected)).toEqual([
      LEFT_SINGLE_QUOTE,
      RIGHT_SINGLE_QUOTE,
    ]);
  });

  it("sets the straight glyph when straight quotes are preferred", () => {
    const findings = findTypographyIssues({
      text: "He said “hello”",
      rules: { ...defaultRules, doubleQuotes: "straight" },
    });

    expect(findings).toHaveLength(2);
    expect(findings.every((finding) => finding.expected === '"')).toBe(true);
  });

  it("sets the separator, ellipsis and whitespace corrections", () => {
    const decimal = findTypographyIssues({
      text: "Total 1234.56",
      rules: { ...defaultRules, decimalSeparator: "comma", thousandsSeparator: "comma" },
    });
    expect(
      decimal.find((finding) => finding.category === "typography.decimalSeparator")?.expected,
    ).toBe(",");

    const ellipsis = findTypographyIssues({ text: "wait...", rules: defaultRules });
    expect(ellipsis[0]?.expected).toBe(ELLIPSIS);

    const trailing = findTypographyIssues({ text: "hello \nworld", rules: defaultRules });
    expect(trailing[0]?.expected).toBe("");
  });
});

describe("a quote against a digit is a measurement, not a quote (GA-6)", () => {
  it("does not flag the feet-and-inches marks in `5'9\"`", () => {
    expect(findTypographyIssues({ text: "He is 5'9\" tall", rules: defaultRules })).toEqual([]);
  });

  it("still flags a quote that sits against letters rather than digits", () => {
    const findings = findTypographyIssues({ text: 'He said "hello"', rules: defaultRules });

    expect(findings).toHaveLength(2);
    expect(findings.every((finding) => finding.category === "typography.doubleQuotes")).toBe(true);
  });
});
