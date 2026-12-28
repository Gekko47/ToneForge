/**
 * `language.capitalisation.headingCase` — the convention headings are written in.
 *
 * **The defect.** The field was declared in the schema, named in
 * `language/capitalisation`'s `profilePaths`, and read by nothing. The registry
 * reported it as wired, so the §11 audit reported no defect — the guard counts a
 * field as covered when a rule with a body *claims* it, and a claim is not a read.
 * This is the third instance of that failure mode (after ND-13 and
 * `preferredExpanded`) and the reason ADR-0111 exists.
 *
 * **What these tests pin.** One finding for each heading, over the words that differ.
 * `upper` and `title` are always correctable, because raising a letter cannot change
 * which word it is. `sentence` is correctable only where the document's own prose writes
 * the words small, because lowering a capital may take it from a name.
 */

import { describe, expect, it } from "vitest";

import { findCapitalisationIssues } from "../../../src/rules/language";
import type {
  CapitalisationProfile,
  LanguageConventionProfile,
} from "../../../src/core/domain/StyleProfile";
import { LanguageConventionProfileSchema } from "../../../src/core/domain/StyleProfile";
import type { Finding } from "../../../src/core/domain/Finding";

const HEADING_CASE = "language.capitalisation.headingCase";

function profile(capitalisation: Partial<CapitalisationProfile> = {}): LanguageConventionProfile {
  // `sentenceCase: false` used to be seeded here to switch the removed
  // body-prose check off (R1/E9). With the field gone the seed is gone with it.
  return LanguageConventionProfileSchema.parse({ capitalisation: { ...capitalisation } });
}

/** The style map the reader would produce: paragraph start offset → style name. */
function styles(entries: readonly (readonly [number, string])[]): ReadonlyMap<number, string> {
  return new Map(entries);
}

function headingFindings(
  text: string,
  capitalisation: Partial<CapitalisationProfile>,
  styleByStart?: ReadonlyMap<number, string>,
): Finding[] {
  return findCapitalisationIssues({
    text,
    rules: profile(capitalisation),
    ...(styleByStart === undefined ? {} : { styleByStart }),
  }).filter((finding) => finding.category === HEADING_CASE);
}

describe("headingCase says nothing until the house has chosen a convention", () => {
  it("reports nothing when headingCase is unset", () => {
    expect(headingFindings("a report on things", {}, styles([[0, "Heading 1"]]))).toEqual([]);
  });

  it("reports nothing when the reader gave no paragraph styles", () => {
    // The honest answer to "which paragraphs are headings" on a text-only scan is
    // none. Reporting every paragraph as a heading would be a guess.
    expect(headingFindings("a report on things", { headingCase: "title" })).toEqual([]);
  });

  it("reports nothing when the style map is empty", () => {
    expect(headingFindings("a report on things", { headingCase: "title" }, new Map())).toEqual([]);
  });

  it("ignores a body paragraph whatever convention is chosen", () => {
    expect(
      headingFindings("A Report On Things", { headingCase: "upper" }, styles([[0, "Body Text"]])),
    ).toEqual([]);
  });

  it("distinguishes unset from a chosen sentence-case convention", () => {
    // The two are different answers, which is why the field is optional and the
    // editor offers "Not set". A profile that has not chosen must not be reported
    // as though it had chosen sentence case.
    expect(headingFindings("A Report On Things", {}, styles([[0, "Heading 1"]]))).toEqual([]);
    expect(
      headingFindings(
        "A Report On Things",
        { headingCase: "sentence" },
        styles([[0, "Heading 1"]]),
      ),
    ).not.toEqual([]);
  });
});

describe("upper-case headings", () => {
  const upper = (text: string) =>
    headingFindings(text, { headingCase: "upper" }, styles([[0, "Heading 1"]]));

  it("reports the heading once, with the words as they should read", () => {
    const findings = upper("Annual Report");

    expect(findings).toHaveLength(1);
    expect(findings[0]).toMatchObject({
      category: HEADING_CASE,
      severity: "warning",
      actual: "Annual Report",
      expected: "ANNUAL REPORT",
      range: { start: 0, end: 13 },
      deterministic: {
        profilePath: "language.capitalisation.headingCase",
        correctionAvailable: true,
      },
    });
  });

  it("says nothing about a heading already in upper case", () => {
    expect(upper("ANNUAL REPORT")).toEqual([]);
  });

  it("leaves digits and punctuation alone", () => {
    // An upper-case rule that rewrote a digit would be corrupting a figure.
    expect(upper("Report 2026: A Review")[0]?.expected).toBe("REPORT 2026: A REVIEW");
  });

  it("declares no batch key, because each occurrence wants a different correction", () => {
    upper("Annual").forEach((finding) => {
      expect(finding.deterministic?.safeBatchKey).toBeUndefined();
    });
  });
});

