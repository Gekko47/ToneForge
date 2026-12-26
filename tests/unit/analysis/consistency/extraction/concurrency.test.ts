import { describe, expect, it } from "vitest";
import {
  LlmError,
  type LlmProvider,
  type LlmRequest,
  type LlmResponse,
} from "../../../../../src/ai/providers/LlmProvider";
import { buildExtractionBatches } from "../../../../../src/analysis/consistency/extraction/batch";
import { extractClaims } from "../../../../../src/analysis/consistency/extraction/batchExtractor";
import type { ConsistencyDocument } from "../../../../../src/analysis/consistency/contracts";
import { sentSection } from "../../../../helpers/promptData";

/**
 * Batch 15 / W2.6: extraction batches run through the bounded pool with the
 * scheduled provider, and results merge in batch order so concurrency never
 * changes the output.
 */
const SECTIONS = [
  { title: "Alpha", text: "Alpha claim one." },
  { title: "Beta", text: "Beta claim two." },
  { title: "Gamma", text: "Gamma claim three." },
  { title: "Delta", text: "Delta claim four." },
] as const;

const DOCUMENT_TEXT = SECTIONS.map((section) => `## ${section.title}\n\n${section.text}`).join(
  "\n\n",
);

const DOCUMENT: ConsistencyDocument = {
  revision: "doc-concurrency",
  text: DOCUMENT_TEXT,
  sections: SECTIONS.map((section) => section.title),
};

const EXTRACTION_DOCUMENT = {
  documentId: "doc-concurrency",
  text: DOCUMENT_TEXT,
  reviewSessionId: "session-concurrency",
};

const FIXED_NOW = "2026-01-01T00:00:00.000Z";

const DELAYS_MS: Readonly<Record<string, number>> = {
  Alpha: 30,
  Beta: 5,
  Gamma: 20,
  Delta: 0,
};

function rawClaimFor(section: (typeof SECTIONS)[number], index: number) {
  return {
    claimClass: "FACT_ASSERTION",
    predicate: `claim about ${section.title.toLowerCase()}`,
    speaker: { id: "party-1", name: "The Party" },
    polarity: "positive",
    evidence: { paragraphId: `p-${index + 1}-0`, exactText: section.text },
  };
}

class DelayedProvider implements LlmProvider {
  readonly name = "delayed";
  calls = 0;
  active = 0;
  maxActive = 0;

  async complete(request: LlmRequest): Promise<LlmResponse> {
    this.calls += 1;
    this.active += 1;
    this.maxActive = Math.max(this.maxActive, this.active);
    try {
      const title = sentSection(request.prompt).section;
      const delay = DELAYS_MS[title] ?? 0;
      await new Promise<void>((resolve) => setTimeout(resolve, delay));
      const index = SECTIONS.findIndex((section) => section.title === title);
      const section = SECTIONS[index];
      const claims = section === undefined ? [] : [rawClaimFor(section, index)];
      return { text: JSON.stringify({ claims }), model: "delayed-model" };
    } finally {
      this.active -= 1;
    }
  }
}

function extractWith(provider: LlmProvider, concurrency: number) {
  return extractClaims(provider, buildExtractionBatches(DOCUMENT), EXTRACTION_DOCUMENT, {
    concurrency,
    now: () => FIXED_NOW,
    baseDelayMs: 0,
    maxDelayMs: 0,
  });
}

describe("concurrent extraction batches", () => {
  it("returns identical ExtractionResults for concurrency 1 and 3 under delayed out-of-order responses", async () => {
    const serialProvider = new DelayedProvider();
    const serial = await extractWith(serialProvider, 1);
    expect(serialProvider.calls).toBe(SECTIONS.length);
    expect(serialProvider.maxActive).toBe(1);

    const concurrentProvider = new DelayedProvider();
    const concurrent = await extractWith(concurrentProvider, 3);
    expect(concurrentProvider.calls).toBe(SECTIONS.length);
    expect(concurrentProvider.maxActive).toBe(3);

    expect(concurrent).toEqual(serial);
    expect(concurrent.claims.map((claim) => claim.id)).toEqual([
      "provisional-1",
      "provisional-2",
      "provisional-3",
      "provisional-4",
    ]);
    expect(concurrent.claims.map((claim) => claim.extraction.batchId)).toEqual([
      "batch-1",
      "batch-2",
      "batch-3",
      "batch-4",
    ]);
    expect(concurrent.claims.map((claim) => claim.evidence.exactText)).toEqual(
      SECTIONS.map((section) => section.text),
    );
  });

  it("stops scheduling new batches when the caller aborts", async () => {
    const controller = new AbortController();
    let started = 0;
    let inFlight = 0;
    const provider: LlmProvider = {
      name: "slow",
      complete: (request: LlmRequest): Promise<LlmResponse> => {
        started += 1;
        inFlight += 1;
        return new Promise<LlmResponse>((_resolve, reject) => {
          const fail = (): void => {
            inFlight -= 1;
            reject(new LlmError("cancelled by test", "slow", false));
          };
          if (request.signal?.aborted === true) fail();
          else request.signal?.addEventListener("abort", fail, { once: true });
        });
      },
    };
    const promise = extractClaims(provider, buildExtractionBatches(DOCUMENT), EXTRACTION_DOCUMENT, {
      signal: controller.signal,
      concurrency: 2,
      now: () => FIXED_NOW,
      baseDelayMs: 0,
      maxDelayMs: 0,
    });
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(started).toBe(2);
    expect(inFlight).toBe(2);
    controller.abort();
    await expect(promise).rejects.toThrow(LlmError);
    expect(started).toBe(2);
  });
});
