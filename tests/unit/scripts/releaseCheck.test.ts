import { describe, expect, it } from "vitest";
import { checkReleaseReadiness, extractRoadmapStatuses } from "../../../scripts/release-check.mjs";

const STAGE_ROWS = [
  "| Stage | Scope | Status | Evidence |",
  "| --- | --- | --- | --- |",
  "| 01 | Office.js capability spike | PASS WITH DOCUMENTED LIMITATION | Desktop evidence exists. |",
  "| 18 | Revision adapter | PASS WITH DOCUMENTED LIMITATION | Mock coverage exists. |",
  "| 26 | Test/review | PASS | All tests pass. |",
  "| 27 | Manual Word verification | PASS | All hosts verified. |",
  "| 28 | Release candidate | PASS | Release checked. |",
] as const;

function roadmap(rows: readonly string[] = STAGE_ROWS) {
  return ["# Roadmap", "", ...rows].join("\n");
}

function manual(
  rows: readonly string[] = [
    "| Word on Windows | 16 | Edge | PASS | PASS | PASS | Done. |",
    "| Word on the web (Chrome) | 16 | Chrome | PASS | PASS | PASS | Done. |",
    "| Word on the web (Edge) | 16 | Edge | PASS | PASS | PASS | Done. |",
  ],
) {
  return [
    "# Manual verification",
    "",
    "## Host matrix",
    "",
    "| Host | Version | Browser/engine | Sideload | Task pane | Probe | Current evidence |",
    "| --- | --- | --- | --- | --- | --- | --- |",
    ...rows,
    "",
    "## Procedure",
    "",
    "Record each result as PASS/FAIL/NOT RUN. A blocked check is recorded as BLOCKED.",
  ].join("\n");
}

describe("release check parsing", () => {
  it("parses padded markdown table cells and documented limitations", () => {
    const padded = roadmap([
      STAGE_ROWS[0],
      STAGE_ROWS[1],
      "|   01   |   Spike   |   PASS WITH DOCUMENTED LIMITATION   |  Desktop only. |",
      "| 18 | Adapter | PASS | Mock verified. |",
      "| 26 | Tests | PASS | Green. |",
      "| 27 | Hosts | PASS | Verified. |",
      "| 28 | Release | PASS | Ready. |",
    ]);
    expect(extractRoadmapStatuses(padded).get("01")).toBe("PASS WITH DOCUMENTED LIMITATION");
    expect(checkReleaseReadiness({ roadmap: padded, manual: manual() })).toEqual([]);
  });

  it("accepts PASS WITH DOCUMENTED LIMITATION for stages 01 and 18", () => {
    expect(checkReleaseReadiness({ roadmap: roadmap(), manual: manual() })).toEqual([]);
  });

  it("does not treat procedural prose containing FAIL/BLOCKED as a failed host", () => {
    const withProse = `${manual()}\n\nIf a host fails, write FAIL or BLOCKED in the notes.\n`;
    expect(checkReleaseReadiness({ roadmap: roadmap(), manual: withProse })).toEqual([]);
  });

  it("reports a pending or partial host status cell as incomplete evidence", () => {
    const pending = manual([
      "| Word on Windows | 16 | Edge | PASS | PASS | PARTIAL | Desktop only. |",
      "| Word on the web (Chrome) | 16 | Chrome | PENDING | PENDING | PENDING | Not run. |",
      "| Word on the web (Edge) | 16 | Edge | PASS | PASS | PASS | Done. |",
    ]);
    const errors = checkReleaseReadiness({ roadmap: roadmap(), manual: pending });
    expect(errors.join(" ")).toMatch(/Word on Windows \(Probe: PARTIAL\)/);
    expect(errors.join(" ")).toMatch(/Word on the web \(Chrome\) \(Sideload: PENDING\)/);
    expect(errors.some((error) => error.includes("failed or blocked"))).toBe(false);
  });

  it("reports missing or renamed host-matrix columns instead of skipping their checks", () => {
    const renamed = manual().replace(
      "| Host | Version | Browser/engine | Sideload | Task pane | Probe | Current evidence |",
      "| Machine | Version | Browser/engine | Sideload | Task Pane | Probes | Current evidence |",
    );
    const errors = checkReleaseReadiness({ roadmap: roadmap(), manual: renamed });
    expect(errors).toContain("Manual host evidence is missing the required column: Host");
    expect(errors).toContain("Manual host evidence is missing the required column: Task pane");
    expect(errors).toContain("Manual host evidence is missing the required column: Probe");
  });

  it("reports genuinely open roadmap gates", () => {
    const open = roadmap(
      STAGE_ROWS.map((row) => {
        if (row.startsWith("| 27 ")) {
          return "| 27 | Manual Word verification | PARTIAL | Web hosts open. |";
        }
        if (row.startsWith("| 28 ")) {
          return "| 28 | Release candidate | BLOCKED | Gate open. |";
        }
        return row;
      }),
    );
    const errors = checkReleaseReadiness({ roadmap: open, manual: manual() });
    expect(errors).toEqual([
      "Stage 27 must be PASS in the canonical roadmap",
      "Stage 28 must be PASS in the canonical roadmap",
    ]);
  });
});
