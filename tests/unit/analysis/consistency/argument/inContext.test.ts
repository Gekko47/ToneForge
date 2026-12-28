/** Sentences that only say what they are about with the one before them. */
import { describe, expect, it } from "vitest";
import { argumentOf, judge, sentTasks } from "../../../../helpers/judgedArgument";

const NORTH = "The delay to the north pier was 12 days.";
const SOUTH = "The south pier was held up by a flood. Its delay was not 12 days.";

describe("a sentence that leans on the one before", () => {
  it("is compared with it, so the reader of the pair knows what it is about", async () => {
    const { provider, prompts } = judge([]);
    await argumentOf([NORTH, SOUTH], [], { provider });
    const statements = prompts
      .flatMap(sentTasks)
      .filter(({ relation }) => relation === "denies")
      .map(({ statement }) => statement);
    expect(statements).toContain(SOUTH);
  });

  it("is still quoted on its own", async () => {
    const { report } = await argumentOf([NORTH, SOUTH], [["denies", "Its delay", "north pier"]]);
    const [finding] = report.findings.filter(({ check }) => check === "denial");
    expect(finding?.places.map(({ text }) => text)).toEqual([NORTH, "Its delay was not 12 days."]);
  });
});

describe("two sentences in a row that deny one", () => {
  const SENT = "The letter about the pier was sent on 4 May.";
  const LATE =
    "The letter about the pier was not sent on 4 May. No letter about the pier was sent.";

  it("are one finding", async () => {
    const { report } = await argumentOf(
      [SENT, LATE],
      [
        ["denies", "was not sent", "was sent on"],
        ["denies", "No letter", "was sent on"],
      ],
    );
    expect(report.findings.filter(({ check }) => check === "denial")).toHaveLength(1);
  });

  it("are two when they are in different paragraphs", async () => {
    const { report } = await argumentOf(
      [SENT, ...LATE.split(/(?<=May\.) /)],
      [
        ["denies", "was not sent", "was sent on"],
        ["denies", "No letter", "was sent on"],
      ],
    );
    expect(report.findings.filter(({ check }) => check === "denial")).toHaveLength(2);
  });
});
