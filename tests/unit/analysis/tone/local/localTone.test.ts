/** Tone with no AI: each check on planted slips, and quiet on finished reports. */
import { describe, expect, it } from "vitest";
import type { LocalToneCheck } from "../../../../../src/analysis/tone/local/localTone";
import { FINISHED_REPORTS } from "../../../../fixtures/finishedReports";
import { localTone } from "../../../../helpers/inventedTone";

const found = (lines: readonly string[], check: LocalToneCheck) =>
  localTone(lines).findings.filter((finding) => finding.check === check);
const words = (lines: readonly string[], check: LocalToneCheck): string[] =>
  found(lines, check).flatMap(({ places }) =>
    places.filter(({ compared }) => compared !== true).map(({ text }) => text),
  );

describe("finished reports", () => {
  it.each(Object.entries(FINISHED_REPORTS))("reports nothing in %s", (_name, lines) => {
    expect(
      localTone(lines).findings.map(({ check, headline, places }) => [
        check,
        headline,
        places.map(({ text }) => text),
      ]),
    ).toEqual([]);
  });
});

describe("loaded words in the expert's own voice (TN-11)", () => {
  const PLANTED: readonly string[] = [
    "This was an egregious failure of planning.",
    "The delay was a blatant disregard of the programme.",
    "There was a flagrant refusal to share records.",
    "The rate is outrageous.",
    "The state of the site was disgraceful.",
    "It is scandalous that no survey was made.",
    "The quality of the welds was shocking.",
    "The supervision was appallingly weak.",
    "The record keeping was woeful.",
    "The programme was hopelessly optimistic.",
    "The pricing exercise was a farce.",
    "The sum claimed is absurd.",
    "The explanation given is ridiculous.",
    "The theory is preposterous.",
    "The alternative method is nonsense.",
    "The disruption figure is fanciful.",
    "The set-off is spurious.",
    "The invoice is bogus.",
    "The letter of 3 May was disingenuous.",
    "This was a cynical attempt to shift the cost.",
    "The brickwork was shoddy.",
    "The late change was indefensible.",
    "The slab was grossly overloaded.",
    "The account is self-serving.",
    "The delay was clearly the fault of the designer.",
    "The crack is obviously old.",
    "The rate is plainly wrong.",
    "The programme is manifestly unworkable.",
    "The figure is patently too high.",
    "The leak was undoubtedly caused by the joint.",
    "There is no doubt that the frame was late.",
    "The cause is undeniable.",
    "Of course the work was late.",
    "It is clear that the notice was late.",
    "It is submitted that the claim fails.",
    "It is respectfully submitted that the rate is fair.",
    "My client gave notice in time.",
    "The set-off is wholly without merit.",
    "The claim is bound to fail.",
    "The tribunal should find that the notice was valid.",
  ];
  it("finds forty planted uses", () => {
    const missed = PLANTED.filter((line) => found(["# Analysis", line], "advocacy").length === 0);
    expect(PLANTED).toHaveLength(40);
    expect(missed).toEqual([]);
  });

  it.each([
    "The Employer says that the delay was blatant.",
    "According to the Contractor, the conduct was egregious.",
    "The Claimant describes the workmanship as shoddy and disgraceful.",
    "The letter calls the claim “bogus and spurious”.",
    "In the Defendant’s view the rate is clearly wrong.",
    "The delay, the Employer contends, was plainly avoidable.",
    "The rate was absurd, says the Defendant.",
    "The Contractor’s case is that the notice was obviously late.",
    "It is alleged that the supervision was woeful.",
    "Each valve was clearly marked.",
    "The records do not clearly show the date.",
    "I write with respect to the second programme.",
    "I submit this report under the order of 3 May.",
  ])("leaves alone: %s", (line) => {
    expect(found(["# Analysis", line], "advocacy")).toEqual([]);
  });

  it("starts again where the expert takes over", () => {
    const line = "The Employer says the work was late, which is clearly wrong.";
    expect(words(["# Analysis", line], "advocacy")).toEqual(["clearly"]);
  });

  it("lists one word once, with every place, and follows the author's lists", () => {
    const lines = ["# Analysis", "This is clearly late.", "That is clearly early."];
    const [only, ...rest] = found(lines, "advocacy");
    expect(rest).toEqual([]);
    expect(only?.places).toHaveLength(2);
    expect(only?.headline).toContain("2 times");
    expect(localTone(lines, { allow: ["clearly"] }).findings).toEqual([]);
    expect(
      localTone(["# Analysis", "The outcome was tragic."], { avoid: ["tragic"] }).findings,
    ).toHaveLength(1);
  });
});

