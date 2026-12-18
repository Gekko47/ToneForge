import { describe, expect, it } from "vitest";
import {
  checkReleaseReadiness,
  extractRoadmapStatuses,
  normalizeManifestVariant,
} from "../../../scripts/release-check.mjs";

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

const ADDIN_ONLY = "Add-in only (manifest.xml)";
const UNIFIED = "Unified (manifest.json)";

const ALL_PASS_ROWS = [
  `| Word on Windows | ${ADDIN_ONLY} | 16 | Edge | PASS | PASS | PASS | Done. |`,
  `| Word on Windows | ${UNIFIED} | 16 | Edge | PASS | PASS | PASS | Done. |`,
  `| Word on the web (Chrome) | ${ADDIN_ONLY} | 16 | Chrome | PASS | PASS | PASS | Done. |`,
  `| Word on the web (Chrome) | ${UNIFIED} | 16 | Chrome | PASS | PASS | PASS | Done. |`,
  `| Word on the web (Edge) | ${ADDIN_ONLY} | 16 | Edge | PASS | PASS | PASS | Done. |`,
  `| Word on the web (Edge) | ${UNIFIED} | 16 | Edge | PASS | PASS | PASS | Done. |`,
] as const;

function manual(rows: readonly string[] = ALL_PASS_ROWS) {
  return [
    "# Manual verification",
    "",
    "## Host matrix",
    "",
    "| Host | Manifest | Version | Browser/engine | Sideload | Task pane | Probe | Current evidence |",
    "| --- | --- | --- | --- | --- | --- | --- | --- |",
    ...rows,
    "",
    "## Procedure",
    "",
    "Record each result as PASS/FAIL/NOT RUN. A blocked check is recorded as BLOCKED.",
  ].join("\n");
}

function row(
  host: string,
  manifest: string,
  statuses: readonly string[] = ["PASS", "PASS", "PASS"],
) {
  return `| ${host} | ${manifest} | 16 | Edge | ${statuses.join(" | ")} | Done. |`;
}

