/** The report's own parts, repeated text and advice on drafting are nobody's account. */
import { describe, expect, it } from "vitest";
import { relatedIn } from "../../../../../src/analysis/consistency/argument/related";
import { firmness } from "../../../../../src/analysis/consistency/argument/strength";
import {
  isPartyAccount,
  partyOf,
  rootsOf,
  type ReportSentence,
} from "../../../../../src/analysis/consistency/argument/sentences";
import type { ExpertReportClaim } from "../../../../../src/analysis/consistency/contracts";
import { claim } from "../../../../fixtures/consistencyClaims";
import { argumentOf, judge, sentTasks, type TruePair } from "../../../../helpers/judgedArgument";

const sentence = (
  text: string,
  labels: Partial<ExpertReportClaim> = {},
  order = 1,
): ReportSentence => ({
  id: `n${order}`,
  text,
  inContext: text,
  start: 0,
  end: text.length,
  section: "Background",
  sectionId: "s-1",
  paragraphId: "p-1-0",
  order,
  claims: [claim(labels)],
  roots: rootsOf(text),
});

const PARTY = { claimClass: "PARTY_POSITION", adoptionStatus: "reported_party_position" } as const;

describe("who is speaking", () => {
  it.each([
    "The closing summary says the lift was out for 12 days.",
    "The final conclusion states that the lift was out for 12 days.",
    "The opening narrative also records that the lift was out for 12 days.",
    "Section 4 gives the outage as 12 days.",
    "According to the second schedule, the lift was out for 12 days.",
    "The total is 12 days.",
  ])("is not a party: %s", (text) => {
    expect(isPartyAccount(sentence(text))).toBe(false);
    expect(isPartyAccount(sentence(text, PARTY))).toBe(false);
  });

  it.each([
    "The contracts manager says the lift was out for 12 days.",
    "The surveyor states that the lift was out for 12 days.",
    "Mr Hale's evidence is that the lift was out for 12 days.",
    "According to the landlord, the lift was out for 12 days.",
    "The witness statement says the lift was out for 12 days.",
    "The summary says the tenant says that the lift was out for 12 days.",
  ])("is a party: %s", (text) => {
    expect(isPartyAccount(sentence(text))).toBe(true);
  });

  it("keeps a sum somebody put forward as theirs, and names the person", () => {
    expect(isPartyAccount(sentence("The sum claimed by the tenant is £900.", PARTY))).toBe(true);
    expect(partyOf(sentence("The tenant also says the lift failed."))).toBe("the tenant");
  });
});

describe("repeated text", () => {
  const COPY = "The roof survey was carried out on the school hall.";
  const real = "The school hall roof survey was not completed.";

  it("is offered once, the earliest copy", () => {
    const all = [
      sentence(real, {}, 1),
      ...Array.from({ length: 10 }, (_, index) => sentence(COPY, {}, index + 2)),
      sentence("A further survey of the hall roof is needed.", {}, 12),
    ];
    const offered = relatedIn(all)(all[0]!, () => true, { limit: 8 });
    expect(offered.map(({ order }) => order).sort((a, b) => a - b)).toEqual([2, 12]);
  });

  const asked = async (lines: readonly string[], relation: string) => {
    const { provider, prompts } = judge([]);
    const { report } = await argumentOf(lines, [], { provider });
    return {
      report,
      tasks: prompts.flatMap(sentTasks).filter((task) => task.relation === relation),
    };
  };

  it("is not asked for its reason, nor called an assumption with nothing on it", async () => {
    const opinion = "In my opinion the boiler was unsafe.";
    const assumed = "I have assumed that the loading bay was open.";
    const lines = [opinion, assumed, opinion, assumed, opinion, assumed, "The site is in Leeds."];
    const { report } = await asked(lines, "basis");
    const checks = report.findings.map(({ check }) => check);
    expect(checks).not.toContain("noBasis");
    expect(checks).not.toContain("assumptionDropped");
  });

  it("is still checked when an opinion is said twice", async () => {
    const opinion = "In my opinion the boiler was unsafe.";
    const { report } = await asked(
      ["# 1. Summary", opinion, "# 4. Findings", opinion, "The site is in Leeds."],
      "basis",
    );
    expect(report.findings.map(({ check }) => check)).toContain("noBasis");
  });
});

describe("opinion strength", () => {
  const strengthTasks = async (summary: string, body: string) => {
    const { provider, prompts } = judge([]);
    await argumentOf(["# 1. Summary", summary, "# 5. Cause", body], [], { provider });
    return prompts
      .flatMap(sentTasks)
      .filter(({ relation }) => relation === "same" || relation === "lessSure");
  };

  it.each([
    ["The boiler caused the fire.", "A firmer view may properly follow a cautious one."],
    ["The total is 40 weeks.", "A total may be rounded."],
    [
      "The boiler caused the kitchen fire.",
      "A conclusion on a boiler fire should say what caused it.",
    ],
    ["The boiler caused the kitchen fire.", "The reader may need the cause of a kitchen fire."],
    ["The boiler caused the fire.", "The kitchen may have been empty after the fire."],
  ])("is not asked about %s / %s", async (summary, body) => {
    expect(await strengthTasks(summary, body)).toEqual([]);
  });

  it("does not read permission as doubt", () => {
    expect(firmness("A figure may be rounded.").level).toBe(2);
    expect(firmness("The note may only be read with the plan.").level).toBe(2);
    expect(firmness("The fire may have begun in the boiler.").level).toBe(0);
  });

  it("is still asked where two words are shared", async () => {
    const found = await strengthTasks(
      "The boiler caused the fire.",
      "The boiler may have caused the fire.",
    );
    expect(found).not.toEqual([]);
  });
});

describe("advice on how a report is written", () => {
  const ADVICE = "A good report should assume that the reader has not seen the site.";
  const opinionAdvice = "~A conclusion must follow from the evidence.";

  it("is neither an opinion needing a reason nor an assumption", async () => {
    const { report } = await argumentOf([ADVICE, opinionAdvice, "The site is in Leeds."]);
    expect(report.assumptions).toEqual([]);
    expect(report.findings).toEqual([]);
  });

  it("does not take the report's own limits as advice", async () => {
    const pairs: readonly TruePair[] = [];
    const { report } = await argumentOf(
      ["This report assumes that the lease is valid.", "The site is in Leeds."],
      pairs,
    );
    expect(report.assumptions).toHaveLength(1);
  });
});
