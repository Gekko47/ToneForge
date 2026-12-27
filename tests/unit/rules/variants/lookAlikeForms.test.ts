/** Two forms that are not a choice of style: false alarms from real reports, in invented words. */
import { describe, expect, it } from "vitest";
import { buildVariantReport } from "../../../../src/analysis/deterministic/variantReport";
import { inventedContext } from "../../../helpers/invented";

const mixed = (...lines: string[]): string[] =>
  buildVariantReport(inventedContext(lines), [])
    .variantGroups.filter(({ status }) => status !== "consistent")
    .map(({ groupKey }) => groupKey);

describe("forms that are not a choice of style", () => {
  it.each<[string, string, string[]]>([
    [
      "the year of a law report",
      "citation:system",
      ["It follows (Vance, 2008) and (Orr, 2011).", "See Quay v. Pier, [1992] 3 FC 42."],
    ],
    [
      "a numbered company",
      "numbers:separator-thousands",
      ["It paid 10,800 and 12,400 tonnes to 612469 Harbour Limited."],
    ],
    [
      "a name in capitals on the title page",
      "names:",
      ["HARBOUR WORKS LTD and others", "I met Harbour Works Ltd and Harbour Works Ltd paid."],
    ],
    [
      "one of several tranches",
      "capitalisation:defined",
      ["A sum (“Tranche 1”) was paid. Tranche 1 was late. Each tranche had a term."],
    ],
    [
      "a role with a longer name",
      "capitalisation:defined",
      [
        "In the rules “designer” means a person. The Principal Designer and the Principal Designer met.",
      ],
    ],
    [
      "a word in the title of another work",
      "capitalisation:",
      [
        "See Ada Vance, The More the Quays Change, The More They Stay The Tide: Notes on Harbour Law.",
        "I read Late Works in the Harbour Courts: The Empirical Study of Delay.",
        "It is the tide that matters, and the empirical study shows it.",
      ],
    ],
    [
      "a column head in thousands",
      "units:",
      ["'000 oz", "It mined 50 km of seam and 60 km of road."],
    ],
    [
      "a plural noun",
      "spelling:yse",
      ["We analyze it, and we analyzed both analyses and the analyses."],
    ],
  ])("%s", (_name, group, lines) => {
    expect(mixed(...lines).filter((key) => key.startsWith(group))).toEqual([]);
  });

  it("still finds a role written two ways among other roles", () => {
    expect(
      mixed(
        "The Harbour Safety Engineer wrote to the Contractor. The Contractor and the Employer met.",
        "Later the contractor wrote to the harbour safety engineer.",
      ),
    ).toEqual([
      "capitalisation:phrase:harbour safety engineer",
      "capitalisation:recurring:contractor",
    ]);
  });

  it("still finds the true mixes beside them", () => {
    expect(mixed("I met Harbour Works Ltd, and Harbour Works Limited paid.")).toContain(
      "names:harbour works limited",
    );
    expect(mixed("They analyse it, and analyse it, and analyze it.")).toContain(
      "spelling:yse:analyse",
    );
  });
});
