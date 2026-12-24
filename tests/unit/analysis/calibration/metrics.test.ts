import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { AnnotatedDocumentSchema, type AnnotatedDocument } from "../../../helpers/annotationSchema";
import { measure, renderResults } from "../../../helpers/calibrationMetrics";

const FOLDER = join(process.cwd(), "tests", "fixtures", "annotated");

function annotated(): AnnotatedDocument[] {
  return readdirSync(FOLDER)
    .filter((name) => name.endsWith(".json"))
    .sort()
    .map((name) =>
      AnnotatedDocumentSchema.parse(JSON.parse(readFileSync(join(FOLDER, name), "utf8"))),
    );
}

const [sample] = annotated().filter((document) => document.textHash === "synthetic-expert-1");

describe("calibration metrics", () => {
  it("counts hits, false alarms and misses, with conflict precision by tier", () => {
    const metrics = measure([sample!]);

    expect(metrics.byEngine.get("substance")).toEqual({ tp: 1, fp: 1, fn: 1 });
    expect(metrics.byEngine.get("tone")).toEqual({ tp: 1, fp: 1, fn: 0 });
    expect(metrics.conflictPrecision).toEqual({ hit: 1, of: 1 });
    expect(metrics.conflictRecall).toEqual({ hit: 1, of: 2 });
    expect(metrics.byTier.get("substance possible")).toEqual({ hit: 0, of: 1 });
    expect(metrics.byTier.get("tone primary")).toEqual({ hit: 1, of: 1 });
    expect(metrics.intentionalVariationFlagged).toEqual({ hit: 1, of: 1 });
    expect(metrics.severityAgreement).toEqual({ hit: 2, of: 3 });
  });

  it("counts a repeated finding once and reports benign false alarms", () => {
    const finding = sample!.run.findings[0]!;
    const repeated = measure([
      { ...sample!, run: { ...sample!.run, findings: [finding, finding] } },
    ]);
    const benign = measure([{ ...sample!, benign: true, expected: [] }]);

    expect(repeated.byEngine.get("substance")).toMatchObject({ tp: 1, fp: 1 });
    expect(benign.benignWithFindings).toEqual({ hit: 1, of: 1 });
  });

  it("says the figures are synthetic and names the runs", () => {
    const results = renderResults([sample!]);

    expect(results).toContain("not accuracy evidence");
    expect(results).toContain("scripted · none · 2026-12-24");
    expect(results).toContain("**Conflict precision: 100% (1/1)**");
  });

  it("rejects a file that carries document text", () => {
    expect(() => AnnotatedDocumentSchema.parse({ ...sample!, text: "secret" })).toThrow();
  });

  it.runIf(process.env.TF_CALIBRATE === "1")("writes docs/calibration-results.md", () => {
    writeFileSync(
      join(process.cwd(), "docs", "calibration-results.md"),
      `${renderResults(annotated()).trimEnd()}\n`,
    );
  });
});
