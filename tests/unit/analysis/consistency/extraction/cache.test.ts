import { describe, expect, it, vi } from "vitest";
import type {
  LlmProvider,
  LlmRequest,
  LlmResponse,
} from "../../../../../src/ai/providers/LlmProvider";
import {
  CONSISTENCY_EXTRACTION_PROMPT_VERSION,
  CONSISTENCY_EXTRACTION_SCHEMA_VERSION,
  ConsistencyRunCancelled,
  createExtractionCache,
  extractionCacheKey,
  runConsistencyReview,
} from "../../../../../src/analysis/consistency";
import { buildExtractionBatches } from "../../../../../src/analysis/consistency/extraction/batch";
import { extractClaims } from "../../../../../src/analysis/consistency/extraction/batchExtractor";
import type { ConsistencyDocument } from "../../../../../src/analysis/consistency/contracts";
import { hashText } from "../../../../../src/shared/utils/text";
import { sentSection } from "../../../../helpers/promptData";

const FIXED_NOW = "2026-01-01T00:00:00.000Z";

const DOCUMENT_TEXT =
  "## Alpha\n\nFirst statement.\n\n## Beta\n\nSecond statement.\n\n## Gamma\n\nThird statement.";

const DOCUMENT: ConsistencyDocument = {
  revision: "rev-cache",
  text: DOCUMENT_TEXT,
  sections: ["Alpha", "Beta", "Gamma"],
};

const EXTRACTION_DOCUMENT = {
  documentId: "doc-cache",
  text: DOCUMENT_TEXT,
  reviewSessionId: "session-cache",
};

class ScriptedProvider implements LlmProvider {
  readonly name = "scripted";
  calls = 0;
  readonly sections: string[] = [];

  async complete(request: LlmRequest): Promise<LlmResponse> {
    this.calls += 1;
    const section = sentSection(request.prompt).section;
    this.sections.push(section);
    const [paragraph] = sentSection(request.prompt).paragraphs;
    const paragraphId = paragraph?.paragraphId;
    const exactText = paragraph?.text;
    const claims =
      paragraphId === undefined || exactText === undefined
        ? []
        : [
            {
              claimClass: "FACT_ASSERTION",
              predicate: `claim from ${section.toLowerCase()}`,
              speaker: { id: "party-1", name: "The Party" },
              polarity: "positive",
              evidence: { paragraphId, exactText },
            },
          ];
    return { text: JSON.stringify({ claims }), model: "model-a" };
  }
}

function runWith(
  provider: LlmProvider,
  cache: ReturnType<typeof createExtractionCache>,
  overrides: { document?: ConsistencyDocument; model?: string } = {},
) {
  const document = overrides.document ?? DOCUMENT;
  return extractClaims(
    provider,
    buildExtractionBatches(document),
    {
      ...EXTRACTION_DOCUMENT,
      text: document.text,
    },
    {
      cache,
      model: overrides.model ?? "model-a",
      now: () => FIXED_NOW,
      baseDelayMs: 0,
      maxDelayMs: 0,
    },
  );
}

