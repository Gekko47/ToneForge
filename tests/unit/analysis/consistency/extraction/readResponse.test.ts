import { describe, expect, it } from "vitest";
import type { LlmProvider } from "../../../../../src/ai/providers/LlmProvider";
import { createExtractionCache } from "../../../../../src/analysis/consistency/constants";
import { buildExtractionBatches } from "../../../../../src/analysis/consistency/extraction/batch";
import { extractClaims } from "../../../../../src/analysis/consistency/extraction/batchExtractor";

const text = "## Programme\n\nThe contractor reported a six-week delay.";
const document = { documentId: "doc", text, reviewSessionId: "session" };

function claim(index: number, overrides: Record<string, unknown> = {}) {
  return {
    claimClass: "FACT_ASSERTION",
    predicate: `the contractor reported delay ${index}`,
    speaker: { id: "c", name: "The Contractor" },
    polarity: "positive",
    evidence: { paragraphId: "p-1-0", exactText: "a six-week delay" },
    ...overrides,
  };
}

function answering(body: unknown) {
  let calls = 0;
  const provider: LlmProvider = {
    name: "scripted",
    complete: async () => {
      calls += 1;
      return { text: JSON.stringify(body), model: "m" };
    },
  };
  return { provider, calls: () => calls };
}

const run = (provider: LlmProvider, cache = createExtractionCache()) =>
  extractClaims(
    provider,
    buildExtractionBatches({ revision: "doc", text, sections: ["Programme"] }),
    document,
    { cache },
  );

describe("reading an extraction response", () => {
  it("reads null as left out, at any depth", async () => {
    const { provider } = answering({
      claims: [
        claim(1, {
          speaker: { id: "c", name: "The Contractor", role: null },
          attributedTo: null,
          delay: { durationDays: null, durationText: "six weeks", affectedActivities: null },
          subjectIds: [null, "the works"],
          values: null,
        }),
      ],
      sectionPromise: null,
    });
    const result = await run(provider);
    expect(result.quarantined).toEqual([]);
    expect(result.claims).toHaveLength(1);
    expect(result.claims[0]).toMatchObject({
      subjectIds: ["the works"],
      values: [],
      delay: { durationText: "six weeks" },
    });
  });

  it("keeps nine claims and counts the bad one, also from the cache", async () => {
    const claims = Array.from({ length: 10 }, (_, index) =>
      claim(index, index === 4 ? { claimClass: "NOT_A_CLASS" } : {}),
    );
    const { provider, calls } = answering({ claims });
    const cache = createExtractionCache();
    for (const result of [await run(provider, cache), await run(provider, cache)]) {
      expect(result.claims).toHaveLength(9);
      expect(result.quarantined).toHaveLength(1);
      expect(result.quarantined[0]?.reason).toContain("claimClass");
    }
    expect(calls()).toBe(1);
  });

  it("knows a party with no id by its name, and leaves out one with neither", async () => {
    const { provider } = answering({
      claims: [
        claim(1, {
          speaker: { id: null, name: "The Contractor" },
          attributedTo: { id: null, name: null, role: null },
          responsibility: { party: { id: "", name: "The Employer" } },
        }),
      ],
    });
    const { claims, quarantined } = await run(provider);
    expect(quarantined).toEqual([]);
    expect(claims[0]?.speaker.name).toBe("The Contractor");
    expect(claims[0]?.attributedTo).toBeUndefined();
    expect(claims[0]?.responsibility?.party?.name).toBe("The Employer");
  });

  it("knows a speaker given only a role by that role", async () => {
    const { provider } = answering({
      claims: [claim(1, { speaker: { id: null, name: null, role: "Expert" } })],
    });
    expect((await run(provider)).claims[0]?.speaker.name).toBe("Expert");
  });

  it("still refuses a claim that names nobody as its source", async () => {
    const result = await run(
      answering({ claims: [claim(1), claim(2, { speaker: { id: null, name: null } })] }).provider,
    );
    expect(result.claims).toHaveLength(1);
    expect(result.quarantined).toHaveLength(1);
  });

  it("reads a figure given as text, and does not read a date as a quantity", async () => {
    const { provider } = answering({
      claims: [
        claim(1, {
          values: [
            { raw: "48 m", normalized: "48", unit: "m" },
            { raw: "about 50 m", normalized: "about 50", unit: "m" },
            { raw: "26 February 2021", normalized: "2021-02-26" },
          ],
        }),
      ],
    });
    const { claims, quarantined } = await run(provider);
    expect(quarantined).toEqual([]);
    expect(claims[0]?.values).toEqual([
      { raw: "48 m", normalized: 48, unit: "m" },
      { raw: "about 50 m", unit: "m" },
    ]);
  });

  it("keeps a subsection's promise under its full path", async () => {
    const nested = "## Programme\n\n### Delay\n\nThe contractor reported a six-week delay.";
    const { provider } = answering({ claims: [], sectionPromise: "This measures the delay." });
    const result = await extractClaims(
      provider,
      buildExtractionBatches({ revision: "doc", text: nested, sections: ["Programme", "Delay"] }),
      { ...document, text: nested },
    );
    expect(result.sectionPromises).toHaveProperty(
      ["Programme > Delay"],
      "This measures the delay.",
    );
  });

  it("counts a claim that is null", async () => {
    const result = await run(answering({ claims: [claim(1), null] }).provider);
    expect(result.claims).toHaveLength(1);
    expect(result.quarantined).toHaveLength(1);
  });

  it("does not lose the section over an unusable promise", async () => {
    const result = await run(
      answering({ claims: [claim(1)], sectionPromise: "x".repeat(400) }).provider,
    );
    expect(result.claims).toHaveLength(1);
    expect(result.sectionPromises).toEqual({});
  });
});
