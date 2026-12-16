import { describe, expect, it } from "vitest";
import { buildPreflight, redactionListFor } from "../../../../src/analysis/consistency/preflight";

describe("preflight", () => {
  describe("redactionListFor", () => {
    it("returns the opt-out line when unredacted is allowed", () => {
      const list = redactionListFor(true);
      expect(list).toHaveLength(1);
      expect(list[0]).toContain("Nothing is withheld");
    });

    it("states truthfully that nothing is sent without the opt-out", () => {
      const list = redactionListFor(false);
      expect(list).toHaveLength(1);
      expect(list[0]).toContain("no class-level redaction is implemented");
      expect(list[0]).toContain("nothing is sent");
      // The old false classes must not be claimed as stripped.
      expect(list.join(" ")).not.toContain("Party names");
      expect(list.join(" ")).not.toContain("Monetary amounts");
      expect(list.join(" ")).not.toContain("Dates and periods");
      expect(list.join(" ")).not.toContain("Quoted source text");
    });
  });

  describe("buildPreflight", () => {
    it("counts words by splitting on whitespace", () => {
      const preflight = buildPreflight({
        text: "one two  three   four",
        maxPerSubject: 5,
        maxAdjudications: 60,
        allowUnredacted: false,
      });
      expect(preflight.approximateWords).toBe(4);
    });

    it("counts statements using the same splitter as the engine", () => {
      const preflight = buildPreflight({
        text: "First sentence. Second sentence! Third one?",
        maxPerSubject: 5,
        maxAdjudications: 60,
        allowUnredacted: false,
      });
      expect(preflight.statementCount).toBe(3);
    });

    it("reports zero statements for empty text", () => {
      const preflight = buildPreflight({
        text: "",
        maxPerSubject: 5,
        maxAdjudications: 60,
        allowUnredacted: false,
      });
      expect(preflight.statementCount).toBe(0);
      expect(preflight.approximateWords).toBe(0);
    });

    it("carries the per-subject and adjudication budgets", () => {
      const preflight = buildPreflight({
        text: "text",
        maxPerSubject: 10,
        maxAdjudications: 120,
        allowUnredacted: false,
      });
      expect(preflight.maxPerSubject).toBe(10);
      expect(preflight.maxAdjudications).toBe(120);
    });

    it("reflects the allowUnredacted flag", () => {
      const preflight = buildPreflight({
        text: "text",
        maxPerSubject: 5,
        maxAdjudications: 60,
        allowUnredacted: true,
      });
      expect(preflight.allowUnredacted).toBe(true);
      expect(preflight.redactionList[0]).toContain("Nothing is withheld");
    });

    it("does not claim persistence or a TTL that is not wired", () => {
      const preflight = buildPreflight({
        text: "text",
        maxPerSubject: 5,
        maxAdjudications: 60,
        allowUnredacted: false,
      });
      expect("storageNote" in preflight).toBe(false);
      expect(JSON.stringify(preflight)).not.toMatch(/7 days|Temporary on this device/);
    });
  });
});