describe("title-case headings", () => {
  const title = (text: string, capitalisation: Partial<CapitalisationProfile> = {}) =>
    headingFindings(text, { headingCase: "title", ...capitalisation }, styles([[0, "Heading 1"]]));

  it("reports a significant word written in lower case, correctably", () => {
    const findings = title("The Swan lake Report");

    expect(findings).toHaveLength(1);
    expect(findings[0]).toMatchObject({
      actual: "lake",
      expected: "Lake",
      range: { start: 9, end: 13 },
      deterministic: { correctionAvailable: true },
    });
  });

  it("leaves a minor word in lower case", () => {
    expect(title("Swan Lake of the Hour")).toEqual([]);
  });

  it("leaves a listed proper noun alone", () => {
    // The house has told the rule what a proper noun is. Guessing that `tuesday`
    // is one would be the tool second-guessing a field the user filled in — and
    // this text puts it past the first word so the proper-noun path is the only
    // thing that can excuse it.
    expect(title("The tuesday Review", { properNouns: ["tuesday"] })).toEqual([]);
  });

  it("says nothing about a heading already in title case", () => {
    expect(title("The Swan Lake Report")).toEqual([]);
  });

  it("accepts one capitalised word after a colon, and no more", () => {
    // Only the word the colon introduces. Excusing everything after it would let
    // a heading in any case at all hide behind one colon.
    expect(title("Annual Report: The Swan Lake")).toEqual([]);
    expect(title("Annual Report: The swan lake")[0]?.expected).toBe("Swan Lake");
  });

  it("does not report a minor word that has been over-capitalised", () => {
    /*
     * A capitalised "Of" is a deviation from most title-case rules, and this rule
     * deliberately does not report it. Lower-casing a word the profile has not
     * listed as a proper noun may destroy one, so the finding would have to be
     * non-correctable — and a report of something the user can only fix by hand,
     * on every document that capitalises a small word, is noise.
     *
     * Stated as a test rather than left implied, because "we only catch one
     * direction" is exactly the kind of half-rule a later reader assumes is a bug.
     */
    expect(title("Swan Lake Of The Hour")).toEqual([]);
  });
});

describe("sentence-case headings", () => {
  const sentence = (text: string, capitalisation: Partial<CapitalisationProfile> = {}) =>
    headingFindings(
      text,
      { headingCase: "sentence", ...capitalisation },
      styles([[0, "Heading 1"]]),
    );

  it("reports later words that are capitalised, with no correction where one may be a name", () => {
    const findings = sentence("The Swan Lake Report");

    expect(findings.map((finding) => finding.actual)).toEqual(["Swan Lake Report"]);
    expect(findings[0]).toMatchObject({
      category: HEADING_CASE,
      expected: "",
      deterministic: { correctionAvailable: false },
    });
  });

  it("offers the heading in sentence case when the report's own prose writes the words small", () => {
    const text = "Planned Completion Of Works\nThe planned completion of the works moved.";
    const [finding] = headingFindings(
      text,
      { headingCase: "sentence" },
      styles([
        [0, "Heading 1"],
        [28, "Normal"],
      ]),
    );

    expect(finding).toMatchObject({
      actual: "Completion Of Works",
      expected: "completion of works",
      deterministic: { correctionAvailable: true },
    });
  });

  it("keeps every word of a listed name", () => {
    expect(sentence("Role of the Project Manager", { properNouns: ["Project Manager"] })).toEqual(
      [],
    );
  });

  it("leaves the first word alone", () => {
    expect(sentence("Swan lake report")).toEqual([]);
  });

  it("leaves an acronym alone", () => {
    // Flagging `IBM` in a heading would make the rule cry wolf on every document
    // that names a product, and a rule users stop reading is worse than no rule.
    expect(sentence("The IBM report")).toEqual([]);
  });

  it("leaves a listed proper noun alone", () => {
    expect(sentence("The Swan Lake Report", { properNouns: ["swan", "lake", "report"] })).toEqual(
      [],
    );
  });

  it("accepts a capitalised word after a colon", () => {
    expect(sentence("Annual report: The swan lake")).toEqual([]);
  });

  it("says nothing about a heading already in sentence case", () => {
    expect(sentence("The swan lake report")).toEqual([]);
  });
});