function replacePair(host: string, manifest: string, replacementRows: readonly string[]) {
  return manual([
    ...ALL_PASS_ROWS.filter((item) => !item.startsWith(`| ${host} | ${manifest} |`)),
    ...replacementRows,
  ]);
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
      `| Word on Windows | ${ADDIN_ONLY} | 16 | Edge | PASS | PASS | PARTIAL | Desktop only. |`,
      `| Word on Windows | ${UNIFIED} | 16 | Edge | PASS | PASS | PASS | Done. |`,
      `| Word on the web (Chrome) | ${ADDIN_ONLY} | 16 | Chrome | PENDING | PENDING | PENDING | Not run. |`,
      `| Word on the web (Chrome) | ${UNIFIED} | 16 | Chrome | PASS | PASS | PASS | Done. |`,
      `| Word on the web (Edge) | ${ADDIN_ONLY} | 16 | Edge | PASS | PASS | PASS | Done. |`,
      `| Word on the web (Edge) | ${UNIFIED} | 16 | Edge | PASS | PASS | PASS | Done. |`,
    ]);
    const errors = checkReleaseReadiness({ roadmap: roadmap(), manual: pending });
    expect(errors.join(" ")).toMatch(
      /Word on Windows \[Add-in only \(manifest\.xml\)\] \(Probe: PARTIAL\)/,
    );
    expect(errors.join(" ")).toMatch(
      /Word on the web \(Chrome\) \[Add-in only \(manifest\.xml\)\] \(Sideload: PENDING\)/,
    );
    expect(errors.some((error) => error.includes("failed or blocked"))).toBe(false);
  });

  it("requires all six host and manifest evidence pairs", () => {
    expect(checkReleaseReadiness({ roadmap: roadmap(), manual: manual() })).toEqual([]);
    const missing = manual(ALL_PASS_ROWS.filter((row) => !row.includes(UNIFIED)));
    const errors = checkReleaseReadiness({ roadmap: roadmap(), manual: missing });
    for (const host of ["Word on Windows", "Word on the web (Chrome)", "Word on the web (Edge)"]) {
      expect(errors).toContain(`Manual host evidence is missing: ${host} [${UNIFIED}]`);
    }
  });

  it("reports a pending unified-manifest row with the manifest variant", () => {
    const pending = manual(
      ALL_PASS_ROWS.map((row) =>
        row.startsWith("| Word on Windows | Unified (manifest.json) |")
          ? `| Word on Windows | ${UNIFIED} | 16 | Edge | PENDING | PENDING | PENDING | Not run. |`
          : row,
      ),
    );
    const errors = checkReleaseReadiness({ roadmap: roadmap(), manual: pending });
    expect(errors).toContain(
      `Manual host evidence is incomplete: Word on Windows [${UNIFIED}] (Sideload: PENDING)`,
    );
  });

  it("normalizes host and manifest spellings when matching required pairs", () => {
    const normalized = manual([
      "|  word on windows  | `manifest.xml` | 16 | Edge | PASS | PASS | PASS | Done. |",
      "| Word on Windows | manifest.json | 16 | Edge | PASS | PASS | PASS | Done. |",
      "| Word on the web (Chrome) | add-in only | 16 | Chrome | PASS | PASS | PASS | Done. |",
      "| Word on the web (Chrome) | UNIFIED | 16 | Chrome | PASS | PASS | PASS | Done. |",
      "| Word on the web (Edge) | XML fallback | 16 | Edge | PASS | PASS | PASS | Done. |",
      "| Word on the web (Edge) | Unified (manifest.json) | 16 | Edge | PASS | PASS | PASS | Done. |",
    ]);
    expect(checkReleaseReadiness({ roadmap: roadmap(), manual: normalized })).toEqual([]);
  });

  it("exposes canonical variant types from accepted labels and aliases", () => {
    expect(normalizeManifestVariant("Unified (manifest.json)")).toBe("unified");
    expect(normalizeManifestVariant("manifest.json")).toBe("unified");
    expect(normalizeManifestVariant("unified")).toBe("unified");
    expect(normalizeManifestVariant("Add-in only (manifest.xml)")).toBe("add-in-only");
    expect(normalizeManifestVariant("manifest.xml")).toBe("add-in-only");
    expect(normalizeManifestVariant("XML fallback")).toBe("add-in-only");
  });

  it("rejects contradictory, unknown, or empty Manifest labels naming host, cell, and accepted variants", () => {
    const cases = [
      { value: "Unified (manifest.xml)", reason: "conflicting manifest variant markers" },
      { value: "Add-in only (manifest.json)", reason: "conflicting manifest variant markers" },
      { value: "Add-in-only (manifest.json)", reason: "conflicting manifest variant markers" },
      { value: "arbitrary text", reason: "unknown manifest variant label" },
      { value: "", reason: "empty value" },
    ];
    for (const { value, reason } of cases) {
      const errors = checkReleaseReadiness({
        roadmap: roadmap(),
        manual: replacePair("Word on Windows", ADDIN_ONLY, [row("Word on Windows", value)]),
      });
      const error = errors.find((item) => item.includes("invalid Manifest value"));
      expect(error, value).toBeDefined();
      expect(error).toContain("Word on Windows");
      expect(error).toContain(JSON.stringify(value));
      expect(error).toContain(reason);
      expect(error).toContain(ADDIN_ONLY);
      expect(error).toContain(UNIFIED);
    }
  });

  it("rejects duplicate required host + manifest rows regardless of order or status", () => {
    const duplicateMessage = `Manual host evidence has duplicate or conflicting rows for Word on Windows [${ADDIN_ONLY}]; each required host + manifest pair must appear exactly once and cannot be resolved by row order`;
    const pass = row("Word on Windows", ADDIN_ONLY, ["PASS", "PASS", "PASS"]);
    const pending = row("Word on Windows", ADDIN_ONLY, ["PENDING", "PENDING", "PENDING"]);
    const failing = row("Word on Windows", ADDIN_ONLY, ["FAIL", "PASS", "PASS"]);
    const cases: Array<readonly string[]> = [
      [pass, pending],
      [pending, pass],
      [pass, pass],
      [pass, failing],
    ];
    for (const replacement of cases) {
      const errors = checkReleaseReadiness({
        roadmap: roadmap(),
        manual: replacePair("Word on Windows", ADDIN_ONLY, replacement),
      });
      expect(errors).toContain(duplicateMessage);
    }
  });

  it("reports missing or renamed host-matrix columns instead of skipping their checks", () => {
    const renamed = manual().replace(
      "| Host | Manifest | Version | Browser/engine | Sideload | Task pane | Probe | Current evidence |",
      "| Machine | Manifest variant | Version | Browser/engine | Sideload | Task Pane | Probes | Current evidence |",
    );
    const errors = checkReleaseReadiness({ roadmap: roadmap(), manual: renamed });
    expect(errors).toContain("Manual host evidence is missing the required column: Host");
    expect(errors).toContain("Manual host evidence is missing the required column: Manifest");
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
