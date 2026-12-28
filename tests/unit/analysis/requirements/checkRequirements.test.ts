/** SB-18: each thing a rule asks for is found, or reported with its rule when it is not there. */
import { describe, expect, it } from "vitest";
import { checkRequirements } from "../../../../src/analysis/requirements/checkRequirements";
import { REQUIREMENTS } from "../../../../src/analysis/requirements/rules";
import { REPORT_RULE_SETS } from "../../../../src/core/domain/reportRules";
import { inventedStructure } from "../../../helpers/inventedTone";
import {
  KEPT_BACK,
  NOT_AN_ANSWER,
  OTHER_WORDING,
  REQUIRED,
} from "../../../fixtures/requiredContents";

const check = (lines: readonly string[]) =>
  checkRequirements(inventedStructure(lines), REPORT_RULE_SETS);
const without = (id: string): readonly string[] =>
  Object.entries(REQUIRED).flatMap(([key, lines]) =>
    key === id || (id === "belief" && SAYS_IT_TOO.has(key)) ? [] : lines,
  );
/** Both set statements also affirm that the opinions are truly held. */
const SAYS_IT_TOO = new Set(["truth", "declaration"]);

describe("the requirements checklist", () => {
  it("finds everything in a complete report, and opens the passage", () => {
    const results = check(without("nothing"));
    expect(results.map(({ id, state }) => [id, state])).toEqual(
      REQUIREMENTS.map(({ id }) => [id, "found"]),
    );
    results.forEach(({ place }) => expect(place?.text).toBeTruthy());
  });

  it.each(REQUIREMENTS.map(({ id }) => id))("names %s, and only that, when it is removed", (id) => {
    const missing = check(without(id)).filter(({ state }) => state !== "found");
    expect(missing.map((result) => result.id)).toEqual(
      id === "belief" ? ["truth", "declaration", "belief"] : [id],
    );
    expect(missing[0]?.rules.length).toBeGreaterThan(0);
  });

  it("covers only the rules the author chose", () => {
    expect(checkRequirements(inventedStructure(["Text."]), [])).toEqual([]);
    const ids = checkRequirements(inventedStructure(["Text."]), ["pd35"]).map(({ id }) => id);
    expect(ids).toContain("truth");
    expect(ids).not.toContain("declaration");
  });

  it("shows which set wording is missing or changed", () => {
    const [changed, ...rest] = REQUIRED["truth"] ?? [];
    const [result] = check([...rest, `${changed} So I say.`.replace("facts and ", "")]).filter(
      ({ id }) => id === "truth",
    );
    expect(result).toMatchObject({ state: "differs", missing: [changed] });
  });

  it("accepts set wording with its own numbering, quotation marks and line breaks", () => {
    const lines = (REQUIRED["declaration"] ?? []).map((text, i) => `(${"abcdefg"[i]}) “${text}”`);
    expect(check(lines).find(({ id }) => id === "declaration")?.state).toBe("found");
  });

  it("asks for tests only where the report mentions one", () => {
    const state = (lines: string[]) => check(lines).find(({ id }) => id === "tests")?.state;
    expect(state(["The invoice is dated 3 May."])).toBe("mayNotApply");
    expect(state(["Laboratory results show salt."])).toBe("notFound");
  });

  it("does not take a heading with nothing under it for an answer", () => {
    const state = (lines: string[]) => check(lines).find(({ id }) => id === "assumptions")?.state;
    expect(state(["# Assumptions", "# Analysis", "Text."])).toBe("notFound");
    expect(state(["# Assumptions", "The gutters were clear."])).toBe("found");
  });

  it("does not take a contents page for an answer", () => {
    const structure = inventedStructure(["In summary, the wall is damp."]);
    const state = (reasons: string[]) =>
      checkRequirements(
        {
          ...structure,
          blocks: structure.blocks.map((block) => ({
            ...block,
            eligibility: { eligible: false, reasons },
          })),
        },
        ["pd35"],
      ).find(({ id }) => id === "conclusions")?.state;
    expect(state([])).toBe("found");
    expect(state(["style:TOC 1"])).toBe("notFound");
  });

  it("knows who the expert is from a name and calling, and an insult from an address", () => {
    const states = (line: string) =>
      Object.fromEntries(check(["# 1. Report", line]).map(({ id, state }) => [id, state]));
    expect(
      states("I am Dr Helen Marsh, a chartered civil engineer with twenty years of experience."),
    ).toMatchObject({ qualifications: "found" });
    expect(states("Mr Dale's report is an insult to the court.")).toMatchObject({
      addressed: "notFound",
    });
    expect(states("This report is to assist the court.")).toMatchObject({ addressed: "found" });
  });

  it("never says that a report complies", () => {
    const said = REQUIREMENTS.map(({ label, onlyIf }) => `${label} ${onlyIf ?? ""}`).join(" ");
    expect(said).not.toMatch(/\bcomplian(?:t|ce)\b|\bsatisf|\bpass(?:es|ed)?\b/i);
  });
});

const unrecognised = (set: typeof KEPT_BACK) =>
  set
    .filter(([id, lines]) => check(lines).find((result) => result.id === id)?.state !== "found")
    .map(([id, lines]) => `${id}: ${lines.at(-1)}`);

describe("other ways of saying it", () => {
  it("recognises the wording the checklist was widened with", () => {
    expect(unrecognised(OTHER_WORDING)).toEqual([]);
  });

  it("records what it misses of the wording kept back from it", () => {
    expect(unrecognised(KEPT_BACK)).toMatchInlineSnapshot(`
      [
        "addressed: I write this for the judge, not for those who pay me.",
        "name: Author: Priya Nair, 7 Dock Road, Hull HU1 2AB",
        "qualifications: For thirty years I designed bridges.",
        "relationships: Until this case I had not met anyone from either company.",
        "relationships: I once gave a talk at the Claimant's offices. I have no other link with it.",
        "independence: Nobody has influenced what I say here.",
        "instructions: My task was to value the flat as at 1 March 2020.",
        "instructions: The solicitors for the Defendant want to know whether the beam was safe.",
        "fees: My firm receives £12,000 for this report.",
        "sources: 1. The lease. 2. The survey of May 2019.",
        "sources: I had before me the contract and forty emails.",
        "facts: The alarm sounded at 02:14.",
        "assumptions: For my sums I treat the floor area as 88 square metres.",
        "knowledge: Where I rely on what others told me, I say so.",
        "tests: The paint was analysed at Kew Labs by J. Orr.",
        "tests: My assistant weighed each sample and I checked her notes.",
        "method: First I listed each event. Then I found its effect.",
        "range: A cautious valuer would say £200,000 and a bold one £260,000.",
        "limits: Without the missing log I am left with a best estimate.",
        "expertise: I am not a lawyer and say nothing about the lease.",
        "conclusions: The beam was safe.",
        "duty: I have kept to my duty to help the Court, and I understand what it requires.",
      ]
    `);
  });

  it("records what it wrongly takes for an answer", () => {
    const taken = NOT_AN_ANSWER.filter(
      ([id, lines]) => check(lines).find((result) => result.id === id)?.state === "found",
    );
    expect(taken).toMatchInlineSnapshot(`[]`);
  });
});
