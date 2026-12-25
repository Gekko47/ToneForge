import { describe, expect, it, vi } from "vitest";
import type { ToneIssue } from "../../../../src/analysis/tone/contracts/issue";
import type { ToneReport } from "../../../../src/analysis/tone/contracts/report";
import { recheckTone } from "../../../../src/analysis/tone/recheck";
import { runToneReview } from "../../../../src/analysis/tone/toneEngine";
import { makeStructureFixture } from "../../../helpers/structureFixture";
import { paragraph } from "./segment/segmentFixture";

vi.mock("../../../../src/analysis/tone/toneEngine", () => ({ runToneReview: vi.fn() }));

const issue = (id: string): ToneIssue =>
  ({
    id,
    dimension: "T5",
    subcategory: "definitive",
    comparedWith: "document",
    observed: { sectionId: "s1" },
  }) as ToneIssue;

const report = (ids: string[]): ToneReport =>
  ({ issues: ids.map(issue), coverage: { complete: true } }) as ToneReport;

describe("recheckTone ids", () => {
  it("does not give a new issue the id of one that still shows", async () => {
    // The new departure sorts ahead of the unchanged one.
    vi.mocked(runToneReview).mockResolvedValue(report(["new", "old"]));

    const result = await recheckTone({}, {
      previous: report(["old"]),
      changedNodeIds: new Set(),
      document: makeStructureFixture([paragraph("p0", "One sentence.")]),
    } as unknown as Parameters<typeof recheckTone>[1]);

    expect(result.report.issues.map((entry) => entry.id)).toEqual(["new", "old"]);
    expect(result.fixedIssueIds).toEqual([]);
  });
});
