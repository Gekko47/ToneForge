import { describe, expect, it } from "vitest";
import { toToneFindings } from "../../../../src/analysis/tone/bridge";
import { buildStructure } from "../../../../src/analysis/structure/buildStructure";
import { buildToneView } from "../../../../src/analysis/tone/presentation/viewModel";
import { planChanges } from "../../../../src/changes/planner";
import { FindingSchema, type Finding } from "../../../../src/core/domain/Finding";
import { ODD, toneReportFixture } from "./reportFixture";

let next = 0;
const identity = (): string => `00000000-0000-4000-8000-${String(++next).padStart(12, "0")}`;

async function bridged() {
  const { report, fixture } = await toneReportFixture();
  const { blocks } = buildStructure(fixture);
  return {
    report,
    fixture,
    ...toToneFindings(report, { fullText: fixture.fullText, blocks, identity }),
  };
}

const plan = (findings: Finding[]) =>
  planChanges({ findings, docHash: "h", baseDocId: "d" }).changes;

describe("toToneFindings", () => {
  it("points at the exact source text with a template message", async () => {
    const { report, fixture, findings, findingIdByIssueId } = await bridged();
    expect(findings.length).toBe(report.issues.length);
    const issue = report.issues.find((entry) => entry.dimension === "T5")!;
    const finding = findings.find((entry) => entry.id === findingIdByIssueId.get(issue.id))!;
    expect(fixture.fullText.slice(finding.range.start, finding.range.end)).toBe(ODD);
    expect(finding).toMatchObject({
      kind: "semantic",
      category: "tone.T5." + issue.subcategory,
      ruleId: "tone:T5",
      actionable: false,
      severity: "error",
      nodeIds: ["p4"],
    });
    expect(issue.presentation.headline).toBe("This opinion is stated firmly.");
    expect(finding.message).toBe(issue.presentation.templateHeadline);
    expect(finding.expected).toBeUndefined();
    expect(finding).not.toHaveProperty("correctionAvailable");
  });

  it("drops a reference whose text no longer matches", async () => {
    const { report, fixture } = await toneReportFixture();
    const changed = toToneFindings(report, {
      fullText: fixture.fullText.replace("unquestionably", "possibly"),
      blocks: [],
      identity,
    });
    expect(changed.findings).toEqual([]);
  });

  it("never produces a change, even from a malformed reference", async () => {
    const { findings } = await bridged();
    expect(plan(findings)).toEqual([]);
    const forged = FindingSchema.parse({
      ...findings[0]!,
      actionable: true,
      expected: "something else",
      message: 'Replace this with "that".',
    });
    expect(plan([forged])).toEqual([]);
    expect(plan([{ ...forged, ruleId: "other:rule" }])).toHaveLength(1);
  });
});

describe("buildToneView", () => {
  it("lists priorities in order and describes each section", async () => {
    const { report } = await toneReportFixture();
    const view = buildToneView(report);
    expect(view.priorities[0]).toMatchObject({ section: "Opinion", expanded: true });
    expect(view.overview.expected).toBe("The rest of the document: formal, qualified.");
    expect(view.overview.observed).toContain("qualified");
    expect(view.sections.find((section) => section.heading === "Opinion")?.status).toBe("Differs");
    expect(view.sections.find((section) => section.heading === "Analysis")?.status).toBe("Matches");
  });
});
