/**
 * The adapter writes only to a range that reads back as the planned text
 * (ADR-0174). The doubles here replace text for real under both readings of
 * `Range.set`'s `end`; neither is evidence about real Word.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createTestPlan } from "../../fixtures/changePlans";
import { createStatefulWord, type EndConvention } from "../../helpers/statefulWord";
import type { Change } from "../../../src/core/domain/Change";
import type { DocumentNode } from "../../../src/core/domain/DocumentSnapshot";
import type { WordCapabilities } from "../../../src/word/capabilityProbe";
import { applyChangePlan, setStage01Passed } from "../../../src/word/revisionAdapter";
import { logger } from "../../../src/shared/utils/logger";

const CAPABILITIES = {
  supportsInsertText: true,
  supportsReplaceText: true,
  supportsRangedReplacement: true,
  supportsParagraphResolution: true,
  supportsTrackedChangeInspection: true,
} as WordCapabilities;

const NODES: DocumentNode[] = [
  {
    nodeId: "word-paragraph-test",
    type: "paragraph",
    text: "",
    sourcePath: "body/paragraph/0",
    sourceRange: {
      nodeId: "word-paragraph-test",
      paragraphIndex: 0,
      structuralPath: "body/paragraph/0",
      startOffset: 0,
      endOffset: 1000,
    },
    editable: true,
    includedInGovernance: true,
    includedInAIReview: true,
  },
];

function change(
  id: number,
  type: "replaceText" | "insertText" | "deleteRange",
  start: number,
  end: number,
  text: string,
): Change {
  return {
    id: `123e4567-e89b-12d3-a456-42661417400${id}`,
    type,
    range: { start, end },
    payload: type === "deleteRange" ? {} : { text },
    rationale: "test",
    reversible: true,
    source: "deterministic",
    risk: "none",
    approvalRequired: false,
    dependsOn: [],
  };
}

async function apply(documentText: string, convention: EndConvention, changes: Change[]) {
  const host = createStatefulWord(documentText, convention);
  host.install();
  const plan = createTestPlan("hash", "doc", changes, documentText);
  const results = await applyChangePlan(plan, "hash", false, NODES);
  return { host, results };
}

describe("applyChangePlan verifies the range before writing", () => {
  beforeEach(() => {
    setStage01Passed(true, CAPABILITIES);
    vi.spyOn(logger, "warn").mockImplementation(() => {});
    vi.spyOn(logger, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    setStage01Passed(false);
    vi.restoreAllMocks();
  });

  describe.each(["exclusive", "inclusive"] as const)("on a host whose end is %s", (convention) => {
    it('replaces the whole word: "color" becomes "colour", not "colourr"', async () => {
      const { host, results } = await apply("The color is red.", convention, [
        change(1, "replaceText", 4, 9, "colour"),
      ]);
      expect(results.map((result) => result.applied)).toEqual([true]);
      expect(host.state.text).toBe("The colour is red.");
    });

    it("replaces a one-character target", async () => {
      const { host } = await apply('say "a" now', convention, [
        change(1, "replaceText", 4, 5, "\u201c"),
      ]);
      expect(host.state.text).toBe('say \u201ca" now');
    });

    it("deletes exactly the planned range", async () => {
      const { host } = await apply("a very big dog", convention, [
        change(1, "deleteRange", 2, 7, ""),
      ]);
      expect(host.state.text).toBe("a big dog");
    });
  });

  it.each([
    ["the space in a percentage", "up 50 % now", 5, 6, "up 50% now"],
    ["a whole word", "it grew fast", 3, 7, "it  fast"],
    ["trailing spaces", "end   ", 3, 6, "end"],
  ])("leaves nothing behind when deleting %s", async (_name, before, start, end, after) => {
    setStage01Passed(true, { ...CAPABILITIES, supportsInsertOoxml: true });

    const { host, results } = await apply(before, "exclusive", [
      change(1, "deleteRange", start, end, ""),
    ]);

    expect(results.map((result) => result.applied)).toEqual([true]);
    expect(host.state.text).toBe(after);
  });

  /* Equal bounds are an insertion point only where `end` is exclusive (or as
   * ADR-0156 assumed). The adapter passes them unchecked, as before. */
  it("inserts at a collapsed range without overwriting", async () => {
    const { host } = await apply("ab", "exclusive", [change(1, "insertText", 1, 1, "X")]);
    expect(host.state.text).toBe("aXb");
  });

  it("refuses the whole plan, writing nothing, when a range never matches", async () => {
    const { host, results } = await apply("color and flavor", "never", [
      change(1, "replaceText", 0, 5, "colour"),
      change(2, "insertText", 16, 16, "."),
    ]);
    expect(results.map((result) => result.applied)).toEqual([false, false]);
    expect(results[0]?.error).toContain("did not select the exact text");
    expect(results[0]?.error).toContain("nothing was changed");
    expect(results[0]?.error).not.toContain("color");
    expect(host.insertText).not.toHaveBeenCalled();
    expect(host.insertOoxml).not.toHaveBeenCalled();
    expect(host.state.text).toBe("color and flavor");
  });
});
