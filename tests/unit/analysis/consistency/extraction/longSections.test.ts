import { afterEach, describe, expect, it, vi } from "vitest";
import {
  LlmError,
  type LlmProvider,
  type LlmRequest,
  type LlmResponse,
} from "../../../../../src/ai/providers/LlmProvider";
import {
  EXTRACTION_BATCH_MAX_CHARS,
  buildExtractionBatches,
} from "../../../../../src/analysis/consistency/extraction/batch";
import { extractClaims } from "../../../../../src/analysis/consistency/extraction/batchExtractor";
import { runConsistencyReview } from "../../../../../src/analysis/consistency";
import { sentSection } from "../../../../helpers/promptData";

const paragraph = (index: number): string =>
  `Paragraph ${index} records progress. ${"The works continued on site. ".repeat(30)}`.trim();
const paragraphs = (count: number): string =>
  Array.from({ length: count }, (_, index) => paragraph(index)).join("\n\n");

const batchesOf = (text: string) => buildExtractionBatches({ revision: "doc", text, sections: [] });

const answer = (claims: unknown[], extra: object = {}): LlmResponse => ({
  text: JSON.stringify({ claims, ...extra }),
  model: "m",
});

function provider(complete: (request: LlmRequest) => Promise<LlmResponse>): LlmProvider {
  return { name: "scripted", complete };
}

const run = (from: LlmProvider, text: string, opts: object = {}) =>
  extractClaims(
    from,
    batchesOf(text),
    { documentId: "doc", text, reviewSessionId: "session" },
    { baseDelayMs: 0, maxDelayMs: 0, ...opts },
  );

const down = (): Promise<LlmResponse> =>
  Promise.reject(new LlmError("timed out", "scripted", true));

describe("long sections", () => {
  afterEach(() => vi.useRealTimers());

  it("divides a 10,000-word section between paragraphs and loses none", () => {
    const text = `## Delay\n\n${paragraphs(70)}`;
    expect(text.split(/\s+/).length).toBeGreaterThan(10_000);
    const batches = batchesOf(text);
    expect(batches.length).toBeGreaterThan(5);
    batches.forEach((batch, index) => {
      const size = batch.paragraphs.reduce((sum, entry) => sum + entry.text.length, 0);
      expect(size).toBeLessThanOrEqual(EXTRACTION_BATCH_MAX_CHARS);
      expect(batch).toMatchObject({ sectionId: "section-1", sectionTitle: "Delay" });
      expect(batch.continued).toBe(index === 0 ? undefined : true);
    });
    expect(new Set(batches.map((batch) => batch.batchId)).size).toBe(batches.length);
    expect(batches.flatMap((batch) => batch.paragraphs.map((entry) => entry.paragraphId))).toEqual(
      Array.from({ length: 70 }, (_, index) => `p-1-${index}`),
    );
  });

  it("sends a paragraph longer than the limit alone rather than cutting it", () => {
    const long = "word ".repeat(2_000).trim();
    const batches = batchesOf(`## Delay\n\nShort one.\n\n${long}\n\nShort two.`);
    expect(batches.map((batch) => batch.paragraphs.length)).toEqual([1, 1, 1]);
    expect(batches[1]?.paragraphs[0]?.text).toBe(long);
  });

  it("titles every part and takes the section's promise from its opening", async () => {
    const prompts: string[] = [];
    const result = await run(
      provider(async (request) => {
        prompts.push(request.prompt);
        return answer([], { sectionPromise: `promise ${prompts.length}` });
      }),
      `## Delay\n\n${paragraphs(12)}`,
      { concurrency: 1 },
    );
    expect(prompts.length).toBeGreaterThan(1);
    const [first, second] = prompts.map(sentSection);
    expect(first).toMatchObject({ section: "Delay" });
    expect(first).not.toHaveProperty("continued");
    expect(second).toMatchObject({ section: "Delay", continued: true });
    expect(result.sectionPromises).toEqual({ Delay: "promise 1" });
  });
});

