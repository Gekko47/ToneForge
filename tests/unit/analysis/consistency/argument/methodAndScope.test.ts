/** The method the author says they used, and legal conclusions the scope leaves out. */
import { describe, expect, it } from "vitest";
import { argumentOf, judge, sentTasks } from "../../../../helpers/judgedArgument";

const run = async (lines: readonly string[]) => {
  const { provider, prompts } = judge([]);
  const { report } = await argumentOf(lines, [], { provider });
  return { findings: report.findings, tasks: prompts.flatMap(sentTasks) };
};
const methodsOf = async (lines: readonly string[]) =>
  (await run(lines)).findings.filter(({ check }) => check === "method");

describe("a method named against the method used", () => {
  const collapsed = "I have applied a collapsed as-built analysis.";
  const impact = "My time impact analysis supports this.";

  it("is read from the words, and nothing is asked", async () => {
    const { findings, tasks } = await run([collapsed, "The site is in Leeds.", impact]);
    const found = findings.filter(({ check }) => check === "method");
    expect(found.map(({ headline }) => headline)).toEqual([
      "Two methods named: collapsed as-built and time impact analysis",
    ]);
    expect(tasks.filter(({ relation }) => relation === "method")).toEqual([]);
  });

  it("is shown once for one pair of methods", async () => {
    const again = "I have used a time impact analysis.";
    expect(await methodsOf([collapsed, impact, again])).toHaveLength(1);
  });

  it.each([
    ["I considered a time impact analysis and rejected it.", collapsed],
    [
      "I used a time impact analysis as a cross-check on the collapsed as-built analysis.",
      collapsed,
    ],
    [
      "I applied an as-planned against as-built comparison in windows.",
      "My windows analysis shows 9 days.",
    ],
    ["The claimant's expert says that they have applied a time impact analysis.", collapsed],
    ["I have not used a time impact analysis.", collapsed],
    ["I have used the programme which the contractor built for its time impact claim.", collapsed],
  ])("is quiet: %s / %s", async (first, second) => {
    expect(await methodsOf([first, second])).toEqual([]);
  });
});

describe("a legal conclusion the scope leaves out", () => {
  const limit = "I have not been asked to decide breach of contract.";
  const breach = "The installer was in breach of its duty to test the lift.";
  const liable = "The installer is liable to pay for the new motor.";
  const outside = async (lines: readonly string[]) =>
    (await run(lines)).findings.filter(({ check }) => check === "outsideScope");

  it("is one finding that lists each place", async () => {
    const found = await outside([
      "I have not been asked to determine breach or liability.",
      "The lift was installed in May.",
      breach,
      liable,
    ]);
    expect(found).toHaveLength(1);
    expect(found[0]?.places.map(({ text }) => text).slice(0, 2)).toEqual([breach, liable]);
  });

  it("asks the model nothing more about that limit", async () => {
    const { tasks } = await run([limit, breach]);
    expect(tasks.filter(({ relation }) => relation === "outside")).toEqual([]);
  });

  it.each([
    "Whether that was a breach is for the court.",
    "The claimant says that the installer was in breach of its duty.",
    "This is not a finding that the installer was in breach of its duty.",
    "There is a breach in the wall beside the lift.",
    "The motor is liable to overheat.",
    "I have assumed that the installer was in breach of its duty.",
  ])("is quiet: %s", async (line) => {
    expect(await outside([limit, line])).toEqual([]);
  });

  it("is quiet where the scope leaves out no legal topic", async () => {
    expect(await outside(["I have not been asked to decide the cost.", breach])).toEqual([]);
  });
});
