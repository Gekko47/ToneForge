/** Differences the engine calls usual are counted and said, not listed. */
import { describe, expect, it } from "vitest";
import type { ToneIssue } from "../../../../src/analysis/tone/contracts/issue";
import type { ToneReport } from "../../../../src/analysis/tone/contracts/report";
import { buildToneView } from "../../../../src/analysis/tone/presentation/viewModel";
import { toneReportFixture } from "./reportFixture";

/** The fixture's report with `usual` copies of its first difference called usual. */
async function reportWith(usual: number, others: number): Promise<ToneReport> {
  const { report } = await toneReportFixture();
  const [first] = report.issues;
  if (first === undefined) throw new Error("fixture has no difference");
  const copy = (id: string, extra: Partial<ToneIssue>): ToneIssue => ({ ...first, id, ...extra });
  const [there, elsewhere] = report.sections;
  return {
    ...report,
    issues: [
      ...Array.from({ length: others }, (_x, i) =>
        copy(`other-${i}`, {
          classification: "internal_departure",
          observed: { ...first.observed, sectionId: there?.id ?? "" },
        }),
      ),
      ...Array.from({ length: usual }, (_x, i) =>
        copy(`usual-${i}`, {
          classification: "intentional_or_expected",
          severity: "informational",
          observed: { ...first.observed, sectionId: elsewhere?.id ?? "" },
        }),
      ),
    ],
  };
}

const listed = (report: ToneReport): string[] => {
  const view = buildToneView(report);
  return [...view.priorities, ...view.minor].map(({ issue }) => issue.id);
};

describe("differences that are usual for their kind of section", () => {
  it("leaves them out of the list and says how many", async () => {
    const report = await reportWith(2, 1);
    expect(listed(report)).toEqual(["other-0"]);
    expect(buildToneView(report).overview.observed).toContain(
      "2 differences are usual for their kind of section and are not listed.",
    );
    // The report and its counts keep them.
    expect(report.issues).toHaveLength(3);
    expect(buildToneView(report).overview.counts).toBe(report.summary.bySeverity);
  });

  it("says one in the singular", async () => {
    expect(buildToneView(await reportWith(1, 1)).overview.observed).toContain(
      "1 difference is usual for its kind of section and is not listed.",
    );
  });

  it("says nothing of them when there are none", async () => {
    expect(buildToneView(await reportWith(0, 1)).overview.observed).not.toContain("usual");
  });

  it("does not call a section different for a usual difference alone", async () => {
    const report = await reportWith(1, 1);
    const sections = report.sections.map((section) => ({ ...section, differsIn: [] }));
    const status = new Map(
      buildToneView({ ...report, sections }).sections.map((s) => [s.id, s.status]),
    );
    expect(status.get(report.issues[0]?.observed.sectionId ?? "")).toBe("Differs");
    expect(status.get(report.issues[1]?.observed.sectionId ?? "")).not.toBe("Differs");
  });

  // The pane would otherwise say that no differences were found.
  it("lists them when there is nothing else to list, and does not say otherwise", async () => {
    const report = await reportWith(2, 0);
    expect(listed(report)).toEqual(["usual-0", "usual-1"]);
    expect(buildToneView(report).overview.observed).not.toContain("not listed");
  });
});
