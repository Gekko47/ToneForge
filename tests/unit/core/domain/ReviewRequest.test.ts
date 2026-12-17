import { describe, expect, it } from "vitest";
import { ReviewRequestSchema } from "@/core/domain/ReviewRequest";

const VALID = {
  id: "11111111-1111-4111-8111-111111111111",
  operation: "spot_selection",
  documentId: "doc-1",
  documentVersion: "v1",
  text: "Some text",
  profileId: "22222222-2222-4222-8222-222222222222",
  profileRevision: 1,
  privacyPolicyId: "default",
} as const;

describe("ReviewRequestSchema", () => {
  it("parses a valid minimal request and defaults targetNodeIds", () => {
    const parsed = ReviewRequestSchema.parse(VALID);
    expect(parsed.targetNodeIds).toEqual([]);
    expect(parsed.operation).toBe("spot_selection");
  });

  it.each([
    ["id is not a uuid", { ...VALID, id: "not-a-uuid" }],
    ["operation is unknown", { ...VALID, operation: "rewrite_everything" }],
    ["documentId is empty", { ...VALID, documentId: "   " }],
    ["documentVersion is empty", { ...VALID, documentVersion: "" }],
    ["profileId is not a uuid", { ...VALID, profileId: "profile" }],
    ["profileRevision is not positive", { ...VALID, profileRevision: 0 }],
    ["profileRevision is not an integer", { ...VALID, profileRevision: 1.5 }],
    ["privacyPolicyId is empty", { ...VALID, privacyPolicyId: "" }],
    ["targetNodeIds contains an empty id", { ...VALID, targetNodeIds: ["  "] }],
  ])("rejects a request when %s", (_label, input) => {
    expect(ReviewRequestSchema.safeParse(input).success).toBe(false);
  });

  it("refuses the reserved consistency operation with its own message", () => {
    const result = ReviewRequestSchema.safeParse({
      ...VALID,
      operation: "future_document_consistency_review",
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            path: ["operation"],
            message:
              "future_document_consistency_review is reserved for Phase H and is not enabled",
          }),
        ]),
      );
    }
  });
});