describe("a section the provider does not answer for", () => {
  afterEach(() => vi.useRealTimers());

  const TEXT = "## Delay\n\nLate.\n\n## Quantum\n\nCostly.\n\n## Summary\n\nBoth.";

  it("names it and keeps the others", async () => {
    const result = await run(
      provider((request) =>
        sentSection(request.prompt).section === "Quantum"
          ? down()
          : Promise.resolve(
              answer([
                {
                  claimClass: "FACT_ASSERTION",
                  predicate: "a fact",
                  speaker: { id: "e", name: "Expert" },
                  polarity: "positive",
                  evidence:
                    sentSection(request.prompt).section === "Delay"
                      ? { paragraphId: "p-1-0", exactText: "Late." }
                      : { paragraphId: "p-3-0", exactText: "Both." },
                },
              ]),
            ),
      ),
      TEXT,
    );
    expect(result.claims).toHaveLength(2);
    expect(result.unread.map(({ batch }) => batch.sectionTitle)).toEqual(["Quantum"]);
  });

  it("fails the run when no section was answered", async () => {
    await expect(run(provider(down), TEXT)).rejects.toThrow("timed out");
  });

  it("stops asking a provider that has stopped answering", async () => {
    const text = Array.from({ length: 10 }, (_, i) => `## S${i}\n\nText.`).join("\n\n");
    let calls = 0;
    const result = await run(
      provider(() => {
        calls += 1;
        return calls === 1 ? Promise.resolve(answer([])) : down();
      }),
      text,
      { concurrency: 1, maxRetries: 0 },
    );
    expect(calls).toBe(4);
    expect(result.unread).toHaveLength(9);
  });

  it("does not hide a refusal behind an unread section", async () => {
    const refused = new LlmError("not signed in", "scripted", false);
    await expect(
      run(
        provider(() => Promise.reject(refused)),
        TEXT,
      ),
    ).rejects.toBe(refused);
  });

  it("is named in the report, which is then not complete", async () => {
    const report = await runConsistencyReview(
      {
        document: { revision: "doc", text: TEXT, sections: ["Delay", "Quantum", "Summary"] },
        model: "m",
        allowUnredacted: true,
        consistencyConsent: true,
      },
      {
        provider: provider((request) =>
          sentSection(request.prompt).section === "Quantum"
            ? Promise.reject(new LlmError("timed out", "scripted", true, undefined, 0))
            : Promise.resolve(answer([])),
        ),
      },
    );
    expect(report.coverage.complete).toBe(false);
    expect(report.coverage.statementsTotal).toBe(3);
    expect(report.coverage.statementsConsidered).toBe(2);
    expect(report.coverage.limitations).toEqual([
      { code: "section_unread", count: 1, sections: ["Quantum"] },
    ]);
  });
});

describe("a section whose reply is cut off", () => {
  const claimAt = (index: number) => ({
    claimClass: "FACT_ASSERTION",
    predicate: `fact ${index}`,
    speaker: { id: "e", name: "Expert" },
    polarity: "positive",
    evidence: { paragraphId: `p-1-${index}`, exactText: `Fact ${index}.` },
  });
  const TEXT = "## Delay\n\nFact 0.\n\nFact 1.\n\nFact 2.\n\nFact 3.";
  const idsIn = (request: LlmRequest): number[] =>
    sentSection(request.prompt).paragraphs.map(({ paragraphId }) => Number(paragraphId.at(-1)));

  it.each([0.25, 0.5, 0.75])("is read in halves when it stops at %d", async (share) => {
    let calls = 0;
    const result = await run(
      provider(async (request) => {
        calls += 1;
        const whole = answer(idsIn(request).map(claimAt));
        if (calls > 1) return whole;
        return { ...whole, text: whole.text.slice(0, Math.floor(whole.text.length * share)) };
      }),
      TEXT,
    );
    expect(calls).toBe(3);
    expect(result.claims.map((claim) => claim.predicate.text)).toEqual([
      "fact 0",
      "fact 1",
      "fact 2",
      "fact 3",
    ]);
    expect(result.unread).toEqual([]);
  });

  it("is named as unread when it cannot be divided", async () => {
    const result = await run(
      provider(async () => ({ text: '{"claims": [', model: "m" })),
      "## Delay\n\nFact 0.",
    );
    expect(result.unread.map(({ reason }) => reason)).toEqual(["the reply was cut off"]);
  });
});

describe("how long a section is waited for", () => {
  afterEach(() => vi.useRealTimers());

  it.each([
    ["short", "Late.", 30_000],
    ["long", "word ".repeat(3_000), 60_000],
  ])("gives a %s section its own time", async (_label, body, expected) => {
    vi.useFakeTimers();
    let aborted = false;
    const pending = run(
      provider((request) => {
        request.signal?.addEventListener("abort", () => (aborted = true));
        return new Promise<LlmResponse>(() => {});
      }),
      `## Delay\n\n${body}`,
      { maxRetries: 0 },
    ).catch((error: unknown) => error);
    await vi.advanceTimersByTimeAsync(expected - 1);
    expect(aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(aborted).toBe(true);
    expect(await pending).toBeInstanceOf(LlmError);
  });
});
