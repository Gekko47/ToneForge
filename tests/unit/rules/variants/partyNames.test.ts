/** Companies and roles as whole names (ST-16). */
import { describe, expect, it } from "vitest";
import { buildVariantReport } from "../../../../src/analysis/deterministic/variantReport";
import { buildResolution } from "../../../../src/rules/variants";
import { FINISHED_REPORTS } from "../../../fixtures/finishedReports";
import { inventedContext } from "../../../helpers/invented";

const report = (...lines: string[]) => buildVariantReport(inventedContext(lines), []);
const mixed = (...lines: string[]) =>
  report(...lines)
    .variantGroups.filter(({ status }) => status !== "consistent")
    .map(({ groupKey, forms }) => [groupKey, ...forms.map((f) => `${f.example} ${f.count}`)]);

describe("companies", () => {
  it.each([
    [
      ["I met Acme Limited. Later Acme Ltd paid. Then Acme Limited left."],
      ["Acme Limited 2", "Acme Ltd 1"],
    ],
    [
      ["When Acme Limited paid, Acme Ltd. had left, and Acme Limited knew."],
      ["Acme Limited 2", "Acme Ltd 1"],
    ],
    [
      ["I met Smith & Jones Ltd.", "Then Smith and Jones Ltd paid Smith & Jones Ltd."],
      ["Smith & Jones Ltd 2", "Smith and Jones Ltd 1"],
    ],
    [
      [
        "I act for Acme Limited (“Acme”).",
        "Acme paid. Acme left.",
        "The claim by Acme Limited failed.",
      ],
      ["Acme 2", "Acme Limited 1"],
    ],
    [
      [
        "I act for Acme Limited (the “Contractor”).",
        "The Contractor paid. The Contractor left.",
        "The claim by Acme Limited failed.",
      ],
      ["Contractor 2", "Acme Limited 1"],
    ],
    [
      ["I act for Acme Limited (“Acme”) and for Acme Ltd.", "Acme paid Acme Ltd."],
      ["Acme Ltd 2", "Acme Limited 1", "Acme 1"],
    ],
  ])("gives one group with every form for %j", (lines, forms) => {
    expect(mixed(...lines).map(([, ...found]) => found)).toEqual([forms]);
  });

  it.each([
    [["Acme Limited paid Acme Construction Limited."]],
    [
      [
        "I act for Acme Limited (“Acme”).",
        "# Acme Limited",
        "| Acme Limited | Claimant",
        "Acme paid.",
      ],
    ],
    [["I act for Acme Limited (“Acme”).", "Acme paid at Acme House."]],
    [["Acme Limited paid. The letter was signed “for Acme Ltd”."]],
    [["Harcourt Limited and Penrose Limited met. Penrose Limited paid Harcourt Limited."]],
  ])("stays quiet for %j", (lines) => {
    expect(mixed(...lines)).toEqual([]);
  });

  it("writes the form the author chooses, but not a role in place of a name", () => {
    const apply = (option: string, ...lines: string[]) => {
      const { variantGroups, variantOccurrences } = report(...lines);
      const group = variantGroups.find(({ family }) => family === "names");
      return buildResolution(group!, option, variantOccurrences);
    };
    const named = apply("follow_document", "Acme Limited met Acme Ltd. Acme Limited paid.");
    expect(named.findings.map(({ actual, expected }) => [actual, expected])).toEqual([
      ["Acme Ltd", "Acme Limited"],
    ]);
    const role = apply(
      "follow_document",
      "I act for Acme Limited (the “Contractor”).",
      "The Contractor paid. The Contractor left. The claim by Acme Limited failed.",
    );
    expect(role.findings).toEqual([]);
    expect(role.manual).toHaveLength(1);
  });
});

describe("roles", () => {
  it("gives one group for a role, not one for each word", () => {
    expect(
      mixed(
        "I met the Project Manager. Then the project manager left, and the Project Manager returned.",
      ),
    ).toEqual([
      ["capitalisation:phrase:project manager", "Project Manager 2", "project manager 1"],
    ]);
  });

  it.each([
    "John Smith, Project Manager, met the project manager for the other side.",
    "The High Court sat in London. The high tide was in London.",
    "Site Manager is a post. The site manager left.",
  ])("stays quiet for: %s", (text) => {
    expect(mixed(text)).toEqual([]);
  });
});

it.each(Object.entries(FINISHED_REPORTS))(
  "finds nothing mixed in the finished %s report",
  (_n, r) => {
    expect(mixed(...r)).toEqual([]);
  },
);
