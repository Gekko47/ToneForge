/** The author's own method, the windows' sum, a legal limit and a question left open. */
import { describe, expect, it } from "vitest";
import { argumentOf } from "../../../../helpers/judgedArgument";

const findings = async (lines: readonly string[]) => (await argumentOf(lines)).report.findings;
const checksOf = async (lines: readonly string[]) =>
  (await findings(lines)).map(({ check }) => check);

describe("the author's own method", () => {
  it.each([
    [
      "I carried out a longest path analysis.",
      "The as-planned versus as-built comparison that I prepared shows 6 days.",
    ],
    [
      "I performed a retrospective time impact analysis.",
      "My results rest on a collapsed as-built analysis.",
    ],
    [
      "The method I adopted is a longest path analysis.",
      "I have reached this result by a time impact analysis.",
    ],
    [
      "My approach was a time impact analysis.",
      "The results of my collapsed as-built analysis follow.",
    ],
  ])("is read: %s / %s", async (first, second) => {
    expect(await checksOf([first, second])).toContain("method");
  });

  it.each([
    [
      "I have applied a time impact analysis to the stairs.",
      "I have applied a longest path analysis to the doors.",
    ],
    [
      "I have applied a time impact analysis.",
      "A collapsed as-built analysis would have needed daily records.",
    ],
    ["I have applied a time impact analysis.", "I have not applied a collapsed as-built analysis."],
  ])("is quiet: %s / %s", async (first, second) => {
    expect(await checksOf([first, second])).not.toContain("method");
  });
});

describe("windows", () => {
  const sum = (third: string, total: number) => [
    "Window 1 lost 3 days.",
    "Window 2 lost 4 days.",
    third,
    `The total delay is ${total} days.`,
  ];

  it.each(["Window 3 lost no time.", "Window 3 shows no delay.", "The delay in Window 3 was nil."])(
    "counts nothing lost as nought: %s",
    async (third) => {
      expect(await checksOf(sum(third, 9))).toContain("windows");
      expect(await checksOf(sum(third, 7))).not.toContain("windows");
    },
  );

  it("does not take a window's own length as a delay", async () => {
    const lines = [
      "Window 1 is 20 days long.",
      "Window 2 lasted 25 days.",
      "The total delay is 9 days.",
    ];
    expect(await checksOf(lines)).not.toContain("windows");
  });
});

describe("a legal limit worded another way", () => {
  it.each([
    ["Matters of breach are for the tribunal.", "~The fitter was in breach of the contract."],
    ["Entitlement is a matter for the court.", "~The fitter is entitled to more time."],
    ["My instructions do not extend to negligence.", "~The fitter was negligent."],
    ["It is not for me to say who was at fault in law.", "~The fitter breached its contract."],
  ])("is read: %s", async (limit, conclusion) => {
    expect(await checksOf([limit, conclusion])).toContain("outsideScope");
  });

  it("does not read water breaching a wall", async () => {
    const lines = ["Matters of breach are for the court.", "~The flood breached the wall."];
    expect(await checksOf(lines)).not.toContain("outsideScope");
  });
});

describe("a question left open", () => {
  const open = async (statement: string) =>
    (
      await argumentOf(
        ["# Questions", "Question 4: What did the glazing cost?", "# Opinion", statement],
        [],
      )
    ).report.findings.some(({ headline }) => /not fully answered/.test(headline));

  it.each([
    "I am unable to answer Question 4.",
    "I cannot yet deal with Question 4.",
    "I will address Question 4 later.",
    "Question 4 remains open.",
    "My answer to Question 4 remains provisional.",
  ])("is read: %s", async (statement) => {
    expect(await open(statement)).toBe(true);
  });

  it.each([
    "The other expert cannot answer Question 4.",
    "I have not answered Question 4 in that letter, but I answer it below.",
    "My answer to Question 4 is £300.",
    "I could not answer Question 4 until the tests were done.",
  ])("is quiet: %s", async (statement) => {
    expect(await open(statement)).toBe(false);
  });
});

describe("lookalikes that stay quiet", () => {
  it.each([
    [
      "I have used a time impact analysis.",
      "In my previous report I used a longest path analysis.",
    ],
    [
      "I have used a time impact analysis.",
      "The guide I followed describes a longest path analysis.",
    ],
    ["I have used a time impact analysis.", "My review of the longest path analysis shows errors."],
    ["I used a time impact analysis for Phase 1.", "I used a longest path analysis for Phase 2."],
  ])("two methods: %s / %s", async (first, second) => {
    expect(await checksOf([first, second])).not.toContain("method");
  });

  it.each([
    ["In total 9 days of delay notices were served."],
    ["The total delay, after 2 days of float, is 9 days."],
    ["The total delay claimed is 9 days."],
    ["The total delay is 9 calendar days."],
  ])("windows: %s", async (total) => {
    const lines = ["Window 1 lost 3 working days.", "Window 2 lost 4 days.", total];
    expect(await checksOf(lines)).not.toContain("windows");
  });

  it.each([
    "Question 4 has been open since May and is now closed.",
    "I cannot answer Question 4 with a simple yes, so I set out my reasons.",
    "I was unable to answer Question 4 until May.",
    "My first answer to Question 4 is incomplete without the plan.",
    "I have not answered Question 4 here because the answer is in Section 6.",
    "The claimant says I cannot answer Question 4.",
  ])("open question: %s", async (statement) => {
    const lines = ["# Questions", "Question 4: What did it cost?", "# Opinion", statement];
    expect((await findings(lines)).map(({ headline }) => headline).join()).not.toMatch(
      /not fully answered/,
    );
  });

  it.each([
    "~The court may find that the fitter breached the contract.",
    "~The fitter considers that he is entitled to payment.",
  ])("legal conclusion: %s", async (line) => {
    const limit = "I have not been asked to decide breach or entitlement.";
    expect(await checksOf([limit, line])).not.toContain("outsideScope");
  });
});
