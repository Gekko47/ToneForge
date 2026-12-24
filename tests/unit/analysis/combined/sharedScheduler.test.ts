import { describe, expect, it } from "vitest";
import { MockAdapter } from "../../../../src/ai/providers/mockAdapter";
import { buildExtractionBatches } from "../../../../src/analysis/consistency/extraction/batch";
import { extractClaims } from "../../../../src/analysis/consistency/extraction/batchExtractor";
import {
  createProviderCallScheduler,
  withScheduledProvider,
} from "../../../../src/shared/utils/providerCallScheduler";

describe("a provider already on a shared scheduler", () => {
  it("is used by extraction as it is, not wrapped a second time", async () => {
    const provider = withScheduledProvider(
      new MockAdapter({ defaultResponse: '{"claims":[]}' }),
      createProviderCallScheduler(1),
    );
    const text = "## Report\n\nThe works were complete.";
    const batches = buildExtractionBatches({ revision: "r", text, sections: ["Report"] });

    await expect(
      extractClaims(provider, batches, { documentId: "r", text, reviewSessionId: "r" }),
    ).resolves.toMatchObject({ claims: [] });
  });
});
