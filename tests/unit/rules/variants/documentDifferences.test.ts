import { describe, expect, it } from "vitest";
import { runDeterministicReview } from "../../../../src/analysis/deterministic/deterministicReviewEngine";
import {
  documentOnlyPolicy,
  profileFreeRuleFilter,
} from "../../../../src/analysis/deterministic/documentOnlyPolicy";
import { buildResolution } from "../../../../src/rules/variants/resolutions";
import { buildStyleSummaryRows } from "../../../../src/taskpane/workspace/presenters/styleGroupSummary";
import { makeNode, makeRuleContext } from "./fixtures";

type Passage = string | { text: string; reason: "quoted-text" | "caption" | "user-locked" };

/** The no-profile Style review over paragraphs, some of them protected. */
async function review(passages: readonly Passage[]) {
  let offset = 0;
  const nodes = passages.map((passage) => {
    const text = typeof passage === "string" ? passage : passage.text;
    const node = makeNode(text, offset);
    offset += text.length + 1;
    return typeof passage === "string"
      ? node
      : {
          ...node,
          editable: false,
          includedInGovernance: false,
          protectionReason: passage.reason,
        };
  });
  const policy = documentOnlyPolicy();
  return runDeterministicReview({
    context: makeRuleContext({ nodes, profile: policy.profile }).context,
    resolvedPolicy: policy,
    ruleFilter: profileFreeRuleFilter,
  });
}

async function formsOf(passages: readonly Passage[], groupKey: string) {
  const report = await review(passages);
  const group = report.variantGroups.find((candidate) => candidate.groupKey === groupKey);
  return (group?.forms ?? []).map((form) => `${form.formId}=${form.count}`).sort();
}

describe("differences a single use of each form shows", () => {
  it.each([
    ["abbreviation:dots:eg", "Use oak, e.g. here.", "Use slate, eg there."],
    ["abbreviation:dots:uk", "Across the U.K. now.", "Other UK firms."],
    ["capitalisation:recurring:board", "Then the Board met.", "Later the board agreed."],
    ["numbers:separator-thousands", "It had 1,500 visits.", "It lent 2500 items."],
    ["citation:system", "As surveyed [1] before.", "As found (Harlow, 2024) since."],
    [
      "typography:serial-comma",
      "Work on the roof, windows, and heating is complete.",
      "Work on the lifts, ramps and signage has started.",
    ],
  ])("groups %s", async (groupKey, first, second) => {
    expect(await formsOf([first, second], groupKey)).toHaveLength(2);
  });

  it("does not read a year, a longer name or a pronoun as a difference", async () => {
    expect(
      await formsOf(["It had 1,500 visits.", "Built in 2027."], "numbers:separator-thousands"),
    ).toEqual(["comma=1"]);
    expect(
      await formsOf(
        ["Read the Annual Report.", "Set the annual budget."],
        "capitalisation:recurring:annual",
      ),
    ).toEqual([]);
    expect(await formsOf(["Ask the U.S. office.", "Tell us now."], "abbreviation:dots:us")).toEqual(
      ["dotted=1"],
    );
  });
});

describe("captions and paragraphs with quotations", () => {
  const captions: Passage[] = [
    { text: "Figure 1: Ground floor", reason: "caption" },
    { text: "Figure 2: First floor", reason: "caption" },
    { text: "Fig 3 - Garden entrance", reason: "caption" },
  ];

  it("reports a caption difference but offers no change to it", async () => {
    const report = await review(captions);
    const finding = report.findings.find((entry) => entry.actual === "Fig");
    expect(finding?.deterministic?.correctionReason).toContain("will not change it");
    expect(finding?.deterministic?.safeBatchKey).toBeUndefined();

    const group = report.variantGroups.find((entry) => entry.groupKey === "citation:figure-label")!;
    const resolution = buildResolution(group, "follow_document", report.variantOccurrences ?? []);
    expect(resolution.findings).toEqual([]);
    expect(resolution.manual.map((entry) => entry.before)).toEqual(["Fig"]);
  });

  it("counts the protected paragraphs it compared, not the locked ones", async () => {
    const report = await review([...captions, { text: "Locked.", reason: "user-locked" }]);
    expect(report.comparedProtectedParagraphs).toBe(3);
  });

  it("says nothing about a profile when there is none", async () => {
    const report = await review(captions);
    const rows = buildStyleSummaryRows(report);
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((row) => row.profileSummary === "")).toBe(true);
  });

  it("compares the text around a quotation and leaves the quoted words out", async () => {
    const passages: Passage[] = [
      "We organise the books.",
      { text: 'They organize "a colour scheme" today.', reason: "quoted-text" },
      "The color is set.",
    ];
    expect(await formsOf(passages, "spelling:ise:organ")).toHaveLength(2);
    expect(await formsOf(passages, "spelling:our:color")).toEqual(["b=1"]);
  });

  it("does not read a paragraph the author locked", async () => {
    const passages: Passage[] = [
      "We organise the books.",
      { text: "They organize the shelves.", reason: "user-locked" },
    ];
    expect(await formsOf(passages, "spelling:ise:organ")).toEqual(["a=1"]);
  });
});
