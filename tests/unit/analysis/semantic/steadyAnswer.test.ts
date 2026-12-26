import { expect, it, vi } from "vitest";
import type { LlmRequest } from "../../../../src/ai/providers/LlmProvider";
import { reviewSemanticSelection } from "../../../../src/analysis/semantic";
import { createEmptySemanticStyleProfile } from "../../../../src/core/domain/SemanticStyleProfile";

it("asks for the steadiest answer, so reviewing a selection twice reads the same", async () => {
  const review = vi.fn(async (_request: LlmRequest) => ({ text: "not json", model: "m" }));
  const registry = { name: "test", complete: review, profile: review, review };
  const selectedText = "The contractor was late.";
  await reviewSemanticSelection(
    {
      selectedText,
      selectionAnchor: {
        documentId: "doc",
        nodeIds: ["p1"],
        startOffset: 0,
        endOffset: selectedText.length,
        selectedText,
        selectionHash: "h",
        capturedAt: "2026-01-01T00:00:00.000Z",
      },
      profile: { id: "11111111-1111-4111-8111-111111111111", revision: 1 },
      semantic: createEmptySemanticStyleProfile(),
      includeRawText: true,
      domain: "general",
    },
    { includeRawText: true, registry },
  ).catch(() => undefined);
  expect(review).toHaveBeenCalled();
  review.mock.calls.forEach(([request]) => expect(request.temperature).toBe(0));
});
