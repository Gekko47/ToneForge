import { describe, expect, it } from "vitest";
import { DEFAULT_LOCAL_TONE, reviewToneLocally } from "../../../src/analysis/tone/local/localTone";
import { SEEN_TONE_CORRECT, SEEN_TONE_SLIPS } from "../../fixtures/freshTone";
import { inventedStructure } from "../../helpers/inventedTone";
import { expectWithinBudget, measureMedian, perfGuardsSkipped } from "../../helpers/perfBudget";
import { countWords } from "../../helpers/syntheticDocument";

/** Local Tone on a report of about 50,000 words, made of the invented reports repeated. */
const ONCE = [...SEEN_TONE_CORRECT, ...SEEN_TONE_SLIPS.map(({ lines }) => lines)].flat();
const TIMES = Math.ceil(50_000 / countWords(ONCE.join(" ")));
const LINES = Array.from({ length: TIMES }, () => ONCE).flat();

describe("local Tone on 50,000 words", () => {
  it("finishes within 250 ms", async () => {
    if (perfGuardsSkipped()) return;
    const structure = inventedStructure(LINES);
    let paragraphs = 0;
    const median = await measureMedian(() => {
      ({ paragraphs } = reviewToneLocally(structure, { settings: DEFAULT_LOCAL_TONE }));
    });
    expect(paragraphs).toBeGreaterThan(500);
    console.warn(`[local-tone-perf] median of 5 on 50,000 words: ${median.toFixed(1)} ms`);
    expectWithinBudget(median, 250, 2, "local Tone");
  });
});
