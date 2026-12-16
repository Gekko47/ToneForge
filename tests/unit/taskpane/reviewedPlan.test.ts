import { describe, expect, it } from "vitest";
import { v4 as uuidv4 } from "uuid";
import { narrowPlanToChanges } from "../../../src/taskpane/reviewGate";
import { createTestPlan } from "../../fixtures/changePlans";
import type { Change } from "../../../src/core/domain/Change";
import type { ChangePlan } from "../../../src/core/domain/ChangePlan";
import type { Finding } from "../../../src/core/domain/Finding";

function findingAt(start: number, actual: string): Finding {
  return {
    id: uuidv4(),
    kind: "formatting",
    category: "typography.doubleQuotes",
    message: `Use straight quotes instead of ${actual}`,
    severity: "warning",
    confidence: 1,
    status: "new",
    actual,
    expected: '"',
    range: { start, end: start + 1, unit: "character" },
    nodeIds: [`node-${start}`],
  } as unknown as Finding;
}

function changeFor(finding: Finding): Change {
  return {
    id: uuidv4(),
    type: "replaceText",
    range: finding.range,
    payload: { text: '"' },
    findingId: finding.id,
    precondition: { kind: "text", expectedText: finding.actual },
    approvalRequired: false,
    approvalState: "notRequired",
    risk: "none",
    source: "deterministic",
  } as Change;
}

function planOf(findings: Finding[]): { plan: ChangePlan; changes: Change[] } {
  const changes = findings.map(changeFor);
  return { plan: createTestPlan("hash", "base", changes), changes };
}

/**
 * `narrowPlanToChanges` is what both overlay apply paths use to narrow the
 * previewed plan to the change(s) being applied.
 *
 * The previewed plan's `conflicts` describes the whole document. Narrowing the
 * plan without recomputing that field left a single, non-conflicting change
 * carrying the document's conflicts, and the apply gate refused it with
 * "Unresolved conflicts block application." — the report the user saw for a
 * change that had no conflict of its own.
 */
describe("narrowPlanToChanges", () => {
  it("clears conflicts that describe changes no longer in the plan", () => {
    const first = findingAt(10, "“");
    const second = findingAt(10, "”");
    const { plan, changes } = planOf([first, second]);
    const previewed: ChangePlan = { ...plan, conflicts: ["whole-document conflict"] };

    const narrowed = narrowPlanToChanges(previewed, [changes[0] as Change]);

    expect(narrowed.changes).toHaveLength(1);
    expect(narrowed.conflicts).toEqual([]);
  });

  it("keeps a conflict the narrowed set still contains", () => {
    const first = findingAt(10, "“");
    const second = findingAt(10, "”");
    const { plan, changes } = planOf([first, second]);

    const narrowed = narrowPlanToChanges(plan, changes);

    expect(narrowed.conflicts.length).toBeGreaterThan(0);
  });
});
