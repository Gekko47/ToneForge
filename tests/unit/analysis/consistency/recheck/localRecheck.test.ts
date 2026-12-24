import { describe, expect, it } from "vitest";
import type { ConsistencyIssue } from "../../../../../src/analysis/consistency/contracts/report";
import {
  currentStatement,
  recheckLocal,
} from "../../../../../src/analysis/consistency/recheck/localRecheck";

const LEFT = "The works took 14 weeks.";
const RIGHT = "The summary says the works took 12 weeks.";

const issue = (left = LEFT, right = RIGHT): ConsistencyIssue => ({
  checkId: "C2",
  fingerprint: "f",
  title: "t",
  detail: "d",
  severity: "warning",
  confidence: 0.9,
  actionable: true,
  nodeIds: ["a", "b"],
  evidence: { left, right, sectionLeft: "1", sectionRight: "2" },
});

describe("recheckLocal", () => {
  it("finds the conflict still there while neither statement has changed", () => {
    expect(recheckLocal(issue(), `${LEFT} ${RIGHT}`)).toBe("still_conflicting");
  });

  it("is resolved once the edited value agrees", () => {
    const fixed = "The summary says the works took 14 weeks.";
    expect(recheckLocal(issue(), `${LEFT} ${fixed}`)).toBe("resolved");
  });

  it("stays conflicting when the edited value still disagrees", () => {
    const changed = "The summary says the works took 13 weeks.";
    expect(recheckLocal(issue(), `${LEFT} ${changed}`)).toBe("still_conflicting");
  });

  it.each([
    ["deleted", LEFT],
    ["rewritten", `${LEFT} The summary gives no duration.`],
  ])("cannot say when a statement was %s", (_label, text) => {
    expect(recheckLocal(issue(), text)).toBe("evidence_changed");
  });

  it("cannot say about an edited statement that states no single value", () => {
    const said = issue("The contractor caused the delay.", "The employer caused the delay.");
    expect(recheckLocal(said, "The contractor caused the delay. Nobody caused it.")).toBe(
      "evidence_changed",
    );
  });

  it("will not guess between two sentences that both fit", () => {
    const text =
      "The summary says the works took 14 weeks. The summary says the works took 9 weeks.";
    expect(currentStatement(text, RIGHT)).toBeNull();
  });
});
