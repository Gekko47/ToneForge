/**
 * "Go to" on each passage of a style group.
 *
 * The navigation guard treats a repeated identity as "already there", so two
 * passages that share a finding id leave the second one unreachable.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";
import type { VariantOccurrence } from "../../../src/rules/variants";

const mocks = vi.hoisted(() => ({ navigateToFinding: vi.fn() }));

vi.mock("../../../src/word/sourceLocator", () => ({
  navigateToFinding: mocks.navigateToFinding,
}));

import { goToFinding, resetFindingNavigation } from "../../../src/taskpane/findingNavigation";
import { occurrenceTargetFinding } from "../../../src/taskpane/workspace/styleGroupTargets";

function occurrence(documentStart: number): VariantOccurrence {
  return {
    nodeId: "node-1",
    documentStart,
    documentEnd: documentStart + 8,
    text: "organize",
  } as VariantOccurrence;
}

describe("going to the passages of one style group", () => {
  beforeEach(() => {
    resetFindingNavigation();
    mocks.navigateToFinding.mockResolvedValue({ navigated: true, message: "Selected." });
  });

  it("reaches the host for each passage, with that passage's range", async () => {
    await goToFinding(occurrenceTargetFinding(occurrence(4)));
    await goToFinding(occurrenceTargetFinding(occurrence(21)));

    expect(mocks.navigateToFinding.mock.calls.map(([call]) => call.finding.range)).toEqual([
      { start: 4, end: 12, unit: "character" },
      { start: 21, end: 29, unit: "character" },
    ]);
  });
});
