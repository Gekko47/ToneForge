/** A manner that changes steadily through a report is one finding (TN-5). */
import { describe, expect, it } from "vitest";
import { localTone } from "../../../../helpers/inventedTone";

const PLAIN =
  "The contractor began the piling in March and finished it in May. The crew worked from the quay in two shifts. The weekly records show the plant on hire and the metres bored each day. The clerk signed each sheet and sent a copy to the engineer.";

/** Ten sections, each with one more sentence in the odd manner every second section. */
function report(counts: readonly number[], odd: readonly string[]): string[] {
  return counts.flatMap((count, index) => [
    `# ${index + 1}. Bay ${index + 1}`,
    [PLAIN, ...Array.from({ length: count }, (_, at) => odd[at % odd.length] ?? "")].join(" "),
  ]);
}
const STEADY = [0, 0, 1, 1, 2, 2, 3, 3, 4, 4];
const CASUAL = [
  "It didn't help that the crane wasn't there.",
  "The gang couldn't get going.",
  "They hadn't been told.",
  "It wasn't fixed.",
];
const checks = (lines: readonly string[]) =>
  localTone(lines).findings.map(({ key, check }) => `${check}:${key}`);

describe("drift through a report", () => {
  it("reports a steady change once, and not paragraph by paragraph", () => {
    const { findings } = localTone(report(STEADY, CASUAL));
    expect(findings.map(({ check }) => check)).toEqual(["drift"]);
    expect(findings[0]?.headline).toBe("The report grows less formal as it goes on");
    expect(findings[0]?.places.length).toBeGreaterThan(1);
  });

  it("shows where the manner is now and how the report began", () => {
    const places = localTone(report(STEADY, CASUAL)).findings[0]?.places ?? [];
    expect(places[0]?.text).toMatch(/n't$/);
    expect(places.at(-1)?.text).toContain("The contractor began the piling");
  });

  it.each([
    ["the same manner throughout", [0, 0, 0, 0, 0, 0, 0, 0, 0, 0]],
    ["one odd section near the end", [0, 0, 0, 0, 0, 0, 0, 0, 4, 0]],
    ["a manner that comes and goes", [0, 3, 0, 3, 0, 3, 0, 3, 0, 3]],
    ["a manner that settles", [4, 4, 3, 3, 2, 2, 1, 1, 0, 0]],
  ])("does not call this a drift: %s", (_name, counts) => {
    expect(checks(report(counts, CASUAL)).filter((key) => key.startsWith("drift"))).toEqual([]);
  });

  it("says nothing of a report with too few sections to show a direction", () => {
    expect(
      checks(report([0, 1, 2, 3, 4], CASUAL)).filter((key) => key.startsWith("drift")),
    ).toEqual([]);
  });

  it("allows the conclusions to be firmer than the analysis", () => {
    const lines = report([0, 0, 0, 0, 0, 0, 0], CASUAL);
    const firm = "The cause is clearly the late steel. It is certainly not the weather.";
    expect(
      checks([...lines, "# 8. Conclusions", `${PLAIN} ${firm} ${firm} ${firm}`]).filter((key) =>
        key.startsWith("drift"),
      ),
    ).toEqual([]);
  });
});
