/** Synthetic positives and traps, end to end (Batch 54). Not live-model accuracy. */
import { describe, expect, it } from "vitest";
import { POSITIVES, TRAPS } from "../../../fixtures/consistencyExpert/traps";
import { classOf, faithful, overEager, reviewCase } from "../../../helpers/consistencyAccuracy";

const BANNED = /\bC\d+\b|\bE-|\bD-|fingerprint|cluster|\bwrong\b|\bcorrect\b/i;

describe("accuracy corpus", () => {
  it.each(POSITIVES.filter((item) => !item.knownMiss))(
    "presents the positive: $name",
    async (item) => {
      const issues = await reviewCase(item, faithful);
      expect(issues.map(classOf)).toContain(item.presentedAs ?? "conflict");
    },
  );

  it.each(POSITIVES.filter((item) => item.knownMiss))(
    "still misses, as recorded: $name",
    async (item) => {
      expect(await reviewCase(item, faithful)).toEqual([]);
    },
  );

  it.each(TRAPS)("does not present the trap as a conflict: $name", async (item) => {
    for (const [deciding, confirming] of [
      [faithful, faithful],
      [overEager, faithful],
      [overEager, overEager],
    ] as const) {
      const shown = (await reviewCase(item, deciding, confirming)).map(classOf);
      expect(shown.filter((verdict) => verdict === "conflict" || verdict === "differs")).toEqual(
        [],
      );
    }
  });

  it("uses no internal codes or verdicts about who is right in what the reader sees", async () => {
    for (const item of [...POSITIVES, ...TRAPS]) {
      for (const issue of await reviewCase(item, overEager, overEager)) {
        const view = issue.comparison;
        if (view === undefined) continue;
        [view.headline, view.nextStep, view.confidence.sentence].forEach((text) =>
          expect(text, item.name).not.toMatch(BANNED),
        );
      }
    }
  });
});
