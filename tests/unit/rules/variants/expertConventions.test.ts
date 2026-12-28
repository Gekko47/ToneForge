/** Labels, trade hyphens, counts and quotation notes in expert reports (ST-17, 19, 20, 21). */
import { describe, expect, it } from "vitest";
import { buildVariantReport } from "../../../../src/analysis/deterministic/variantReport";
import { buildResolution, VARIANT_ADAPTERS } from "../../../../src/rules/variants";
import { TRADE_PAIRS } from "../../../../src/rules/variants/spelling/tradePairs";
import { FINISHED_REPORTS } from "../../../fixtures/finishedReports";
import { inventedContext } from "../../../helpers/invented";

const report = (...lines: string[]) => buildVariantReport(inventedContext(lines), []);
const mixed = (...lines: string[]) =>
  report(...lines)
    .variantGroups.filter(({ status }) => status !== "consistent")
    .map(({ groupKey, forms }) => [groupKey, ...forms.map((f) => `${f.label} ${f.count}`)]);

describe("labels (ST-17)", () => {
  it.each([
    ["See clause 4 and clause 5. See also Cl. 6.", "citation:clause-label", "clause 2", "Cl. 1"],
    [
      "See paragraph 4.2 and paragraph 5. See para 6.",
      "citation:paragraph-label",
      "paragraph 2",
      "para 1",
    ],
    [
      "See Appendix A and Appendix B. See App. C.",
      "citation:appendix-label",
      "Appendix 2",
      "App. 1",
    ],
    [
      "See Exhibit JS-1 and Exhibit JS-2. See Exh. JS-3.",
      "citation:exhibit-label",
      "Exhibit 2",
      "Exh. 1",
    ],
    [
      "See Exhibit JS-1 and Exhibit JS-2. See Exhibit JS3.",
      "citation:exhibit-reference:JS",
      "JS-1 2",
      "JS1 1",
    ],
  ])("groups %s", (text, ...group) => {
    expect(mixed(text)).toEqual([group]);
  });

  it("changes the label and nothing else, and never an exhibit's own reference", () => {
    const labels = report("See clause 4 and clause 5. See also Cl. 6.");
    const [group] = labels.variantGroups.filter(({ status }) => status === "mixed");
    const applied = buildResolution(group!, "follow_document", labels.variantOccurrences);
    expect(applied.findings.map(({ actual, expected }) => [actual, expected])).toEqual([
      ["Cl.", "clause"],
    ]);

    const references = report("See Exhibit JS-1 and Exhibit JS-2. See Exhibit JS3.");
    const [exhibits] = references.variantGroups.filter(({ status }) => status === "mixed");
    const refused = buildResolution(exhibits!, "follow_document", references.variantOccurrences);
    expect(refused.findings).toEqual([]);
    expect(refused.manual).toHaveLength(1);
  });

  it("does not count the capital that opens a sentence", () => {
    expect(mixed("I refer to paragraph 4. Paragraph 5 repeats it.")).toEqual([]);
  });

  it("leaves the wording of a quoted contract alone", () => {
    expect(mixed("See clause 4. It says “subject to Cl. 9, the Contractor shall”.")).toEqual([]);
  });
});

describe("trade and legal hyphens (ST-19)", () => {
  it("groups every listed pair", () => {
    const missed = TRADE_PAIRS.filter(({ a, b }) => {
      const groups = mixed(`He saw the ${a} records.`, `He saw the ${b} records.`);
      return groups.length !== 1;
    });
    expect(missed).toEqual([]);
  });

  it.each([
    "The as-built drawings were issued. The slab was surveyed as built.",
    "The as-planned programme was kept. The works did not proceed as planned.",
    "They set off the claim. The set-off was refused.",
    "He went on site. On-site welfare was poor.",
    "The rates were agreed as a lump sum. The lump-sum price was fixed.",
  ])("stays quiet where grammar decides: %s", (text) => {
    expect(mixed(text)).toEqual([]);
  });
});

describe("counts in figures and words (ST-20)", () => {
  it.each(["days", "weeks", "months", "years", "hours"])("groups counts of %s", (unit) => {
    expect(mixed(`It took 3 ${unit}. It then took 4 ${unit}, not five ${unit}.`)).toEqual([
      ["numbers:count-to-nine", "In figures (3 days) 2", "In words (three days) 1"],
    ]);
  });

  it.each([
    "One of the parties objected. It took 3 days and 1 party paid.",
    "It took six days and then 14 days.",
    "It took nine days, ten days and 11 days.",
    "It took 4 days. Three days later it stopped.",
    "It was a three-day visit that took 3 days.",
    "It took 5 days, not twenty-five days or one hundred and five days.",
  ])("stays quiet for: %s", (text) => {
    expect(mixed(text)).toEqual([]);
  });

  it("writes the same count the other way", () => {
    const counted = report("It took 3 days. It then took 4 days, not five days.");
    const [group] = counted.variantGroups.filter(({ status }) => status === "mixed");
    const { findings } = buildResolution(group!, "follow_document", counted.variantOccurrences);
    expect(findings.map(({ actual, expected }) => [actual, expected])).toEqual([["five", "5"]]);
  });
});

describe("notes on quotations (ST-21)", () => {
  const cases = [
    [
      "He said “it was late” (emphasis added). She said “it was not” [emphasis added].",
      "citation:emphasis-note",
    ],
    ["He wrote “the there cost” [sic]. She wrote “a a cost” (sic).", "citation:sic-note"],
    ["He wrote “the cost ... was high” and “the cost [...] was low”.", "citation:omission"],
  ] as const;

  it.each(cases)("groups %s", (text, key) => {
    expect(mixed(text).map(([group]) => group)).toContain(key);
  });

  it.each(cases)("never offers to change it: %s", (text, key) => {
    const found = report(text);
    const group = found.variantGroups.find(({ groupKey }) => groupKey === key);
    group!.resolutions.forEach(({ id }) => {
      const { findings } = buildResolution(group!, id, found.variantOccurrences);
      expect(findings).toEqual([]);
    });
  });

  it("does not mistake a trailing thought for an omission", () => {
    const groups = mixed("The cost ... was high. He wrote “the cost [...] was low”.");
    expect(groups.map(([group]) => group)).not.toContain("citation:omission");
  });
});

it("reads £1.845 million as a decimal, beside thousands with commas", () => {
  expect(mixed("The sum was £1.845 million. The rest was £12,500 and £3,200.")).toEqual([]);
});

it.each(Object.entries(FINISHED_REPORTS))(
  "finds nothing mixed in the finished %s report",
  (_n, r) => {
    expect(VARIANT_ADAPTERS.length).toBeGreaterThan(0);
    expect(mixed(...r)).toEqual([]);
  },
);
