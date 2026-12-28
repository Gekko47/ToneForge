import { describe, expect, it } from "vitest";
import { checkNotes } from "../../../../src/rules/integrity/notes/noteCheck";
import { FURTHER_FAULTS, FURTHER_MATCHING } from "../../../fixtures/furtherNotes";
import { MATCHING_NOTES } from "../../../fixtures/matchingNotes";
import { PLANTED_NOTES } from "../../../fixtures/plantedNotes";
import { notedReport } from "../../../helpers/notedReport";

const run = (lines: Parameters<typeof notedReport>[0]) => {
  const { nodes, notes } = notedReport(lines);
  return checkNotes(notes, nodes);
};
const describeNote = (lines: Parameters<typeof notedReport>[0], i: number): string =>
  `${i + 1}: ${lines[i]?.text} | ${lines[i]?.note}`;

describe("checkNotes on planted notes", () => {
  const { results, findings } = run(PLANTED_NOTES);

  it("gives at least 90% of seventy notes the right type", () => {
    const wrong = results.flatMap(({ type }, i) =>
      type === PLANTED_NOTES[i]?.type ? [] : [`${type} for ${describeNote(PLANTED_NOTES, i)}`],
    );
    expect(wrong).toEqual([]);
  });

  it("finds at least 95% of forty wrong sources, sums, references and pointers", () => {
    const missed = results
      .slice(0, 40)
      .flatMap(({ outcome }, i) => (outcome === "differs" ? [] : [describeNote(PLANTED_NOTES, i)]));
    expect(missed).toEqual([]);
  });

  it("never says which side is right", () => {
    expect(findings.map(({ message }) => message).join(" ")).not.toMatch(
      /\b(?:error|wrong|incorrect|should|mistake|correct)\b/iu,
    );
  });
});

describe("checkNotes on notes that agree", () => {
  it("reports at most 2 of 100", () => {
    expect(MATCHING_NOTES).toHaveLength(100);
    const { findings } = run(MATCHING_NOTES);
    expect(findings.map(({ message }) => message)).toEqual([]);
  });
});

describe("checkNotes on wording the rules were not written for", () => {
  const asLines = (pairs: typeof FURTHER_FAULTS) => pairs.map(([text, note]) => ({ text, note }));

  it("still finds the faults and stays quiet on the rest", () => {
    const faults = run(asLines(FURTHER_FAULTS)).results;
    expect(faults.filter(({ outcome }) => outcome !== "differs")).toEqual([]);
    expect(run(asLines(FURTHER_MATCHING)).findings.map(({ message }) => message)).toEqual([]);
  });
});

describe("notes only a reader can compare", () => {
  it("names the sentence for an explanation, and for no other kind of note", () => {
    const { results } = run([
      { text: "The survey covered every room.", note: "The cellar could not be opened that day." },
      { text: "The cost was £900.", note: "Being 3 × £300 = £900." },
    ]);
    expect(results.map(({ explains }) => explains)).toEqual([
      "The survey covered every room.",
      undefined,
    ]);
  });
});

describe("checkNotes, case by case", () => {
  const only = (text: string, note: string) => {
    const { results, findings } = run([{ text, note }]);
    return { ...results[0], finding: findings[0] };
  };

  it("shows both places, and marks the words that differ in each", () => {
    const text = "The cost was £45,000.^";
    const { finding } = only(text, "£30,000 + £12,000 = £42,000.");
    const compared = finding?.deterministic?.compared;

    expect(finding?.evidence).toBe("£45,000");
    expect(compared?.label).toBe("Footnote 1");
    expect(compared?.excerpt.slice(...(compared.mark ?? []))).toBe("£42,000");
    expect(finding?.deterministic?.correctionAvailable).toBe(false);
  });

  it("keeps the excerpt short and the differing words inside it", () => {
    const { finding } = only("The cost was £45,000.^", `${"As noted. ".repeat(60)}£1 + £2 = £5.`);
    const compared = finding?.deterministic?.compared;

    expect(compared?.excerpt.length).toBeLessThanOrEqual(240);
    expect(compared?.excerpt.slice(...(compared.mark ?? []))).toBe("£5");
  });

  it("explains a difference that rounding allows, and reports one it does not", () => {
    expect(only("The sum is £1.2m.^", "£0.84m + £0.33m = £1.2m.").outcome).toBe("matches");
    expect(only("The sum is £1.4m.^", "£0.84m + £0.33m = £1.4m.").outcome).toBe("differs");
  });

  it("works out brackets and order", () => {
    expect(only("It is £70.^", "£10 + £20 × 3 = £70.").outcome).toBe("matches");
    expect(only("It is £90.^", "(£10 + £20) × 3 = £90.").outcome).toBe("matches");
    expect(only("It is £70.^", "(£10 + £20) × 3 = £70.").outcome).toBe("differs");
  });

  it("sets working with no answer against the text", () => {
    expect(only("The cost was £8,000.^", "2 men x 20 days x £200 per day.").outcome).toBe(
      "matches",
    );
    expect(only("The cost was £9,000.^", "2 men x 20 days x £200 per day.").finding?.message).toBe(
      "Footnote 1 comes to £8,000; the text gives £9,000.",
    );
  });

  it("counts a note it cannot read as unclear, never as matching", () => {
    expect(only("The point is agreed.^", "ditto")).toMatchObject({
      type: "unidentified",
      outcome: "unclear",
    });
  });

  it("answers for its own words when a sentence holds two notes", () => {
    const { nodes, notes } = notedReport([
      { text: "Labour was £10,000^ and plant was £20,000.", note: "£6,000 + £4,000 = £10,000." },
    ]);
    const second = { ...notes[0]!, index: 1, text: "£9,000 + £9,000 = £18,000.", markAt: 42 };
    const { findings } = checkNotes([notes[0]!, second], nodes);

    expect(findings.map(({ message }) => message)).toEqual([
      "Footnote 2 works out £18,000; the text gives £20,000.",
    ]);
  });

  it("finds one exhibit page given two dates in different places", () => {
    const { findings } = run([
      { text: "Notice was given.^", note: "Letter dated 3 May 2021, Exhibit JS-1/45." },
      { text: "The claim followed.^", note: "Letter dated 5 May 2021, Exhibit JS-1/45." },
    ]);
    expect(findings[0]?.message).toBe(
      "Footnote 1 dates the letter at Exhibit JS-1/45 3 May 2021; Footnote 2 gives 5 May 2021.",
    );
  });

  it("reports nothing, and matches nothing, for a note Word could not place", () => {
    const check = checkNotes([{ kind: "endnote", index: 0, text: "£1 + £1 = £3." }], []);
    expect(check.findings).toEqual([]);
    expect(check.results[0]?.outcome).toBe("unclear");
  });

  it("counts footnotes and endnotes apart", () => {
    const { results } = run([
      { text: "One.^", note: "Letter dated 3 May 2021." },
      { text: "Two.^", note: "See footnote 1.", kind: "endnote" },
      { text: "Three.^", note: "See note 2.", kind: "endnote" },
    ]);
    expect(results.map(({ outcome }) => outcome)).toEqual(["unclear", "matches", "differs"]);
  });
});