const OPINIONS = [
  "# 3. Method",
  "In my opinion the as-planned method suits these records.",
  "I consider that the baseline programme can be used.",
];

describe("fact, opinion, assumption and instruction (TN-12)", () => {
  it.each([
    "The late drawings caused the delay to the frame.",
    "The allowance for access was unreasonable.",
    "The supervision was inadequate.",
    "The main cause of the leak was the failed joint.",
    "The Contractor should have ordered the steel sooner.",
    "The delay was largely due to poor planning.",
    "The cracks resulted from early loading.",
    "The Employer was responsible for the delay.",
    "The programme was too optimistic.",
    "The cost could have been avoided.",
  ])("asks about a judgement given as fact: %s", (line) => {
    expect(words([...OPINIONS, "# 4. The frame", line], "opinionAsFact")).toEqual([line]);
  });

  it.each([
    "In my opinion the supervision was inadequate.",
    "The Employer says that the supervision was inadequate.",
    "The test results in Exhibit AB-3 show that the grout was too thin.",
    "The frame was completed on 3 May 2021.",
    "The concrete was poured in four bays.",
    "Completion was due to take place in June.",
    "I have assumed that access was adequate.",
  ])("leaves alone: %s", (line) => {
    expect(found([...OPINIONS, "# 4. The frame", line], "opinionAsFact")).toEqual([]);
  });

  it("asks about a dated event given as an opinion", () => {
    const line = "I believe that the works started on 3 May 2021.";
    expect(words([...OPINIONS, line], "factAsOpinion")).toEqual(["I believe"]);
  });

  it("notes the weaker opinion words", () => {
    expect(words([...OPINIONS, "I feel that the rate is fair."], "opinionWords")).toEqual([
      "I feel",
    ]);
  });
});

describe("what each section should hold (TN-13)", () => {
  const LINE = "In my opinion the late drawings delayed the frame.";
  it("finds opinion in a chronology, and not in the opinion section", () => {
    expect(words(["# 2. Chronology", LINE], "sectionPurpose")).toEqual([LINE]);
    expect(words(["# 6. Opinion", LINE], "sectionPurpose")).toEqual([]);
  });

  it("follows the author's own list of factual sections", () => {
    expect(localTone(["# 2. Chronology", LINE], { factualSections: [] }).findings).toEqual([]);
  });

  it("asks for a limit to be stated plainly", () => {
    const line = "Some records may possibly have been incomplete in certain respects.";
    expect(words(["# 8. Limitations", line], "vagueLimit")).toEqual([line]);
    expect(
      words(["# 8. Limitations", "I did not see the site diaries for June."], "vagueLimit"),
    ).toEqual([]);
  });
});

describe("even treatment of the parties (TN-14)", () => {
  const uneven = [
    "# Analysis",
    "The Contractor explains that the crane was late.",
    "The Employer alleges that notice was not given.",
    "The Contractor confirms that the slab was cured.",
    "The Employer claims that the rate is high.",
    "The Contractor points out that access was closed.",
    "The Employer alleges that the diaries are wrong.",
  ];
  it("reports a planted imbalance once, and never calls it bias", () => {
    const [only, ...rest] = found(uneven, "parties");
    expect(rest).toEqual([]);
    expect(only?.headline).toBe("Employer and Contractor are reported in different words");
    expect(JSON.stringify(only)).not.toMatch(/bias|partial|unfair/i);
  });

  it("is quiet when both are reported alike", () => {
    expect(
      found(
        uneven.map((line) => line.replace(/alleges|claims/, "says")),
        "parties",
      ),
    ).toEqual([]);
    expect(
      found(
        uneven.map((line) => line.replace(/explains|confirms|points out/, "alleges")),
        "parties",
      ),
    ).toEqual([]);
  });
});