describe("extraction session cache", () => {
  it("serves repeat runs from memory with zero provider calls", async () => {
    const provider = new ScriptedProvider();
    const cache = createExtractionCache();
    const first = await runWith(provider, cache);
    expect(provider.calls).toBe(3);
    expect(cache.size()).toBe(3);
    expect(first.claims.map((claim) => claim.extraction.modelId)).toEqual([
      "model-a",
      "model-a",
      "model-a",
    ]);

    const second = await runWith(provider, cache);
    expect(provider.calls).toBe(3);
    expect(cache.size()).toBe(3);
    expect(second).toEqual(first);

    cache.clear();
    await runWith(provider, cache);
    expect(provider.calls).toBe(6);
  });

  it("re-extracts only the edited paragraph's batch and relocates cached evidence", async () => {
    const provider = new ScriptedProvider();
    const cache = createExtractionCache();
    await runWith(provider, cache);
    expect(provider.calls).toBe(3);
    const seenBefore = provider.sections.length;

    const editedText = DOCUMENT_TEXT.replace("Second statement.", "Second statement revised.");
    const edited: ConsistencyDocument = { ...DOCUMENT, text: editedText };
    const result = await runWith(provider, cache, { document: edited });

    expect(provider.calls).toBe(4);
    expect(provider.sections.slice(seenBefore)).toEqual(["Beta"]);
    expect(result.claims.map((claim) => claim.extraction.batchId)).toEqual([
      "batch-1",
      "batch-2",
      "batch-3",
    ]);
    const beta = result.claims[1];
    expect(beta?.evidence.exactText).toBe("Second statement revised.");
    expect(editedText.slice(beta?.evidence.startOffset, beta?.evidence.endOffset)).toBe(
      "Second statement revised.",
    );
  });

  it("keys by batch-text hash, prompt/schema version, provider and model without storing text", () => {
    const batchText = "CONFIDENTIAL UNIQUE BATCH TEXT";
    const key = extractionCacheKey({ batchText, provider: "provider-a", model: "model-a" });
    expect(key.split("|")[0]).toBe(hashText(batchText));
    expect(key).toContain(CONSISTENCY_EXTRACTION_PROMPT_VERSION);
    expect(key).toContain(CONSISTENCY_EXTRACTION_SCHEMA_VERSION);
    expect(key).toContain("provider-a");
    expect(key).toContain("model-a");
    expect(key).not.toContain("CONFIDENTIAL");
    expect(extractionCacheKey({ batchText, provider: "provider-b", model: "model-a" })).not.toBe(
      key,
    );
    expect(extractionCacheKey({ batchText, provider: "provider-a", model: "model-b" })).not.toBe(
      key,
    );
    expect(
      extractionCacheKey({
        batchText: "Other batch text",
        provider: "provider-a",
        model: "model-a",
      }),
    ).not.toBe(key);
  });

  it("misses when the model changes and does not cache rejected responses", async () => {
    const provider = new ScriptedProvider();
    const cache = createExtractionCache();
    await runWith(provider, cache, { model: "model-a" });
    expect(provider.calls).toBe(3);
    await runWith(provider, cache, { model: "model-b" });
    expect(provider.calls).toBe(6);

    let invalidCalls = 0;
    const countingInvalid: LlmProvider = {
      name: "invalid",
      complete: async (): Promise<LlmResponse> => {
        invalidCalls += 1;
        return { text: "not json", model: "invalid-model" };
      },
    };
    const invalidCache = createExtractionCache();
    await runWith(countingInvalid, invalidCache);
    await runWith(countingInvalid, invalidCache);
    expect(invalidCalls).toBe(6);
    expect(invalidCache.size()).toBe(0);
  });

  it("keeps document text out of web storage and logs", async () => {
    const phrase = "CONFIDENTIAL_UNIQUE_PHRASE_9271";
    const text = `## Alpha\n\n${phrase}.\n\n## Beta\n\nSecond statement.`;
    const document: ConsistencyDocument = { revision: "rev-secret", text, sections: [] };
    const spies = [
      vi.spyOn(Storage.prototype, "getItem"),
      vi.spyOn(Storage.prototype, "setItem"),
      vi.spyOn(Storage.prototype, "removeItem"),
      vi.spyOn(console, "log"),
      vi.spyOn(console, "info"),
      vi.spyOn(console, "warn"),
      vi.spyOn(console, "error"),
      vi.spyOn(console, "debug"),
    ];
    const provider = new ScriptedProvider();
    const cache = createExtractionCache();
    await runWith(provider, cache, { document });
    await runWith(provider, cache, { document });
    for (const spy of spies) {
      expect(JSON.stringify(spy.mock.calls)).not.toContain(phrase);
    }
    spies.forEach((spy) => spy.mockRestore());
  });

  it("clears the cache when a run is cancelled or the document moves", async () => {
    const provider = new ScriptedProvider();
    const cache = createExtractionCache();
    const request = {
      consistencyConsent: true,
      document: { revision: "doc-cache", text: DOCUMENT_TEXT, sections: DOCUMENT.sections },
      allowUnredacted: true,
      model: "model-a",
    };
    await runConsistencyReview(request, {
      provider,
      cache,
      generalModel: "model-a",
      now: () => FIXED_NOW,
    });
    expect(cache.size()).toBeGreaterThan(0);

    await expect(
      runConsistencyReview(request, {
        provider,
        cache,
        generalModel: "model-a",
        now: () => FIXED_NOW,
        currentRevision: async () => "moved-revision",
      }),
    ).rejects.toThrow(ConsistencyRunCancelled);
    expect(cache.size()).toBe(0);

    await runConsistencyReview(request, {
      provider,
      cache,
      generalModel: "model-a",
      now: () => FIXED_NOW,
    });
    expect(cache.size()).toBeGreaterThan(0);
    const controller = new AbortController();
    controller.abort();
    await expect(
      runConsistencyReview(request, {
        provider,
        cache,
        generalModel: "model-a",
        now: () => FIXED_NOW,
        signal: controller.signal,
      }),
    ).rejects.toThrow(ConsistencyRunCancelled);
    expect(cache.size()).toBe(0);
  });
});