describe("headings are recognised by their paragraph style", () => {
  it("accepts the built-in heading styles", () => {
    ["Heading 1", "Heading 2", "heading 3", "Title", "Subtitle"].forEach((style) => {
      expect(headingFindings("annual", { headingCase: "upper" }, styles([[0, style]]))).not.toEqual(
        [],
      );
    });
  });

  it("rejects a style whose name merely contains the word", () => {
    expect(
      headingFindings("annual", { headingCase: "upper" }, styles([[0, "Not A Heading"]])),
    ).toEqual([]);
  });

  it("checks only the heading paragraphs, and reports absolute offsets", () => {
    const text = "annual report\nBody Text Goes Here\nanother heading";
    const findings = headingFindings(
      text,
      { headingCase: "upper" },
      styles([
        [0, "Heading 1"],
        [14, "Body Text"],
        [34, "Heading 2"],
      ]),
    );

    // Nothing from the body paragraph, and the second heading's offsets are
    // absolute: they are what "Go to item" seeks in the document.
    expect(findings.map(({ range }) => [range.start, range.end])).toEqual([
      [0, 13],
      [34, 49],
    ]);
  });

  it("treats the last paragraph as running to the end of the text", () => {
    const findings = headingFindings(
      "Body text\nAnnual Report",
      { headingCase: "upper" },
      styles([[10, "Heading 1"]]),
    );

    expect(findings.map(({ range }) => [range.start, range.end])).toEqual([[10, 23]]);
  });

  it("skips a heading paragraph that holds nothing", () => {
    // The blank paragraph is a heading by style and empty by content. Reporting
    // its "missing" letters would be reporting on whitespace.
    expect(
      headingFindings(
        "   \nAnnual Report",
        { headingCase: "upper" },
        styles([
          [0, "Heading 1"],
          [4, "Normal"],
        ]),
      ),
    ).toEqual([]);
  });
});

describe("a heading gives the heading convention precedence (E3, GA-7)", () => {
  const PROHIBITED = "language.capitalisation.prohibited";

  function prohibitedFindings(text: string, styleByStart?: ReadonlyMap<number, string>): Finding[] {
    return findCapitalisationIssues({
      text,
      rules: profile({ prohibitedCapitalised: ["committee"] }),
      ...(styleByStart === undefined ? {} : { styleByStart }),
    }).filter((finding) => finding.category === PROHIBITED);
  }

  it("does not report a prohibited capital inside a heading", () => {
    // Title case capitalises `Committee` because it is a capitalised word in a
    // title; `headingCase` is the check that judges that. Reporting the same
    // capital here would put two of the house's own lists at odds on one
    // character.
    expect(prohibitedFindings("The Committee met", styles([[0, "Heading 1"]]))).toEqual([]);
  });

  it("still reports the same word in body prose", () => {
    const findings = prohibitedFindings(
      "The\nCommittee met",
      styles([
        [0, "Body Text"],
        [4, "Body Text"],
      ]),
    );

    expect(findings.map((finding) => finding.actual)).toEqual(["Committee"]);
  });

  it("needs no heading convention to have been chosen for the skip to apply", () => {
    // Precedence is about *where the capital is*, not about which case the house
    // writes headings in — so it holds even when `headingCase` is unset.
    expect(prohibitedFindings("The Committee met", styles([[0, "Heading 1"]]))).toEqual([]);
  });
});

describe("the finding is reachable through the registered rule", () => {
  it("survives the category filter the registry applies to this rule", async () => {
    const { DETERMINISTIC_RULES } =
      await import("../../../src/analysis/deterministic/ruleRegistry");
    const rule = DETERMINISTIC_RULES.find((entry) => entry.id === "language/capitalisation");

    // The category was previously missing from this list, which is the second
    // half of the defect: even a rule that produced the finding would have had it
    // filtered out of every report.
    expect(rule?.emits).toContain(HEADING_CASE);
  });

  it("is a category the planner can act on when a correction exists", async () => {
    const { DETERMINISTIC_CORRECTABLE_CATEGORIES } =
      await import("../../../src/changes/deterministicChanges");

    expect(DETERMINISTIC_CORRECTABLE_CATEGORIES).toContain(HEADING_CASE);
  });
});