describe("legal conclusions (TN-15)", () => {
  it("asks once for the whole report", () => {
    const lines = [
      "# Analysis",
      "The designer was negligent.",
      "The Contractor was in breach of clause 4.",
      "The Employer is liable for the cost.",
    ];
    const [only, ...rest] = found(lines, "legal");
    expect(rest).toEqual([]);
    expect(only?.places).toHaveLength(3);
    expect(only?.acceptLabel).toBe("Within my instructions");
    expect(localTone(lines, { askLegalConclusions: false }).findings).toEqual([]);
  });

  it.each([
    "The Claimant alleges that the designer was negligent.",
    "I am asked whether the Contractor was in breach.",
    "Whether the designer was negligent is a matter for the Court.",
    "The defects liability period ended in June.",
    "The alleged negligence concerns the roof.",
    "Water breached the membrane.",
  ])("leaves alone: %s", (line) => {
    expect(found(["# Analysis", line], "legal")).toEqual([]);
  });
});

describe("one scale of certainty (TN-16)", () => {
  it("finds a point whose certainty changes within a section", () => {
    const lines = [
      "# 4. Cause",
      "It is possible that the early loading cracked the second floor slab.",
      "The cores were taken in June.",
      "It is likely that the early loading cracked the second floor slab.",
    ];
    expect(found(lines, "certainty")).toHaveLength(1);
    expect(found([...lines.slice(0, 3), "# 5. Other", lines[3] ?? ""], "certainty")).toEqual([]);
  });

  it("finds two levels in one opinion, but not a contrast", () => {
    const both = "On the balance of probabilities the joint might have failed.";
    const contrast = "It is possible, but not more likely than not, that the joint failed.";
    expect(found(["# 4. Cause", both], "certainty")).toHaveLength(1);
    expect(found(["# 4. Cause", contrast], "certainty")).toEqual([]);
  });
});

describe("neighbouring paragraphs (TN-4)", () => {
  const calm =
    "The frame was erected between June and September. Three bays were completed in each month.";
  it.each([
    [
      "informal",
      "They didn’t bother with the drawings and it wasn’t a great start to the job at all, really.",
    ],
    [
      "heated",
      "The result was truly dreadful and extremely wasteful, as every person on the site could see.",
    ],
  ])("finds a short %s paragraph at the right place", (_name, odd) => {
    const [only, ...rest] = found(["# 4. The frame", calm, odd, calm], "neighbour");
    expect(rest).toEqual([]);
    expect(odd).toContain(only?.places[0]?.text ?? "nothing");
    expect(only?.places.some(({ compared }) => compared === true)).toBe(true);
  });

  it("reports a firm paragraph among cautious ones once", () => {
    const cautious =
      "The loading may have begun early. The records suggest that the props could have been moved.";
    const firm =
      "The props were certainly moved. The slab was definitely loaded too soon, and the crack is obviously the result.";
    const all = found(["# 4. Cause", cautious, firm, cautious], "neighbour");
    expect(all.map(({ headline }) => headline)).toEqual(["This paragraph is suddenly certain"]);
  });

  it("notes “I” giving way to “we”, but not to people met on site", () => {
    const mine =
      "I inspected the frame in June. I measured each bay and I took photographs of them.";
    const ours =
      "We then compared the bays with the drawings. We found two differences and our notes record them.";
    expect(found(["# 4. The frame", mine, ours], "neighbour")).toHaveLength(1);
    const met =
      "Dr Venn and I met in June. We agreed the dates and we signed a note of the meeting.";
    expect(found(["# 4. The frame", mine, met], "neighbour")).toEqual([]);
  });
});

describe("measured shifts with no AI (TN-1)", () => {
  const plain = Array.from({ length: 5 }, (_, i) => [
    `# ${i + 1}. Bay ${i + 1}`,
    ...Array.from(
      { length: 3 },
      () =>
        "The columns were set out from the grid. The beams were lifted in pairs and bolted. The deck was laid and the edges were trimmed. The concrete was poured in one day and was cured for a week. The props were removed after testing.",
    ),
  ]).flat();
  it("finds a section that sounds different", () => {
    const chatty =
      "You don’t need to be an engineer to see it. We’re not sure what they’d planned, but it wasn’t much. You’d expect a bit more care. It’s a lot of steel, and they’ve got no idea where it’s going. You can’t build like that.";
    const all = found([...plain, "# 6. Bay 6", chatty, chatty, chatty], "measured");
    expect(all.length).toBeGreaterThan(0);
    expect(found(plain, "measured")).toEqual([]);
  });
});
